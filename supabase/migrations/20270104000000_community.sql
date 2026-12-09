-- 0.9.0 parte 4: community. Elenco pubblico, indirizzo d'invito, eventi, annunci seguibili,
-- domande di benvenuto, livelli, modelli di server.

alter table public.servers
  add column is_public boolean not null default false,
  add column description text not null default '' check (char_length(description) <= 200),
  add column levels_enabled boolean not null default false;
alter table public.server_members add column welcomed boolean not null default true;
alter table public.server_members alter column welcomed set default false;

-- Elenco pubblico: lo decide il proprietario; senza descrizione non si pubblica.
create function public.set_server_public(sid uuid, listed boolean, about text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario'; end if;
  about := trim(coalesce(about, ''));
  if listed and char_length(about) < 10 then raise exception 'Scrivi una descrizione di almeno 10 lettere'; end if;
  update public.servers set is_public = listed, description = left(about, 200) where id = sid;
end $$;

create function public.public_servers(q text default '') returns table (id uuid, name text, description text, icon_url text, members bigint, joined boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.description, s.icon_url,
         (select count(*) from public.server_members m where m.server_id = s.id),
         exists (select 1 from public.server_members m where m.server_id = s.id and m.user_id = auth.uid())
  from public.servers s
  where auth.uid() is not null and s.is_public and not s.is_official
    and (trim(q) = '' or s.name ilike '%' || trim(q) || '%' or s.description ilike '%' || trim(q) || '%')
  order by 5 desc, s.name limit 50
$$;

create function public.join_public(sid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  if not exists (select 1 from public.servers where id = sid and is_public) then raise exception 'Server non pubblico'; end if;
  if exists (select 1 from public.server_bans where server_id = sid and user_id = auth.uid()) then raise exception 'Sei stato bandito da questo server'; end if;
  insert into public.server_members (server_id, user_id) values (sid, auth.uid()) on conflict do nothing;
  return sid;
end $$;

-- Indirizzo d'invito scelto dal proprietario (funziona come il codice).
create function public.set_invite_code(sid uuid, code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario'; end if;
  code := lower(trim(code));
  if code !~ '^[a-z0-9-]{3,32}$' then raise exception 'Usa da 3 a 32 lettere, numeri o trattini'; end if;
  begin
    update public.servers set invite_code = code where id = sid;
  exception when unique_violation then raise exception 'Indirizzo già in uso';
  end;
end $$;

-- Eventi.
create table public.server_events (
  id          uuid primary key default gen_random_uuid(),
  server_id   uuid not null references public.servers on delete cascade,
  title       text not null check (char_length(trim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  starts_at   timestamptz not null,
  channel_id  uuid references public.channels on delete set null,
  created_by  uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at  timestamptz not null default now(),
  unique (server_id, id)
);
create index on public.server_events (server_id, starts_at);
create table public.event_rsvps (
  server_id uuid not null,
  event_id  uuid not null,
  user_id   uuid not null default auth.uid() references public.profiles on delete cascade,
  primary key (event_id, user_id),
  foreign key (server_id, event_id) references public.server_events (server_id, id) on delete cascade
);
alter table public.server_events enable row level security;
alter table public.event_rsvps enable row level security;
revoke all on public.server_events, public.event_rsvps from anon, authenticated;
grant select, delete on public.server_events, public.event_rsvps to authenticated;
grant insert (server_id, title, description, starts_at, channel_id) on public.server_events to authenticated;
grant insert (server_id, event_id) on public.event_rsvps to authenticated;
create policy "vedo gli eventi" on public.server_events for select to authenticated using (public.is_member(server_id));
create policy "creo eventi" on public.server_events for insert to authenticated
  with check (public.has_permission(server_id, 'channels') and starts_at > now() - interval '5 minutes');
create policy "elimino eventi" on public.server_events for delete to authenticated using (public.has_permission(server_id, 'channels'));
create policy "vedo le adesioni" on public.event_rsvps for select to authenticated using (public.is_member(server_id));
create policy "aderisco" on public.event_rsvps for insert to authenticated with check (user_id = auth.uid() and public.is_member(server_id));
create policy "tolgo l'adesione" on public.event_rsvps for delete to authenticated using (user_id = auth.uid());
create function public.check_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.server_events where server_id = new.server_id and starts_at > now()) >= 50 then
    raise exception 'Massimo 50 eventi in programma';
  end if;
  if new.channel_id is not null and not exists (select 1 from public.channels where id = new.channel_id and server_id = new.server_id) then
    raise exception 'Canale non valido';
  end if;
  return new;
end $$;
revoke all on function public.check_event() from public, anon, authenticated;
create trigger events_check before insert on public.server_events for each row execute function public.check_event();
select cron.schedule('prism-eventi-pulizia', '41 3 * * *', $$delete from public.server_events where starts_at < now() - interval '7 days'$$);

-- Annunci seguibili: un canale community di un server pubblico viene copiato in un canale di un altro server.
create table public.channel_follows (
  source_id  uuid not null references public.channels on delete cascade,
  target_id  uuid not null references public.channels on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles on delete cascade,
  primary key (source_id, target_id)
);
create index on public.channel_follows (target_id);
alter table public.channel_follows enable row level security;
revoke all on public.channel_follows from anon, authenticated;
grant select on public.channel_follows to authenticated;
create policy "vedo i seguiti" on public.channel_follows for select to authenticated
  using (exists (select 1 from public.channels c where c.id = target_id and public.has_permission(c.server_id, 'channels')));

create function public.announcement_channels(q text default '') returns table (channel_id uuid, channel_name text, server_id uuid, server_name text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, s.id, s.name
  from public.channels c join public.servers s on s.id = c.server_id
  where auth.uid() is not null and s.is_public and c.is_community and c.kind = 'text' and not c.is_private
    and (trim(q) = '' or s.name ilike '%' || trim(q) || '%' or c.name ilike '%' || trim(q) || '%')
  order by s.name, c.name limit 50
$$;

create function public.follow_channel(source uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare src record; tgt record;
begin
  select c.server_id, c.is_community, c.kind, c.is_private, s.is_public into src from public.channels c join public.servers s on s.id = c.server_id where c.id = source;
  select c.server_id, c.kind into tgt from public.channels c where c.id = target;
  if src.server_id is null or tgt.server_id is null or not src.is_community or src.kind <> 'text' or src.is_private or not src.is_public then
    raise exception 'Questo canale non si può seguire';
  end if;
  if tgt.kind <> 'text' or not public.has_permission(tgt.server_id, 'channels') then raise exception 'Non hai il permesso'; end if;
  if src.server_id = tgt.server_id then raise exception 'Scegli un canale di un altro server'; end if;
  if exists (select 1 from public.channel_follows where source_id = target or target_id = source) then raise exception 'Operazione non consentita'; end if;
  if (select count(*) from public.channel_follows f join public.channels c on c.id = f.target_id where c.server_id = tgt.server_id) >= 20 then
    raise exception 'Massimo 20 canali seguiti';
  end if;
  insert into public.channel_follows (source_id, target_id) values (source, target) on conflict do nothing;
end $$;

create function public.unfollow_channel(source uuid, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_permission((select server_id from public.channels where id = target), 'channels') then raise exception 'Non hai il permesso'; end if;
  delete from public.channel_follows where source_id = source and target_id = target;
end $$;

-- La copia non passa dai freni di chi scrive (timeout, quarantena, modalità lenta) e non rimbalza.
create or replace function public.speak_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ch record; mem record; made timestamptz; prev timestamptz; wait integer;
begin
  if auth.uid() is null or coalesce(current_setting('prism.relay', true), '') = '1' then return new; end if;
  select c.server_id, coalesce(p.slowmode_seconds, 0) as slow into ch
    from public.channels c join public.channels p on p.id = coalesce(c.parent_id, c.id) where c.id = new.channel_id;
  if ch.server_id is null then return new; end if;
  select timeout_until, approved into mem from public.server_members where server_id = ch.server_id and user_id = auth.uid();
  if mem.timeout_until is not null and mem.timeout_until > now() then
    raise exception 'Sei in pausa fino alle %', to_char(mem.timeout_until at time zone 'Europe/Rome', 'DD/MM HH24:MI');
  end if;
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

create function public.relay_announcement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare f record; sname text;
begin
  if coalesce(current_setting('prism.relay', true), '') = '1' then return new; end if;
  if not exists (select 1 from public.channel_follows where source_id = new.channel_id) then return new; end if;
  select s.name into sname from public.channels c join public.servers s on s.id = c.server_id where c.id = new.channel_id and c.is_community and s.is_public;
  if sname is null then return new; end if;
  perform set_config('prism.relay', '1', true);
  for f in select target_id from public.channel_follows where source_id = new.channel_id loop
    insert into public.messages (channel_id, author_id, content) values (f.target_id, new.author_id, left('📢 **' || sname || '** · ' || new.content, 4000));
  end loop;
  perform set_config('prism.relay', '', true);
  return new;
end $$;
revoke all on function public.relay_announcement() from public, anon, authenticated;
create trigger messages_relay after insert on public.messages for each row execute function public.relay_announcement();

-- Domande di benvenuto: le risposte possono dare un ruolo (mai uno con permessi).
create table public.welcome_questions (
  id        uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers on delete cascade,
  question  text not null check (char_length(trim(question)) between 1 and 100),
  position  integer not null default 0,
  unique (server_id, id)
);
create table public.welcome_answers (
  id          uuid primary key default gen_random_uuid(),
  server_id   uuid not null,
  question_id uuid not null,
  label       text not null check (char_length(trim(label)) between 1 and 60),
  role_id     uuid references public.server_roles on delete set null,
  position    integer not null default 0,
  foreign key (server_id, question_id) references public.welcome_questions (server_id, id) on delete cascade
);
alter table public.welcome_questions enable row level security;
alter table public.welcome_answers enable row level security;
revoke all on public.welcome_questions, public.welcome_answers from anon, authenticated;
grant select on public.welcome_questions, public.welcome_answers to authenticated;
create policy "vedo le domande" on public.welcome_questions for select to authenticated using (public.is_member(server_id));
create policy "vedo le risposte" on public.welcome_answers for select to authenticated using (public.is_member(server_id));

-- data = [{question, answers: [{label, role_id|null}]}], sostituisce tutto.
create function public.save_welcome(sid uuid, data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare q jsonb; a jsonb; qid uuid; i integer := 0; j integer; rid uuid;
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario'; end if;
  if jsonb_typeof(data) <> 'array' or jsonb_array_length(data) > 5 then raise exception 'Massimo 5 domande'; end if;
  delete from public.welcome_questions where server_id = sid;
  for q in select * from jsonb_array_elements(data) loop
    if jsonb_array_length(coalesce(q -> 'answers', '[]')) not between 2 and 6 then raise exception 'Ogni domanda ha da 2 a 6 risposte'; end if;
    insert into public.welcome_questions (server_id, question, position) values (sid, q ->> 'question', i) returning id into qid;
    j := 0;
    for a in select * from jsonb_array_elements(q -> 'answers') loop
      rid := nullif(a ->> 'role_id', '')::uuid;
      if rid is not null and not exists (select 1 from public.server_roles r where r.id = rid and r.server_id = sid
          and not (r.can_manage_channels or r.can_pin or r.can_kick or r.can_ban or r.can_timeout or r.can_delete or r.can_view_log)) then
        raise exception 'Le risposte non possono dare ruoli con permessi';
      end if;
      insert into public.welcome_answers (server_id, question_id, label, role_id, position) values (sid, qid, a ->> 'label', rid, j);
      j := j + 1;
    end loop;
    i := i + 1;
  end loop;
end $$;

create function public.answer_welcome(sid uuid, answer_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  if not public.is_member(sid) then raise exception 'Non sei in questo server'; end if;
  for a in select distinct on (question_id) role_id from public.welcome_answers
           where server_id = sid and id = any (answer_ids) and role_id is not null loop
    insert into public.member_roles (server_id, user_id, role_id) values (sid, auth.uid(), a.role_id) on conflict do nothing;
  end loop;
  update public.server_members set welcomed = true where server_id = sid and user_id = auth.uid();
end $$;

-- Livelli: un po' di esperienza al minuto per chi scrive.
create table public.member_xp (
  server_id uuid not null references public.servers on delete cascade,
  user_id   uuid not null references public.profiles on delete cascade,
  xp        integer not null default 0,
  last_at   timestamptz not null default now(),
  primary key (server_id, user_id)
);
alter table public.member_xp enable row level security;
revoke all on public.member_xp from anon, authenticated;
grant select on public.member_xp to authenticated;
create policy "vedo i livelli" on public.member_xp for select to authenticated using (public.is_member(server_id));

create function public.set_levels(sid uuid, on_ boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario'; end if;
  update public.servers set levels_enabled = on_ where id = sid;
end $$;

create function public.give_xp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if coalesce(current_setting('prism.relay', true), '') = '1' then return new; end if;
  select c.server_id into sid from public.channels c join public.servers s on s.id = c.server_id where c.id = new.channel_id and s.levels_enabled;
  if sid is null or not exists (select 1 from public.server_members where server_id = sid and user_id = new.author_id) then return new; end if;
  insert into public.member_xp (server_id, user_id, xp) values (sid, new.author_id, 15 + floor(random() * 11)::integer)
    on conflict (server_id, user_id) do update set xp = public.member_xp.xp + 15 + floor(random() * 11)::integer, last_at = now()
    where public.member_xp.last_at < now() - interval '60 seconds';
  return new;
end $$;
revoke all on function public.give_xp() from public, anon, authenticated;
create trigger messages_xp after insert on public.messages for each row execute function public.give_xp();

-- Modelli: una copia di canali e ruoli, senza messaggi né membri. Chi ha il codice crea un server uguale.
create table public.server_templates (
  code       text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  name       text not null check (char_length(trim(name)) between 1 and 50),
  data       jsonb not null,
  created_by uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.server_templates enable row level security;
revoke all on public.server_templates from anon, authenticated;
grant select on public.server_templates to authenticated;
create policy "vedo i miei modelli" on public.server_templates for select to authenticated using (created_by = auth.uid());

create function public.make_template(sid uuid, tname text) returns text
language plpgsql security definer set search_path = '' as $$
declare d jsonb; c text;
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario'; end if;
  if (select count(*) from public.server_templates where created_by = auth.uid()) >= 5 then raise exception 'Massimo 5 modelli: eliminane uno'; end if;
  d := jsonb_build_object(
    'channels', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'kind', kind, 'community', is_community) order by position)
                          from public.channels where server_id = sid and kind in ('text', 'voice', 'forum') and parent_id is null and not is_private), '[]'),
    'roles', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'color', color, 'channels', can_manage_channels, 'pin', can_pin, 'kick', can_kick,
                          'ban', can_ban, 'timeout', can_timeout, 'delete', can_delete, 'log', can_view_log) order by created_at)
                       from public.server_roles where server_id = sid), '[]'));
  insert into public.server_templates (name, data, created_by) values (trim(tname), d, auth.uid()) returning code into c;
  return c;
end $$;

create function public.delete_template(tcode text) returns void
language sql security definer set search_path = '' as $$
  delete from public.server_templates where code = tcode and created_by = auth.uid()
$$;

create function public.create_from_template(tcode text, server_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t record; sid uuid; ch jsonb; r jsonb;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  select * into t from public.server_templates where code = lower(trim(tcode));
  if t.code is null then raise exception 'Modello non trovato'; end if;
  if (select count(*) from public.servers where owner_id = auth.uid() and not is_official) >= 3 then
    raise exception 'Hai già 3 server: eliminane uno per crearne un altro';
  end if;
  insert into public.servers (name, owner_id) values (trim(server_name), auth.uid()) returning id into sid;
  insert into public.server_members (server_id, user_id, welcomed) values (sid, auth.uid(), true);
  for ch in select * from jsonb_array_elements(t.data -> 'channels') loop
    insert into public.channels (server_id, name, kind, is_community) values (sid, ch ->> 'name', ch ->> 'kind', coalesce((ch ->> 'community')::boolean, false));
  end loop;
  if not exists (select 1 from public.channels where server_id = sid) then
    insert into public.channels (server_id, name, kind) values (sid, 'generale', 'text');
  end if;
  for r in select * from jsonb_array_elements(t.data -> 'roles') loop
    insert into public.server_roles (server_id, name, color, can_manage_channels, can_pin, can_kick, can_ban, can_timeout, can_delete, can_view_log)
      values (sid, r ->> 'name', r ->> 'color', (r ->> 'channels')::boolean, (r ->> 'pin')::boolean, (r ->> 'kick')::boolean,
              (r ->> 'ban')::boolean, (r ->> 'timeout')::boolean, (r ->> 'delete')::boolean, (r ->> 'log')::boolean);
  end loop;
  return sid;
end $$;

grant execute on function public.set_server_public(uuid, boolean, text), public.public_servers(text), public.join_public(uuid),
  public.set_invite_code(uuid, text), public.announcement_channels(text), public.follow_channel(uuid, uuid), public.unfollow_channel(uuid, uuid),
  public.save_welcome(uuid, jsonb), public.answer_welcome(uuid, uuid[]), public.set_levels(uuid, boolean),
  public.make_template(uuid, text), public.delete_template(text), public.create_from_template(text, text) to authenticated;
