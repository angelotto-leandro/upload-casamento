import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Check, ImagePlus, Loader2, RotateCw, AlertCircle, Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FotoCasal from '@/components/FotoCasal';
import { CASAL } from '@/config';
import { enviarFoto } from '@/lib/api';
import * as sessao from '@/lib/session';
import { cn } from '@/lib/utils';

const ENVIOS_SIMULTANEOS = 2;

let proximoId = 1;

export default function Upload() {
  const [nome, setNome] = useState(sessao.nomeSalvo);
  const [recado, setRecado] = useState('');
  const [itens, setItens] = useState([]); // { id, file, preview, status, progresso, erro }
  const [aviso, setAviso] = useState('');
  const inputRef = useRef(null);
  const emAndamento = useRef(new Set());
  const mesa = sessao.mesa();

  const atualizar = (id, dados) => setItens((lista) => lista.map((it) => (it.id === id ? { ...it, ...dados } : it)));

  // ── Fila de envio ──────────────────────────────────────────────────────────
  const enviar = useCallback(
    async (item) => {
      emAndamento.current.add(item.id);
      atualizar(item.id, { status: 'enviando', progresso: 0, erro: '' });
      try {
        await enviarFoto(
          item.file,
          { codigo: sessao.codigo(), nome: nome.trim(), mesa, recado: recado.trim() },
          (p) => atualizar(item.id, { progresso: p })
        );
        atualizar(item.id, { status: 'pronto', progresso: 1 });
      } catch (e) {
        if (e.status === 403) setAviso(e.message);
        atualizar(item.id, { status: 'erro', erro: e.message || 'Falha no envio' });
      } finally {
        emAndamento.current.delete(item.id);
      }
    },
    [nome, recado, mesa]
  );

  useEffect(() => {
    const livres = ENVIOS_SIMULTANEOS - emAndamento.current.size;
    if (livres <= 0) return;
    itens
      .filter((it) => it.status === 'fila' && !emAndamento.current.has(it.id))
      .slice(0, livres)
      .forEach(enviar);
  }, [itens, enviar]);

  const enviando = itens.some((it) => it.status === 'fila' || it.status === 'enviando');
  const prontas = itens.filter((it) => it.status === 'pronto').length;
  const comErro = itens.filter((it) => it.status === 'erro').length;
  const terminou = itens.length > 0 && !enviando;

  // Avisa antes de sair da página e mantém a tela acesa durante o envio
  useEffect(() => {
    if (!enviando) return;
    const antesDeSair = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', antesDeSair);
    let trava;
    navigator.wakeLock?.request('screen').then((t) => (trava = t)).catch(() => {});
    return () => {
      window.removeEventListener('beforeunload', antesDeSair);
      trava?.release().catch(() => {});
    };
  }, [enviando]);

  // Libera as prévias da memória ao sair
  const itensRef = useRef(itens);
  itensRef.current = itens;
  useEffect(() => () => itensRef.current.forEach((it) => URL.revokeObjectURL(it.preview)), []);

  function escolher(e) {
    const arquivos = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    e.target.value = '';
    if (!arquivos.length) return;
    sessao.salvarNome(nome);
    setAviso('');
    setItens((lista) => [
      ...lista,
      ...arquivos.map((file) => ({
        id: proximoId++,
        file,
        preview: URL.createObjectURL(file),
        status: 'fila',
        progresso: 0,
        erro: '',
      })),
    ]);
  }

  const tentarDeNovo = () =>
    setItens((lista) => lista.map((it) => (it.status === 'erro' ? { ...it, status: 'fila', erro: '' } : it)));

  const progressoGeral = useMemo(
    () => (itens.length ? itens.reduce((s, it) => s + (it.status === 'pronto' ? 1 : it.progresso), 0) / itens.length : 0),
    [itens]
  );

  return (
    <div className="relative min-h-[100svh] w-full">
      <FotoCasal desfocada escurecer="bg-black/70" />

      <div className="relative z-10 mx-auto flex min-h-[100svh] max-w-lg flex-col px-5 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Link
          to="/"
          className="flex items-center gap-1.5 self-start text-white/60 hover:text-white text-xs tracking-widest uppercase py-2"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Link>

        <motion.header
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="text-center mt-4 mb-8"
        >
          <p className="text-white/70 text-[11px] tracking-[0.25em] uppercase font-light">Enviar ao Álbum</p>
          <h1 className="font-heading text-white text-5xl font-semibold mt-2 leading-tight">
            {CASAL.noivo} <span className="font-light">&amp;</span> {CASAL.noiva}
          </h1>
          {mesa && (
            <span className="inline-block mt-3 rounded-full border border-white/30 px-3 py-1 text-white/80 text-[11px] tracking-widest uppercase">
              Mesa {mesa}
            </span>
          )}
        </motion.header>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="rounded-3xl border border-white/20 bg-white/10 backdrop-blur-md p-5 sm:p-6 text-white"
        >
          {!terminou && (
            <div className="space-y-4">
              <label className="block">
                <span className="text-[11px] tracking-widest uppercase text-white/70">Seu nome (opcional)</span>
                <input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  maxLength={60}
                  autoComplete="name"
                  placeholder="Como quer aparecer no álbum"
                  className="mt-1.5 w-full rounded-xl border border-white/25 bg-black/20 px-4 h-12 text-base text-white placeholder:text-white/40 outline-none focus:border-white/60"
                />
              </label>
              <label className="block">
                <span className="text-[11px] tracking-widest uppercase text-white/70">Um recado para os noivos (opcional)</span>
                <textarea
                  value={recado}
                  onChange={(e) => setRecado(e.target.value)}
                  maxLength={300}
                  rows={2}
                  placeholder="Escreva algo carinhoso…"
                  className="mt-1.5 w-full resize-none rounded-xl border border-white/25 bg-black/20 px-4 py-3 text-base text-white placeholder:text-white/40 outline-none focus:border-white/60"
                />
              </label>

              <input ref={inputRef} type="file" accept="image/*" multiple onChange={escolher} className="hidden" />
              <Button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="w-full rounded-full h-14 text-sm font-medium tracking-widest uppercase bg-white text-stone-900 hover:bg-white/90 shadow-none"
              >
                <ImagePlus className="!size-5" />
                {itens.length ? 'Adicionar mais fotos' : 'Escolher fotos'}
              </Button>
            </div>
          )}

          {terminou && (
            <div className="text-center py-4">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white/15">
                {comErro ? <AlertCircle className="w-7 h-7" /> : <Heart className="w-7 h-7 fill-white" />}
              </div>
              <h2 className="font-heading text-3xl font-semibold">{comErro ? 'Quase lá!' : 'Obrigado!'}</h2>
              <p className="text-white/75 text-sm mt-2">
                {prontas} {prontas === 1 ? 'foto enviada' : 'fotos enviadas'} ao álbum
                {comErro ? ` · ${comErro} com problema` : '.'}
              </p>
              <div className="mt-6 flex flex-col gap-3">
                {comErro > 0 && (
                  <Button
                    onClick={tentarDeNovo}
                    className="rounded-full h-12 tracking-widest uppercase bg-white text-stone-900 hover:bg-white/90"
                  >
                    <RotateCw /> Tentar de novo
                  </Button>
                )}
                <Button
                  onClick={() => inputRef.current?.click()}
                  className="rounded-full h-12 tracking-widest uppercase bg-white/20 hover:bg-white/30 border border-white/40 text-white shadow-none"
                >
                  <ImagePlus /> Enviar mais fotos
                </Button>
                <Link
                  to="/galeria"
                  className="text-white/70 hover:text-white text-xs tracking-widest uppercase underline underline-offset-4 py-2"
                >
                  Ver Galeria
                </Link>
              </div>
              <input ref={inputRef} type="file" accept="image/*" multiple onChange={escolher} className="hidden" />
            </div>
          )}

          {aviso && (
            <p className="mt-4 rounded-xl bg-red-500/20 border border-red-300/30 px-4 py-3 text-sm text-red-50">{aviso}</p>
          )}
        </motion.div>

        {itens.length > 0 && (
          <section className="mt-6 text-white">
            <div className="flex items-baseline justify-between text-xs tracking-widest uppercase text-white/70 mb-2">
              <span>{enviando ? 'Enviando…' : 'Envio concluído'}</span>
              <span>
                {prontas} de {itens.length}
              </span>
            </div>
            <div className="h-1 rounded-full bg-white/15 overflow-hidden mb-4">
              <div
                className="h-full bg-white transition-[width] duration-300"
                style={{ width: `${Math.round(progressoGeral * 100)}%` }}
              />
            </div>
            {enviando && (
              <p className="text-white/60 text-xs mb-4">Mantenha esta página aberta até terminar.</p>
            )}

            <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {itens.map((it) => (
                <li key={it.id} className="relative aspect-square overflow-hidden rounded-xl bg-white/10">
                  <img src={it.preview} alt="" className="h-full w-full object-cover" />
                  <div
                    className={cn(
                      'absolute inset-0 flex items-center justify-center transition-colors',
                      it.status === 'pronto' ? 'bg-black/20' : 'bg-black/45'
                    )}
                    title={it.erro || undefined}
                  >
                    {it.status === 'fila' && <span className="text-[10px] tracking-widest uppercase">Na fila</span>}
                    {it.status === 'enviando' && <Anel valor={it.progresso} />}
                    {it.status === 'pronto' && (
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-stone-900">
                        <Check className="w-5 h-5" />
                      </span>
                    )}
                    {it.status === 'erro' && <AlertCircle className="w-7 h-7 text-red-200" />}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Anel({ valor }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return valor < 0.05 ? (
    <Loader2 className="w-7 h-7 animate-spin" />
  ) : (
    <svg viewBox="0 0 40 40" className="w-10 h-10 -rotate-90">
      <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="3" />
      <circle
        cx="20"
        cy="20"
        r={r}
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - valor)}
        className="transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  );
}
