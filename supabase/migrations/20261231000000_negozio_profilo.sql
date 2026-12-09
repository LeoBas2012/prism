-- Negozio di temi e cornici (solo dati: colori e numeri), stato con scadenza, pronomi, cornice libera e distintivi guadagnati.

alter table public.profiles
  add column frame text not null default '' check (frame = '' or frame ~* '^(#[0-9a-f]{6},){1,3}#[0-9a-f]{6}(,spin)?$'),
  add column pronouns text not null default '' check (char_length(pronouns) <= 20),
  add column custom_status_until timestamptz;
grant update (frame, pronouns, custom_status_until) on public.profiles to authenticated;

-- Un oggetto del negozio non può contenere altro che colori e numeri: la forma si controlla qui, non solo nell'app.
create function public.shop_valid(kind text, data jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case kind
    when 'theme' then
      jsonb_typeof(data) = 'object'
      and (select array_agg(k order by k) from jsonb_object_keys(data) k) = array['accent', 'from', 'glass', 'tint', 'to']
      and data->>'accent' ~ '^#[0-9a-fA-F]{6}$'
      and data->>'from' ~ '^#[0-9a-fA-F]{6}$'
      and data->>'to' ~ '^#[0-9a-fA-F]{6}$'
      and jsonb_typeof(data->'tint') = 'string'
      and (data->>'tint' = '' or data->>'tint' ~ '^#[0-9a-fA-F]{6}$')
      and jsonb_typeof(data->'glass') = 'number'
      and case when data->>'glass' ~ '^[0-9]{1,3}$' then (data->>'glass')::int <= 100 else false end
    when 'frame' then
      jsonb_typeof(data) = 'object'
      and (select count(*) from jsonb_object_keys(data) k where k not in ('colors', 'spin')) = 0
      and jsonb_typeof(data->'colors') = 'array'
      and jsonb_array_length(data->'colors') between 2 and 4
      and not exists (select 1 from jsonb_array_elements(data->'colors') c where jsonb_typeof(c) <> 'string' or (c #>> '{}') !~ '^#[0-9a-fA-F]{6}$')
      and coalesce(jsonb_typeof(data->'spin'), 'boolean') = 'boolean'
    else false end, false)
$$;

create table public.shop_items (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('theme', 'frame')),
  name        text not null check (char_length(trim(name)) between 2 and 30),
  description text not null default '' check (char_length(description) <= 120),
  data        jsonb not null,
  -- Null = oggetto di Prism. Se l'autore se ne va, l'oggetto resta.
  author_id   uuid default auth.uid() references public.profiles on delete set null,
  -- Falso: tema importato, lo vede solo chi l'ha importato.
  is_public   boolean not null default true,
  hidden      boolean not null default false,
  installs    integer not null default 0,
  created_at  timestamptz not null default now(),
  check (public.shop_valid(kind, data))
);
create index on public.shop_items (kind, installs desc);
alter table public.shop_items enable row level security;
revoke all on public.shop_items from anon, authenticated;
grant select on public.shop_items to authenticated;
grant insert (kind, name, description, data, is_public) on public.shop_items to authenticated;
grant delete on public.shop_items to authenticated;

create policy "vedo il negozio" on public.shop_items for select to authenticated
  using ((is_public and not hidden) or author_id = auth.uid());
create policy "pubblico il mio" on public.shop_items for insert to authenticated
  with check (author_id = auth.uid());
create policy "tolgo il mio" on public.shop_items for delete to authenticated
  using (author_id = auth.uid());

-- Non si riempie il negozio: 30 oggetti a testa.
create function public.shop_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.shop_items where author_id = new.author_id) >= 30 then
    raise exception 'Hai già 30 oggetti: eliminane uno prima di aggiungerne altri';
  end if;
  return new;
end $$;
create trigger shop_limit before insert on public.shop_items
  for each row when (new.author_id is not null) execute function public.shop_limit();
revoke all on function public.shop_limit() from public, anon, authenticated;

-- La libreria di ognuno, uguale su ogni dispositivo.
create table public.shop_installs (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  item_id uuid not null references public.shop_items on delete cascade,
  primary key (user_id, item_id)
);
alter table public.shop_installs enable row level security;
revoke all on public.shop_installs from anon, authenticated;
grant select, delete on public.shop_installs to authenticated;
create policy "la mia libreria" on public.shop_installs for select to authenticated using (user_id = auth.uid());
create policy "tolgo dalla mia libreria" on public.shop_installs for delete to authenticated using (user_id = auth.uid());

-- Installare due volte non conta due volte.
create function public.shop_install(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare added integer;
begin
  if auth.uid() is null then raise exception 'Accedi per installare'; end if;
  if not exists (select 1 from public.shop_items where id = item and ((is_public and not hidden) or author_id = auth.uid())) then
    raise exception 'Oggetto non trovato';
  end if;
  insert into public.shop_installs (user_id, item_id) values (auth.uid(), item) on conflict do nothing;
  get diagnostics added = row_count;
  if added > 0 then update public.shop_items set installs = installs + 1 where id = item; end if;
end $$;
revoke all on function public.shop_install(uuid) from public, anon;
grant execute on function public.shop_install(uuid) to authenticated;

-- Distintivi guadagnati, calcolati al momento: niente da tenere aggiornato.
create function public.badges_of(uid uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_remove(array[
    case when (select created_at from auth.users where id = uid) < '2027-03-01' then 'pioniere' end,
    case when (select created_at from auth.users where id = uid) < now() - interval '30 days' then 'veterano' end,
    case when exists (select 1 from public.servers where owner_id = uid) then 'costruttore' end,
    case when (select count(*) from (select 1 from public.messages where author_id = uid limit 500) m) >= 500 then 'chiacchierone' end,
    case when exists (select 1 from public.shop_items where author_id = uid and is_public) then 'creatore' end
  ], null), '{}')
$$;
revoke all on function public.badges_of(uuid) from public, anon;
grant execute on function public.badges_of(uuid) to authenticated;

-- Oggetti di Prism, per non aprire un negozio vuoto.
insert into public.shop_items (kind, name, description, data, author_id) values
  ('theme', 'Aurora boreale', 'Verdi e viola come il cielo del nord', '{"accent":"#34d399","tint":"#1f2a2a","glass":45,"from":"#064e3b","to":"#1e1b4b"}', null),
  ('theme', 'Tramonto a Roma', 'Arancio caldo che sfuma nel viola', '{"accent":"#fb923c","tint":"#2a1f1f","glass":45,"from":"#7c2d12","to":"#4a044e"}', null),
  ('theme', 'Oceano profondo', 'Blu freddo, quasi nero in fondo', '{"accent":"#38bdf8","tint":"#1c2530","glass":50,"from":"#0c4a6e","to":"#020617"}', null),
  ('theme', 'Ciliegio', 'Rosa e notte', '{"accent":"#f472b6","tint":"#2a1f26","glass":45,"from":"#831843","to":"#1e1b4b"}', null),
  ('theme', 'Foresta di notte', 'Verde muschio su fondo scuro', '{"accent":"#86efac","tint":"#1f261f","glass":40,"from":"#14532d","to":"#0a0a0a"}', null),
  ('theme', 'Carbone', 'Grigi sobri, pannelli quasi pieni', '{"accent":"#e4e4e7","tint":"#1a1a1a","glass":30,"from":"#27272a","to":"#09090b"}', null),
  ('theme', 'Lavanda', 'Viola chiaro e morbido', '{"accent":"#c4b5fd","tint":"#25222e","glass":50,"from":"#4c1d95","to":"#1e293b"}', null),
  ('theme', 'Miele', 'Ambra e marrone', '{"accent":"#fbbf24","tint":"#2a2519","glass":45,"from":"#78350f","to":"#1c1917"}', null),
  ('theme', 'Ghiaccio', 'Ciano trasparente', '{"accent":"#67e8f9","tint":"#1c2a2e","glass":55,"from":"#155e75","to":"#0f172a"}', null),
  ('theme', 'Vulcano', 'Rosso brace su nero', '{"accent":"#f87171","tint":"#2a1c1c","glass":40,"from":"#7f1d1d","to":"#0c0a09"}', null),
  ('theme', 'Codice verde', 'Verde terminale, quasi senza vetro', '{"accent":"#4ade80","tint":"#101a10","glass":30,"from":"#052e16","to":"#000000"}', null),
  ('theme', 'Zucchero filato', 'Rosa e ciano, il più trasparente', '{"accent":"#f0abfc","tint":"#2a2230","glass":60,"from":"#86198f","to":"#0e7490"}', null),
  ('frame', 'Oro liquido', 'Anello dorato fermo', '{"colors":["#fde68a","#d97706","#fde68a"],"spin":false}', null),
  ('frame', 'Neon rosa', 'Rosa, viola e ciano che girano', '{"colors":["#f472b6","#8b5cf6","#22d3ee"],"spin":true}', null),
  ('frame', 'Aurora', 'Verde, azzurro e viola in movimento', '{"colors":["#34d399","#38bdf8","#a78bfa"],"spin":true}', null),
  ('frame', 'Rubino', 'Rosso intenso, fermo', '{"colors":["#fb7185","#9f1239"],"spin":false}', null),
  ('frame', 'Zaffiro', 'Blu che gira piano', '{"colors":["#60a5fa","#1e3a8a","#93c5fd"],"spin":true}', null),
  ('frame', 'Menta', 'Verde chiaro e smeraldo', '{"colors":["#a7f3d0","#059669"],"spin":false}', null),
  ('frame', 'Tramonto in spiaggia', 'Giallo, corallo e viola', '{"colors":["#fbbf24","#f43f5e","#7c3aed"],"spin":true}', null),
  ('frame', 'Argento', 'Metallo a quattro toni', '{"colors":["#f4f4f5","#71717a","#e4e4e7","#52525b"],"spin":false}', null),
  ('frame', 'Viola Prism', 'I colori di Prism', '{"colors":["#7b24ff","#22d3ee"],"spin":true}', null);
