// Código compartilhado pelas funções da API (arquivos que começam com "_" não viram rota na Vercel).
import {
  S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectsCommand,
  ListObjectsV2Command, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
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

const MB = 1024 * 1024;
export const VIDEO_MAX = 4096 * MB; // 4 GB (≈ 10 minutos em 4K) — mude aqui e em src/lib/api.js
export const FOTO_ORIGINAL_MAX = 500 * MB;
export const LIMITE_ENVIO_SIMPLES = 20 * MB; // acima disso o arquivo vai em pedaços
export const EXT_FOTO = new Set(['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif', 'avif', 'tif', 'tiff', 'dng']);
export const EXT_VIDEO = new Set(['mp4', 'mov', 'm4v', 'webm', '3gp', 'hevc', 'mkv', 'avi']);

/**
 * Caminhos no R2.
 * Foto:  miniatura (grade) + média (ao abrir) + original (para os noivos)
 * Vídeo: miniatura (capa, opcional) + o próprio vídeo
 */
export const keys = (id, originalExt, tipo = 'foto') => ({
  thumb: `fotos/${id}/miniatura.jpg`,
  medium: tipo === 'foto' ? `fotos/${id}/media.jpg` : null,
  original: originalExt ? `fotos/${id}/${tipo === 'video' ? 'video' : 'original'}.${originalExt}` : null,
});

export const limparExt = (ext) => String(ext || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);

export const presignPut = (key, contentType) =>
  getSignedUrl(r2(), new PutObjectCommand({ Bucket: BUCKET(), Key: key, ContentType: contentType }), {
    expiresIn: 60 * 60, // 1 hora: dá tempo de reenviar um vídeo grande numa internet lenta
  });

/**
 * Envio em pedaços (multipart): cada pedaço tem sua própria URL e, se falhar,
 * só ele é reenviado. O R2 exige pedaços do mesmo tamanho (menos o último), de no mínimo 5 MB.
 */
export async function iniciarEnvioEmPedacos(key, contentType, tamanho, nomeParaBaixar) {
  const parteTamanho = Math.max(10 * MB, Math.ceil(tamanho / 200 / MB) * MB); // no máximo ~200 pedaços
  const total = Math.max(1, Math.ceil(tamanho / parteTamanho));
  const { UploadId } = await r2().send(
    new CreateMultipartUploadCommand({
      Bucket: BUCKET(),
      Key: key,
      ContentType: contentType,
      // Faz o link do vídeo baixar o arquivo (o player da galeria continua tocando normalmente)
      ...(nomeParaBaixar ? { ContentDisposition: `attachment; filename="${nomeParaBaixar}"` } : {}),
    })
  );
  const urls = await Promise.all(
    Array.from({ length: total }, (_, i) =>
      getSignedUrl(r2(), new UploadPartCommand({ Bucket: BUCKET(), Key: key, UploadId, PartNumber: i + 1 }), {
        expiresIn: 24 * 60 * 60, // 24 h: dá tempo mesmo numa internet bem lenta
      })
    )
  );
  return { uploadId: UploadId, parteTamanho, urls };
}

export async function concluirEnvioEmPedacos(key, uploadId, partes) {
  const Parts = (Array.isArray(partes) ? partes : [])
    .filter((p) => Number.isInteger(p?.PartNumber) && typeof p?.ETag === 'string')
    .map((p) => ({ PartNumber: p.PartNumber, ETag: p.ETag }))
    .sort((a, b) => a.PartNumber - b.PartNumber);
  try {
    await r2().send(
      new CompleteMultipartUploadCommand({ Bucket: BUCKET(), Key: key, UploadId: uploadId, MultipartUpload: { Parts } })
    );
    return true;
  } catch (e) {
    // Confirmação repetida (o arquivo já foi montado antes): está tudo certo
    if ((await objectSize(key).catch(() => null)) > 0) return true;
    console.error('Falha ao juntar os pedaços', e?.name, e?.message);
    await r2().send(new AbortMultipartUploadCommand({ Bucket: BUCKET(), Key: key, UploadId: uploadId })).catch(() => {});
    return false;
  }
}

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

/** Soma o tamanho de todos os arquivos do bucket. */
export async function espacoUsado() {
  let bytes = 0;
  let arquivos = 0;
  let ContinuationToken;
  do {
    const r = await r2().send(new ListObjectsV2Command({ Bucket: BUCKET(), ContinuationToken }));
    for (const o of r.Contents ?? []) {
      bytes += o.Size ?? 0;
      arquivos++;
    }
    ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return { bytes, arquivos };
}

export async function deleteObjects(keyList) {
  const Objects = keyList.filter(Boolean).map((Key) => ({ Key }));
  if (!Objects.length) return;
  await r2().send(new DeleteObjectsCommand({ Bucket: BUCKET(), Delete: { Objects, Quiet: true } }));
}

/** Converte uma linha do banco no formato que o site usa. */
export function toPhoto(row, { withOriginal = false } = {}) {
  const base = PUBLIC_URL();
  const video = row.tipo === 'video';
  const k = keys(row.id, row.tem_original ? row.original_ext : null, row.tipo);
  const photo = {
    id: row.id,
    criadoEm: row.created_at,
    tipo: video ? 'video' : 'foto',
    nome: row.nome,
    legenda: row.legenda,
    mesa: row.mesa,
    largura: row.largura,
    altura: row.altura,
    miniatura: row.tem_miniatura ? `${base}/${k.thumb}` : null,
    media: video ? null : `${base}/${k.medium}`,
    video: video && k.original ? `${base}/${k.original}` : null,
  };
  if (withOriginal) {
    photo.original = k.original ? `${base}/${k.original}` : null;
    photo.originalTamanho = row.original_tamanho;
  }
  return photo;
}

/** Lê todas as linhas (o Supabase devolve no máximo 1000 por consulta). */
export async function todasAsLinhas(montarConsulta) {
  const todas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await montarConsulta().range(de, de + 999);
    if (error) throw error;
    todas.push(...data);
    if (data.length < 1000) return todas;
  }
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
