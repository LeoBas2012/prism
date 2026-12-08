-- 0.4.1: chiamate dirette. Una riga esiste finché la chiamata è viva: chiuderla è cancellarla.
create table public.calls (
  id         uuid primary key default gen_random_uuid(),
  caller_id  uuid not null unique default auth.uid() references public.profiles on delete cascade,
  callee_id  uuid not null references public.profiles on delete cascade,
  accepted   boolean not null default false,
  created_at timestamptz not null default now(),
  check (caller_id <> callee_id)
);
alter table public.calls enable row level security;
revoke all on public.calls from anon, authenticated;
grant select, delete on public.calls to authenticated;
grant insert (callee_id) on public.calls to authenticated;
grant update (accepted) on public.calls to authenticated;

create policy "vedo le mie chiamate" on public.calls for select to authenticated
  using (auth.uid() in (caller_id, callee_id));
-- Come i messaggi diretti: si chiama solo chi condivide un server con me.
create policy "chiamo" on public.calls for insert to authenticated
  with check (caller_id = auth.uid() and public.shares_server(callee_id));
create policy "rispondo" on public.calls for update to authenticated
  using (callee_id = auth.uid()) with check (callee_id = auth.uid());
create policy "chiudo" on public.calls for delete to authenticated
  using (auth.uid() in (caller_id, callee_id));

alter publication supabase_realtime add table public.calls;
