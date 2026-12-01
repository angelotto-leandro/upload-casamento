// GET /api/photos?antes=<data>  → lista as fotos da galeria (mais recentes primeiro), 60 por vez.
import { db, toPhoto, sendError } from './_lib.js';

const POR_PAGINA = 60;

export default async function handler(req, res) {
  try {
    let q = db()
      .from('fotos')
      .select('id, created_at, nome, mesa, recado, largura, altura')
      .eq('oculta', false)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(POR_PAGINA + 1);

    const antes = req.query?.antes;
    if (typeof antes === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})?$/.test(antes)) {
      q = q.lt('created_at', antes);
    }

    const { data, error } = await q;
    if (error) throw error;

    const temMais = data.length > POR_PAGINA;
    const fotos = data.slice(0, POR_PAGINA).map((r) => toPhoto(r));

    res.setHeader('Cache-Control', 'no-store');
    res.json({ fotos, proxima: temMais ? fotos[fotos.length - 1].criadoEm : null });
  } catch (err) {
    sendError(res, err);
  }
}
