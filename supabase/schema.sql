-- Álbum do casamento · cole tudo no SQL Editor do Supabase e clique em Run.

create table if not exists public.fotos (
  id               uuid primary key,
  created_at       timestamptz not null default now(),
  tipo             text not null default 'foto' check (tipo in ('foto', 'video')),
  nome             text,
  legenda          text,
  mesa             text,
  largura          int,
  altura           int,
  tem_miniatura    boolean not null default true,
  tem_original     boolean not null default false,
  original_ext     text,
  original_tamanho bigint,
  oculta           boolean not null default false
);

create index if not exists fotos_galeria_idx on public.fotos (oculta, created_at desc, id desc);

-- Segurança: o site nunca acessa o banco direto, só pela API da Vercel (com a chave secreta).
-- Com RLS ligado e nenhuma regra criada, a chave pública não consegue ler nem gravar nada.
alter table public.fotos enable row level security;

-- "Despertador": o site grava aqui todo dia para o Supabase grátis não pausar o projeto.
create table if not exists public.despertador (
  id         int primary key,
  acordou_em timestamptz not null default now()
);
alter table public.despertador enable row level security;
