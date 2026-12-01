// POST /api/upload-url  → gera as URLs assinadas para enviar uma foto direto ao R2.
// Corpo: { codigo, originalTipo, originalExt }
import { randomUUID } from 'node:crypto';
import { keys, presignPut, uploadCodeOk, sendError } from './_lib.js';

const EXT_OK = new Set(['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif', 'avif', 'tif', 'tiff', 'dng']);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  try {
    const { codigo, originalTipo, originalExt } = req.body ?? {};
    if (!uploadCodeOk(codigo)) {
      return res.status(403).json({ erro: 'Código inválido. Escaneie o QR code da sua mesa.' });
    }

    const ext = String(originalExt || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const comOriginal = EXT_OK.has(ext);
    const tipo = /^image\/[\w.+-]+$/.test(originalTipo || '') ? originalTipo : 'application/octet-stream';

    const id = randomUUID();
    const k = keys(id, comOriginal ? ext : null);
    const [thumb, medium, original] = await Promise.all([
      presignPut(k.thumb, 'image/jpeg'),
      presignPut(k.medium, 'image/jpeg'),
      comOriginal ? presignPut(k.original, tipo) : null,
    ]);

    res.json({ id, urls: { thumb, medium, original }, originalTipo: comOriginal ? tipo : null });
  } catch (err) {
    sendError(res, err);
  }
}
