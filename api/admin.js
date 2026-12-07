// POST /api/admin  (cabeçalho x-admin-password)
// Corpo: { acao: 'entrar' }                  → só confere a senha
//        { acao: 'listar' }                  → todas as fotos, com o link do original
//        { acao: 'espaco' }                  → quanto o bucket do R2 está ocupando (e os arquivos soltos)
//        { acao: 'limpar' }                  → apaga arquivos de envios que não terminaram
//        { acao: 'ocultar', ids, oculta }    → esconde/mostra fotos na galeria
//        { acao: 'excluir', ids }            → apaga as fotos do R2 e do banco
//        (aceita também { id } para uma foto só; até 200 por vez)
import { db, keys, deleteObjects, espacoUsado, limparSoltos, adminOk, toPhoto, todasAsLinhas, UUID_RE, sendError } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(500).json({ erro: 'Configure ADMIN_PASSWORD nas variáveis de ambiente da Vercel.' });
  }
  if (!adminOk(req)) return res.status(401).json({ erro: 'Senha incorreta.' });

  try {
    const { acao } = req.body ?? {};

    if (acao === 'entrar') return res.json({ ok: true });

    if (acao === 'espaco') {
      res.setHeader('Cache-Control', 'no-store');
      const { _chavesSoltas, ...espaco } = await espacoUsado();
      return res.json(espaco);
    }

    if (acao === 'limpar') return res.json(await limparSoltos());

    if (acao === 'listar') {
      const linhas = await todasAsLinhas(() => db().from('fotos').select('*').order('created_at', { ascending: true }));
      const desp = await db().from('despertador').select('id, acordou_em');
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        codigo: process.env.UPLOAD_CODE || '', // para montar os QR codes
        // null = tabela ainda não criada; senão { vercel, github, manual } com a última vez de cada um
        despertador: desp.error
          ? null
          : Object.fromEntries((desp.data || []).map((d) => [['', 'vercel', 'github', 'manual'][d.id] || 'outro', d.acordou_em])),
        fotos: linhas.map((r) => ({ ...toPhoto(r, { withOriginal: true }), oculta: r.oculta })),
      });
    }

    const ids = [...new Set(Array.isArray(req.body.ids) ? req.body.ids : [req.body.id])];
    if (!ids.length || ids.length > 200 || !ids.every((x) => UUID_RE.test(x || ''))) {
      return res.status(400).json({ erro: 'Fotos inválidas.' });
    }

    if (acao === 'ocultar') {
      const { error } = await db().from('fotos').update({ oculta: !!req.body.oculta }).in('id', ids);
      if (error) throw error;
      return res.json({ ok: true });
    }

    if (acao === 'excluir') {
      const { data, error } = await db().from('fotos').select('id, tipo, original_ext, tem_original').in('id', ids);
      if (error) throw error;
      const porId = new Map((data || []).map((r) => [r.id, r]));
      const chaves = ids.flatMap((id) => {
        const r = porId.get(id);
        const k = keys(id, r?.tem_original ? r.original_ext : null, r?.tipo);
        return [k.thumb, k.medium, k.original];
      });
      await deleteObjects(chaves); // primeiro os arquivos; só depois some do banco
      const del = await db().from('fotos').delete().in('id', ids);
      if (del.error) throw del.error;
      return res.json({ ok: true, apagadas: ids.length });
    }

    res.status(400).json({ erro: 'Ação desconhecida.' });
  } catch (err) {
    sendError(res, err);
  }
}
