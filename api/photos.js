// GET /api/photos  → todas as fotos e vídeos da galeria (mais recentes primeiro).
// A galeria busca por nome e legenda no próprio navegador, por isso vem tudo de uma vez
// (são só textos e links: 1000 fotos ≈ 300 KB, ≈ 50 KB comprimido).
import { db, toPhoto, todasAsLinhas, sendError } from './_lib.js';

export default async function handler(req, res) {
  try {
    const linhas = await todasAsLinhas(() =>
      db()
        .from('fotos')
        .select('id, created_at, tipo, nome, legenda, mesa, largura, altura, tem_miniatura, tem_original, original_ext')
        .eq('oculta', false)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ fotos: linhas.map((r) => toPhoto(r)) });
  } catch (err) {
    sendError(res, err);
  }
}
