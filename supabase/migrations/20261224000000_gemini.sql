-- Risposte di Gemini: messaggi di un bot anche nei privati, e un registro per il limite di domande.
-- bot_name non è tra le colonne che l'app può scrivere: solo la funzione sul server.
alter table public.direct_messages add column bot_name text;

create table public.ai_requests (
  message_id uuid primary key,
  user_id    uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.ai_requests (user_id, created_at);
alter table public.ai_requests enable row level security;
revoke all on public.ai_requests from anon, authenticated;
