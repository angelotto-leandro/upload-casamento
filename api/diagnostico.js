// GET /api/diagnostico  → testa cada peça do site e diz o que está funcionando.
// Não mostra nenhuma chave: só "ok" ou o motivo do erro.
import { PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { db, r2, BUCKET, PUBLIC_URL, resumoDoErro } from './_lib.js';

const OBRIGATORIAS = [
  'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL', 'ADMIN_PASSWORD',
];

async function teste(fn) {
  try {
    const detalhe = await fn();
    return { ok: true, ...(detalhe ? { detalhe } : {}) };
  } catch (e) {
    return { ok: false, erro: resumoDoErro(e) };
  }
}

export default async function handler(req, res) {
  const faltando = OBRIGATORIAS.filter((n) => !process.env[n]);
  const avisos = [];
  if (/\/rest\/v1/.test(process.env.SUPABASE_URL || '')) avisos.push('SUPABASE_URL não deve terminar em /rest/v1/');
  if (/\s/.test((process.env.R2_ACCESS_KEY_ID || '') + (process.env.R2_SECRET_ACCESS_KEY || '') + (process.env.R2_ACCOUNT_ID || ''))) {
    avisos.push('Alguma chave do R2 tem espaço ou quebra de linha sobrando');
  }

  const resultado = {
    versao: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7),
    variaveis: faltando.length ? { ok: false, faltando } : { ok: true },
    avisos,
    supabase: await teste(async () => {
      // GET (e não HEAD): no HEAD o Supabase devolve o erro sem mensagem
      const { count, error, status } = await db().from('fotos').select('id', { count: 'exact' }).limit(1);
      if (error) throw { ...error, status };
      return `${count} fotos no banco`;
    }),
    r2_leitura: await teste(async () => {
      await r2().send(new ListObjectsV2Command({ Bucket: BUCKET(), MaxKeys: 1 }));
    }),
  };

  const chave = `diagnostico/teste-${Date.now()}.txt`;
  resultado.r2_escrita = await teste(async () => {
    await r2().send(new PutObjectCommand({ Bucket: BUCKET(), Key: chave, Body: 'ok', ContentType: 'text/plain' }));
  });
  if (resultado.r2_escrita.ok) {
    resultado.r2_publico = await teste(async () => {
      const r = await fetch(`${PUBLIC_URL()}/${chave}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`o endereço público respondeu ${r.status} (confira R2_PUBLIC_URL e o acesso público do bucket)`);
    });
    await r2().send(new DeleteObjectCommand({ Bucket: BUCKET(), Key: chave })).catch(() => {});
  }

  const tudoOk = ['variaveis', 'supabase', 'r2_leitura', 'r2_escrita', 'r2_publico'].every((k) => resultado[k]?.ok);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ tudo_ok: tudoOk, ...resultado });
}
