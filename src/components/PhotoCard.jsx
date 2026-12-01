import { useState } from 'react';
import { motion } from 'framer-motion';
import { Heart, User, Download, Trash2, Loader2, Play } from 'lucide-react';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { preCarregar, salvarFoto } from '@/lib/download';

const nomeArquivo = (photo) => {
  const quem = (photo.nome || 'convidado').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-');
  if (photo.tipo === 'video') {
    const ext = /\.([a-z0-9]+)$/i.exec(photo.video || '')?.[1] || 'mp4';
    return `video-casamento-${quem}-${photo.id.slice(0, 4)}.${ext}`;
  }
  return `foto-casamento-${quem}-${photo.id.slice(0, 4)}.jpg`;
};

export default function PhotoCard({ photo, index, isAdmin, onDelete }) {
  const [liked, setLiked] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const isVideo = photo.tipo === 'video';
  const arquivo = isVideo ? photo.video : photo.media;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.05, duration: 0.4 }}
    >
      <Dialog
        onOpenChange={(aberto) => {
          // Deixa o "Baixar" instantâneo no celular (o iPhone exige que o menu abra logo após o toque)
          if (aberto && !isVideo) preCarregar(photo.media).catch(() => {});
        }}
      >
        <DialogTrigger asChild>
          <div className="group cursor-pointer overflow-hidden rounded-xl bg-card border border-border/50 shadow-sm hover:shadow-md transition-shadow duration-300">
            <div className="relative aspect-square overflow-hidden bg-black">
              {isVideo ? (
                <>
                  <video
                    src={photo.miniatura ? photo.video : `${photo.video}#t=0.1`}
                    poster={photo.miniatura || undefined}
                    preload={photo.miniatura ? 'none' : 'metadata'}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                    onMouseOver={(e) => e.target.play().catch(() => {})}
                    onMouseOut={(e) => {
                      e.target.pause();
                      e.target.currentTime = 0;
                    }}
                  />
                  <span className="pointer-events-none absolute bottom-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm">
                    <Play className="w-3.5 h-3.5 text-white fill-white" />
                  </span>
                </>
              ) : (
                <img
                  src={photo.miniatura}
                  alt={photo.legenda || 'Foto do casamento'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                  decoding="async"
                />
              )}
            </div>
            <div className="p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
                  <User className="w-3 h-3 shrink-0" />
                  <span className="truncate">{photo.nome}</span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLiked(!liked);
                  }}
                  aria-label="Curtir"
                  className="p-1 rounded-full hover:bg-primary/10 transition-colors"
                >
                  <Heart
                    className={`w-4 h-4 transition-colors ${liked ? 'text-primary fill-primary' : 'text-muted-foreground'}`}
                  />
                </button>
              </div>
              {photo.legenda && <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{photo.legenda}</p>}
            </div>
          </div>
        </DialogTrigger>

        <DialogContent className="max-w-3xl p-2 bg-card">
          <div className="relative">
            {isVideo ? (
              <video
                src={photo.video}
                poster={photo.miniatura || undefined}
                className="w-full max-h-[80vh] rounded-lg bg-black"
                controls
                autoPlay
                playsInline
              />
            ) : (
              <img
                src={photo.media}
                alt={photo.legenda || 'Foto do casamento'}
                className="w-full max-h-[80vh] object-contain rounded-lg"
              />
            )}
            <div
              className={`absolute left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-4 rounded-b-lg ${
                isVideo ? 'bottom-12 pointer-events-none' : 'bottom-0'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-white text-sm font-medium">{photo.nome}</p>
                  {photo.legenda && <p className="text-white/80 text-xs mt-0.5">{photo.legenda}</p>}
                </div>
                <div className="flex items-center gap-2 pointer-events-auto shrink-0">
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (isVideo) {
                        // Vídeos podem ser enormes: o próprio link já baixa o arquivo (sem carregar tudo na memória)
                        const a = document.createElement('a');
                        a.href = arquivo;
                        a.download = nomeArquivo(photo);
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        return;
                      }
                      setBaixando(true);
                      try {
                        await salvarFoto(arquivo, nomeArquivo(photo));
                      } catch {
                        window.open(arquivo, '_blank'); // último recurso: abre o arquivo para salvar
                      } finally {
                        setBaixando(false);
                      }
                    }}
                    disabled={baixando}
                    aria-label="Baixar"
                    className="p-2 bg-white/20 backdrop-blur-sm rounded-full hover:bg-white/30 transition-colors"
                  >
                    {baixando ? (
                      <Loader2 className="w-4 h-4 text-white animate-spin" />
                    ) : (
                      <Download className="w-4 h-4 text-white" />
                    )}
                  </button>
                  {isAdmin && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(photo.id);
                      }}
                      aria-label="Excluir"
                      className="p-2 bg-red-500/70 backdrop-blur-sm rounded-full hover:bg-red-500/90 transition-colors"
                    >
                      <Trash2 className="w-4 h-4 text-white" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
