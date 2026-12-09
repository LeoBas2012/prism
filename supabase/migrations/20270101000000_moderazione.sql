-- Parte 1 della 0.9.0: permessi dei ruoli, ban, timeout, modalità lenta, quarantena, segnalazioni e registro.

alter table public.profiles drop column pronouns;

alter table public.server_roles
  add column can_kick boolean not null default false,
  add column can_ban boolean not null default false,
  add column can_timeout boolean not null default false,
  add column can_delete boolean not null default false,
  add column can_view_log boolean not null default false;
grant insert (server_id, name, color, can_manage_channels, can_pin, can_kick, can_ban, can_timeout, can_delete, can_view_log) on public.server_roles to authenticated;
grant update (name, color, can_manage_channels, can_pin, can_kick, can_ban, can_timeout, can_delete, can_view_log) on public.server_roles to authenticated;

alter table public.server_members
  add column timeout_until timestamptz,
  add column approved boolean not null default false;
alter table public.servers add column quarantine_hours integer not null default 0 check (quarantine_hours between 0 and 72);
alter table public.channels
  add column slowmode_seconds integer not null default 0 check (slowmode_seconds between 0 and 21600),
  add column writer_role_ids uuid[] not null default '{}';

create or replace function public.has_permission(sid uuid, permission text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_owner(sid) or exists (
    select 1 from public.member_roles m join public.server_roles r on r.id = m.role_id
    where m.server_id = sid and m.user_id = auth.uid()
      and case permission when 'channels' then r.can_manage_channels when 'pin' then r.can_pin
        when 'kick' then r.can_kick when 'ban' then r.can_ban when 'timeout' then r.can_timeout
        when 'delete' then r.can_delete when 'log' then r.can_view_log else false end)
$$;

-- Un moderatore: ha almeno un permesso di moderazione. Non lo può colpire un altro moderatore.
create function public.is_moderator(sid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.servers where id = sid and owner_id = uid)
      or exists (select 1 from public.member_roles m join public.server_roles r on r.id = m.role_id
                 where m.server_id = sid and m.user_id = uid and (r.can_kick or r.can_ban or r.can_timeout or r.can_delete))
$$;
revoke all on function public.is_moderator(uuid, uuid) from public, anon, authenticated;

create table public.server_bans (
  server_id  uuid not null references public.servers on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  banned_by  uuid references public.profiles on delete set null,
  reason     text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (server_id, user_id)
);
create table public.mod_log (
  id         bigint generated always as identity primary key,
  server_id  uuid not null references public.servers on delete cascade,
  actor_id   uuid references public.profiles on delete set null,
  target_id  uuid references public.profiles on delete set null,
  action     text not null check (char_length(action) <= 30),
  detail     text not null default '' check (char_length(detail) <= 300),
  created_at timestamptz not null default now()
);
create index on public.mod_log (server_id, created_at desc);
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  server_id   uuid not null references public.servers on delete cascade,
  channel_id  uuid not null references public.channels on delete cascade,
  message_id  uuid not null,
  reporter_id uuid not null references public.profiles on delete cascade,
  reported_id uuid references public.profiles on delete set null,
  content     text not null,
  reason      text not null default '' check (char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  resolved_by uuid references public.profiles on delete set null,
  resolved_at timestamptz,
  unique (reporter_id, message_id)
);
create index on public.reports (server_id, created_at desc);

alter table public.server_bans enable row level security;
alter table public.mod_log enable row level security;
alter table public.reports enable row level security;
revoke all on public.server_bans, public.mod_log, public.reports from anon, authenticated;
grant select on public.server_bans, public.mod_log, public.reports to authenticated;
create policy "vedo i ban" on public.server_bans for select to authenticated using (public.has_permission(server_id, 'ban'));
create policy "vedo il registro" on public.mod_log for select to authenticated using (public.has_permission(server_id, 'log'));
create policy "vedo le segnalazioni" on public.reports for select to authenticated using (public.has_permission(server_id, 'delete'));

create function public.log_action(sid uuid, target uuid, what text, note text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.mod_log (server_id, actor_id, target_id, action, detail) values (sid, auth.uid(), target, what, left(note, 300))
$$;
revoke all on function public.log_action(uuid, uuid, text, text) from public, anon, authenticated;

-- Chi colpisce deve poterlo fare e il bersaglio non deve essere un moderatore.
create function public.check_target(sid uuid, target uuid, permission text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_permission(sid, permission) then raise exception 'Non hai il permesso'; end if;
  if target = auth.uid() then raise exception 'Non puoi farlo a te stesso'; end if;
  if public.is_moderator(sid, target) and not public.is_owner(sid) then raise exception 'Non puoi farlo a un moderatore'; end if;
  if exists (select 1 from public.servers where id = sid and owner_id = target) then raise exception 'Non puoi farlo al proprietario'; end if;
end $$;
revoke all on function public.check_target(uuid, uuid, text) from public, anon, authenticated;

create function public.kick_member(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_target(sid, uid, 'kick');
  delete from public.server_members where server_id = sid and user_id = uid;
  if not found then raise exception 'Non è un membro'; end if;
  perform public.log_action(sid, uid, 'kick');
end $$;

create function public.ban_member(sid uuid, uid uuid, why text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_target(sid, uid, 'ban');
  insert into public.server_bans (server_id, user_id, banned_by, reason) values (sid, uid, auth.uid(), coalesce(left(why, 200), ''))
    on conflict (server_id, user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by;
  delete from public.server_members where server_id = sid and user_id = uid;
  perform public.log_action(sid, uid, 'ban', why);
end $$;

create function public.unban_member(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_permission(sid, 'ban') then raise exception 'Non hai il permesso'; end if;
  delete from public.server_bans where server_id = sid and user_id = uid;
  if not found then raise exception 'Non è bandito'; end if;
  perform public.log_action(sid, uid, 'unban');
end $$;

-- minutes = 0 toglie il timeout. Massimo 4 settimane.
create function public.timeout_member(sid uuid, uid uuid, minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_target(sid, uid, 'timeout');
  if minutes < 0 or minutes > 40320 then raise exception 'Durata non valida'; end if;
  update public.server_members set timeout_until = case when minutes = 0 then null else now() + make_interval(mins => minutes) end
    where server_id = sid and user_id = uid;
  if not found then raise exception 'Non è un membro'; end if;
  perform public.log_action(sid, uid, case when minutes = 0 then 'untimeout' else 'timeout' end, case when minutes = 0 then '' else minutes || ' minuti' end);
end $$;

create function public.approve_member(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_permission(sid, 'timeout') then raise exception 'Non hai il permesso'; end if;
  update public.server_members set approved = true where server_id = sid and user_id = uid;
  perform public.log_action(sid, uid, 'approve');
end $$;

create function public.set_slowmode(cid uuid, seconds integer) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  select server_id into sid from public.channels where id = cid and kind in ('text', 'forum');
  if sid is null or not public.has_permission(sid, 'channels') then raise exception 'Non hai il permesso'; end if;
  if seconds < 0 or seconds > 21600 then raise exception 'Valore non valido'; end if;
  update public.channels set slowmode_seconds = seconds where id = cid;
  perform public.log_action(sid, null, 'slowmode', seconds || ' secondi');
end $$;

create function public.set_quarantine(sid uuid, hours integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario'; end if;
  if hours < 0 or hours > 72 then raise exception 'Valore non valido'; end if;
  update public.servers set quarantine_hours = hours where id = sid;
  perform public.log_action(sid, null, 'quarantine', hours || ' ore');
end $$;

-- Scrivono nel canale community: proprietario, persone scelte e chi ha uno dei ruoli scelti.
drop function public.set_channel_writers(uuid, boolean, uuid[]);
create function public.set_channel_writers(cid uuid, community boolean, users uuid[], roles uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.channels c where c.id = cid and c.kind in ('text', 'forum') and public.is_owner(c.server_id)) then
    raise exception 'Solo il proprietario può decidere chi scrive';
  end if;
  update public.channels set is_community = community, writer_ids = users, writer_role_ids = roles where id = cid;
end $$;
revoke execute on function public.set_channel_writers(uuid, boolean, uuid[], uuid[]) from public, anon;
grant execute on function public.set_channel_writers(uuid, boolean, uuid[], uuid[]) to authenticated;

create or replace function public.can_write(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.channels c join public.channels p on p.id = coalesce(c.parent_id, c.id)
                 where c.id = cid and (not p.is_community or public.is_owner(p.server_id) or auth.uid() = any (p.writer_ids)
                   or exists (select 1 from public.member_roles m where m.server_id = p.server_id and m.user_id = auth.uid() and m.role_id = any (p.writer_role_ids))))
$$;

-- Chi è bandito non entra con l'invito.
create or replace function public.join_server(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  select id into sid from public.servers where invite_code = lower(trim(code));
  if sid is null then raise exception 'Codice invito non valido'; end if;
  if exists (select 1 from public.server_bans where server_id = sid and user_id = auth.uid()) then raise exception 'Sei stato bandito da questo server'; end if;
  insert into public.server_members (server_id, user_id) values (sid, auth.uid()) on conflict do nothing;
  return sid;
end $$;

-- Timeout, quarantena e modalità lenta: valgono per chi scrive da utente (webhook e funzioni del server passano).
create function public.speak_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ch record; mem record; made timestamptz; prev timestamptz; wait integer;
begin
  if auth.uid() is null then return new; end if;
  select c.server_id, coalesce(p.slowmode_seconds, 0) as slow into ch
    from public.channels c join public.channels p on p.id = coalesce(c.parent_id, c.id) where c.id = new.channel_id;
  if ch.server_id is null then return new; end if;
  select timeout_until, approved into mem from public.server_members where server_id = ch.server_id and user_id = auth.uid();
  if mem.timeout_until is not null and mem.timeout_until > now() then
    raise exception 'Sei in pausa fino alle %', to_char(mem.timeout_until at time zone 'Europe/Rome', 'DD/MM HH24:MI');
  end if;
  -- Proprietario e moderatori non sono frenati.
  if public.is_moderator(ch.server_id, auth.uid()) then return new; end if;
  if not coalesce(mem.approved, false) then
    select created_at into made from auth.users where id = auth.uid();
    if made + make_interval(hours => (select quarantine_hours from public.servers where id = ch.server_id)) > now() then
      raise exception 'Account nuovo: potrai scrivere in questo server dopo le %', to_char((made + make_interval(hours => (select quarantine_hours from public.servers where id = ch.server_id))) at time zone 'Europe/Rome', 'DD/MM HH24:MI');
    end if;
  end if;
  if ch.slow > 0 then
    select max(created_at) into prev from public.messages where author_id = auth.uid() and channel_id = new.channel_id;
    wait := ceil(ch.slow - extract(epoch from (now() - prev)));
    if prev is not null and wait > 0 then raise exception 'Modalità lenta: aspetta ancora % secondi', wait; end if;
  end if;
  return new;
end $$;
revoke all on function public.speak_rules() from public, anon, authenticated;
create trigger messages_speak before insert on public.messages for each row execute function public.speak_rules();

-- Chi ha il permesso elimina i messaggi altrui; ogni eliminazione fatta da un altro finisce nel registro.
create policy "i moderatori eliminano" on public.messages for delete to authenticated
  using (exists (select 1 from public.channels c where c.id = channel_id and public.has_permission(c.server_id, 'delete')));
create function public.log_removed_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is not null and auth.uid() <> old.author_id and pg_trigger_depth() = 1 then
    select server_id into sid from public.channels where id = old.channel_id;
    if sid is not null then
      insert into public.mod_log (server_id, actor_id, target_id, action, detail)
        values (sid, auth.uid(), old.author_id, 'delete_message', left(old.content, 200));
    end if;
  end if;
  return old;
end $$;
revoke all on function public.log_removed_message() from public, anon, authenticated;
create trigger messages_removed after delete on public.messages for each row execute function public.log_removed_message();

create function public.report_message(mid uuid, why text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare m record; sid uuid;
begin
  select * into m from public.messages where id = mid;
  if m.id is null or not public.can_access_channel(m.channel_id) then raise exception 'Messaggio non trovato'; end if;
  if m.author_id = auth.uid() then raise exception 'Non puoi segnalare un tuo messaggio'; end if;
  select server_id into sid from public.channels where id = m.channel_id;
  if (select count(*) from public.reports where reporter_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Troppe segnalazioni: riprova più tardi';
  end if;
  insert into public.reports (server_id, channel_id, message_id, reporter_id, reported_id, content, reason)
    values (sid, m.channel_id, m.id, auth.uid(), m.author_id, left(m.content, 500), coalesce(left(why, 200), ''))
    on conflict do nothing;
end $$;
revoke all on function public.report_message(uuid, text) from public, anon;
grant execute on function public.report_message(uuid, text) to authenticated;

-- Chiude la segnalazione; con remove toglie anche il messaggio.
create function public.resolve_report(rid uuid, remove boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from public.reports where id = rid and resolved_at is null;
  if r.id is null or not public.has_permission(r.server_id, 'delete') then raise exception 'Segnalazione non trovata'; end if;
  if remove then delete from public.messages where id = r.message_id; end if;
  update public.reports set resolved_by = auth.uid(), resolved_at = now() where id = rid;
  perform public.log_action(r.server_id, r.reported_id, case when remove then 'report_removed' else 'report_closed' end, r.content);
end $$;

-- Per le funzioni: solo chi è autenticato.
revoke all on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid, text), public.unban_member(uuid, uuid),
  public.timeout_member(uuid, uuid, integer), public.approve_member(uuid, uuid), public.set_slowmode(uuid, integer),
  public.set_quarantine(uuid, integer), public.resolve_report(uuid, boolean) from public, anon;
grant execute on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid, text), public.unban_member(uuid, uuid),
  public.timeout_member(uuid, uuid, integer), public.approve_member(uuid, uuid), public.set_slowmode(uuid, integer),
  public.set_quarantine(uuid, integer), public.resolve_report(uuid, boolean) to authenticated;

select cron.schedule('prism-mod-pulizia', '27 3 * * *', $$
  delete from public.mod_log where created_at < now() - interval '90 days';
  delete from public.reports where resolved_at < now() - interval '30 days'$$);
