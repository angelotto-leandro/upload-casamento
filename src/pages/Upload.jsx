import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Upload as UploadIcon, X, Check, Loader2, ImagePlus, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/use-toast';
import { enviarArquivo, VIDEO_MAX } from '@/lib/api';
import { ehVideo } from '@/lib/image';
import * as sessao from '@/lib/session';

const ENVIOS_SIMULTANEOS = 2;
let proximoId = 1;

const aceito = (f) => f.type.startsWith('image/') || ehVideo(f) || /\.(heic|heif)$/i.test(f.name);

export default function Upload() {
  const [files, setFiles] = useState([]); // { id, file, preview, video, status, progresso }
  const [name, setName] = useState(sessao.nomeSalvo);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [success, setSuccess] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const fileInputRef = useRef(null);

  const atualizar = (id, dados) => setFiles((lista) => lista.map((f) => (f.id === id ? { ...f, ...dados } : f)));

  const adicionar = (selecionados) => {
    const validos = [];
    for (const file of selecionados) {
      if (!aceito(file)) continue;
      if (ehVideo(file) && file.size > VIDEO_MAX) {
        toast({
          title: 'Vídeo muito grande',
          description: `"${file.name}" tem ${(file.size / 1024 ** 3).toFixed(1).replace('.', ',')} GB. O máximo é 4 GB.`,
          variant: 'destructive',
        });
        continue;
      }
      validos.push({
        id: proximoId++,
        file,
        preview: URL.createObjectURL(file),
        video: ehVideo(file),
        status: 'pendente',
        progresso: 0,
      });
    }
    if (validos.length) setFiles((prev) => [...prev, ...validos]);
  };

  const handleFileSelect = (e) => {
    adicionar(Array.from(e.target.files || []));
    e.target.value = '';
  };

  const removeFile = (id) =>
    setFiles((prev) => {
      const f = prev.find((x) => x.id === id);
      if (f) URL.revokeObjectURL(f.preview);
      return prev.filter((x) => x.id !== id);
    });

  // Libera as prévias da memória ao sair da página
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.preview)), []);

  // Durante o envio: avisa antes de fechar a página e mantém a tela acesa
  useEffect(() => {
    if (!uploading) return;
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
  }, [uploading]);

  const handleUpload = async () => {
    if (!name.trim()) {
      toast({ title: 'Por favor, insira seu nome', variant: 'destructive' });
      return;
    }
    const fila = files.filter((f) => f.status !== 'pronto');
    if (fila.length === 0) {
      toast({ title: 'Selecione pelo menos uma foto', variant: 'destructive' });
      return;
    }

    sessao.salvarNome(name);
    setUploading(true);
    setProgress({ done: 0, total: fila.length });

    const dados = { codigo: sessao.codigo(), nome: name.trim(), legenda: caption.trim(), mesa: sessao.mesa() };
    const falhas = [];
    let semCodigo = null;
    const pendentes = [...fila];

    async function trabalhador() {
      while (pendentes.length) {
        const item = pendentes.shift();
        atualizar(item.id, { status: 'enviando', progresso: 0 });
        try {
          await enviarArquivo(item.file, dados, (p) => atualizar(item.id, { progresso: p }));
          atualizar(item.id, { status: 'pronto', progresso: 1 });
          setProgress((prev) => ({ ...prev, done: prev.done + 1 }));
        } catch (e) {
          if (e.status === 403) semCodigo = e.message;
          falhas.push(e.message);
          atualizar(item.id, { status: 'erro', progresso: 0 });
        }
      }
    }
    await Promise.all(Array.from({ length: ENVIOS_SIMULTANEOS }, trabalhador));

    setUploading(false);

    if (falhas.length === 0) {
      setSuccess(true);
      setFiles((prev) => {
        prev.forEach((f) => URL.revokeObjectURL(f.preview));
        return [];
      });
      setCaption('');
      return;
    }

    // Tira da lista o que já foi enviado; o que falhou fica para tentar de novo
    setFiles((prev) =>
      prev.filter((f) => {
        if (f.status === 'pronto') URL.revokeObjectURL(f.preview);
        return f.status !== 'pronto';
      })
    );
    toast({
      title: semCodigo
        ? 'Não foi possível enviar'
        : `${falhas.length} ${falhas.length === 1 ? 'arquivo não foi enviado' : 'arquivos não foram enviados'}`,
      description: semCodigo || `${falhas[0]}. Toque em "Enviar" para tentar de novo.`,
      variant: 'destructive',
    });
  };

  if (success) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-6 max-w-md"
        >
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-green-50 border-2 border-green-200">
            <Check className="w-10 h-10 text-green-600" />
          </div>
          <div className="space-y-2">
            <h2 className="font-heading text-3xl font-semibold">Fotos Enviadas!</h2>
            <p className="text-muted-foreground">Obrigado por compartilhar esses momentos especiais conosco.</p>
          </div>
          <div className="flex gap-3 justify-center">
            <Button variant="outline" className="rounded-full" onClick={() => setSuccess(false)}>
              <Camera className="w-4 h-4 mr-2" />
              Enviar mais
            </Button>
            <Button className="rounded-full" asChild>
              <Link to="/galeria">Ver Galeria</Link>
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  const pendentes = files.filter((f) => f.status !== 'pronto').length;

  return (
    <div className="min-h-[80vh] max-w-2xl mx-auto px-4 py-12">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="font-heading text-4xl sm:text-5xl font-semibold">Envie suas Fotos e Vídeos</h1>
          <p className="text-muted-foreground">Compartilhe os melhores momentos do nosso dia especial</p>
        </div>

        {/* Form */}
        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium">Seu Nome *</label>
            <Input
              placeholder="Como você gostaria de ser identificado"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              autoComplete="name"
              disabled={uploading}
              className="rounded-xl h-12"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Legenda (opcional)</label>
            <Textarea
              placeholder="Adicione uma mensagem especial..."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={300}
              disabled={uploading}
              className="rounded-xl resize-none"
              rows={2}
            />
          </div>

          {/* File Drop Area */}
          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastando(false);
              if (!uploading) adicionar(Array.from(e.dataTransfer.files || []));
            }}
            className={`relative border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all duration-300 ${
              arrastando ? 'border-primary/50 bg-primary/5' : 'border-primary/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleFileSelect}
              className="hidden"
            />
            <div className="space-y-3">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10">
                <ImagePlus className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="font-medium">Toque para selecionar fotos</p>
                <p className="text-sm text-muted-foreground">ou arraste e solte aqui</p>
              </div>
            </div>
          </div>

          {/* Previews */}
          <AnimatePresence>
            {files.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="grid grid-cols-3 sm:grid-cols-4 gap-3"
              >
                {files.map((f) => (
                  <motion.div
                    key={f.id}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="relative aspect-square rounded-xl overflow-hidden group bg-muted"
                  >
                    {f.video ? (
                      <video src={`${f.preview}#t=0.1`} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                    ) : (
                      <img src={f.preview} alt="" className="w-full h-full object-cover" />
                    )}

                    {/* Andamento do envio */}
                    {f.status !== 'pendente' && (
                      <div
                        className={`absolute inset-0 flex items-center justify-center ${
                          f.status === 'pronto' ? 'bg-black/20' : 'bg-black/45'
                        }`}
                      >
                        {f.status === 'enviando' && <Anel valor={f.progresso} />}
                        {f.status === 'pronto' && (
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white">
                            <Check className="w-5 h-5 text-green-600" />
                          </span>
                        )}
                        {f.status === 'erro' && <AlertCircle className="w-7 h-7 text-white" />}
                      </div>
                    )}

                    {!uploading && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(f.id);
                        }}
                        aria-label="Remover"
                        className="absolute top-1.5 right-1.5 w-6 h-6 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3 text-white" />
                      </button>
                    )}
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Upload Button */}
          <Button
            onClick={handleUpload}
            disabled={uploading || pendentes === 0 || !name.trim()}
            className="w-full h-12 rounded-xl text-base gap-2 shadow-lg shadow-primary/20"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {progress.total > 1 ? `Enviando ${progress.done}/${progress.total}...` : 'Enviando...'}
              </>
            ) : (
              <>
                <UploadIcon className="w-4 h-4" />
                Enviar
              </>
            )}
          </Button>
          {uploading && (
            <p className="text-center text-xs text-muted-foreground -mt-3">Mantenha esta página aberta até terminar.</p>
          )}
        </div>
      </motion.div>
    </div>
  );
}

function Anel({ valor }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return valor < 0.03 ? (
    <Loader2 className="w-6 h-6 text-white animate-spin" />
  ) : (
    <svg viewBox="0 0 40 40" className="w-10 h-10 -rotate-90">
      <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,255,255,.3)" strokeWidth="3" />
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
