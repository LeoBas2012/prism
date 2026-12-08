-- Lavagna e giochi attaccati a un messaggio. Lo stato è la sequenza degli eventi.
create table public.activities (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid unique references public.messages on delete cascade,
  dm_id       uuid unique references public.direct_messages on delete cascade,
  kind        text not null check (kind in ('board', 'tris', 'chess')),
  creator_id  uuid not null default auth.uid() references public.profiles on delete cascade,
  everyone    boolean not null default false,
  editors     uuid[] not null default '{}' check (cardinality(editors) <= 100),
  check (num_nonnulls(message_id, dm_id) = 1)
);

create table public.activity_events (
  id          bigint generated always as identity primary key,
  activity_id uuid not null references public.activities on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles on delete cascade,
  data        jsonb not null check (octet_length(data::text) <= 8000)
);
create index on public.activity_events (activity_id, id);

-- Si può agire se si vede il messaggio; sulla lavagna solo chi ha il permesso, e solo il creatore cancella tutto.
create function public.can_act(aid uuid, event jsonb) returns boolean
language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.activities a
    where a.id = aid and public.can_see_message(a.message_id, a.dm_id)
      and (a.kind <> 'board' or a.creator_id = auth.uid()
           or ((a.everyone or auth.uid() = any(a.editors)) and event->>'t' is distinct from 'clear'))
  )
$$;

create function public.can_see_activity(aid uuid) returns boolean
language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.activities a where a.id = aid and public.can_see_message(a.message_id, a.dm_id))
$$;

-- Un tetto per non consumare lo spazio gratuito.
create function public.limit_activity_events() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.activity_events where activity_id = new.activity_id) >= 4000 then
    raise exception 'Attività piena: creane una nuova.';
  end if;
  return new;
end $$;
create trigger activity_events_limit before insert on public.activity_events
  for each row execute function public.limit_activity_events();

alter table public.activities enable row level security;
alter table public.activity_events enable row level security;
revoke all on public.activities, public.activity_events from anon, authenticated;
grant select on public.activities, public.activity_events to authenticated;
grant insert (message_id, dm_id, kind) on public.activities to authenticated;
grant update (everyone, editors) on public.activities to authenticated;
grant insert (activity_id, data) on public.activity_events to authenticated;

create policy "vedo le attività" on public.activities for select to authenticated
  using (public.can_see_message(message_id, dm_id));
-- Solo sul proprio messaggio: nessuno diventa creatore di quello di un altro.
create policy "creo attività" on public.activities for insert to authenticated
  with check (
    creator_id = auth.uid() and public.can_see_message(message_id, dm_id)
    and (exists (select 1 from public.messages m where m.id = message_id and m.author_id = auth.uid())
         or exists (select 1 from public.direct_messages d where d.id = dm_id and d.author_id = auth.uid()))
  );
create policy "gestisco la mia attività" on public.activities for update to authenticated
  using (creator_id = auth.uid() and public.can_see_message(message_id, dm_id)) with check (creator_id = auth.uid());
create policy "vedo gli eventi" on public.activity_events for select to authenticated
  using (public.can_see_activity(activity_id));
create policy "agisco" on public.activity_events for insert to authenticated
  with check (user_id = auth.uid() and public.can_act(activity_id, data));

alter publication supabase_realtime add table public.activities, public.activity_events;
