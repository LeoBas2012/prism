-- Bot utili: giochi, promemoria, notizie, moderazione e bot creati da Gemini.
-- Le tabelle sono chiuse ai client: le legge e scrive solo la funzione `bots` (con la chiave di servizio).

create table public.server_bots (
  id         uuid primary key default gen_random_uuid(),
  server_id  uuid not null references public.servers on delete cascade,
  channel_id uuid references public.channels on delete cascade,
  kind       text not null check (char_length(kind) between 1 and 30),
  config     jsonb not null default '{}',
  state      jsonb not null default '{}',
  next_at    timestamptz,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index on public.server_bots (server_id, kind);
create index on public.server_bots (next_at) where next_at is not null;
-- Una partita per canale e una sola impostazione per server (benvenuto, filtro, log, coda).
create unique index on public.server_bots (channel_id, kind) where kind like 'game:%';
create unique index on public.server_bots (server_id, kind) where kind in ('welcome', 'filter', 'log', 'coda');
create index on public.server_bots (kind, (config ->> 'message_id')) where kind = 'reactionrole';
alter table public.server_bots enable row level security;
revoke all on public.server_bots from anon, authenticated;

create table public.bot_scores (
  server_id uuid not null references public.servers on delete cascade,
  user_id   uuid not null references public.profiles on delete cascade,
  points    int not null default 0,
  primary key (server_id, user_id)
);
alter table public.bot_scores enable row level security;
revoke all on public.bot_scores from anon, authenticated;

-- I bot scritti da Gemini: una descrizione e un comando, validi per tutti i membri del server.
create table public.custom_bots (
  id           uuid primary key default gen_random_uuid(),
  server_id    uuid not null references public.servers on delete cascade,
  name         text not null check (char_length(name) between 1 and 24),
  command      text not null check (command ~ '^[a-z0-9]{2,20}$'),
  instructions text not null check (char_length(instructions) between 1 and 800),
  created_by   uuid references public.profiles on delete set null,
  created_at   timestamptz not null default now(),
  unique (server_id, command)
);
alter table public.custom_bots enable row level security;
revoke all on public.custom_bots from anon, authenticated;
grant select (id, server_id, name, command) on public.custom_bots to authenticated;
create policy "vedo i bot del server" on public.custom_bots for select to authenticated using (public.is_member(server_id));

create table public.bot_requests (
  message_id uuid primary key,
  user_id    uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.bot_requests (user_id, created_at);
alter table public.bot_requests enable row level security;
revoke all on public.bot_requests from anon, authenticated;

create function public.bot_add_points(sid uuid, uid uuid, n int) returns int
language sql security definer set search_path = '' as $$
  insert into public.bot_scores as s (server_id, user_id, points) values (sid, uid, n)
  on conflict (server_id, user_id) do update set points = s.points + n returning s.points
$$;

-- Prende i lavori in scadenza e li "prenota" per 5 minuti, così due giri contemporanei non li fanno due volte.
create function public.bot_claim_due(n int) returns setof public.server_bots
language sql security definer set search_path = '' as $$
  update public.server_bots set next_at = now() + interval '5 minutes'
  where id in (select id from public.server_bots where next_at <= now() order by next_at limit n for update skip locked)
  returning *
$$;

-- Un messaggio "bot" nel canale, a nome del proprietario (come fanno i webhook). Non deve mai far fallire chi lo chiama.
create function public.bot_say(cid uuid, who text, body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.messages (channel_id, author_id, content, bot_name)
  select c.id, s.owner_id, left(body, 4000), who from public.channels c join public.servers s on s.id = c.server_id where c.id = cid;
exception when others then null;
end $$;
revoke execute on function public.bot_add_points(uuid, uuid, int), public.bot_claim_due(int), public.bot_say(uuid, text, text) from public, anon, authenticated;

-- Benvenuto ai nuovi membri.
create function public.bot_welcome() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.server_bots; who text;
begin
  select * into b from public.server_bots where server_id = new.server_id and kind = 'welcome';
  if found and b.channel_id is not null then
    select username into who from public.profiles where id = new.user_id;
    perform public.bot_say(b.channel_id, 'Benvenuto', replace(coalesce(nullif(b.config ->> 'text', ''), 'Benvenuto/a {nome}! 👋'), '{nome}', '@' || who));
  end if;
  return null;
end $$;
create trigger bot_welcome after insert on public.server_members for each row execute function public.bot_welcome();

-- Filtro: parole vietate e messaggi a raffica. Il proprietario non è mai bloccato.
create function public.bot_filter() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid; boss uuid; b public.server_bots; w text;
begin
  if new.bot_name is not null or new.webhook_id is not null then return new; end if;
  select c.server_id, s.owner_id into sid, boss from public.channels c join public.servers s on s.id = c.server_id where c.id = new.channel_id;
  if sid is null or new.author_id = boss then return new; end if;
  select * into b from public.server_bots where server_id = sid and kind = 'filter';
  if not found then return new; end if;
  for w in select jsonb_array_elements_text(coalesce(b.config -> 'words', '[]')) loop
    if lower(new.content) ~ ('\m' || regexp_replace(lower(w), '([^[:alnum:] ])', '\\\1', 'g') || '\M') then
      raise exception 'Messaggio bloccato dal filtro del server';
    end if;
  end loop;
  if TG_OP = 'INSERT' and coalesce((b.config ->> 'spam')::boolean, false)
     and (select count(*) from public.messages where channel_id = new.channel_id and author_id = new.author_id and created_at > now() - interval '10 seconds') >= 5 then
    raise exception 'Stai scrivendo troppo in fretta';
  end if;
  return new;
end $$;
create trigger bot_filter before insert or update of content on public.messages for each row execute function public.bot_filter();

-- Registro delle modifiche a canali e ruoli.
create function public.bot_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid; b public.server_bots; who text; line text; nm text; nm2 text; uname text;
begin
  if TG_TABLE_NAME = 'member_roles' then
    if TG_OP = 'INSERT' then sid := new.server_id; else sid := old.server_id; end if;
  elsif TG_OP = 'DELETE' then sid := old.server_id;
  else sid := new.server_id; end if;
  -- Se il server è in eliminazione non c'è nulla da annotare (e i messaggi non si potrebbero salvare).
  if not exists (select 1 from public.servers where id = sid) then return null; end if;
  select * into b from public.server_bots where server_id = sid and kind = 'log';
  if not found or b.channel_id is null then return null; end if;
  select username into who from public.profiles where id = auth.uid();
  who := coalesce(who, 'Qualcuno');

  if TG_TABLE_NAME = 'channels' then
    if TG_OP = 'INSERT' then line := format('📁 %s ha creato il canale **#%s**', who, new.name);
    elsif TG_OP = 'DELETE' then
      if old.id = b.channel_id then return null; end if;
      line := format('🗑️ %s ha eliminato il canale **#%s**', who, old.name);
    elsif old.name <> new.name then line := format('✏️ %s ha rinominato **#%s** in **#%s**', who, old.name, new.name);
    end if;
  elsif TG_TABLE_NAME = 'server_roles' then
    if TG_OP = 'INSERT' then line := format('🏷️ %s ha creato il ruolo **%s**', who, new.name);
    elsif TG_OP = 'DELETE' then line := format('🗑️ %s ha eliminato il ruolo **%s**', who, old.name);
    elsif old.name <> new.name then line := format('✏️ %s ha rinominato il ruolo **%s** in **%s**', who, old.name, new.name);
    end if;
  else
    if TG_OP = 'INSERT' then select name into nm from public.server_roles where id = new.role_id; select username into uname from public.profiles where id = new.user_id;
    else
      select name into nm from public.server_roles where id = old.role_id;
      select username into uname from public.profiles where id = old.user_id;
      -- Ruolo eliminato o membro uscito: non è una scelta di qualcuno.
      if nm is null or not exists (select 1 from public.server_members where server_id = old.server_id and user_id = old.user_id) then return null; end if;
    end if;
    line := format('%s %s ha %s il ruolo **%s** %s @%s', case when TG_OP = 'INSERT' then '🎖️' else '➖' end, who, case when TG_OP = 'INSERT' then 'dato' else 'tolto' end, nm, 'a', uname);
  end if;
  if line is not null then perform public.bot_say(b.channel_id, 'Registro', line); end if;
  return null;
end $$;
create trigger bot_log after insert or update of name or delete on public.channels for each row execute function public.bot_log();
create trigger bot_log after insert or update of name or delete on public.server_roles for each row execute function public.bot_log();
create trigger bot_log after insert or delete on public.member_roles for each row execute function public.bot_log();

-- Ruoli con una reazione: chi mette l'emoji su un certo messaggio prende il ruolo, chi la toglie lo perde.
create function public.bot_reaction_role() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.server_bots; mid uuid; em text; uid uuid; rid uuid;
begin
  if TG_OP = 'INSERT' then mid := new.message_id; em := new.emoji; uid := new.user_id;
  else mid := old.message_id; em := old.emoji; uid := old.user_id; end if;
  if mid is null then return null; end if;
  select * into b from public.server_bots where kind = 'reactionrole' and config ->> 'message_id' = mid::text and config ->> 'emoji' = em limit 1;
  if not found then return null; end if;
  rid := (b.config ->> 'role_id')::uuid;
  if TG_OP = 'INSERT' then
    insert into public.member_roles (server_id, user_id, role_id)
    select b.server_id, uid, rid
    where exists (select 1 from public.server_members where server_id = b.server_id and user_id = uid)
      and exists (select 1 from public.server_roles where id = rid and server_id = b.server_id)
    on conflict do nothing;
  else delete from public.member_roles where user_id = uid and role_id = rid;
  end if;
  return null;
end $$;
create trigger bot_reaction_role after insert or delete on public.message_reactions for each row execute function public.bot_reaction_role();

-- Ogni minuto sveglia i bot che devono parlare da soli (promemoria, notizie, compleanni…).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('prism-bot-tick', '* * * * *', $$select net.http_post(url := 'https://kvppbuqwtjylbronxjkh.supabase.co/functions/v1/bots-tick', headers := '{"Content-Type": "application/json"}'::jsonb, body := '{}'::jsonb)$$);
select cron.schedule('prism-bot-pulizia', '17 3 * * *', $$delete from public.bot_requests where created_at < now() - interval '1 day'$$);
