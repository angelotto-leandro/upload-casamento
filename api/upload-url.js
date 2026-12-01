// POST /api/upload-url  → gera as URLs assinadas para enviar uma foto ou vídeo direto ao R2.
// Corpo: { codigo, tipo: 'foto'|'video', originalTipo, originalExt, tamanho }
import { randomUUID } from 'node:crypto';
import { keys, presignPut, uploadCodeOk, limparExt, EXT_FOTO, EXT_VIDEO, VIDEO_MAX, sendError } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  try {
    const { codigo, originalTipo, originalExt, tamanho } = req.body ?? {};
    if (!uploadCodeOk(codigo)) {
      return res.status(403).json({ erro: 'Escaneie o QR code da sua mesa para enviar fotos.' });
    }

    const tipo = req.body?.tipo === 'video' ? 'video' : 'foto';
    const ext = limparExt(originalExt);

    if (tipo === 'video') {
      if (!EXT_VIDEO.has(ext)) return res.status(400).json({ erro: 'Formato de vídeo não suportado.' });
      if (!(tamanho > 0) || tamanho > VIDEO_MAX) {
        return res.status(413).json({ erro: 'Vídeo grande demais (máximo de 200 MB, cerca de 1 minuto).' });
      }
    }

    const comOriginal = tipo === 'video' || EXT_FOTO.has(ext);
    const mime = /^(image|video)\/[\w.+-]+$/.test(originalTipo || '') ? originalTipo : 'application/octet-stream';

    const id = randomUUID();
    const k = keys(id, comOriginal ? ext : null, tipo);
    const [thumb, medium, original] = await Promise.all([
      presignPut(k.thumb, 'image/jpeg'),
      k.medium ? presignPut(k.medium, 'image/jpeg') : null,
      k.original ? presignPut(k.original, mime) : null,
    ]);

    res.json({ id, tipo, urls: { thumb, medium, original }, originalTipo: k.original ? mime : null });
  } catch (err) {
    sendError(res, err);
  }
}
