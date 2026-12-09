-- 0.9.0 parte 8: sicurezza e sviluppatori. 2FA vera (le tabelle dei messaggi la richiedono a chi l'ha attivata),
-- dispositivi, chiave pubblica per i messaggi cifrati, chiavi API personali, collegamento GitHub.

-- Chi ha attivato la 2FA entra nei messaggi solo con una sessione verificata (aal2): una password rubata non basta.
create function public.aal_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified')
$$;
grant execute on function public.aal_ok() to authenticated;
create policy "serve la 2FA" on public.messages as restrictive for all to authenticated using ((select public.aal_ok())) with check ((select public.aal_ok()));
create policy "serve la 2FA" on public.direct_messages as restrictive for all to authenticated using ((select public.aal_ok())) with check ((select public.aal_ok()));

-- GitHub (non verificato) e chiave pubblica per la cifratura.
alter table public.profiles
  add column github text check (github ~ '^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$'),
  add column public_key text check (char_length(public_key) <= 200);
grant update (github) on public.profiles to authenticated;
create function public.set_public_key(k text, replace_it boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  if k !~ '^[A-Za-z0-9_-]{80,100}$' then raise exception 'Chiave non valida'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and public_key is not null and public_key <> k) and not replace_it then
    raise exception 'Hai già una chiave su un altro dispositivo: importala da lì';
  end if;
  update public.profiles set public_key = k where id = auth.uid();
end $$;
grant execute on function public.set_public_key(text, boolean) to authenticated;

-- Dispositivi: l'app si registra a ogni avvio con un codice suo.
create table public.devices (
  id        uuid primary key,
  user_id   uuid not null references public.profiles on delete cascade,
  label     text not null check (char_length(label) <= 80),
  last_seen timestamptz not null default now()
);
create index on public.devices (user_id);
alter table public.devices enable row level security;
revoke all on public.devices from anon, authenticated;
grant select, delete on public.devices to authenticated;
create policy "vedo i miei dispositivi" on public.devices for select to authenticated using (user_id = auth.uid());
create policy "tolgo un dispositivo" on public.devices for delete to authenticated using (user_id = auth.uid());
create function public.touch_device(did uuid, lbl text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  if exists (select 1 from public.devices where id = did and user_id <> auth.uid()) then raise exception 'Dispositivo non valido'; end if;
  insert into public.devices (id, user_id, label) values (did, auth.uid(), left(lbl, 80))
    on conflict (id) do update set last_seen = now(), label = excluded.label;
  delete from public.devices where user_id = auth.uid() and id not in (select id from public.devices where user_id = auth.uid() order by last_seen desc limit 20);
end $$;
grant execute on function public.touch_device(uuid, text) to authenticated;

-- Chiavi API personali: la chiave si vede una volta sola, nel database resta solo l'impronta.
create table public.api_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles on delete cascade,
  name       text not null check (char_length(trim(name)) between 1 and 32),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used  timestamptz
);
create index on public.api_tokens (user_id);
alter table public.api_tokens enable row level security;
revoke all on public.api_tokens from anon, authenticated;
grant select (id, name, created_at, last_used), delete on public.api_tokens to authenticated;
create policy "vedo le mie chiavi" on public.api_tokens for select to authenticated using (user_id = auth.uid());
create policy "elimino una chiave" on public.api_tokens for delete to authenticated using (user_id = auth.uid());
create function public.create_api_token(token_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if auth.uid() is null or not public.aal_ok() then raise exception 'Non autenticato'; end if;
  if (select count(*) from public.api_tokens where user_id = auth.uid()) >= 5 then raise exception 'Massimo 5 chiavi: eliminane una'; end if;
  t := 'prism_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.api_tokens (user_id, name, token_hash) values (auth.uid(), trim(token_name), encode(sha256(convert_to(t, 'utf8')), 'hex'));
  return t;
end $$;
grant execute on function public.create_api_token(text) to authenticated;

-- Le funzioni che usa la funzione `api` (chiave di servizio): agiscono come l'utente, quindi valgono le stesse regole.
create function public.api_auth(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  update public.api_tokens set last_used = now() where token_hash = encode(sha256(convert_to(token, 'utf8')), 'hex') returning user_id into uid;
  return uid;
end $$;
revoke all on function public.api_auth(text) from public, anon, authenticated;

create function public.api_send(uid uuid, cid uuid, body text, bot text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare mid uuid;
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  if not exists (select 1 from public.channels where id = cid and kind in ('text', 'thread')) or not public.can_access_channel(cid) then raise exception 'Canale non accessibile'; end if;
  if not public.can_write(cid) then raise exception 'Non puoi scrivere in questo canale'; end if;
  if (select count(*) from public.messages where author_id = uid and created_at > now() - interval '1 minute') >= 30 then raise exception 'Troppi messaggi: riprova tra poco'; end if;
  insert into public.messages (channel_id, author_id, content, bot_name) values (cid, uid, left(body, 4000), left(bot, 32)) returning id into mid;
  perform set_config('request.jwt.claim.sub', '', true);
  return mid;
end $$;
revoke all on function public.api_send(uuid, uuid, text, text) from public, anon, authenticated;

create function public.api_messages(uid uuid, cid uuid, n integer) returns table (id uuid, author text, content text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  if not public.can_access_channel(cid) then raise exception 'Canale non accessibile'; end if;
  perform set_config('request.jwt.claim.sub', '', true);
  return query select m.id, p.username, m.content, m.created_at from public.messages m join public.profiles p on p.id = m.author_id
    where m.channel_id = cid and m.expires_at is null order by m.created_at desc limit least(greatest(n, 1), 50);
end $$;
revoke all on function public.api_messages(uuid, uuid, integer) from public, anon, authenticated;

-- I messaggi privati cifrati non si leggono nelle notifiche push.
create or replace function public.push_targets(mid uuid, dm boolean) returns table (user_id uuid, endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = '' as $$
declare m_author uuid; m_recipient uuid; m_channel uuid; m_content text; m_bot text; who text; chan record; r record; hour integer; quiet boolean;
begin
  if not exists (select 1 from public.push_sent where message_id = mid) then
    insert into public.push_sent (message_id) values (mid) on conflict do nothing;
  else
    return;
  end if;
  if dm then
    select d.author_id, d.recipient_id, d.content into m_author, m_recipient, m_content from public.direct_messages d where d.id = mid;
  else
    select x.author_id, x.channel_id, x.content, x.bot_name into m_author, m_channel, m_content, m_bot from public.messages x where x.id = mid;
  end if;
  if m_author is null or m_bot is not null then return; end if;
  select username into who from public.profiles where id = m_author;
  select null::uuid as id, null::text as name, null::uuid as server_id, null::uuid as parent_id into chan;
  if not dm then select c.id, c.name, c.server_id, c.parent_id into chan from public.channels c where c.id = m_channel; end if;

  for r in
    select p.id as uid, p.username, p.status_type
    from public.profiles p
    where p.id <> m_author
      and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
      and (case when dm then p.id = m_recipient
                else exists (select 1 from public.server_members sm where sm.server_id = chan.server_id and sm.user_id = p.id)
                     and m_content ~* ('(^|[^[:alnum:]_])@' || regexp_replace(p.username, '([^[:alnum:]])', '\\\1', 'g') || '([^[:alnum:]_]|$)') end)
  loop
    if r.status_type = 'dnd' then continue; end if;
    if exists (select 1 from public.friendships f where f.status = 'ignored' and ((f.a = r.uid and f.b = m_author) or (f.a = m_author and f.b = r.uid))) then continue; end if;
    if exists (select 1 from public.channel_mutes mu where mu.user_id = r.uid
               and mu.channel = (case when dm then 'dm-' || m_author::text else m_channel::text end)) then continue; end if;
    if not dm and chan.parent_id is not null and exists (select 1 from public.channel_mutes mu where mu.user_id = r.uid and mu.channel = chan.parent_id::text) then continue; end if;
    -- Il canale deve essere visibile a lui (canali privati).
    if not dm then
      perform set_config('request.jwt.claim.sub', r.uid::text, true);
      if not public.can_access_channel(m_channel) then continue; end if;
    end if;
    select (q.quiet_start is not null and q.quiet_end is not null and (
              case when q.quiet_start < q.quiet_end
                   then extract(hour from now() at time zone q.tz) >= q.quiet_start and extract(hour from now() at time zone q.tz) < q.quiet_end
                   else extract(hour from now() at time zone q.tz) >= q.quiet_start or extract(hour from now() at time zone q.tz) < q.quiet_end end))
      into quiet from public.push_prefs q where q.user_id = r.uid;
    if coalesce(quiet, false) then continue; end if;
    return query
      select r.uid, s.endpoint, s.p256dh, s.auth,
             case when dm then who else who || ' in #' || chan.name end,
             case when m_content like 'e2e1:%' then 'Messaggio cifrato' else left(regexp_replace(regexp_replace(m_content, '!?\[([^\]]*)\]\([^)]*\)', '\1', 'g'), '\s+', ' ', 'g'), 120) end,
             case when dm then 'dm-' || m_author::text else m_channel::text end
      from public.push_subscriptions s where s.user_id = r.uid;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
revoke all on function public.push_targets(uuid, boolean) from public, anon, authenticated;
