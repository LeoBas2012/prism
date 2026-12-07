-- Prism: profili, server, membri, canali, messaggi.
-- La chiave pubblica è dentro l'app distribuita: la sicurezza è tutta nelle policy qui sotto.

create table public.profiles (
  id       uuid primary key references auth.users on delete cascade,
  username text not null unique check (char_length(username) between 2 and 32),
  color    text not null default '#8b5cf6' check (color ~ '^#[0-9a-fA-F]{6}$')
);

create table public.servers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(trim(name)) between 1 and 50),
  owner_id    uuid not null references public.profiles on delete cascade,
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  created_at  timestamptz not null default now()
);

create table public.server_members (
  server_id uuid not null references public.servers on delete cascade,
  user_id   uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);
create index on public.server_members (user_id);

create table public.channels (
  id         uuid primary key default gen_random_uuid(),
  server_id  uuid not null references public.servers on delete cascade,
  name       text not null check (char_length(trim(name)) between 1 and 50),
  kind       text not null check (kind in ('text', 'voice')),
  created_at timestamptz not null default now()
);
create index on public.channels (server_id);

create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels on delete cascade,
  author_id  uuid not null default auth.uid() references public.profiles on delete cascade,
  content    text not null check (char_length(trim(content)) > 0 and char_length(content) <= 4000),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index on public.messages (channel_id, created_at);

-- Funzioni di appartenenza: security definer per non ricorsare nelle policy di server_members.
create function public.is_member(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.server_members where server_id = sid and user_id = auth.uid())
$$;

create function public.can_access_channel(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.channels where id = cid and public.is_member(server_id))
$$;

create function public.shares_server(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.server_members where user_id = uid and public.is_member(server_id))
$$;

-- Il profilo nasce insieme all'utente; username duplicato = registrazione rifiutata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, color)
  values (new.id, trim(new.raw_user_meta_data ->> 'username'), coalesce(new.raw_user_meta_data ->> 'color', '#8b5cf6'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.create_server(server_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  insert into public.servers (name, owner_id) values (trim(server_name), auth.uid()) returning id into sid;
  insert into public.server_members (server_id, user_id) values (sid, auth.uid());
  insert into public.channels (server_id, name, kind) values (sid, 'generale', 'text'), (sid, 'Lounge', 'voice');
  return sid;
end $$;

create function public.join_server(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  select id into sid from public.servers where invite_code = lower(trim(code));
  if sid is null then raise exception 'Codice invito non valido'; end if;
  insert into public.server_members (server_id, user_id) values (sid, auth.uid()) on conflict do nothing;
  return sid;
end $$;

create function public.mark_edited() returns trigger language plpgsql set search_path = '' as $$
begin
  new.edited_at = now();
  return new;
end $$;
create trigger messages_edited before update on public.messages
  for each row execute function public.mark_edited();

alter table public.profiles       enable row level security;
alter table public.servers        enable row level security;
alter table public.server_members enable row level security;
alter table public.channels       enable row level security;
alter table public.messages       enable row level security;

-- Privilegi minimi: i client non scelgono autore, date, proprietario o codice invito.
revoke all on public.profiles, public.servers, public.server_members, public.channels, public.messages from anon, authenticated;
grant select on public.profiles, public.servers, public.server_members, public.channels, public.messages to authenticated;
grant update (username, color) on public.profiles to authenticated;
grant insert (server_id, name, kind) on public.channels to authenticated;
grant insert (id, channel_id, content) on public.messages to authenticated;
grant update (content) on public.messages to authenticated;
grant delete on public.messages to authenticated;

revoke execute on function public.create_server(text), public.join_server(text) from public, anon;
grant execute on function public.create_server(text), public.join_server(text) to authenticated;

create policy "profili visibili tra compagni" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_server(id));
create policy "modifico il mio profilo" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "vedo i miei server" on public.servers for select to authenticated
  using (public.is_member(id));
create policy "vedo i membri" on public.server_members for select to authenticated
  using (public.is_member(server_id));
create policy "vedo i canali" on public.channels for select to authenticated
  using (public.is_member(server_id));
create policy "il proprietario crea canali" on public.channels for insert to authenticated
  with check (exists (select 1 from public.servers s where s.id = server_id and s.owner_id = auth.uid()));
create policy "leggo i messaggi" on public.messages for select to authenticated
  using (public.can_access_channel(channel_id));
create policy "scrivo messaggi" on public.messages for insert to authenticated
  with check (author_id = auth.uid() and public.can_access_channel(channel_id));
create policy "modifico i miei messaggi" on public.messages for update to authenticated
  using (author_id = auth.uid() and public.can_access_channel(channel_id))
  with check (author_id = auth.uid());
create policy "elimino i miei messaggi" on public.messages for delete to authenticated
  using (author_id = auth.uid() and public.can_access_channel(channel_id));

alter publication supabase_realtime add table public.messages, public.channels, public.server_members;

-- Messaggi diretti: una riga per messaggio tra due utenti.
create table public.direct_messages (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  recipient_id uuid not null references public.profiles on delete cascade,
  content      text not null check (char_length(trim(content)) > 0 and char_length(content) <= 4000),
  created_at   timestamptz not null default now(),
  edited_at    timestamptz,
  check (author_id <> recipient_id)
);
create index on public.direct_messages (author_id, recipient_id, created_at);
create index on public.direct_messages (recipient_id, author_id, created_at);
create trigger direct_messages_edited before update on public.direct_messages
  for each row execute function public.mark_edited();

alter table public.direct_messages enable row level security;
revoke all on public.direct_messages from anon, authenticated;
grant select, delete on public.direct_messages to authenticated;
grant insert (id, recipient_id, content) on public.direct_messages to authenticated;
grant update (content) on public.direct_messages to authenticated;

create policy "leggo i miei DM" on public.direct_messages for select to authenticated
  using (auth.uid() in (author_id, recipient_id));
-- Si scrive solo a chi condivide un server con me.
create policy "scrivo DM" on public.direct_messages for insert to authenticated
  with check (author_id = auth.uid() and public.shares_server(recipient_id));
create policy "modifico i miei DM" on public.direct_messages for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "elimino i miei DM" on public.direct_messages for delete to authenticated
  using (author_id = auth.uid());

-- Chi mi ha scritto resta visibile anche se non abbiamo più server in comune.
create policy "profili dei miei DM" on public.profiles for select to authenticated
  using (exists (select 1 from public.direct_messages d
                 where (d.author_id = profiles.id and d.recipient_id = auth.uid())
                    or (d.recipient_id = profiles.id and d.author_id = auth.uid())));

alter publication supabase_realtime add table public.direct_messages;
