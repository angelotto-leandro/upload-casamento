import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, ImagePlus, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CASAL, nomeDoArquivo } from '@/config';
import { listarFotos } from '@/lib/api';
import { preCarregar, salvarFoto } from '@/lib/download';

const ATUALIZAR_A_CADA = 45_000; // busca fotos novas a cada 45 s

export default function Galeria() {
  const [fotos, setFotos] = useState([]);
  const [proxima, setProxima] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aberta, setAberta] = useState(-1);
  const sentinela = useRef(null);
  const buscando = useRef(false);

  const carregar = useCallback(async (antes) => {
    if (buscando.current) return;
    buscando.current = true;
    setCarregando(true);
    try {
      const r = await listarFotos(antes);
      setFotos((atual) => {
        const vistos = new Set(atual.map((f) => f.id));
        return [...atual, ...r.fotos.filter((f) => !vistos.has(f.id))];
      });
      setProxima(r.proxima);
      setErro('');
    } catch (e) {
      setErro(e.message || 'Não foi possível carregar as fotos.');
    } finally {
      buscando.current = false;
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Fotos novas enviadas enquanto a galeria está aberta aparecem no topo
  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  useEffect(() => {
    const t = setInterval(async () => {
      if (document.hidden || buscando.current) return;
      try {
        const r = await listarFotos();
        const vistos = new Set(fotosRef.current.map((f) => f.id));
        const novas = r.fotos.filter((f) => !vistos.has(f.id));
        if (!novas.length) return;
        setFotos((atual) => [...novas, ...atual]);
        setAberta((i) => (i >= 0 ? i + novas.length : i)); // mantém a foto aberta no lugar
      } catch {
        /* tenta de novo no próximo ciclo */
      }
    }, ATUALIZAR_A_CADA);
    return () => clearInterval(t);
  }, []);

  // Carrega mais ao chegar perto do fim da página
  useEffect(() => {
    const el = sentinela.current;
    if (!el || !proxima) return;
    const obs = new IntersectionObserver((e) => e[0].isIntersecting && carregar(proxima), { rootMargin: '800px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [proxima, carregar]);

  return (
    <div className="min-h-[100svh] bg-[#0e0d0c] text-white">
      <header className="sticky top-0 z-20 bg-[#0e0d0c]/85 backdrop-blur-md border-b border-white/10 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-6xl flex items-center justify-between gap-3 px-4 h-16">
          <Link to="/" className="flex items-center gap-1.5 text-white/60 hover:text-white text-xs tracking-widest uppercase">
            <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">Início</span>
          </Link>
          <div className="text-center leading-tight">
            <p className="font-heading text-2xl font-semibold">
              {CASAL.noivo} <span className="font-light">&amp;</span> {CASAL.noiva}
            </p>
            <p className="text-[10px] tracking-[0.25em] uppercase text-white/50">Galeria</p>
          </div>
          <Link
            to="/upload"
            className="flex items-center gap-1.5 text-white/60 hover:text-white text-xs tracking-widest uppercase"
          >
            <span className="hidden sm:inline">Enviar</span> <ImagePlus className="w-4 h-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-2 sm:px-4 py-4">
        {fotos.length === 0 && !carregando && !erro && (
          <div className="text-center py-24 px-6">
            <p className="font-heading text-3xl">Ainda não há fotos</p>
            <p className="text-white/60 text-sm mt-2">Seja a primeira pessoa a compartilhar um momento!</p>
            <Link to="/upload" className="inline-block mt-6">
              <Button className="rounded-full px-8 h-12 tracking-widest uppercase bg-white/15 hover:bg-white/25 border border-white/30 text-white shadow-none">
                Enviar fotos
              </Button>
            </Link>
          </div>
        )}

        <div className="columns-2 sm:columns-3 lg:columns-4 gap-2 [column-fill:_balance]">
          {fotos.map((f, i) => (
            <button
              key={f.id}
              onClick={() => setAberta(i)}
              className="mb-2 block w-full overflow-hidden rounded-lg bg-white/5 break-inside-avoid focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              style={f.largura && f.altura ? { aspectRatio: `${f.largura} / ${f.altura}` } : undefined}
            >
              <img
                src={f.miniatura}
                alt={f.nome ? `Foto enviada por ${f.nome}` : 'Foto do casamento'}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-opacity duration-500 opacity-0"
                onLoad={(e) => e.currentTarget.classList.remove('opacity-0')}
              />
            </button>
          ))}
        </div>

        <div ref={sentinela} />
        {carregando && (
          <div className="flex justify-center py-10 text-white/60">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        )}
        {erro && (
          <div className="text-center py-10">
            <p className="text-white/70 text-sm">{erro}</p>
            <Button
              onClick={() => carregar(proxima || undefined)}
              className="mt-4 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white shadow-none"
            >
              Tentar de novo
            </Button>
          </div>
        )}
      </main>

      <AnimatePresence>
        {aberta >= 0 && fotos[aberta] && (
          <Visualizador
            fotos={fotos}
            indice={aberta}
            onMudar={setAberta}
            onFechar={() => setAberta(-1)}
            onPerto={() => proxima && aberta >= fotos.length - 3 && carregar(proxima)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Visualizador({ fotos, indice, onMudar, onFechar, onPerto }) {
  const foto = fotos[indice];
  const [salvando, setSalvando] = useState(false);
  const toque = useRef(null);

  const anterior = useCallback(() => indice > 0 && onMudar(indice - 1), [indice, onMudar]);
  const seguinte = useCallback(() => indice < fotos.length - 1 && onMudar(indice + 1), [indice, fotos.length, onMudar]);

  useEffect(() => {
    onPerto();
    preCarregar(foto.media).catch(() => {}); // deixa o botão "Salvar" instantâneo no celular
    [fotos[indice + 1], fotos[indice - 1]].forEach((f) => f && (new Image().src = f.media));
  }, [indice]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') onFechar();
      if (e.key === 'ArrowLeft') anterior();
      if (e.key === 'ArrowRight') seguinte();
    };
    window.addEventListener('keydown', tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', tecla);
      document.body.style.overflow = overflow;
    };
  }, [anterior, seguinte, onFechar]);

  async function salvar() {
    setSalvando(true);
    try {
      await salvarFoto(foto.media, nomeDoArquivo(fotos.length - indice));
    } catch (e) {
      alert(e.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      onTouchStart={(e) => (toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        if (!toque.current) return;
        const dx = e.changedTouches[0].clientX - toque.current.x;
        const dy = e.changedTouches[0].clientY - toque.current.y;
        toque.current = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) dx > 0 ? anterior() : seguinte();
        else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) onFechar();
      }}
    >
      <div className="flex items-center justify-between px-3 h-14 pt-[env(safe-area-inset-top)] shrink-0">
        <span className="text-xs text-white/50 tracking-widest pl-2">
          {indice + 1} / {fotos.length}
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={salvar}
            disabled={salvando}
            className="flex items-center gap-2 rounded-full px-4 h-10 text-xs tracking-widest uppercase hover:bg-white/10 disabled:opacity-50"
          >
            {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Salvar
          </button>
          <button onClick={onFechar} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center" onClick={(e) => e.target === e.currentTarget && onFechar()}>
        <img
          key={foto.id}
          src={foto.media}
          alt=""
          className="max-h-full max-w-full object-contain select-none"
          draggable={false}
        />
        {indice > 0 && (
          <button
            onClick={anterior}
            aria-label="Anterior"
            className="hidden sm:flex absolute left-3 h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
        {indice < fotos.length - 1 && (
          <button
            onClick={seguinte}
            aria-label="Próxima"
            className="hidden sm:flex absolute right-3 h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      <div className="shrink-0 min-h-16 px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center">
        {foto.recado && <p className="font-heading text-xl italic leading-snug">“{foto.recado}”</p>}
        {(foto.nome || foto.mesa) && (
          <p className="text-[11px] tracking-widest uppercase text-white/50 mt-1">
            {foto.nome}
            {foto.nome && foto.mesa && ' · '}
            {foto.mesa && `Mesa ${foto.mesa}`}
          </p>
        )}
      </div>
    </motion.div>
  );
}
