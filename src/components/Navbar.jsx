// PROVISÓRIO: será substituído pelo Navbar.jsx do Base44.
import { Link, useLocation } from 'react-router-dom';
import { Heart, Camera, Image } from 'lucide-react';
import { CASAL } from '@/config';
import { cn } from '@/lib/utils';

const links = [
  { to: '/upload', label: 'Enviar', icon: Camera },
  { to: '/galeria', label: 'Galeria', icon: Image },
];

export default function Navbar() {
  const { pathname } = useLocation();

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-16 bg-background/80 backdrop-blur-md border-b border-border/50">
      <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <Heart className="w-4 h-4 text-primary fill-primary" />
          <span className="font-heading text-xl font-semibold">
            {CASAL.noivo[0]} &amp; {CASAL.noiva[0]}
          </span>
        </Link>
        <nav className="flex items-center gap-1">
          {links.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                'flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors',
                pathname === to ? 'bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
