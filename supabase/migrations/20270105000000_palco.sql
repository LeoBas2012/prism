-- 0.9.0 parte 5: canali palco. Parlano solo chi sale sul palco; gli altri ascoltano e alzano la mano.

alter table public.channels add column is_stage boolean not null default false;

create function public.set_stage(cid uuid, on_ boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid; k text;
begin
  select server_id, kind into sid, k from public.channels where id = cid;
  if sid is null or not public.has_permission(sid, 'channels') then raise exception 'Non hai il permesso'; end if;
  if k <> 'voice' then raise exception 'Il palco è solo per i canali vocali'; end if;
  update public.channels set is_stage = on_ where id = cid;
  if not on_ then delete from public.stage_speakers where channel_id = cid; end if;
end $$;

create table public.stage_speakers (
  channel_id uuid not null references public.channels on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  speaker    boolean not null default false,
  hand       boolean not null default false,
  primary key (channel_id, user_id)
);
alter table public.stage_speakers enable row level security;
revoke all on public.stage_speakers from anon, authenticated;
grant select on public.stage_speakers to authenticated;
create policy "vedo il palco" on public.stage_speakers for select to authenticated using (public.can_access_channel(channel_id));

-- Alza o abbassa la mano.
create function public.stage_hand(cid uuid, up boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.channels where id = cid and is_stage) or not public.can_access_channel(cid) then raise exception 'Palco non disponibile'; end if;
  if up then
    insert into public.stage_speakers (channel_id, user_id, hand) values (cid, auth.uid(), true)
      on conflict (channel_id, user_id) do update set hand = true;
  else
    update public.stage_speakers set hand = false where channel_id = cid and user_id = auth.uid();
    delete from public.stage_speakers where channel_id = cid and user_id = auth.uid() and not speaker;
  end if;
end $$;

-- Chi gestisce i canali fa salire o scendere dal palco.
create function public.stage_set(cid uuid, uid uuid, on_ boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  select server_id into sid from public.channels where id = cid and is_stage;
  if sid is null or not public.has_permission(sid, 'channels') then raise exception 'Non hai il permesso'; end if;
  if not exists (select 1 from public.server_members where server_id = sid and user_id = uid) then raise exception 'Non è in questo server'; end if;
  if on_ then
    insert into public.stage_speakers (channel_id, user_id, speaker) values (cid, uid, true)
      on conflict (channel_id, user_id) do update set speaker = true, hand = false;
  else
    delete from public.stage_speakers where channel_id = cid and user_id = uid;
  end if;
end $$;

-- Per il token della voce: chi può parlare in questo canale.
create function public.can_speak(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.channels where id = cid and is_stage)
      or exists (select 1 from public.channels c where c.id = cid and public.has_permission(c.server_id, 'channels'))
      or exists (select 1 from public.stage_speakers where channel_id = cid and user_id = auth.uid() and speaker)
$$;

grant execute on function public.set_stage(uuid, boolean), public.stage_hand(uuid, boolean), public.stage_set(uuid, uuid, boolean), public.can_speak(uuid) to authenticated;
