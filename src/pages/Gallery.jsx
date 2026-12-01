import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Image, Camera, Loader2, Search, Lock, Unlock, X, Settings } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import PhotoCard from '../components/PhotoCard';
import { Link } from 'react-router-dom';
import { admin, listarFotos } from '@/lib/api';

const ATUALIZAR_A_CADA = 30_000; // fotos novas aparecem sozinhas a cada 30 s
const K_SENHA = 'album.admin';

const lerSenha = () => {
  try {
    return sessionStorage.getItem(K_SENHA) || '';
  } catch {
    return '';
  }
};

const semAcento = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Gallery() {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');
  const [search, setSearch] = useState('');
  const [senha, setSenha] = useState(lerSenha);
  const isAdmin = !!senha;
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [verificando, setVerificando] = useState(false);

  const loadPhotos = useCallback(async () => {
    try {
      const { fotos } = await listarFotos();
      setPhotos(fotos);
      setErro('');
    } catch (e) {
      setErro(e.message || 'Não foi possível carregar as fotos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPhotos();
    const t = setInterval(() => !document.hidden && loadPhotos(), ATUALIZAR_A_CADA);
    const aoVoltar = () => !document.hidden && loadPhotos();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [loadPhotos]);

  const handleAdminLogin = async () => {
    if (!passwordInput) return;
    setVerificando(true);
    try {
      await admin(passwordInput, { acao: 'entrar' });
      try {
        sessionStorage.setItem(K_SENHA, passwordInput);
      } catch {
        /* ignora */
      }
      setSenha(passwordInput);
      setShowPasswordInput(false);
      setPasswordInput('');
      setPasswordError(false);
    } catch {
      setPasswordError(true);
    } finally {
      setVerificando(false);
    }
  };

  const sairDoAdmin = () => {
    try {
      sessionStorage.removeItem(K_SENHA);
    } catch {
      /* ignora */
    }
    setSenha('');
  };

  const handleDelete = async (photoId) => {
    if (!confirm('Excluir esta foto para sempre?')) return;
    try {
      await admin(senha, { acao: 'excluir', id: photoId });
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    } catch (e) {
      if (e.status === 401) sairDoAdmin();
      toast({ title: 'Não foi possível excluir', description: e.message, variant: 'destructive' });
    }
  };

  const termo = semAcento(search.trim());
  const filtered = termo
    ? photos.filter((p) => semAcento(p.nome).includes(termo) || semAcento(p.legenda).includes(termo))
    : photos;

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-heading text-4xl sm:text-5xl font-semibold">Galeria</h1>
            <p className="text-muted-foreground">
              {photos.length} foto{photos.length !== 1 ? 's' : ''} compartilhada
              {photos.length !== 1 ? 's' : ''}
            </p>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {photos.length > 0 && (
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nome..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 rounded-full h-10"
                />
              </div>
            )}

            {/* Admin Login */}
            {isAdmin ? (
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="rounded-full gap-2 text-primary border-primary/30" asChild>
                  <Link to="/admin" title="Baixar todas, QR codes das mesas">
                    <Settings className="w-3.5 h-3.5" />
                    Painel
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full gap-2 text-primary border-primary/30"
                  onClick={sairDoAdmin}
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Admin
                </Button>
              </div>
            ) : showPasswordInput ? (
              <div className="flex items-center gap-2">
                <Input
                  type="password"
                  placeholder="Senha"
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    setPasswordError(false);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && handleAdminLogin()}
                  className={`w-28 h-9 rounded-full text-sm ${passwordError ? 'border-destructive' : ''}`}
                  autoFocus
                />
                <Button size="sm" className="rounded-full h-9 px-3" onClick={handleAdminLogin} disabled={verificando}>
                  {verificando ? <Loader2 className="w-4 h-4 animate-spin" /> : 'OK'}
                </Button>
                <button
                  aria-label="Cancelar"
                  onClick={() => {
                    setShowPasswordInput(false);
                    setPasswordInput('');
                    setPasswordError(false);
                  }}
                >
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="rounded-full gap-2 text-muted-foreground"
                onClick={() => setShowPasswordInput(true)}
              >
                <Lock className="w-3.5 h-3.5" />
                Admin
              </Button>
            )}
          </div>
        </div>

        {erro && photos.length === 0 && (
          <div className="text-center py-10 space-y-4">
            <p className="text-muted-foreground">{erro}</p>
            <Button variant="outline" className="rounded-full" onClick={loadPhotos}>
              Tentar de novo
            </Button>
          </div>
        )}

        {/* Gallery Grid */}
        {filtered.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((photo, i) => (
              <PhotoCard key={photo.id} photo={photo} index={i} isAdmin={isAdmin} onDelete={handleDelete} />
            ))}
          </div>
        ) : photos.length > 0 ? (
          <div className="text-center py-20 space-y-3">
            <Search className="w-10 h-10 text-muted-foreground/50 mx-auto" />
            <p className="text-muted-foreground">Nenhuma foto encontrada para "{search}"</p>
          </div>
        ) : (
          !erro && (
            <div className="text-center py-20 space-y-6">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-muted">
                <Image className="w-8 h-8 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h3 className="font-heading text-2xl font-semibold">Nenhuma foto ainda</h3>
                <p className="text-muted-foreground max-w-sm mx-auto">
                  Seja o primeiro a compartilhar um momento especial do nosso casamento!
                </p>
              </div>
              <Link to="/upload">
                <Button className="rounded-full gap-2">
                  <Camera className="w-4 h-4" />
                  Enviar Fotos
                </Button>
              </Link>
            </div>
          )
        )}
      </motion.div>
    </div>
  );
}
