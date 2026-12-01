// Guarda o código e a mesa que vêm no link do QR code (ex.: /?c=abc123&mesa=5).
const K_CODIGO = 'album.codigo';
const K_MESA = 'album.mesa';
const K_NOME = 'album.nome';

const get = (k) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};
const set = (k, v) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
  } catch {
    /* modo privado: segue sem guardar */
  }
};

let memoria = { codigo: '', mesa: '' };

/** Lê ?c= e ?mesa= da URL, guarda e limpa a barra de endereço. Chamar uma vez ao abrir o site. */
export function capturarLinkDoQr() {
  const url = new URL(window.location.href);
  const c = url.searchParams.get('c');
  const mesa = url.searchParams.get('mesa');
  if (c !== null) {
    memoria.codigo = c;
    set(K_CODIGO, c);
  }
  if (mesa !== null) {
    memoria.mesa = mesa;
    set(K_MESA, mesa);
  }
  if (c !== null || mesa !== null) {
    url.searchParams.delete('c');
    url.searchParams.delete('mesa');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
}

export const codigo = () => memoria.codigo || get(K_CODIGO);
export const mesa = () => memoria.mesa || get(K_MESA);
export const nomeSalvo = () => get(K_NOME);
export const salvarNome = (nome) => set(K_NOME, nome.trim());
