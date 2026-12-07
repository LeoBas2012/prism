-- 0.3.0 fase A: allegati, risposte, reazioni, avatar, gestione server, realtime privato.

-- Allegati e avatar. Bucket pubblico: chi ha l'URL legge il file, quindi i nomi devono essere casuali.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', true, 10485760,
        array['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'audio/mpeg',
              'audio/ogg', 'audio/wav', 'application/pdf', 'application/zip', 'text/plain']);

-- Percorsi: avatars/<utente>/<file> e chat/<utente>/<file>. Ognuno gestisce solo i propri.
create policy "carico i miei file" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] in ('avatars', 'chat')
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy "vedo i miei file" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[2] = auth.uid()::text);
create policy "aggiorno i miei file" on storage.objects for update to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[2] = auth.uid()::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] in ('avatars', 'chat')
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy "elimino i miei file" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[2] = auth.uid()::text);

-- Avatar: solo un file della propria cartella (niente URL esterni che tracciano chi guarda).
alter table public.profiles add column avatar_url text
  check (avatar_url like 'https://%.supabase.co/storage/v1/object/public/attachments/avatars/' || id::text || '/%');
grant update (avatar_url) on public.profiles to authenticated;

-- Chi ha scritto in un canale che vedo resta riconoscibile anche dopo aver lasciato il server.
create function public.wrote_where_i_read(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages m where m.author_id = uid and public.can_access_channel(m.channel_id))
$$;
create index on public.messages (author_id);
create policy "profili degli autori che leggo" on public.profiles for select to authenticated
  using (public.wrote_where_i_read(id));

-- Risposte.
alter table public.messages add column reply_to_id uuid references public.messages on delete set null;
alter table public.direct_messages add column reply_to_id uuid references public.direct_messages on delete set null;
create index on public.messages (reply_to_id);
create index on public.direct_messages (reply_to_id);
grant insert (reply_to_id) on public.messages, public.direct_messages to authenticated;

-- "(modificato)" solo se cambia il testo, non quando sparisce il messaggio citato.
drop trigger messages_edited on public.messages;
drop trigger direct_messages_edited on public.direct_messages;
create trigger messages_edited before update of content on public.messages
  for each row execute function public.mark_edited();
create trigger direct_messages_edited before update of content on public.direct_messages
  for each row execute function public.mark_edited();

-- La risposta deve citare un messaggio della stessa conversazione.
create function public.check_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to_id is null then return new; end if;
  if tg_table_name = 'messages' then
    if not exists (select 1 from public.messages m where m.id = new.reply_to_id and m.channel_id = new.channel_id) then
      raise exception 'Risposta non valida';
    end if;
  elsif not exists (select 1 from public.direct_messages d where d.id = new.reply_to_id
                    and least(d.author_id, d.recipient_id) = least(new.author_id, new.recipient_id)
                    and greatest(d.author_id, d.recipient_id) = greatest(new.author_id, new.recipient_id)) then
    raise exception 'Risposta non valida';
  end if;
  return new;
end $$;
create trigger messages_reply before insert on public.messages for each row execute function public.check_reply();
create trigger direct_messages_reply before insert on public.direct_messages for each row execute function public.check_reply();

-- Reazioni, per messaggi di canale e diretti.
create table public.message_reactions (
  id         uuid primary key default gen_random_uuid(),
  message_id uuid references public.messages on delete cascade,
  dm_id      uuid references public.direct_messages on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  check (num_nonnulls(message_id, dm_id) = 1),
  unique nulls not distinct (message_id, dm_id, user_id, emoji)
);
create index on public.message_reactions (dm_id);

create function public.can_see_message(mid uuid, did uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages m where m.id = mid and public.can_access_channel(m.channel_id))
      or exists (select 1 from public.direct_messages d where d.id = did and auth.uid() in (d.author_id, d.recipient_id))
$$;

alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from anon, authenticated;
grant select, delete on public.message_reactions to authenticated;
grant insert (message_id, dm_id, emoji) on public.message_reactions to authenticated;
create policy "vedo le reazioni" on public.message_reactions for select to authenticated
  using (public.can_see_message(message_id, dm_id));
create policy "reagisco" on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.can_see_message(message_id, dm_id));
create policy "tolgo le mie reazioni" on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());

-- Gestione server.
create function public.is_owner(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.servers where id = sid and owner_id = auth.uid())
$$;

grant delete on public.servers, public.server_members to authenticated;
create policy "il proprietario elimina il server" on public.servers for delete to authenticated
  using (owner_id = auth.uid());
-- Esco io (se non sono il proprietario) oppure il proprietario espelle qualcun altro.
create policy "uscita ed espulsione" on public.server_members for delete to authenticated
  using ((user_id = auth.uid()) <> public.is_owner(server_id));

create function public.regenerate_invite(sid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario può rigenerare il codice'; end if;
  update public.servers set invite_code = code where id = sid;
  return code;
end $$;
revoke execute on function public.regenerate_invite(uuid) from public, anon;
grant execute on function public.regenerate_invite(uuid) to authenticated;

-- Presenza e "sta scrivendo" su canali privati: 'server:<id>' per i membri, 'dm:<a>:<b>' per i due.
create function public.can_use_topic(topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  a text := split_part(topic, ':', 2);
  b text := split_part(topic, ':', 3);
  me text := auth.uid()::text;
begin
  if topic like 'server:%' then
    return exists (select 1 from public.server_members where server_id::text = a and user_id = auth.uid());
  end if;
  if topic like 'dm:%' and me in (a, b) then
    return exists (select 1 from public.server_members m where m.user_id::text = case when me = a then b else a end
                   and public.is_member(m.server_id));
  end if;
  return false;
end $$;

create policy "prism ascolta" on realtime.messages for select to authenticated
  using (public.can_use_topic(realtime.topic()));
create policy "prism trasmette" on realtime.messages for insert to authenticated
  with check (public.can_use_topic(realtime.topic()));

alter publication supabase_realtime add table public.servers, public.message_reactions;
