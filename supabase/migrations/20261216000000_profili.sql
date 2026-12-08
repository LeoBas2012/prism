-- Banner, cornici, effetti, badge e tag del profilo; nickname, avatar e bio diversi per server.
alter table public.profiles
  add column banner_url text
    check (banner_url like 'https://%.supabase.co/storage/v1/object/public/attachments/avatars/' || id::text || '/%'),
  add column decoration text not null default '' check (decoration in ('', 'gold', 'rainbow', 'neon', 'fire', 'ice')),
  add column effect     text not null default '' check (effect in ('', 'sparkles', 'hearts', 'snow', 'confetti')),
  add column badge      text not null default '' check (char_length(badge) <= 8),
  add column tag        text not null default '' check (char_length(tag) <= 6);
grant update (banner_url, decoration, effect, badge, tag) on public.profiles to authenticated;

create table public.server_profiles (
  server_id  uuid not null,
  user_id    uuid not null default auth.uid(),
  nickname   text not null default '' check (nickname = '' or char_length(trim(nickname)) between 2 and 32),
  bio        text not null default '' check (char_length(bio) <= 300),
  avatar_url text check (avatar_url like 'https://%.supabase.co/storage/v1/object/public/attachments/avatars/' || user_id::text || '/%'),
  primary key (server_id, user_id),
  -- Chi esce o viene espulso perde anche il profilo di quel server.
  foreign key (server_id, user_id) references public.server_members on delete cascade
);
alter table public.server_profiles enable row level security;
revoke all on public.server_profiles from anon, authenticated;
grant select, delete on public.server_profiles to authenticated;
grant insert (server_id, user_id, nickname, bio, avatar_url) on public.server_profiles to authenticated;
-- server_id e user_id servono all'upsert; la policy impedisce di spostare la riga su altri.
grant update (server_id, user_id, nickname, bio, avatar_url) on public.server_profiles to authenticated;

create policy "vedo i profili del server" on public.server_profiles for select to authenticated
  using (public.is_member(server_id));
create policy "creo il mio" on public.server_profiles for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(server_id));
create policy "modifico il mio" on public.server_profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(server_id));
create policy "elimino il mio" on public.server_profiles for delete to authenticated
  using (user_id = auth.uid());

-- Un nickname non può spacciarsi per un altro utente.
create function public.check_nickname() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where lower(username) = lower(trim(new.nickname)) and id <> new.user_id) then
    raise exception 'Nickname già usato come nome di un altro utente';
  end if;
  return new;
end $$;
create trigger server_profiles_nickname before insert or update on public.server_profiles
  for each row execute function public.check_nickname();
