// GET /api/keepalive  → "despertador" diário (agendado em vercel.json).
// O Supabase grátis pausa projetos sem uso por 7 dias; esta consulta conta como uso.
import { db, sendError } from './_lib.js';

export default async function handler(req, res) {
  try {
    const { count, error } = await db().from('fotos').select('id', { count: 'exact', head: true });
    if (error) throw error;
    res.json({ ok: true, fotos: count, hora: new Date().toISOString() });
  } catch (err) {
    sendError(res, err);
  }
}
