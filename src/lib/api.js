import { prepararFoto, extensao } from './image';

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
    xhr.timeout = 3 * 60 * 1000;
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
      if (i >= vezes || e.status === 403 || e.status === 400) throw e;
      await esperar(1000 * 2 ** i); // 2s, 4s, 8s
    }
  }
}

/**
 * Envia uma foto: prepara as versões, envia ao R2 e registra no banco.
 * onProgresso recebe um número de 0 a 1.
 */
export async function enviarFoto(file, { codigo, nome, mesa, recado }, onProgresso = () => {}) {
  onProgresso(0.02);
  const { media, miniatura, largura, altura } = await prepararFoto(file);
  const ext = extensao(file);

  const { id, urls, originalTipo } = await tentar(() =>
    post('/api/upload-url', { codigo, originalTipo: file.type, originalExt: ext })
  );

  const partes = [
    { url: urls.thumb, blob: miniatura, tipo: 'image/jpeg', obrigatoria: true },
    { url: urls.medium, blob: media, tipo: 'image/jpeg', obrigatoria: true },
    urls.original && { url: urls.original, blob: file, tipo: originalTipo, obrigatoria: false },
  ].filter(Boolean);

  const total = partes.reduce((s, p) => s + p.blob.size, 0);
  let concluido = 0;
  let temOriginal = false;

  for (const p of partes) {
    try {
      await tentar(() => put(p.url, p.blob, p.tipo, (n) => onProgresso(0.05 + (0.9 * (concluido + n)) / total)));
      if (!p.obrigatoria) temOriginal = true;
    } catch (e) {
      if (p.obrigatoria) throw e;
      // O original é um "bônus": se falhar, a foto continua no álbum na versão média.
    }
    concluido += p.blob.size;
  }

  const { foto } = await tentar(() =>
    post('/api/confirm', { codigo, id, originalExt: ext, temOriginal, nome, mesa, recado, largura, altura })
  );
  onProgresso(1);
  return foto;
}

export const listarFotos = (antes) =>
  json(`/api/photos${antes ? `?antes=${encodeURIComponent(antes)}` : ''}`);

export const admin = (senha, corpo) => post('/api/admin', corpo, { 'x-admin-password': senha });
