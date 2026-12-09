-- Importa canali da Discord dentro un server che esiste già (solo il proprietario).
create function public.import_channels(sid uuid, items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare item jsonb;
begin
  if not public.is_owner(sid) then raise exception 'Solo il proprietario può importare canali'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 100 then
    raise exception 'Nessun canale da importare';
  end if;
  for item in select * from jsonb_array_elements(items) loop
    if item ->> 'kind' not in ('text', 'voice', 'forum') then raise exception 'Tipo di canale non valido'; end if;
    insert into public.channels (server_id, name, kind, is_community)
    values (sid, left(trim(item ->> 'name'), 50), item ->> 'kind', coalesce((item ->> 'community')::boolean, false) and item ->> 'kind' <> 'voice');
  end loop;
  return jsonb_array_length(items);
end $$;
revoke execute on function public.import_channels(uuid, jsonb) from public, anon;
grant execute on function public.import_channels(uuid, jsonb) to authenticated;
