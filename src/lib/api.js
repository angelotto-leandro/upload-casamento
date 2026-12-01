import { prepararFoto, capaDoVideo, ehVideo, extensao } from './image';

async function json(url, opcoes = {}) {
  const r = await fetch(url, {
    ...opcoes,
    headers: { 'Content-Type': 'application/json', ...(opcoes.headers || {}) },
  });
  let corpo = {};
  try {
    corpo = await r.json();
  } catch {
    /* resposta sem JSON */
  }
  if (!r.ok) {
    const e = new Error(corpo.erro || `Erro ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return corpo;
}

const post = (url, body, headers) => json(url, { method: 'POST', body: JSON.stringify(body), headers });

// ── Envio direto ao R2, com progresso e novas tentativas ─────────────────────
function put(url, blob, tipo, onProgresso) {
  return new Promise((ok, falha) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', tipo);
    xhr.timeout = 3 * 60 * 1000 + blob.size / 50; // +20 s por MB (vídeos grandes em internet lenta)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgresso(e.loaded);
    xhr.onload = () => (xhr.status < 300 ? ok() : falha(new Error(`Falha no envio (${xhr.status})`)));
    xhr.onerror = () => falha(new Error('Sem conexão'));
    xhr.ontimeout = () => falha(new Error('A conexão demorou demais'));
    xhr.send(blob);
  });
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function tentar(fn, vezes = 4) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= vezes || [400, 403, 413].includes(e.status)) throw e;
      await esperar(1000 * 2 ** i); // 2s, 4s, 8s
    }
  }
}

export const VIDEO_MAX = 200 * 1024 * 1024; // igual ao limite da API

/**
 * Envia uma foto ou vídeo: prepara as versões, envia ao R2 e registra no banco.
 * onProgresso recebe um número de 0 a 1.
 */
export async function enviarArquivo(file, { codigo, nome, legenda, mesa }, onProgresso = () => {}) {
  onProgresso(0.01);
  const video = ehVideo(file);
  if (video && file.size > VIDEO_MAX) {
    const e = new Error('Vídeo grande demais (máximo de 200 MB, cerca de 1 minuto).');
    e.status = 413;
    throw e;
  }

  // Foto: miniatura + média feitas no celular. Vídeo: só a capa (se o navegador conseguir).
  const prep = video ? await capaDoVideo(file) : await prepararFoto(file);
  const ext = extensao(file);

  const { id, urls, originalTipo } = await tentar(() =>
    post('/api/upload-url', {
      codigo,
      tipo: video ? 'video' : 'foto',
      originalTipo: file.type || (video ? 'video/mp4' : 'image/jpeg'),
      originalExt: ext,
      tamanho: file.size,
    })
  );

  const partes = [
    prep?.miniatura && { url: urls.thumb, blob: prep.miniatura, tipo: 'image/jpeg', obrigatoria: !video },
    prep?.media && { url: urls.medium, blob: prep.media, tipo: 'image/jpeg', obrigatoria: true },
    urls.original && { url: urls.original, blob: file, tipo: originalTipo, obrigatoria: video, original: true },
  ].filter(Boolean);

  const total = partes.reduce((s, p) => s + p.blob.size, 0);
  let concluido = 0;
  let temOriginal = false;

  for (const p of partes) {
    try {
      await tentar(() => put(p.url, p.blob, p.tipo, (n) => onProgresso(0.03 + (0.92 * (concluido + n)) / total)));
      if (p.original) temOriginal = true;
    } catch (e) {
      if (p.obrigatoria) throw e;
      // O original da foto é um "bônus": se falhar, ela continua no álbum na versão média.
    }
    concluido += p.blob.size;
  }

  const { foto } = await tentar(() =>
    post('/api/confirm', {
      codigo,
      id,
      tipo: video ? 'video' : 'foto',
      originalExt: ext,
      temOriginal,
      nome,
      legenda,
      mesa,
      largura: prep?.largura,
      altura: prep?.altura,
    })
  );
  onProgresso(1);
  return foto;
}

export const listarFotos = () => json('/api/photos');

export const admin = (senha, corpo) => post('/api/admin', corpo, { 'x-admin-password': senha });
