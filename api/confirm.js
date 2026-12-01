// POST /api/confirm  → depois do envio ao R2, confere os arquivos e registra a foto no banco.
// Corpo: { codigo, id, originalExt, temOriginal, nome, mesa, recado, largura, altura }
import { db, keys, objectSize, deleteObjects, uploadCodeOk, UUID_RE, clean, toPhoto, sendError } from './_lib.js';

const MAX_THUMB = 1 * 1024 * 1024; // 1 MB
const MAX_MEDIA = 6 * 1024 * 1024; // 6 MB
const MAX_ORIGINAL = 50 * 1024 * 1024; // 50 MB

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  try {
    const b = req.body ?? {};
    if (!uploadCodeOk(b.codigo)) return res.status(403).json({ erro: 'Código inválido.' });
    if (!UUID_RE.test(b.id || '')) return res.status(400).json({ erro: 'Foto inválida.' });

    const ext = String(b.originalExt || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || null;
    const k = keys(b.id, ext);

    const [thumbSize, mediumSize, originalSize] = await Promise.all([
      objectSize(k.thumb),
      objectSize(k.medium),
      b.temOriginal && k.original ? objectSize(k.original) : null,
    ]);

    // Arquivos obrigatórios ausentes ou grandes demais → descarta tudo
    if (!thumbSize || !mediumSize || thumbSize > MAX_THUMB || mediumSize > MAX_MEDIA) {
      await deleteObjects([k.thumb, k.medium, k.original]);
      return res.status(400).json({ erro: 'O envio da foto não terminou. Tente de novo.' });
    }

    let temOriginal = !!originalSize;
    if (originalSize > MAX_ORIGINAL) {
      await deleteObjects([k.original]);
      temOriginal = false;
    }

    const row = {
      id: b.id,
      nome: clean(b.nome, 60),
      mesa: clean(b.mesa, 12),
      recado: clean(b.recado, 300),
      largura: Number.isInteger(b.largura) ? b.largura : null,
      altura: Number.isInteger(b.altura) ? b.altura : null,
      tem_original: temOriginal,
      original_ext: temOriginal ? ext : null,
      original_tamanho: temOriginal ? originalSize : null,
    };

    let { data, error } = await db().from('fotos').insert(row).select().single();
    if (error?.code === '23505') {
      // Já registrada (o celular repetiu a confirmação depois de uma falha de rede)
      ({ data, error } = await db().from('fotos').select().eq('id', b.id).single());
    }
    if (error) throw error;

    res.json({ foto: toPhoto(data) });
  } catch (err) {
    sendError(res, err);
  }
}
