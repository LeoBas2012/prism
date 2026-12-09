-- 0.9.0 parte 7: notifiche push sul web, ore di silenzio e canali silenziati.

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles on delete cascade,
  endpoint   text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth) on public.push_subscriptions to authenticated;
create policy "vedo le mie iscrizioni" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "aggiungo la mia iscrizione" on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy "tolgo la mia iscrizione" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
-- Un massimo per utente: un telefono o due, non un archivio.
create function public.limit_push() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.push_subscriptions where user_id = new.user_id) >= 10 then raise exception 'Troppi dispositivi: toglierne qualcuno'; end if;
  return new;
end $$;
revoke all on function public.limit_push() from public, anon, authenticated;
create trigger push_limit before insert on public.push_subscriptions for each row execute function public.limit_push();

-- Ore di silenzio: dalle `quiet_start` alle `quiet_end` (ora locale di `tz`) niente push.
create table public.push_prefs (
  user_id     uuid primary key default auth.uid() references public.profiles on delete cascade,
  quiet_start smallint check (quiet_start between 0 and 23),
  quiet_end   smallint check (quiet_end between 0 and 23),
  tz          text not null default 'UTC'
);
alter table public.push_prefs enable row level security;
revoke all on public.push_prefs from anon, authenticated;
grant select on public.push_prefs to authenticated;
create policy "vedo le mie preferenze" on public.push_prefs for select to authenticated using (user_id = auth.uid());
create function public.set_quiet_hours(from_hour integer, to_hour integer, zone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  if not exists (select 1 from pg_timezone_names where name = zone) then raise exception 'Fuso orario non valido'; end if;
  insert into public.push_prefs (user_id, quiet_start, quiet_end, tz) values (auth.uid(), from_hour, to_hour, zone)
    on conflict (user_id) do update set quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end, tz = excluded.tz;
end $$;

-- Canali e conversazioni silenziati: nessun suono, nessuna notifica. `channel` è l'id del canale o `dm-<utente>`.
create table public.channel_mutes (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  channel text not null check (char_length(channel) <= 60),
  primary key (user_id, channel)
);
alter table public.channel_mutes enable row level security;
revoke all on public.channel_mutes from anon, authenticated;
grant select, delete on public.channel_mutes to authenticated;
grant insert (channel) on public.channel_mutes to authenticated;
create policy "vedo i miei silenzi" on public.channel_mutes for select to authenticated using (user_id = auth.uid());
create policy "silenzio" on public.channel_mutes for insert to authenticated with check (user_id = auth.uid());
create policy "riattivo" on public.channel_mutes for delete to authenticated using (user_id = auth.uid());

-- Messaggi già notificati: chiamare due volte la funzione per lo stesso messaggio non manda niente di nuovo.
create table public.push_sent (message_id uuid primary key, created_at timestamptz not null default now());
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;

-- Chi deve ricevere la notifica di un messaggio, con titolo e testo. Solo la funzione `push` (chiave di servizio) la usa.
create function public.push_targets(mid uuid, dm boolean) returns table (user_id uuid, endpoint text, p256dh text, auth text, title text, body text, tag text)
language plpgsql security definer set search_path = '' as $$
declare m record; who text; chan record; r record; hour integer; quiet boolean;
begin
  if not exists (select 1 from public.push_sent where message_id = mid) then
    insert into public.push_sent (message_id) values (mid) on conflict do nothing;
  else
    return;
  end if;
  if dm then
    select d.author_id, d.recipient_id, d.content into m from public.direct_messages d where d.id = mid;
  else
    select x.author_id, x.channel_id, x.content, x.bot_name into m from public.messages x where x.id = mid;
  end if;
  if m.author_id is null or m.bot_name is not null then return; end if;
  select username into who from public.profiles where id = m.author_id;
  if not dm then select c.id, c.name, c.server_id, c.parent_id into chan from public.channels c where c.id = m.channel_id; end if;

  for r in
    select p.id as uid, p.username, p.status_type
    from public.profiles p
    where p.id <> m.author_id
      and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
      and (case when dm then p.id = m.recipient_id
                else exists (select 1 from public.server_members sm where sm.server_id = chan.server_id and sm.user_id = p.id)
                     and m.content ~* ('(^|[^[:alnum:]_])@' || regexp_replace(p.username, '([^[:alnum:]])', '\\\1', 'g') || '([^[:alnum:]_]|$)') end)
  loop
    if r.status_type = 'dnd' then continue; end if;
    if exists (select 1 from public.friendships f where f.status = 'ignored' and ((f.a = r.uid and f.b = m.author_id) or (f.a = m.author_id and f.b = r.uid))) then continue; end if;
    if exists (select 1 from public.channel_mutes mu where mu.user_id = r.uid
               and mu.channel = (case when dm then 'dm-' || m.author_id::text else m.channel_id::text end)) then continue; end if;
    if not dm and chan.parent_id is not null and exists (select 1 from public.channel_mutes mu where mu.user_id = r.uid and mu.channel = chan.parent_id::text) then continue; end if;
    -- Il canale deve essere visibile a lui (canali privati).
    if not dm then
      perform set_config('request.jwt.claim.sub', r.uid::text, true);
      if not public.can_access_channel(m.channel_id) then continue; end if;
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
             left(regexp_replace(regexp_replace(m.content, '!?\[([^\]]*)\]\([^)]*\)', '\1', 'g'), '\s+', ' ', 'g'), 120),
             case when dm then 'dm-' || m.author_id::text else m.channel_id::text end
      from public.push_subscriptions s where s.user_id = r.uid;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
revoke all on function public.push_targets(uuid, boolean) from public, anon, authenticated;

-- Dopo ogni messaggio che può interessare qualcuno (un DM, o una menzione) si avvisa la funzione `push`.
create function public.ping_push() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'messages' then
    if new.content not like '%@%' then return new; end if;
    if new.bot_name is not null then return new; end if;
  end if;
  begin
    perform net.http_post(url := 'https://kvppbuqwtjylbronxjkh.supabase.co/functions/v1/push', headers := '{"Content-Type": "application/json"}'::jsonb,
                          body := jsonb_build_object('id', new.id, 'dm', tg_table_name = 'direct_messages'));
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.ping_push() from public, anon, authenticated;
create trigger messages_push after insert on public.messages for each row execute function public.ping_push();
create trigger direct_messages_push after insert on public.direct_messages for each row execute function public.ping_push();

select cron.schedule('prism-push-pulizia', '47 3 * * *', $$delete from public.push_sent where created_at < now() - interval '2 days'$$);

grant execute on function public.set_quiet_hours(integer, integer, text) to authenticated;
