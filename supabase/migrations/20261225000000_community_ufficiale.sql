-- Immagine dei server, canali community (scrivono in pochi) e server ufficiale a cui tutti sono iscritti.

-- Come per gli avatar: solo un file della cartella del proprietario.
alter table public.servers
  add column icon_url text
    check (icon_url like 'https://%.supabase.co/storage/v1/object/public/attachments/avatars/' || owner_id::text || '/%'),
  add column is_official boolean not null default false;
create unique index on public.servers (is_official) where is_official;
grant update (icon_url) on public.servers to authenticated;
create policy "il proprietario cambia l'immagine" on public.servers for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Canali community.
alter table public.channels
  add column is_community boolean not null default false,
  add column writer_ids uuid[] not null default '{}';

create function public.set_channel_writers(cid uuid, community boolean, users uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.channels c where c.id = cid and c.kind in ('text', 'forum') and public.is_owner(c.server_id)) then
    raise exception 'Solo il proprietario può decidere chi scrive';
  end if;
  update public.channels set is_community = community, writer_ids = users where id = cid;
end $$;
revoke execute on function public.set_channel_writers(uuid, boolean, uuid[]) from public, anon;
grant execute on function public.set_channel_writers(uuid, boolean, uuid[]) to authenticated;

-- Un thread segue il suo canale.
create function public.can_write(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.channels c join public.channels p on p.id = coalesce(c.parent_id, c.id)
                 where c.id = cid and (not p.is_community or public.is_owner(p.server_id) or auth.uid() = any (p.writer_ids)))
$$;

-- Trigger e non policy: vale anche dentro create_thread. Senza utente (webhook, funzioni del server) passa.
create function public.require_writer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.can_write(
       case when tg_table_name = 'messages' then (to_jsonb(new) ->> 'channel_id')::uuid else (to_jsonb(new) ->> 'parent_id')::uuid end) then
    raise exception 'In questo canale puoi solo leggere e reagire';
  end if;
  return new;
end $$;
create trigger messages_writer before insert on public.messages for each row execute function public.require_writer();
create trigger threads_writer before insert on public.channels for each row when (new.kind = 'thread') execute function public.require_writer();

-- Nel server ufficiale ci sono sconosciuti: ognuno vede solo sé stesso e il proprietario (e chi scrive in un canale).
create function public.is_official(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.servers where id = sid and is_official)
$$;
create function public.owned_by(sid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.servers where id = sid and owner_id = uid)
$$;

drop policy "vedo i membri" on public.server_members;
create policy "vedo i membri" on public.server_members for select to authenticated
  using (public.is_member(server_id)
         and (not public.is_official(server_id) or user_id = auth.uid() or public.is_owner(server_id) or public.owned_by(server_id, user_id)));

-- Stare nel server ufficiale non basta a vedersi, scriversi o chiamarsi (solo con il proprietario).
create or replace function public.shares_server(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.server_members m join public.servers s on s.id = m.server_id
                 where m.user_id = uid and public.is_member(m.server_id)
                   and (not s.is_official or s.owner_id in (uid, auth.uid())))
$$;

create or replace function public.can_use_topic(topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  a text := split_part(topic, ':', 2);
  b text := split_part(topic, ':', 3);
  me text := auth.uid()::text;
begin
  if topic like 'server:%' then
    return exists (select 1 from public.server_members m where m.server_id::text = a and m.user_id = auth.uid()
                   and (not public.is_official(m.server_id) or public.is_owner(m.server_id)));
  end if;
  if topic like 'dm:%' and me in (a, b) then
    return public.shares_server((case when me = a then b else a end)::uuid);
  end if;
  return false;
end $$;

-- Il proprietario del server ufficiale può togliere i messaggi altrui (il feedback è aperto a tutti).
create policy "modero il server ufficiale" on public.messages for delete to authenticated
  using (exists (select 1 from public.channels c where c.id = channel_id and public.is_official(c.server_id) and public.is_owner(c.server_id)));

-- Ogni nuovo account entra nel server ufficiale.
create function public.join_official() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.server_members (server_id, user_id) select id, new.id from public.servers where is_official on conflict do nothing;
  return new;
end $$;
create trigger profiles_join_official after insert on public.profiles for each row execute function public.join_official();

-- Il server ufficiale non conta nel tetto di 3.
create or replace function public.create_server(server_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  if (select count(*) from public.servers where owner_id = auth.uid() and not is_official) >= 3 then
    raise exception 'Hai già 3 server: eliminane uno per crearne un altro';
  end if;
  insert into public.servers (name, owner_id) values (trim(server_name), auth.uid()) returning id into sid;
  insert into public.server_members (server_id, user_id) values (sid, auth.uid());
  insert into public.channels (server_id, name, kind) values (sid, 'generale', 'text'), (sid, 'Lounge', 'voice');
  return sid;
end $$;
