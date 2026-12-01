// Gera, no próprio celular, as versões menores da foto antes de enviar.
const MEDIA_LADO = 2048; // versão exibida na galeria ao abrir a foto
const MEDIA_QUALIDADE = 0.85;
const MINI_LADO = 480; // miniatura da grade
const MINI_QUALIDADE = 0.75;

async function decodificar(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { fonte: bmp, w: bmp.width, h: bmp.height, liberar: () => bmp.close?.() };
  } catch {
    // Alguns navegadores não aceitam a opção acima: tenta com <img>
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      URL.revokeObjectURL(url);
      throw new Error('Formato de imagem não suportado neste celular.');
    }
    return { fonte: img, w: img.naturalWidth, h: img.naturalHeight, liberar: () => URL.revokeObjectURL(url) };
  }
}

function desenhar(fonte, w, h, ladoMax) {
  const escala = Math.min(1, ladoMax / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * escala));
  canvas.height = Math.max(1, Math.round(h * escala));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // fundo branco para PNGs com transparência
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const paraJpeg = (canvas, qualidade) =>
  new Promise((ok, falha) =>
    canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Não foi possível processar a foto.'))), 'image/jpeg', qualidade)
  );

/** → { media: Blob, miniatura: Blob, largura, altura } */
export async function prepararFoto(file) {
  const { fonte, w, h, liberar } = await decodificar(file);
  try {
    const cMedia = desenhar(fonte, w, h, MEDIA_LADO);
    const cMini = desenhar(cMedia, cMedia.width, cMedia.height, MINI_LADO);
    const [media, miniatura] = await Promise.all([paraJpeg(cMedia, MEDIA_QUALIDADE), paraJpeg(cMini, MINI_QUALIDADE)]);
    const resultado = { media, miniatura, largura: cMedia.width, altura: cMedia.height };
    cMedia.width = cMedia.height = cMini.width = cMini.height = 0; // libera memória (importante no iPhone)
    return resultado;
  } finally {
    liberar();
  }
}

export function extensao(file) {
  const doNome = /\.([a-z0-9]{2,5})$/i.exec(file.name || '')?.[1];
  if (doNome) return doNome.toLowerCase();
  const doTipo = /^image\/([a-z0-9+.-]+)$/i.exec(file.type || '')?.[1];
  return ({ jpeg: 'jpg', 'svg+xml': 'svg' }[doTipo] ?? doTipo ?? 'jpg').toLowerCase();
}
