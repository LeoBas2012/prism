-- Si crea un account solo con il codice invito di un server. Il primo utente di un progetto vuoto passa senza.
create function public.check_invite(code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.servers)
      or exists (select 1 from public.servers where invite_code = lower(trim(code)))
$$;
revoke execute on function public.check_invite(text) from public;
grant execute on function public.check_invite(text) to anon, authenticated;

-- Il controllo nell'app serve solo al messaggio d'errore: quello che vale è questo.
create function public.require_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.check_invite(coalesce(new.raw_user_meta_data ->> 'invite_code', '')) then
    raise exception 'Codice invito non valido';
  end if;
  return new;
end $$;
create trigger require_invite before insert on auth.users
  for each row execute function public.require_invite();
