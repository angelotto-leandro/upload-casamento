# Álbum do Casamento · Leandro & Jessica

Site para os convidados enviarem as fotos e vídeos da festa: cada mesa tem um QR code, a pessoa aponta a câmera, escolhe os arquivos e eles vão para o álbum. Tudo em serviços gratuitos:

| Parte | Serviço | Para quê |
|---|---|---|
| Site e API | **Vercel** | Hospeda o site e gera as autorizações de envio |
| Fotos | **Cloudflare R2** | Guarda as fotos (10 GB grátis, sem custo de tráfego) |
| Dados | **Supabase** | Guarda nome, mesa, recado e o endereço de cada foto |

**Páginas:** `/` (capa) · `/upload` (enviar) · `/galeria` · `/admin` (área dos noivos: baixar tudo, ocultar ou excluir fotos e imprimir os QR codes).

Na galeria, o botão **Admin** (cadeado) pede a `ADMIN_PASSWORD`: com ele vocês podem excluir fotos ali mesmo e abrir o **Painel** (`/admin`).

Cada foto é salva em 3 versões: uma **miniatura** para a grade da galeria, uma **média** (2048 px) para ver e baixar, e o **original** do celular para vocês. As versões menores são feitas no próprio celular do convidado, então o envio é rápido e quase nada passa pela Vercel.

**Vídeos** são aceitos até **4 GB** (cerca de 10 minutos em 4K). Vídeos e arquivos acima de 20 MB vão **em pedaços** de 10 MB ou mais: se a internet cair, só o pedaço que falhou é reenviado. O celular também tira uma capa do vídeo para a galeria.

**Espaço:** o R2 dá **10 GB grátis**, o bastante para ~2.000 fotos com original. Com muitos vídeos grandes, o excedente custa **US$ 0,015 por GB por mês** (50 GB a mais ≈ US$ 0,75/mês), e não há cobrança pelo tráfego. O espaço ocupado (com barra até os 10 GB grátis) aparece no `/admin`. Para ser cobrado, a Cloudflare usa o cartão cadastrado no Passo 2.

> Vídeos do iPhone em HEVC podem não tocar em alguns celulares Android antigos ou no Firefox. O botão de baixar funciona sempre.

---

## Passo 0 · Foto de fundo

Coloque a foto do casal em `public/casal.jpg` (de preferência na vertical, com até ~2000 px de altura). Enquanto ela não existir, o site usa a foto que estava no Base44.

Os nomes e a data ficam em [`src/config.js`](src/config.js).

---

## Passo 1 · Banco no Supabase

1. Em [supabase.com](https://supabase.com), crie um projeto (plano Free, região **South America (São Paulo)**).
2. Abra **SQL Editor → New query**, cole o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Em **Project Settings → API Keys**, copie:
   - a **Project URL** → vai em `SUPABASE_URL`
   - a chave **secret** (ou **service_role**, em projetos antigos) → vai em `SUPABASE_SECRET_KEY`

> Diferente do Meu Bolso, aqui a chave usada é a **secreta**. Ela fica **só na Vercel**, nunca no código. O site nunca fala direto com o banco, só pela API.

O plano grátis pausa o projeto com pouca atividade no banco por 7 dias. Para evitar isso, há **dois despertadores** que chamam `/api/keepalive` todo dia, e ele **grava** a hora na tabela `despertador`:
- o cron da Vercel (`vercel.json`), às 7h23 de Brasília;
- o GitHub Actions (`.github/workflows/despertador.yml`), às 18h47. Se falhar, aparece um X vermelho na aba **Actions**.

O `/admin` mostra quando o despertador rodou pela última vez, e fica vermelho se ele parar.

**Se o site mostrar "Erro no servidor (banco de dados Supabase…)"**, abra o painel do Supabase: se o projeto estiver **Paused**, clique em **Restore project**. Para ver o que está falhando, abra `/api/diagnostico`.

---

## Passo 2 · Fotos no Cloudflare R2

1. Crie uma conta em [cloudflare.com](https://dash.cloudflare.com) e abra **R2 Object Storage**. A Cloudflare pede um cartão mesmo no plano grátis; dentro dos limites nada é cobrado.
2. **Create bucket** → nome `casamento-fotos` → vai em `R2_BUCKET`.
3. **Acesso público** (para a galeria mostrar as fotos): no bucket, **Settings → Public access**:
   - **Custom Domain** (recomendado), se você tiver um domínio na Cloudflare: ex. `fotos.seudominio.com.br`
   - ou **R2.dev subdomain → Allow**. É mais fácil, mas a Cloudflare avisa que ele tem limite de acessos e serve para testes.

   O endereço público (ex.: `https://pub-xxxx.r2.dev`) vai em `R2_PUBLIC_URL`.
4. **CORS** (para o site poder enviar e baixar): em **Settings → CORS Policy → Add CORS policy**, cole o conteúdo abaixo trocando pelo endereço do seu site:
   ```json
   [
     {
       "AllowedOrigins": ["https://SEU-SITE.vercel.app"],
       "AllowedMethods": ["GET", "PUT"],
       "AllowedHeaders": ["Content-Type"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   Se depois usar um domínio próprio para o site, adicione-o na lista também.
   O `"ExposeHeaders": ["ETag"]` é **obrigatório**: sem ele, vídeos e arquivos grandes não conseguem ser enviados.
5. **Chaves de acesso**: na página do R2, **Manage API tokens → Create API token**:
   - Permissions: **Object Read & Write**
   - Specify bucket: **casamento-fotos**
   - Copie o **Access Key ID** e o **Secret Access Key**. O secret só aparece uma vez.
   - O **Account ID** aparece na mesma página (ou na URL do painel).

---

## Passo 3 · Publicar na Vercel

1. Entre em [vercel.com](https://vercel.com) com **Continue with GitHub**.
2. **Add New… → Project** → importe este repositório. A Vercel detecta sozinha que é um projeto Vite.
3. Antes de clicar em Deploy, abra **Environment Variables** e cadastre todas as variáveis de [`.env.example`](.env.example):

   | Variável | De onde vem |
   |---|---|
   | `SUPABASE_URL` | Passo 1 |
   | `SUPABASE_SECRET_KEY` | Passo 1 |
   | `R2_ACCOUNT_ID` | Passo 2.5 |
   | `R2_ACCESS_KEY_ID` | Passo 2.5 |
   | `R2_SECRET_ACCESS_KEY` | Passo 2.5 |
   | `R2_BUCKET` | `casamento-fotos` |
   | `R2_PUBLIC_URL` | Passo 2.3 |
   | `ADMIN_PASSWORD` | uma senha sua para o `/admin` |
   | `UPLOAD_CODE` | (opcional) um código inventado por você, difícil de adivinhar |

4. Clique em **Deploy**. Em ~1 minuto o site fica em `https://SEU-SITE.vercel.app`.
5. Volte ao Passo 2.4 e confira se o endereço da Vercel está no CORS.

A partir daqui, **cada alteração enviada ao GitHub publica o site sozinha**.

Se mudar alguma variável na Vercel depois, vá em **Deployments → ⋯ → Redeploy** para ela valer.

---

## Passo 4 · QR codes das mesas

1. Abra `https://SEU-SITE.vercel.app/admin` e entre com a `ADMIN_PASSWORD`.
2. Aba **QR codes das mesas**: informe o número de mesas e clique em **Imprimir**.
   - Cada mesa tem seu QR code. Ele já leva o número da mesa e o `UPLOAD_CODE`.
   - O primeiro cartão é um **QR geral**, para o convite, o telão ou a entrada.

Com o `UPLOAD_CODE` configurado, só quem escaneou um QR consegue enviar fotos. Quem abre o site sem o código consegue ver a galeria, mas não enviar (aparece um aviso pedindo para escanear o QR).

---

## Antes do casamento (checklist)

- [ ] Enviar fotos de teste por um **iPhone** e por um **Android**, escaneando o QR impresso
- [ ] Abrir a galeria e salvar uma foto pelo celular
- [ ] Testar **no local da festa**, com a internet de lá (4G e Wi-Fi)
- [ ] No `/admin`, excluir as fotos de teste
- [ ] Abrir o site 1 ou 2 dias antes, para ter certeza de que o Supabase está ativo

## Depois do casamento

No `/admin`, clique em **Baixar todas** pelo **computador**:
- **Chrome ou Edge**: você escolhe uma pasta e as fotos são salvas direto nela, com nomes como `001-maria-mesa5.jpg`. Se parar no meio, rode de novo: as que já estão na pasta são puladas.
- **Outros navegadores**: as fotos vêm em ZIPs de até 500 MB.

Guarde uma cópia em outro lugar (HD externo, Google Drive). Não conte com o plano grátis como backup permanente.

---

## Rodar no computador (opcional)

```bash
npm install
npx vercel dev   # roda o site e a API juntos (pede login na Vercel e puxa as variáveis)
```

Para rodar só o visual sem a API: `npm run dev`.
