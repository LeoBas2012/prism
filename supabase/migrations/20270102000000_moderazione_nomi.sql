-- Chi è stato espulso o bandito non si vede più tra i profili: il registro tiene il nome di quando è successo.
alter table public.mod_log add column target_name text not null default '';
alter table public.server_bans add column username text not null default '';

create or replace function public.log_action(sid uuid, target uuid, what text, note text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.mod_log (server_id, actor_id, target_id, target_name, action, detail)
  values (sid, auth.uid(), target, coalesce((select username from public.profiles where id = target), ''), what, left(note, 300))
$$;

create or replace function public.ban_member(sid uuid, uid uuid, why text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_target(sid, uid, 'ban');
  insert into public.server_bans (server_id, user_id, banned_by, reason, username)
    values (sid, uid, auth.uid(), coalesce(left(why, 200), ''), coalesce((select username from public.profiles where id = uid), ''))
    on conflict (server_id, user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by;
  delete from public.server_members where server_id = sid and user_id = uid;
  perform public.log_action(sid, uid, 'ban', why);
end $$;

-- Anche i messaggi tolti da altri tengono il nome dell'autore.
create or replace function public.log_removed_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is not null and auth.uid() <> old.author_id and pg_trigger_depth() = 1 then
    select server_id into sid from public.channels where id = old.channel_id;
    if sid is not null then
      insert into public.mod_log (server_id, actor_id, target_id, target_name, action, detail)
        values (sid, auth.uid(), old.author_id, coalesce((select username from public.profiles where id = old.author_id), ''), 'delete_message', left(old.content, 200));
    end if;
  end if;
  return old;
end $$;
