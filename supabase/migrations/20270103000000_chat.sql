-- Parte 2 della 0.9.0: eliminare canali, messaggi programmati e a scadenza, cronologia delle modifiche, segnalibri, "segna come non letto".

-- Eliminare un canale (messaggi e thread vanno con lui). Un server tiene sempre almeno un canale.
create function public.delete_channel(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select id, server_id, name, kind into c from public.channels where id = cid;
  if c.id is null or c.kind = 'thread' then raise exception 'Canale non trovato'; end if;
  if not public.has_permission(c.server_id, 'channels') then raise exception 'Non hai il permesso'; end if;
  if (select count(*) from public.channels where server_id = c.server_id and kind <> 'thread') <= 1 then
    raise exception 'Un server deve avere almeno un canale';
  end if;
  perform public.log_action(c.server_id, null, 'delete_channel', c.name);
  delete from public.channels where id = cid;
end $$;
revoke all on function public.delete_channel(uuid) from public, anon;
grant execute on function public.delete_channel(uuid) to authenticated;

-- Messaggi a scadenza: spariscono da soli.
alter table public.messages add column expires_at timestamptz;
alter table public.direct_messages add column expires_at timestamptz;
grant insert (expires_at) on public.messages, public.direct_messages to authenticated;
create index on public.messages (expires_at) where expires_at is not null;
create index on public.direct_messages (expires_at) where expires_at is not null;

create function public.check_expiry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.expires_at is not null and (new.expires_at < now() + interval '5 seconds' or new.expires_at > now() + interval '30 days') then
    raise exception 'Scadenza non valida (da pochi secondi a 30 giorni)';
  end if;
  return new;
end $$;
create trigger messages_expiry before insert on public.messages for each row execute function public.check_expiry();
create trigger direct_messages_expiry before insert on public.direct_messages for each row execute function public.check_expiry();

-- Messaggi programmati.
create table public.scheduled_messages (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles on delete cascade,
  channel_id   uuid references public.channels on delete cascade,
  recipient_id uuid references public.profiles on delete cascade,
  content      text not null check (char_length(trim(content)) > 0 and char_length(content) <= 4000),
  send_at      timestamptz not null,
  error        text,
  created_at   timestamptz not null default now(),
  check ((channel_id is null) <> (recipient_id is null))
);
create index on public.scheduled_messages (send_at) where error is null;
alter table public.scheduled_messages enable row level security;
revoke all on public.scheduled_messages from anon, authenticated;
grant select, delete on public.scheduled_messages to authenticated;
grant insert (channel_id, recipient_id, content, send_at) on public.scheduled_messages to authenticated;
create policy "i miei programmati" on public.scheduled_messages for select to authenticated using (user_id = auth.uid());
create policy "annullo i miei" on public.scheduled_messages for delete to authenticated using (user_id = auth.uid());
create policy "programmo" on public.scheduled_messages for insert to authenticated
  with check (user_id = auth.uid()
    and (channel_id is null or public.can_access_channel(channel_id))
    and (recipient_id is null or public.shares_server(recipient_id) or public.are_friends(recipient_id)));

create function public.check_scheduled() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.send_at < now() + interval '10 seconds' or new.send_at > now() + interval '30 days' then
    raise exception 'Scegli un momento tra 10 secondi e 30 giorni da adesso';
  end if;
  if (select count(*) from public.scheduled_messages where user_id = new.user_id) >= 20 then
    raise exception 'Puoi avere al massimo 20 messaggi programmati';
  end if;
  return new;
end $$;
create trigger scheduled_check before insert on public.scheduled_messages for each row execute function public.check_scheduled();

-- Recapito ogni minuto: ogni messaggio parte "come" il suo autore, quindi valgono gli stessi controlli di sempre (timeout, modalità lenta, canali in sola lettura…).
create function public.deliver_scheduled() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select * from public.scheduled_messages where send_at <= now() and error is null order by send_at limit 100 for update skip locked loop
    begin
      perform set_config('request.jwt.claim.sub', r.user_id::text, true);
      if r.channel_id is not null then
        if not public.can_access_channel(r.channel_id) then raise exception 'Non puoi più scrivere in questo canale'; end if;
        insert into public.messages (channel_id, author_id, content) values (r.channel_id, r.user_id, r.content);
      else
        if not (public.shares_server(r.recipient_id) or public.are_friends(r.recipient_id)) then raise exception 'Non puoi più scrivere a questa persona'; end if;
        insert into public.direct_messages (author_id, recipient_id, content) values (r.user_id, r.recipient_id, r.content);
      end if;
      delete from public.scheduled_messages where id = r.id;
    exception when others then
      update public.scheduled_messages set error = left(sqlerrm, 200) where id = r.id;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
revoke all on function public.deliver_scheduled() from public, anon, authenticated;

-- Cronologia delle modifiche: la vedono l'autore e (nei canali) chi ha il permesso di eliminare, non tutti:
-- chi corregge un messaggio sbagliato (una password, per esempio) non deve lasciarlo leggibile.
create table public.message_edits (
  id         bigint generated always as identity primary key,
  message_id uuid not null,
  content    text not null,
  edited_at  timestamptz not null default now()
);
create index on public.message_edits (message_id, edited_at);
alter table public.message_edits enable row level security;
revoke all on public.message_edits from anon, authenticated;
grant select on public.message_edits to authenticated;
create policy "vedo la cronologia" on public.message_edits for select to authenticated
  using (exists (select 1 from public.messages m join public.channels c on c.id = m.channel_id
                 where m.id = message_id and (m.author_id = auth.uid() or public.has_permission(c.server_id, 'delete')))
      or exists (select 1 from public.direct_messages d where d.id = message_id and d.author_id = auth.uid()));

create function public.record_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.content is distinct from new.content and (select count(*) from public.message_edits where message_id = old.id) < 20 then
    insert into public.message_edits (message_id, content) values (old.id, old.content);
  end if;
  return new;
end $$;
revoke all on function public.record_edit() from public, anon, authenticated;
create trigger messages_edit_history after update on public.messages for each row execute function public.record_edit();
create trigger direct_messages_edit_history after update on public.direct_messages for each row execute function public.record_edit();

-- Segnalibri: una copia del testo, così restano anche se il messaggio sparisce.
create table public.bookmarks (
  user_id      uuid not null default auth.uid() references public.profiles on delete cascade,
  message_id   uuid not null,
  conversation text not null,
  author_id    uuid not null references public.profiles on delete cascade,
  content      text not null,
  created_at   timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.bookmarks enable row level security;
revoke all on public.bookmarks from anon, authenticated;
grant select, delete on public.bookmarks to authenticated;
create policy "i miei segnalibri" on public.bookmarks for select to authenticated using (user_id = auth.uid());
create policy "tolgo i miei segnalibri" on public.bookmarks for delete to authenticated using (user_id = auth.uid());

create function public.bookmark_message(mid uuid, dm boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  if auth.uid() is null then raise exception 'Accedi'; end if;
  if dm then
    select author_id, content, case when author_id = auth.uid() then 'dm-' || recipient_id else 'dm-' || author_id end as conv into m
      from public.direct_messages where id = mid and auth.uid() in (author_id, recipient_id);
  else
    select author_id, content, channel_id::text as conv into m
      from public.messages where id = mid and public.can_access_channel(channel_id);
  end if;
  if m.author_id is null then raise exception 'Messaggio non trovato'; end if;
  if (select count(*) from public.bookmarks where user_id = auth.uid()) >= 200 then raise exception 'Hai già 200 segnalibri'; end if;
  insert into public.bookmarks (user_id, message_id, conversation, author_id, content) values (auth.uid(), mid, m.conv, m.author_id, left(m.content, 4000))
    on conflict do nothing;
end $$;
revoke all on function public.bookmark_message(uuid, boolean) from public, anon;
grant execute on function public.bookmark_message(uuid, boolean) to authenticated;

-- "Segna come non letto": il messaggio scelto e tutti i successivi tornano da leggere.
create function public.mark_unread(conversation text, since timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not (
    exists (select 1 from public.channels c where c.id::text = conversation and public.can_access_channel(c.id))
    or exists (select 1 from public.profiles p where 'dm-' || p.id = conversation)) then
    raise exception 'Conversazione non valida';
  end if;
  insert into public.channel_reads (user_id, channel, read_at) values (auth.uid(), conversation, since - interval '1 millisecond')
  on conflict (user_id, channel) do update set read_at = excluded.read_at;
end $$;
revoke all on function public.mark_unread(text, timestamptz) from public, anon;
grant execute on function public.mark_unread(text, timestamptz) to authenticated;

-- Ogni minuto: recapita i programmati e toglie i messaggi scaduti. Ogni notte: cronologia di messaggi che non esistono più.
select cron.schedule('prism-programmati', '* * * * *', $$select public.deliver_scheduled()$$);
select cron.schedule('prism-scaduti', '* * * * *', $$
  delete from public.messages where expires_at <= now();
  delete from public.direct_messages where expires_at <= now()$$);
select cron.schedule('prism-cronologia-pulizia', '37 3 * * *', $$
  delete from public.message_edits e where e.edited_at < now() - interval '1 day'
    and not exists (select 1 from public.messages m where m.id = e.message_id)
    and not exists (select 1 from public.direct_messages d where d.id = e.message_id)$$);
