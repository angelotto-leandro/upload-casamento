// Baixar / salvar fotos (as imagens ficam no R2, outro domínio, então é preciso buscar antes).

export async function baixarArquivo(url) {
  const r = await fetch(url, { mode: 'cors', cache: 'no-store' });
  if (!r.ok) throw new Error('Não foi possível baixar a foto.');
  return r.blob();
}

// O iPhone só abre o menu de compartilhar logo após o toque. Por isso a galeria
// já busca a foto aberta em segundo plano (preCarregar) e o botão usa o que já chegou.
const cache = new Map();
export function preCarregar(url) {
  if (!cache.has(url)) {
    const p = baixarArquivo(url).catch((e) => {
      cache.delete(url);
      throw e;
    });
    p.then((blob) => (p.blob = blob)).catch(() => {});
    cache.set(url, p);
    if (cache.size > 6) cache.delete(cache.keys().next().value);
  }
  return cache.get(url);
}

/** No celular abre o menu de compartilhar ("Salvar imagem"); no computador baixa o arquivo. */
export async function salvarFoto(url, nomeArquivo) {
  const pronto = cache.get(url)?.blob;
  const blob = pronto ?? (await preCarregar(url));
  const file = new File([blob], nomeArquivo, { type: blob.type || 'image/jpeg' });
  const ehCelular = window.matchMedia('(pointer: coarse)').matches;

  if (ehCelular && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // a pessoa fechou o menu
      // NotAllowedError (demorou demais após o toque): cai no download normal
    }
  }
  salvarBlob(blob, nomeArquivo);
}

export function salvarBlob(blob, nomeArquivo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
