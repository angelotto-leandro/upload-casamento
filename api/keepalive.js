// GET /api/keepalive  → "despertador" do Supabase (agendado em vercel.json e no GitHub Actions).
// O Supabase grátis pausa projetos com pouca atividade no banco por 7 dias.
// Gravar algo (e não só ler) é o jeito mais garantido de contar como atividade.
import { db, sendError } from './_lib.js';

export default async function handler(req, res) {
  try {
    const agora = new Date().toISOString();
    // Uma linha por origem, para o painel mostrar qual despertador está funcionando:
    // 1 = cron da Vercel, 2 = GitHub Actions, 3 = aberto à mão
    const origem = /vercel-cron/i.test(req.headers['user-agent'] || '') ? 1 : req.query?.de === 'github' ? 2 : 3;
    const gravou = await db().from('despertador').upsert({ id: origem, acordou_em: agora });

    // Tabela "despertador" ainda não criada (SQL do README): pelo menos faz uma leitura
    const semTabela = gravou.error && /despertador|42P01|PGRST205/.test(`${gravou.error.code} ${gravou.error.message}`);
    if (gravou.error && !semTabela) throw { ...gravou.error, status: gravou.status };

    const { count, error, status } = await db().from('fotos').select('id', { count: 'exact' }).limit(1);
    if (error) throw { ...error, status };

    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, gravou: !semTabela, origem: ['', 'vercel', 'github', 'manual'][origem], fotos: count, hora: agora });
  } catch (err) {
    sendError(res, err);
  }
}
