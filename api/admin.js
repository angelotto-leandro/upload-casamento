// POST /api/admin  (cabeçalho x-admin-password)
// Corpo: { acao: 'listar' }                  → todas as fotos, com o link do original
//        { acao: 'ocultar', id, oculta }     → esconde/mostra uma foto na galeria
//        { acao: 'excluir', id }             → apaga a foto do R2 e do banco
import { db, keys, deleteObjects, adminOk, toPhoto, UUID_RE, sendError } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(500).json({ erro: 'Configure ADMIN_PASSWORD nas variáveis de ambiente da Vercel.' });
  }
  if (!adminOk(req)) return res.status(401).json({ erro: 'Senha incorreta.' });

  try {
    const { acao, id } = req.body ?? {};

    if (acao === 'listar') {
      const todas = [];
      // Busca em blocos de 1000 (limite do Supabase por consulta)
      for (let de = 0; ; de += 1000) {
        const { data, error } = await db()
          .from('fotos')
          .select('*')
          .order('created_at', { ascending: true })
          .range(de, de + 999);
        if (error) throw error;
        todas.push(...data);
        if (data.length < 1000) break;
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        codigo: process.env.UPLOAD_CODE || '', // para montar os QR codes
        fotos: todas.map((r) => ({ ...toPhoto(r, { withOriginal: true }), oculta: r.oculta })),
      });
    }

    if (!UUID_RE.test(id || '')) return res.status(400).json({ erro: 'Foto inválida.' });

    if (acao === 'ocultar') {
      const { error } = await db().from('fotos').update({ oculta: !!req.body.oculta }).eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    }

    if (acao === 'excluir') {
      const { data, error } = await db().from('fotos').select('original_ext, tem_original').eq('id', id).maybeSingle();
      if (error) throw error;
      const k = keys(id, data?.tem_original ? data.original_ext : null);
      await deleteObjects([k.thumb, k.medium, k.original]);
      const del = await db().from('fotos').delete().eq('id', id);
      if (del.error) throw del.error;
      return res.json({ ok: true });
    }

    res.status(400).json({ erro: 'Ação desconhecida.' });
  } catch (err) {
    sendError(res, err);
  }
}
