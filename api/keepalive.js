// GET /api/keepalive  → "despertador" do Supabase (agendado em vercel.json e no GitHub Actions).
// O Supabase grátis pausa projetos com pouca atividade no banco por 7 dias.
// Gravar algo (e não só ler) é o jeito mais garantido de contar como atividade.
import { db, sendError } from './_lib.js';

export default async function handler(req, res) {
  try {
    const agora = new Date().toISOString();
    const gravou = await db().from('despertador').upsert({ id: 1, acordou_em: agora });

    // Tabela "despertador" ainda não criada (SQL do README): pelo menos faz uma leitura
    const semTabela = gravou.error && /despertador|42P01|PGRST205/.test(`${gravou.error.code} ${gravou.error.message}`);
    if (gravou.error && !semTabela) throw { ...gravou.error, status: gravou.status };

    const { count, error, status } = await db().from('fotos').select('id', { count: 'exact' }).limit(1);
    if (error) throw { ...error, status };

    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, gravou: !semTabela, fotos: count, hora: agora });
  } catch (err) {
    sendError(res, err);
  }
}
