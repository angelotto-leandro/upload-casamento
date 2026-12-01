import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FotoCasal from '@/components/FotoCasal';
import { CASAL } from '@/config';

export default function Home() {
  return (
    <div className="relative min-h-[100svh] w-full flex flex-col items-center justify-center overflow-hidden">
      {/* Background photo + dark overlay */}
      <FotoCasal />

      {/* Content */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9 }}
        className="relative z-10 flex flex-col items-center text-center px-6 gap-6"
      >
        {/* Subtitle */}
        <p className="text-white/80 text-xs sm:text-sm tracking-[0.25em] uppercase font-light">Nosso Álbum de Casamento</p>

        {/* Names */}
        <div className="font-heading text-white leading-none">
          <h1 className="text-7xl sm:text-8xl lg:text-9xl font-semibold tracking-wide">{CASAL.noivo}</h1>
          <p className="text-5xl sm:text-6xl lg:text-7xl font-light my-1">&amp;</p>
          <h1 className="text-7xl sm:text-8xl lg:text-9xl font-semibold tracking-wide">{CASAL.noiva}</h1>
        </div>

        {/* Date */}
        <p className="text-white/90 text-sm sm:text-base tracking-[0.2em] font-light">{CASAL.data}</p>

        {/* CTA Button */}
        <Link to="/upload" className="mt-2">
          <Button
            size="lg"
            className="rounded-full px-10 h-12 text-sm font-medium tracking-widest uppercase bg-white/20 hover:bg-white/30 backdrop-blur-sm border border-white/40 text-white shadow-none"
          >
            Enviar ao Álbum
          </Button>
        </Link>

        {/* Gallery link */}
        <Link
          to="/galeria"
          className="text-white/60 hover:text-white/90 text-xs tracking-widest uppercase underline underline-offset-4 transition-colors"
        >
          Ver Galeria
        </Link>
      </motion.div>

      {/* Bottom decoration */}
      <div className="absolute bottom-6 left-0 right-0 flex items-center justify-center gap-2 text-white/40 text-xs z-10">
        <Heart className="w-3 h-3 fill-white/40" />
      </div>
    </div>
  );
}
