-- Thread e forum: un thread è un canale con un genitore, così messaggi, reazioni, non letti e permessi valgono già.
alter table public.channels drop constraint channels_kind_check;
alter table public.channels
  add column parent_id uuid references public.channels on delete cascade,
  add column from_message uuid references public.messages on delete set null,
  add column created_by uuid references public.profiles on delete set null,
  add constraint channels_kind_check check (kind in ('text', 'voice', 'forum', 'thread')),
  add constraint channels_thread_check check ((kind = 'thread') = (parent_id is not null));
create index on public.channels (parent_id);

-- Un thread si vede se si vede il suo canale.
create or replace function public.can_access_channel(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.channels c join public.channels p on p.id = coalesce(c.parent_id, c.id)
                 where c.id = cid and public.sees_channel(p.server_id, p.is_private, p.allowed_role_ids, p.allowed_user_ids))
$$;
drop policy "vedo i canali" on public.channels;
create policy "vedo i canali" on public.channels for select to authenticated
  using (case when parent_id is null then public.sees_channel(server_id, is_private, allowed_role_ids, allowed_user_ids)
              else public.can_access_channel(parent_id) end);

create function public.create_thread(parent uuid, title text, message uuid default null, body text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare channel public.channels; tid uuid;
begin
  select * into channel from public.channels where id = parent;
  if channel.id is null or not public.can_access_channel(parent) or channel.kind not in ('text', 'forum') then
    raise exception 'Qui non si possono aprire thread';
  end if;
  if channel.kind = 'forum' and coalesce(trim(body), '') = '' then raise exception 'Scrivi il testo del post'; end if;
  if message is not null then
    if not exists (select 1 from public.messages m where m.id = message and m.channel_id = parent) then
      raise exception 'Messaggio non valido';
    end if;
    select id into tid from public.channels where from_message = message;
    if tid is not null then return tid; end if;
  end if;
  if (select count(*) from public.channels where created_by = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Troppi thread in poco tempo';
  end if;
  insert into public.channels (server_id, name, kind, parent_id, from_message, created_by)
    values (channel.server_id, left(trim(title), 50), 'thread', parent, message, auth.uid()) returning id into tid;
  if coalesce(trim(body), '') <> '' then
    insert into public.messages (channel_id, author_id, content) values (tid, auth.uid(), trim(body));
  end if;
  return tid;
end $$;
revoke execute on function public.create_thread(uuid, text, uuid, text) from public, anon;
grant execute on function public.create_thread(uuid, text, uuid, text) to authenticated;

grant delete on public.channels to authenticated;
create policy "chiudo i thread" on public.channels for delete to authenticated
  using (kind = 'thread' and public.can_access_channel(id) and (created_by = auth.uid() or public.has_permission(server_id, 'channels')));

-- Nel forum si scrive solo dentro i post.
create policy "niente messaggi sciolti nel forum" on public.messages as restrictive for insert to authenticated
  with check (not exists (select 1 from public.channels c where c.id = channel_id and c.kind = 'forum'));

-- Webhook: programmi esterni scrivono in un canale con un indirizzo segreto. Li gestisce solo il proprietario.
create table public.webhooks (
  id         uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels on delete cascade,
  name       text not null check (char_length(trim(name)) between 1 and 32),
  token      uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create function public.owns_channel(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.channels c where c.id = cid and c.kind = 'text' and public.is_owner(c.server_id))
$$;
alter table public.webhooks enable row level security;
revoke all on public.webhooks from anon, authenticated;
grant select, delete on public.webhooks to authenticated;
grant insert (channel_id, name) on public.webhooks to authenticated;
create policy "il proprietario gestisce i webhook" on public.webhooks for all to authenticated
  using (public.owns_channel(channel_id)) with check (public.owns_channel(channel_id));

-- Scritti solo dalla funzione `webhook`: nessun client può fingersi un bot.
alter table public.messages
  add column bot_name text,
  add column webhook_id uuid references public.webhooks on delete set null;
create index on public.messages (webhook_id, created_at) where webhook_id is not null;

-- Non letti: anche i thread, e i messaggi dei bot contano pure per il proprietario.
create or replace function public.unread_summary() returns table (channel text, unread bigint, mentions bigint)
language sql stable security invoker set search_path = '' as $$
  with me as (
    select id, '(^|[^[:alnum:]_])@' || regexp_replace(username, '([^[:alnum:]_ ])', '\\\1', 'g') || '($|[^[:alnum:]_])' as pattern
    from public.profiles where id = auth.uid()
  )
  select c.id::text, count(*), count(*) filter (where m.content ~* me.pattern)
  from me
  join public.server_members s on s.user_id = me.id
  join public.channels c on c.server_id = s.server_id and c.kind in ('text', 'thread')
  left join public.channel_reads r on r.user_id = me.id and r.channel = c.id::text
  join public.messages m on m.channel_id = c.id and (m.author_id <> me.id or m.bot_name is not null)
    and m.created_at > coalesce(r.read_at, s.joined_at)
  group by c.id
  union all
  select 'dm-' || d.author_id, count(*), count(*)
  from public.direct_messages d
  left join public.channel_reads r on r.user_id = auth.uid() and r.channel = 'dm-' || d.author_id
  where d.recipient_id = auth.uid() and d.created_at > coalesce(r.read_at, '-infinity')
  group by d.author_id
$$;
