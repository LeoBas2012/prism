-- 0.4.0 fase 2: ultimo letto per conversazione. La chiave è l'id del canale, o "dm-<utente>".
create table public.channel_reads (
  user_id uuid not null references public.profiles on delete cascade,
  channel text not null,
  read_at timestamptz not null default now(),
  primary key (user_id, channel)
);
alter table public.channel_reads enable row level security;
revoke all on public.channel_reads from anon, authenticated;
grant select on public.channel_reads to authenticated;
create policy "vedo le mie letture" on public.channel_reads for select to authenticated using (user_id = auth.uid());

-- Ciò che c'era prima dell'aggiornamento risulta già letto.
insert into public.channel_reads (user_id, channel)
  select m.user_id, c.id::text from public.server_members m join public.channels c using (server_id)
  union select recipient_id, 'dm-' || author_id from public.direct_messages;

-- Si scrive solo da qui: ora del server, e solo per conversazioni esistenti.
create function public.mark_read(conversation text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not (
    exists (select 1 from public.channels c where c.id::text = conversation and public.can_access_channel(c.id))
    or exists (select 1 from public.profiles p where 'dm-' || p.id = conversation)) then
    raise exception 'Conversazione non valida';
  end if;
  insert into public.channel_reads (user_id, channel) values (auth.uid(), conversation)
  on conflict (user_id, channel) do update set read_at = now();
end $$;

-- Non letti e menzioni. Security invoker: valgono le policy, quindi niente canali privati altrui.
create function public.unread_summary() returns table (channel text, unread bigint, mentions bigint)
language sql stable security invoker set search_path = '' as $$
  with me as (
    select id, '(^|[^[:alnum:]_])@' || regexp_replace(username, '([^[:alnum:]_ ])', '\\\1', 'g') || '($|[^[:alnum:]_])' as pattern
    from public.profiles where id = auth.uid()
  )
  select c.id::text, count(*), count(*) filter (where m.content ~* me.pattern)
  from me
  join public.server_members s on s.user_id = me.id
  join public.channels c on c.server_id = s.server_id and c.kind = 'text'
  left join public.channel_reads r on r.user_id = me.id and r.channel = c.id::text
  join public.messages m on m.channel_id = c.id and m.author_id <> me.id and m.created_at > coalesce(r.read_at, s.joined_at)
  group by c.id
  union all
  select 'dm-' || d.author_id, count(*), count(*)
  from public.direct_messages d
  left join public.channel_reads r on r.user_id = auth.uid() and r.channel = 'dm-' || d.author_id
  where d.recipient_id = auth.uid() and d.created_at > coalesce(r.read_at, '-infinity')
  group by d.author_id
$$;

revoke execute on function public.mark_read(text), public.unread_summary() from public, anon;
grant execute on function public.mark_read(text), public.unread_summary() to authenticated;
