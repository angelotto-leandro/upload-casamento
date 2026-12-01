// POST /api/confirm  → depois do envio ao R2, confere os arquivos e registra no banco.
// Corpo: { codigo, id, tipo, originalExt, temOriginal, pedacos?: { uploadId, partes }, nome, legenda, mesa, largura, altura }
import {
  db, keys, objectSize, deleteObjects, uploadCodeOk, UUID_RE, clean, limparExt, toPhoto, concluirEnvioEmPedacos,
  VIDEO_MAX, FOTO_ORIGINAL_MAX, sendError,
} from './_lib.js';

const MAX_THUMB = 1 * 1024 * 1024; // 1 MB
const MAX_MEDIA = 6 * 1024 * 1024; // 6 MB

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  try {
    const b = req.body ?? {};
    if (!uploadCodeOk(b.codigo)) return res.status(403).json({ erro: 'Código inválido.' });
    if (!UUID_RE.test(b.id || '')) return res.status(400).json({ erro: 'Arquivo inválido.' });

    const tipo = b.tipo === 'video' ? 'video' : 'foto';
    const ext = limparExt(b.originalExt) || null;
    const k = keys(b.id, ext, tipo);
    const todos = [k.thumb, k.medium, k.original];

    // Já registrado (o celular repetiu a confirmação depois de uma falha de rede)
    const ja = await db().from('fotos').select().eq('id', b.id).maybeSingle();
    if (ja.error) throw ja.error;
    if (ja.data) return res.json({ foto: toPhoto(ja.data) });

    // Arquivo enviado em pedaços: junta tudo num arquivo só
    if (k.original && b.temOriginal && typeof b.pedacos?.uploadId === 'string') {
      const ok = await concluirEnvioEmPedacos(k.original, b.pedacos.uploadId, b.pedacos.partes);
      if (!ok && tipo === 'video') {
        await deleteObjects(todos);
        return res.status(400).json({ erro: 'O envio do vídeo não terminou. Tente de novo.' });
      }
    }

    const [thumbSize, mediumSize, originalSize] = await Promise.all([
      objectSize(k.thumb),
      k.medium ? objectSize(k.medium) : null,
      k.original && (tipo === 'video' || b.temOriginal) ? objectSize(k.original) : null,
    ]);

    let temOriginal = !!originalSize;
    let temMiniatura = !!thumbSize && thumbSize <= MAX_THUMB;

    if (tipo === 'foto') {
      // Miniatura e versão média são obrigatórias para fotos
      if (!temMiniatura || !mediumSize || mediumSize > MAX_MEDIA) {
        await deleteObjects(todos);
        return res.status(400).json({ erro: 'O envio da foto não terminou. Tente de novo.' });
      }
      if (originalSize > FOTO_ORIGINAL_MAX) {
        await deleteObjects([k.original]);
        temOriginal = false;
      }
    } else {
      // Vídeo: o arquivo é obrigatório; a capa é opcional
      if (!originalSize || originalSize > VIDEO_MAX + 1024 * 1024) {
        await deleteObjects(todos);
        return res.status(400).json({ erro: 'O envio do vídeo não terminou. Tente de novo.' });
      }
      if (thumbSize && !temMiniatura) await deleteObjects([k.thumb]);
    }

    const row = {
      id: b.id,
      tipo,
      nome: clean(b.nome, 60),
      legenda: clean(b.legenda, 300),
      mesa: clean(b.mesa, 12),
      largura: Number.isInteger(b.largura) ? b.largura : null,
      altura: Number.isInteger(b.altura) ? b.altura : null,
      tem_miniatura: temMiniatura,
      tem_original: temOriginal,
      original_ext: temOriginal ? ext : null,
      original_tamanho: temOriginal ? originalSize : null,
    };

    let { data, error } = await db().from('fotos').insert(row).select().single();
    if (error?.code === '23505') {
      // Já registrado (o celular repetiu a confirmação depois de uma falha de rede)
      ({ data, error } = await db().from('fotos').select().eq('id', b.id).single());
    }
    if (error) throw error;

    res.json({ foto: toPhoto(data) });
  } catch (err) {
    sendError(res, err);
  }
}
