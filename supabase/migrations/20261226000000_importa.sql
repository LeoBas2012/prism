-- Importa un server da Discord: un server nuovo con i canali già dentro, in una sola operazione.
create function public.import_server(server_name text, items jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid; item jsonb;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  if (select count(*) from public.servers where owner_id = auth.uid() and not is_official) >= 3 then
    raise exception 'Hai già 3 server: eliminane uno per importarne un altro';
  end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 100 then
    raise exception 'Nessun canale da importare';
  end if;
  insert into public.servers (name, owner_id) values (trim(server_name), auth.uid()) returning id into sid;
  insert into public.server_members (server_id, user_id) values (sid, auth.uid());
  for item in select * from jsonb_array_elements(items) loop
    if item ->> 'kind' not in ('text', 'voice', 'forum') then raise exception 'Tipo di canale non valido'; end if;
    insert into public.channels (server_id, name, kind, is_community)
    values (sid, left(trim(item ->> 'name'), 50), item ->> 'kind', coalesce((item ->> 'community')::boolean, false) and item ->> 'kind' <> 'voice');
  end loop;
  return sid;
end $$;
revoke execute on function public.import_server(text, jsonb) from public, anon;
grant execute on function public.import_server(text, jsonb) to authenticated;
