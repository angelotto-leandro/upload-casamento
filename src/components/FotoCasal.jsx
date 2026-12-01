import { FOTO_CASAL, FOTO_CASAL_RESERVA } from '@/config';
import { cn } from '@/lib/utils';

/** Foto do casal no fundo da página, com camada escura por cima. */
export default function FotoCasal({ desfocada = false, escurecer = 'bg-black/60' }) {
  return (
    <div className="fixed inset-0">
      <img
        src={FOTO_CASAL}
        onError={(e) => {
          if (e.currentTarget.src !== FOTO_CASAL_RESERVA) e.currentTarget.src = FOTO_CASAL_RESERVA;
        }}
        alt="Casal"
        className={cn('w-full h-full object-cover object-center', desfocada && 'scale-110 blur-md')}
      />
      <div className={cn('absolute inset-0', escurecer)} />
    </div>
  );
}
