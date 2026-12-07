// POST /api/admin  (cabeçalho x-admin-password)
// Corpo: { acao: 'entrar' }                  → só confere a senha
//        { acao: 'listar' }                  → todas as fotos, com o link do original
//        { acao: 'espaco' }                  → quanto o bucket do R2 está ocupando (e os arquivos soltos)
//        { acao: 'limpar' }                  → apaga arquivos de envios que não terminaram
//        { acao: 'ocultar', id, oculta }     → esconde/mostra uma foto na galeria
//        { acao: 'excluir', id }             → apaga a foto do R2 e do banco
import { db, keys, deleteObjects, espacoUsado, limparSoltos, adminOk, toPhoto, todasAsLinhas, UUID_RE, sendError } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST' });
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(500).json({ erro: 'Configure ADMIN_PASSWORD nas variáveis de ambiente da Vercel.' });
  }
  if (!adminOk(req)) return res.status(401).json({ erro: 'Senha incorreta.' });

  try {
    const { acao, id } = req.body ?? {};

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

    if (!UUID_RE.test(id || '')) return res.status(400).json({ erro: 'Foto inválida.' });

    if (acao === 'ocultar') {
      const { error } = await db().from('fotos').update({ oculta: !!req.body.oculta }).eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    }

    if (acao === 'excluir') {
      const { data, error } = await db().from('fotos').select('tipo, original_ext, tem_original').eq('id', id).maybeSingle();
      if (error) throw error;
      const k = keys(id, data?.tem_original ? data.original_ext : null, data?.tipo);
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
