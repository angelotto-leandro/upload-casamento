import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { ArrowLeft, Check, Download, Eye, EyeOff, Loader2, LogOut, Printer, QrCode, Images, Trash2, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CASAL } from '@/config';
import { admin } from '@/lib/api';
import { montarLista, podeSalvarEmPasta, salvarEmPasta, baixarZips } from '@/lib/baixarTudo';
import { cn } from '@/lib/utils';

const K_SENHA = 'album.admin';
const lerSenha = () => {
  try {
    return sessionStorage.getItem(K_SENHA) || '';
  } catch {
    return '';
  }
};

const formatarTamanho = (b) =>
  !b ? '0 MB' : b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`;

export default function Admin() {
  const [senha, setSenha] = useState(lerSenha);
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [aba, setAba] = useState('fotos');

  async function entrar(s = senha) {
    setCarregando(true);
    setErro('');
    try {
      const r = await admin(s, { acao: 'listar' });
      setDados(r);
      try {
        sessionStorage.setItem(K_SENHA, s);
      } catch {
        /* ignora */
      }
    } catch (e) {
      setErro(e.message);
      setDados(null);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    if (senha) entrar(senha);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function sair() {
    try {
      sessionStorage.removeItem(K_SENHA);
    } catch {
      /* ignora */
    }
    setSenha('');
    setDados(null);
  }

  if (!dados) {
    return (
      <div className="min-h-[100svh] bg-background flex items-center justify-center px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            entrar();
          }}
          className="w-full max-w-sm rounded-3xl border bg-white p-7 shadow-sm"
        >
          <p className="text-[11px] tracking-[0.25em] uppercase text-muted-foreground text-center">Área dos noivos</p>
          <h1 className="font-heading text-4xl font-semibold text-center mt-1">
            {CASAL.noivo} &amp; {CASAL.noiva}
          </h1>
          <label className="block mt-6">
            <span className="text-xs text-muted-foreground">Senha</span>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoFocus
              autoComplete="current-password"
              className="mt-1 w-full h-12 rounded-xl border border-input px-4 text-base outline-none focus:border-ring"
            />
          </label>
          {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
          <Button type="submit" disabled={!senha || carregando} className="mt-5 w-full h-12 rounded-full tracking-widest uppercase">
            {carregando && <Loader2 className="animate-spin" />} Entrar
          </Button>
          <Link to="/" className="block text-center mt-4 text-xs text-muted-foreground underline underline-offset-4">
            Voltar ao site
          </Link>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-[100svh] bg-background text-foreground">
      <header className="no-print sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto max-w-6xl flex items-center gap-2 px-4 h-16">
          <Link to="/galeria" className="p-2 -ml-2 text-muted-foreground hover:text-foreground" aria-label="Voltar">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="font-heading text-2xl font-semibold flex-1">Área dos noivos</h1>
          <Button variant="ghost" size="sm" onClick={sair}>
            <LogOut /> Sair
          </Button>
        </div>
        <nav className="mx-auto max-w-6xl px-4 flex gap-1">
          {[
            ['fotos', Images, 'Fotos'],
            ['qr', QrCode, 'QR codes das mesas'],
          ].map(([id, Icone, rotulo]) => (
            <button
              key={id}
              onClick={() => setAba(id)}
              className={cn(
                'flex items-center gap-2 px-3 py-2.5 text-sm border-b-2 -mb-px',
                aba === id ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground'
              )}
            >
              <Icone className="w-4 h-4" /> {rotulo}
            </button>
          ))}
        </nav>
      </header>

      {aba === 'fotos' ? (
        <AbaFotos senha={senha} dados={dados} setDados={setDados} recarregar={() => entrar()} />
      ) : (
        <AbaQr codigo={dados.codigo} />
      )}
    </div>
  );
}

// ── Fotos ────────────────────────────────────────────────────────────────────
function AbaFotos({ senha, dados, setDados, recarregar }) {
  const fotos = dados.fotos;
  const [progresso, setProgresso] = useState(null);
  const [msg, setMsg] = useState('');

  const [espaco, setEspaco] = useState(null);
  const calcularEspaco = () =>
    admin(senha, { acao: 'espaco' })
      .then(setEspaco)
      .catch(() => setEspaco({ erro: true }));
  useEffect(() => {
    calcularEspaco();
  }, [senha, fotos.length]); // eslint-disable-line react-hooks/exhaustive-deps

  async function limparSoltos() {
    if (!confirm('Apagar os arquivos de envios que não terminaram? As fotos da galeria não são afetadas.')) return;
    try {
      const r = await admin(senha, { acao: 'limpar' });
      alert(`Pronto: ${r.apagados} arquivo(s) solto(s) apagado(s).`);
    } catch (e) {
      alert(e.message);
    }
    setEspaco(null);
    calcularEspaco();
  }

  const totais = useMemo(
    () => ({
      originais: fotos.filter((f) => f.original).length,
      tamanho: fotos.reduce((s, f) => s + (f.originalTamanho || 0), 0),
      ocultas: fotos.filter((f) => f.oculta).length,
    }),
    [fotos]
  );

  async function baixarTodas() {
    setMsg('');
    const lista = montarLista(fotos);
    const onProgresso = (feitos, total) => setProgresso({ feitos, total });
    setProgresso({ feitos: 0, total: lista.length });
    try {
      const prefixo = `album-${CASAL.noivo}-${CASAL.noiva}`.toLowerCase();
      const falhas = podeSalvarEmPasta() ? await salvarEmPasta(lista, onProgresso) : await baixarZips(lista, prefixo, onProgresso);
      setMsg(
        falhas.length
          ? `Pronto, mas ${falhas.length} foto(s) falharam: ${falhas.slice(0, 5).join(', ')}${falhas.length > 5 ? '…' : ''}. Rode de novo para tentar só as que faltaram.`
          : `Pronto! ${lista.length} fotos baixadas.`
      );
    } catch (e) {
      if (e.name !== 'AbortError') setMsg(`Erro: ${e.message}`);
    } finally {
      setProgresso(null);
    }
  }

  // ── Seleção de várias fotos ──
  const [sel, setSel] = useState(() => new Set());
  const [ocupado, setOcupado] = useState('');
  const selecionando = sel.size > 0;
  const alternarSel = (id) =>
    setSel((atual) => {
      const novo = new Set(atual);
      novo.has(id) ? novo.delete(id) : novo.add(id);
      return novo;
    });
  // Some da seleção o que não existe mais (ex.: depois de "Atualizar")
  useEffect(() => {
    setSel((atual) => {
      const existe = new Set(fotos.map((f) => f.id));
      const novo = new Set([...atual].filter((id) => existe.has(id)));
      return novo.size === atual.size ? atual : novo;
    });
  }, [fotos]);

  /** Manda a ação em lotes de 100 (a API aceita até 200 por vez). */
  async function emLotes(ids, acao, extra, aoTerminarLote) {
    for (let i = 0; i < ids.length; i += 100) {
      const lote = ids.slice(i, i + 100);
      await admin(senha, { acao, ids: lote, ...extra });
      aoTerminarLote(lote);
      if (ids.length > 100) setOcupado(`${Math.min(i + 100, ids.length)} / ${ids.length}`);
    }
  }

  async function ocultarVarias(ids, oculta) {
    setOcupado('…');
    try {
      await emLotes(ids, 'ocultar', { oculta }, (lote) => {
        const s = new Set(lote);
        setDados((d) => ({ ...d, fotos: d.fotos.map((x) => (s.has(x.id) ? { ...x, oculta } : x)) }));
      });
      setSel(new Set());
    } catch (e) {
      alert(e.message);
    } finally {
      setOcupado('');
    }
  }

  async function excluirVarias(ids) {
    const n = ids.length;
    const texto =
      n === 1
        ? 'Excluir esta foto para sempre? Ela some da galeria e do armazenamento.'
        : `Excluir ${n} fotos/vídeos para sempre? Eles somem da galeria e do armazenamento. Não dá para desfazer.`;
    if (!confirm(texto)) return;
    setOcupado('…');
    try {
      await emLotes(ids, 'excluir', {}, (lote) => {
        const s = new Set(lote);
        setDados((d) => ({ ...d, fotos: d.fotos.filter((x) => !s.has(x.id)) }));
        setSel((atual) => new Set([...atual].filter((id) => !s.has(id))));
      });
    } catch (e) {
      alert(e.message);
    } finally {
      setOcupado('');
    }
  }

  const alternarOculta = (f) => ocultarVarias([f.id], !f.oculta);
  const excluir = (f) => excluirVarias([f.id]);
  const idsSel = [...sel];
  const todasSel = fotos.length > 0 && sel.size === fotos.length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <Despertador quando={dados.despertador} />

      <Espaco espaco={espaco} onLimpar={limparSoltos} />

      <section className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Numero rotulo="Fotos e vídeos" valor={fotos.length} />
        <Numero rotulo="Com original" valor={totais.originais} />
        <Numero rotulo="Tamanho dos originais" valor={formatarTamanho(totais.tamanho)} />
        <Numero rotulo="Ocultas na galeria" valor={totais.ocultas} />
      </section>

      <section className="mt-5 rounded-2xl border bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <h2 className="font-medium">Baixar todas as fotos</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Baixa o original de cada foto e vídeo (ou a versão média da foto, quando o original não chegou).
              {podeSalvarEmPasta()
                ? ' Você escolhe uma pasta no computador e as fotos são salvas direto nela. Se parar no meio, é só rodar de novo: as que já estão na pasta são puladas.'
                : ' As fotos vêm em arquivos ZIP de até 500 MB. Use um computador; no Chrome ou Edge as fotos podem ir direto para uma pasta.'}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={recarregar} disabled={!!progresso}>
              Atualizar
            </Button>
            <Button onClick={baixarTodas} disabled={!!progresso || !fotos.length} className="rounded-full px-6">
              {progresso ? <Loader2 className="animate-spin" /> : <Download />}
              {progresso ? `${progresso.feitos} / ${progresso.total}` : 'Baixar todas'}
            </Button>
          </div>
        </div>
        {progresso && (
          <div className="mt-4 h-1.5 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-foreground transition-[width]" style={{ width: `${(100 * progresso.feitos) / progresso.total}%` }} />
          </div>
        )}
        {msg && <p className="mt-3 text-sm">{msg}</p>}
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
        <p className="flex-1 text-muted-foreground">
          {selecionando ? `${sel.size} selecionada(s)` : 'Toque no quadradinho de uma foto para selecionar várias.'}
        </p>
        {fotos.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => setSel(todasSel ? new Set() : new Set(fotos.map((f) => f.id)))}>
            {todasSel ? 'Desmarcar todas' : 'Selecionar todas'}
          </Button>
        )}
      </div>

      <ul className={cn('mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3', selecionando && 'pb-24')}>
        {[...fotos].reverse().map((f) => (
          <li
            key={f.id}
            className={cn(
              'relative rounded-xl border bg-white overflow-hidden',
              sel.has(f.id) && 'ring-2 ring-primary border-primary'
            )}
          >
            <button
              type="button"
              onClick={() => alternarSel(f.id)}
              aria-label={sel.has(f.id) ? 'Desmarcar' : 'Selecionar'}
              aria-pressed={sel.has(f.id)}
              className="absolute top-1.5 left-1.5 z-10 p-1"
            >
              <span
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-md border-2 shadow-sm',
                  sel.has(f.id) ? 'bg-primary border-primary text-white' : 'bg-white/85 border-white'
                )}
              >
                {sel.has(f.id) && <Check className="w-4 h-4" strokeWidth={3} />}
              </span>
            </button>
            <a
              href={f.original || f.media}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                // Com alguma foto marcada, tocar na foto marca/desmarca em vez de abrir
                if (selecionando) {
                  e.preventDefault();
                  alternarSel(f.id);
                }
              }}
              className={cn('relative block aspect-square bg-muted', f.oculta && 'opacity-50')}
            >
              {f.miniatura ? (
                <img src={f.miniatura} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full items-center justify-center text-muted-foreground">
                  <Video className="w-8 h-8" />
                </span>
              )}
              {f.tipo === 'video' && (
                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">Vídeo</span>
              )}
            </a>
            <div className={cn('p-2 text-xs', f.oculta && 'opacity-50')}>
              <p className="truncate font-medium">{f.nome || 'Sem nome'}</p>
              <p className="truncate text-muted-foreground">
                {f.mesa ? `Mesa ${f.mesa} · ` : ''}
                {new Date(f.criadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
              </p>
              {f.legenda && <p className="mt-1 line-clamp-2 italic text-muted-foreground">“{f.legenda}”</p>}
              <div className="mt-2 flex gap-1">
                <Button variant="outline" size="sm" className="flex-1 h-7" disabled={!!ocupado} onClick={() => alternarOculta(f)} title={f.oculta ? 'Mostrar na galeria' : 'Ocultar da galeria'}>
                  {f.oculta ? <Eye /> : <EyeOff />}
                </Button>
                <Button variant="outline" size="sm" className="flex-1 h-7 text-destructive" disabled={!!ocupado} onClick={() => excluir(f)} title="Excluir">
                  <Trash2 />
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {selecionando && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-6xl flex flex-wrap items-center gap-2">
            <button onClick={() => setSel(new Set())} disabled={!!ocupado} aria-label="Cancelar seleção" className="p-2 -ml-2 text-muted-foreground">
              <X className="w-5 h-5" />
            </button>
            <p className="flex-1 text-sm font-medium">
              {ocupado ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> {ocupado === '…' ? 'Aguarde…' : ocupado}
                </span>
              ) : (
                `${sel.size} selecionada(s)`
              )}
            </p>
            <Button variant="outline" size="sm" disabled={!!ocupado} onClick={() => ocultarVarias(idsSel, true)}>
              <EyeOff /> <span className="hidden sm:inline">Ocultar</span>
            </Button>
            <Button variant="outline" size="sm" disabled={!!ocupado} onClick={() => ocultarVarias(idsSel, false)}>
              <Eye /> <span className="hidden sm:inline">Mostrar</span>
            </Button>
            <Button variant="destructive" size="sm" disabled={!!ocupado} onClick={() => excluirVarias(idsSel)}>
              <Trash2 /> Excluir {sel.size}
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}

/** Mostra quando cada despertador do Supabase rodou pela última vez. */
function Despertador({ quando }) {
  const horasDesde = (d) => (d ? (Date.now() - new Date(d).getTime()) / 36e5 : Infinity);
  const quandoFoi = (d) => (d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'ainda não rodou');
  const ultimo = quando ? Math.min(...Object.values(quando).map(horasDesde)) : Infinity;
  const ok = ultimo < 36;
  const fontes = [
    ['Vercel', quando?.vercel],
    ['GitHub', quando?.github],
  ];
  return (
    <section
      className={cn(
        'mb-5 flex items-start gap-3 rounded-2xl border p-4 text-sm',
        ok ? 'bg-white' : 'border-destructive/40 bg-destructive/5 text-destructive'
      )}
    >
      <span className={cn('mt-1 h-2.5 w-2.5 shrink-0 rounded-full', ok ? 'bg-green-500' : 'bg-destructive')} />
      <div>
        <strong className="font-medium">Despertador do Supabase</strong>
        {quando === null ? (
          <p>Falta criar a tabela "despertador" no Supabase (veja o SQL no README).</p>
        ) : (
          <>
            <ul className="mt-1 space-y-0.5">
              {fontes.map(([nome, d]) => (
                <li key={nome} className={cn(!ok ? '' : horasDesde(d) < 36 ? 'text-foreground' : 'text-amber-700')}>
                  {nome}: {quandoFoi(d)}
                  {d && horasDesde(d) >= 36 && ' (atrasado)'}
                </li>
              ))}
            </ul>
            {!ok && <p className="mt-1">Nenhum despertador rodou nas últimas 36 horas. O Supabase pode pausar em alguns dias.</p>}
          </>
        )}
      </div>
    </section>
  );
}

const GRATIS = 10 * 1e9; // 10 GB grátis no R2

function Espaco({ espaco, onLimpar }) {
  const usado = espaco?.bytes ?? 0;
  const pct = Math.min(100, (100 * usado) / GRATIS);
  const passou = usado > GRATIS;
  return (
    <section className="rounded-2xl border bg-white p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Espaço usado no R2</h2>
        <p className="text-sm text-muted-foreground">
          {!espaco ? 'Calculando…' : espaco.erro ? 'Não foi possível calcular' : `${formatarTamanho(usado)} de 10 GB grátis`}
        </p>
      </div>
      <div className="mt-3 h-2.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-[width] duration-700', passou ? 'bg-destructive' : pct > 80 ? 'bg-amber-500' : 'bg-primary')}
          style={{ width: `${espaco && !espaco.erro ? Math.max(pct, usado ? 1 : 0) : 0}%` }}
        />
      </div>
      {passou && (
        <p className="mt-2 text-sm text-destructive">
          Passou do plano grátis: o excedente ({formatarTamanho(usado - GRATIS)}) custa cerca de US$ 0,015 por GB por mês.
        </p>
      )}
      {!passou && pct > 80 && <p className="mt-2 text-sm text-amber-700">Perto do limite grátis.</p>}
      <p className="mt-2 text-xs text-muted-foreground">
        Soma de tudo no bucket: miniaturas, versões médias, originais e vídeos. Atualiza na hora (o painel da Cloudflare
        pode levar horas).
      </p>
      {espaco?.soltos?.arquivos > 0 && (
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm">
          <p className="flex-1">
            <strong>{espaco.soltos.arquivos} arquivo(s) solto(s)</strong> ({formatarTamanho(espaco.soltos.bytes)}): sobras de
            envios que não terminaram. Não aparecem na galeria.
          </p>
          <Button variant="outline" size="sm" onClick={onLimpar}>
            <Trash2 /> Apagar sobras
          </Button>
        </div>
      )}
    </section>
  );
}

function Numero({ rotulo, valor }) {
  return (
    <div className="rounded-2xl border bg-white p-4">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="text-2xl font-semibold mt-1">{valor}</p>
    </div>
  );
}

// ── QR codes ─────────────────────────────────────────────────────────────────
function AbaQr({ codigo }) {
  const [endereco, setEndereco] = useState(window.location.origin);
  const [mesas, setMesas] = useState(20);
  const [cartoes, setCartoes] = useState([]);

  useEffect(() => {
    let cancelado = false;
    const n = Math.min(Math.max(0, Number(mesas) || 0), 200);
    const lista = [null, ...Array.from({ length: n }, (_, i) => String(i + 1))];
    Promise.all(
      lista.map(async (mesa) => {
        const url = new URL(endereco || window.location.origin);
        if (codigo) url.searchParams.set('c', codigo);
        if (mesa) url.searchParams.set('mesa', mesa);
        const svg = await QRCode.toString(url.toString(), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
        return { mesa, url: url.toString(), svg };
      })
    )
      .then((r) => !cancelado && setCartoes(r))
      .catch(() => !cancelado && setCartoes([]));
    return () => {
      cancelado = true;
    };
  }, [endereco, mesas, codigo]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <section className="no-print rounded-2xl border bg-white p-5">
        <div className="grid sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
          <label className="block">
            <span className="text-xs text-muted-foreground">Endereço do site</span>
            <input
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              className="mt-1 w-full h-10 rounded-lg border border-input px-3 text-sm outline-none focus:border-ring"
            />
          </label>
          <label className="block">
            <span className="text-xs text-muted-foreground">Número de mesas</span>
            <input
              type="number"
              min={0}
              max={200}
              value={mesas}
              onChange={(e) => setMesas(e.target.value)}
              className="mt-1 w-full sm:w-32 h-10 rounded-lg border border-input px-3 text-sm outline-none focus:border-ring"
            />
          </label>
          <Button onClick={() => window.print()} className="h-10">
            <Printer /> Imprimir
          </Button>
        </div>
        <p className="text-sm text-muted-foreground mt-3">
          Cada mesa tem seu QR code: assim você sabe de que mesa veio cada foto. O primeiro cartão é um QR geral, sem
          mesa (para o convite, o telão ou a entrada).
          {codigo
            ? ' Os QR codes já incluem o código de acesso: só quem escaneia consegue enviar fotos.'
            : ''}
        </p>
      </section>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-2 print:gap-6 print:mt-0">
        {cartoes.map((c) => (
          <div key={c.mesa ?? 'geral'} className="rounded-2xl border bg-white p-6 text-center break-inside-avoid print:rounded-none">
            <p className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground">Nosso Álbum de Casamento</p>
            <p className="font-heading text-3xl font-semibold mt-1">
              {CASAL.noivo} &amp; {CASAL.noiva}
            </p>
            <div className="mx-auto mt-4 w-44 [&_svg]:w-full [&_svg]:h-auto" dangerouslySetInnerHTML={{ __html: c.svg }} />
            <p className="mt-3 text-sm">Aponte a câmera e envie suas fotos da festa</p>
            <p className="mt-2 font-heading text-2xl">{c.mesa ? `Mesa ${c.mesa}` : 'Geral'}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
