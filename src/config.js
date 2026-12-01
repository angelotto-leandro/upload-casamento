// Dados do casal: mude aqui e o site inteiro se atualiza.
export const CASAL = {
  noivo: 'Leandro',
  noiva: 'Jessica',
  data: '14.08.2027',
};

// Foto de fundo: coloque o arquivo em public/casal.jpg.
// Enquanto ele não existir, o site usa a foto que estava no Base44.
export const FOTO_CASAL = '/casal.jpg';
export const FOTO_CASAL_RESERVA =
  'https://media.base44.com/images/public/69dc1829475e625111115e0b/68149db06_WhatsApp_Image_2026-04-13_at_125419.jpeg';

export const nomeDoArquivo = (n, ext = 'jpg') =>
  `casamento-${CASAL.noivo}-${CASAL.noiva}-${String(n).padStart(3, '0')}.${ext}`.toLowerCase();
