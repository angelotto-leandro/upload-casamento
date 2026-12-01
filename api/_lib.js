// Código compartilhado pelas funções da API (arquivos que começam com "_" não viram rota na Vercel).
import { S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';

const env = (name) => {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ${name} não configurada na Vercel.`);
  return v;
};

export const BUCKET = () => env('R2_BUCKET');
export const PUBLIC_URL = () => env('R2_PUBLIC_URL').replace(/\/+$/, '');

let _r2;
export function r2() {
  _r2 ??= new S3Client({
    region: 'auto',
    endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') },
    forcePathStyle: true,
    // Sem isto, as versões novas do SDK põem um checksum (de arquivo vazio) na URL assinada e o R2 recusa o envio.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return _r2;
}

let _db;
export function db() {
  _db ??= createClient(env('SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _db;
}

// Caminhos das 3 versões de cada foto no R2
export const keys = (id, originalExt) => ({
  thumb: `fotos/${id}/miniatura.jpg`,
  medium: `fotos/${id}/media.jpg`,
  original: originalExt ? `fotos/${id}/original.${originalExt}` : null,
});

export const presignPut = (key, contentType) =>
  getSignedUrl(r2(), new PutObjectCommand({ Bucket: BUCKET(), Key: key, ContentType: contentType }), {
    expiresIn: 15 * 60,
  });

/** Tamanho do arquivo no R2, ou null se não existir. */
export async function objectSize(key) {
  try {
    const r = await r2().send(new HeadObjectCommand({ Bucket: BUCKET(), Key: key }));
    return r.ContentLength ?? 0;
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound') return null;
    throw e;
  }
}

export async function deleteObjects(keyList) {
  const Objects = keyList.filter(Boolean).map((Key) => ({ Key }));
  if (!Objects.length) return;
  await r2().send(new DeleteObjectsCommand({ Bucket: BUCKET(), Delete: { Objects, Quiet: true } }));
}

/** Converte uma linha do banco no formato que o site usa. */
export function toPhoto(row, { withOriginal = false } = {}) {
  const base = PUBLIC_URL();
  const k = keys(row.id, row.tem_original ? row.original_ext : null);
  const photo = {
    id: row.id,
    criadoEm: row.created_at,
    nome: row.nome,
    mesa: row.mesa,
    recado: row.recado,
    largura: row.largura,
    altura: row.altura,
    miniatura: `${base}/${k.thumb}`,
    media: `${base}/${k.medium}`,
  };
  if (withOriginal) {
    photo.original = k.original ? `${base}/${k.original}` : null;
    photo.originalTamanho = row.original_tamanho;
  }
  return photo;
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Código do QR (opcional). Se UPLOAD_CODE não estiver configurado, qualquer um pode enviar. */
export const uploadCodeOk = (code) => !process.env.UPLOAD_CODE || safeEqual(code, process.env.UPLOAD_CODE);

export const adminOk = (req) => !!process.env.ADMIN_PASSWORD && safeEqual(req.headers['x-admin-password'], process.env.ADMIN_PASSWORD);

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const clean = (v, max) => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  return s ? s.slice(0, max) : null;
};

export function sendError(res, err) {
  console.error(err);
  res.status(500).json({ erro: err?.message?.startsWith('Variável') ? err.message : 'Erro no servidor. Tente de novo.' });
}
