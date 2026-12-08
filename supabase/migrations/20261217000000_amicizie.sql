-- Amicizie. Una riga per coppia: a ha chiesto, b decide. 'ignored' resta invisibile ad a.
create table public.friendships (
  a          uuid not null references public.profiles on delete cascade,
  b          uuid not null references public.profiles on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted', 'ignored')),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a <> b)
);
create unique index friendships_pair on public.friendships (least(a, b), greatest(a, b));
create index on public.friendships (b);

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
-- Solo lettura: si scrive attraverso le funzioni qui sotto.
grant select on public.friendships to authenticated;
create policy "vedo le mie amicizie" on public.friendships for select to authenticated
  using (b = auth.uid() or (a = auth.uid() and status <> 'ignored'));

create function public.are_friends(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships
    where status = 'accepted' and ((a = auth.uid() and b = uid) or (b = auth.uid() and a = uid)))
$$;

-- Chi mi ha ignorato mi risulta ancora "in attesa".
create function public.my_friends() returns table (peer uuid, state text)
language sql stable security definer set search_path = '' as $$
  select case when a = auth.uid() then b else a end,
         case when status = 'accepted' then 'friend'
              when a = auth.uid() then 'outgoing'
              when status = 'ignored' then 'ignored'
              else 'incoming' end
  from public.friendships where auth.uid() in (a, b)
$$;

create function public.friend_add(target text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  select id into uid from public.profiles where lower(username) = lower(trim(target));
  if uid is null then raise exception 'Nessun utente con questo nome'; end if;
  if uid = auth.uid() then raise exception 'Quello sei tu'; end if;
  -- Se me l'aveva già chiesta (anche se l'avevo ignorata), diventiamo amici.
  update public.friendships set status = 'accepted' where a = uid and b = auth.uid();
  if found then return; end if;
  -- Un tetto alle richieste in sospeso limita lo spam.
  if (select count(*) from public.friendships where a = auth.uid() and status <> 'accepted') >= 50 then
    raise exception 'Troppe richieste in attesa';
  end if;
  insert into public.friendships (a, b) values (auth.uid(), uid) on conflict do nothing;
end $$;

/** Rispondo a una richiesta ricevuta. */
create function public.friend_respond(peer uuid, accept boolean) returns void
language sql security definer set search_path = '' as $$
  update public.friendships set status = case when accept then 'accepted' else 'ignored' end
  where a = peer and b = auth.uid()
$$;

-- Toglie l'amicizia o ritira la richiesta. Chi è stato ignorato non può azzerare e riprovare.
create function public.friend_remove(peer uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships
  where (a = auth.uid() and b = peer and status <> 'ignored') or (a = peer and b = auth.uid())
$$;

revoke execute on function public.are_friends(uuid), public.my_friends(), public.friend_add(text),
  public.friend_respond(uuid, boolean), public.friend_remove(uuid) from public, anon;
grant execute on function public.are_friends(uuid), public.my_friends(), public.friend_add(text),
  public.friend_respond(uuid, boolean), public.friend_remove(uuid) to authenticated;

-- Un messaggio a chi non è amico è una richiesta; rispondere a una richiesta la accetta.
create function public.dm_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.friendships set status = 'accepted'
    where a = new.recipient_id and b = new.author_id and status <> 'accepted';
  insert into public.friendships (a, b) values (new.author_id, new.recipient_id) on conflict do nothing;
  return new;
end $$;

-- Le conversazioni che esistono già restano com'erano.
insert into public.friendships (a, b, status)
  select distinct on (least(author_id, recipient_id), greatest(author_id, recipient_id)) author_id, recipient_id, 'accepted'
  from public.direct_messages
  on conflict do nothing;

create trigger direct_messages_friendship after insert on public.direct_messages
  for each row execute function public.dm_friendship();

-- Agli amici si scrive anche senza server in comune.
drop policy "scrivo DM" on public.direct_messages;
create policy "scrivo DM" on public.direct_messages for insert to authenticated
  with check (author_id = auth.uid() and (public.shares_server(recipient_id) or public.are_friends(recipient_id)));

create policy "profili di amici e richieste" on public.profiles for select to authenticated
  using (exists (select 1 from public.my_friends() f where f.peer = profiles.id));

alter publication supabase_realtime add table public.friendships;
