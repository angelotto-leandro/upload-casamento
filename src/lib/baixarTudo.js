// "Baixar todas" da página de administração.
import { downloadZip } from 'client-zip';
import { salvarBlob } from './download';

async function abrir(url) {
  const r = await fetch(url, { mode: 'cors', cache: 'no-store' });
  if (!r.ok) throw new Error(`Erro ${r.status}`);
  return r;
}

const PARTE_MAX = 500 * 1024 * 1024; // ZIPs de até ~500 MB (o navegador monta o ZIP na memória)

const semAcento = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
    .slice(0, 30);

/** Lista de arquivos com nomes organizados: 001-maria-mesa5.jpg */
export function montarLista(fotos) {
  return fotos.map((f, i) => {
    const url = f.original || f.media;
    const ext = /\.([a-z0-9]+)$/i.exec(url)?.[1] || 'jpg';
    const partes = [String(i + 1).padStart(3, '0'), f.nome && semAcento(f.nome), f.mesa && `mesa${semAcento(f.mesa)}`];
    return {
      url,
      nome: `${partes.filter(Boolean).join('-')}.${ext}`,
      tamanho: f.original ? f.originalTamanho || 4e6 : 6e5,
    };
  });
}

export const podeSalvarEmPasta = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

/**
 * Chrome/Edge no computador: salva direto numa pasta escolhida (sem limite de tamanho).
 * Se for interrompido, rodar de novo pula os arquivos que já estão na pasta.
 */
export async function salvarEmPasta(arquivos, onProgresso) {
  const pasta = await window.showDirectoryPicker({ mode: 'readwrite', startIn: 'downloads' });
  let feitos = 0;
  const falhas = [];
  const fila = [...arquivos];

  async function trabalhador() {
    while (fila.length) {
      const a = fila.shift();
      try {
        const existe = await pasta.getFileHandle(a.nome).then((h) => h.getFile()).then((f) => f.size > 0).catch(() => false);
        if (!existe) {
          // Grava direto no disco enquanto baixa (vídeos grandes não passam pela memória)
          const r = await abrir(a.url);
          const h = await pasta.getFileHandle(a.nome, { create: true });
          await r.body.pipeTo(await h.createWritable());
        }
      } catch {
        falhas.push(a.nome);
      }
      onProgresso(++feitos, arquivos.length);
    }
  }

  await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
  return falhas;
}

/** Outros navegadores: baixa em um ou mais arquivos ZIP. */
export async function baixarZips(arquivos, prefixo, onProgresso) {
  const partes = [];
  let atual = [];
  let tamanho = 0;
  for (const a of arquivos) {
    if (atual.length && tamanho + a.tamanho > PARTE_MAX) {
      partes.push(atual);
      atual = [];
      tamanho = 0;
    }
    atual.push(a);
    tamanho += a.tamanho;
  }
  if (atual.length) partes.push(atual);

  let feitos = 0;
  const falhas = [];
  for (let p = 0; p < partes.length; p++) {
    async function* itens() {
      for (const a of partes[p]) {
        try {
          yield { name: a.nome, input: await abrir(a.url) };
        } catch {
          falhas.push(a.nome);
        }
        onProgresso(++feitos, arquivos.length);
      }
    }
    const blob = await downloadZip(itens()).blob();
    salvarBlob(blob, partes.length > 1 ? `${prefixo}-parte-${p + 1}-de-${partes.length}.zip` : `${prefixo}.zip`);
  }
  return falhas;
}
