// Avisos rápidos (mesma API do shadcn/ui usada no Base44: toast({ title, description, variant })).
import { useEffect, useState } from 'react';

const LIMITE = 3;
const DURACAO = 5000;

let contador = 0;
let avisos = [];
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f(avisos));

function dispensar(id) {
  avisos = avisos.map((t) => (t.id === id ? { ...t, open: false } : t));
  avisar();
  setTimeout(() => {
    avisos = avisos.filter((t) => t.id !== id);
    avisar();
  }, 300);
}

export function toast(props) {
  const id = String(++contador);
  avisos = [
    { ...props, id, open: true, duration: props.duration ?? DURACAO, onOpenChange: (o) => !o && dispensar(id) },
    ...avisos,
  ].slice(0, LIMITE);
  avisar();
  return { id, dismiss: () => dispensar(id) };
}

export function useToast() {
  const [lista, setLista] = useState(avisos);
  useEffect(() => {
    ouvintes.add(setLista);
    return () => ouvintes.delete(setLista);
  }, []);
  return { toasts: lista, toast, dismiss: dispensar };
}
