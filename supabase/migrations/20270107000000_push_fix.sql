-- Correzione di push_targets: le variabili del messaggio erano un solo record con colonne diverse tra messaggi e privati.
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
             left(regexp_replace(regexp_replace(m_content, '!?\[([^\]]*)\]\([^)]*\)', '\1', 'g'), '\s+', ' ', 'g'), 120),
             case when dm then 'dm-' || m_author::text else m_channel::text end
      from public.push_subscriptions s where s.user_id = r.uid;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
revoke all on function public.push_targets(uuid, boolean) from public, anon, authenticated;
