-- Registrazione libera, ma con tetti: il progetto è uno solo e il piano gratuito si blocca oltre la quota.
drop trigger if exists require_invite on auth.users;
drop function if exists public.require_invite();
drop function if exists public.check_invite(text);

-- Tetto di account totali.
create function public.limit_accounts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from auth.users) >= 100 then
    raise exception 'Registrazioni chiuse: raggiunto il limite di account';
  end if;
  return new;
end $$;
create trigger limit_accounts before insert on auth.users
  for each row execute function public.limit_accounts();

-- Tetto di server per proprietario (CREATE OR REPLACE mantiene i permessi).
create or replace function public.create_server(server_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  if (select count(*) from public.servers where owner_id = auth.uid()) >= 3 then
    raise exception 'Hai già 3 server: eliminane uno per crearne un altro';
  end if;
  insert into public.servers (name, owner_id) values (trim(server_name), auth.uid()) returning id into sid;
  insert into public.server_members (server_id, user_id) values (sid, auth.uid());
  insert into public.channels (server_id, name, kind) values (sid, 'generale', 'text'), (sid, 'Lounge', 'voice');
  return sid;
end $$;

-- Tetto di spazio per account negli allegati (200 MB, avatar compresi).
create function public.limit_storage() returns trigger
language plpgsql security definer set search_path = '' as $$
declare used bigint;
begin
  if new.bucket_id <> 'attachments' or (storage.foldername(new.name))[2] is null then return new; end if;
  select coalesce(sum((metadata ->> 'size')::bigint), 0) into used from storage.objects
    where bucket_id = 'attachments' and (storage.foldername(name))[2] = (storage.foldername(new.name))[2];
  if used + coalesce((new.metadata ->> 'size')::bigint, 0) > 200 * 1024 * 1024 then
    raise exception 'Spazio allegati esaurito: 200 MB per account';
  end if;
  return new;
end $$;
create trigger limit_storage before insert on storage.objects
  for each row execute function public.limit_storage();
