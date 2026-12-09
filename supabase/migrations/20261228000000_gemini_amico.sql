-- Gemini come contatto: un profilo "bot" che tutti vedono e a cui tutti possono scrivere nei messaggi diretti.
-- L'account esiste ma nessuno può entrarci (password sconosciuta e accesso bloccato): risponde solo la funzione `gemini`.
alter table public.profiles add column is_bot boolean not null default false;

create function public.is_bot(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = uid and is_bot)
$$;
revoke execute on function public.is_bot(uuid) from public, anon;
grant execute on function public.is_bot(uuid) to authenticated;

create policy "profili dei bot" on public.profiles for select to authenticated using (is_bot);

-- Ai bot si scrive senza essere amici né stare in un server insieme.
drop policy "scrivo DM" on public.direct_messages;
create policy "scrivo DM" on public.direct_messages for insert to authenticated
  with check (author_id = auth.uid() and (public.shares_server(recipient_id) or public.are_friends(recipient_id) or public.is_bot(recipient_id)));

-- Con un bot si è subito amici: niente richieste in sospeso, né da una parte né dall'altra.
create or replace function public.dm_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.friendships set status = 'accepted'
    where a = new.recipient_id and b = new.author_id and status <> 'accepted';
  insert into public.friendships (a, b, status)
    values (new.author_id, new.recipient_id, case when public.is_bot(new.recipient_id) or public.is_bot(new.author_id) then 'accepted' else 'pending' end)
    on conflict do nothing;
  return new;
end $$;

create or replace function public.friend_add(target text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if auth.uid() is null then raise exception 'Non autenticato'; end if;
  select id into uid from public.profiles where lower(username) = lower(trim(target));
  if uid is null then raise exception 'Nessun utente con questo nome'; end if;
  if uid = auth.uid() then raise exception 'Quello sei tu'; end if;
  if public.is_bot(uid) then
    insert into public.friendships (a, b, status) values (auth.uid(), uid, 'accepted') on conflict do nothing;
    update public.friendships set status = 'accepted' where a = auth.uid() and b = uid;
    return;
  end if;
  -- Se me l'aveva già chiesta (anche se l'avevo ignorata), diventiamo amici.
  update public.friendships set status = 'accepted' where a = uid and b = auth.uid();
  if found then return; end if;
  -- Un tetto alle richieste in sospeso limita lo spam.
  if (select count(*) from public.friendships where a = auth.uid() and status <> 'accepted') >= 50 then
    raise exception 'Troppe richieste in attesa';
  end if;
  insert into public.friendships (a, b) values (auth.uid(), uid) on conflict do nothing;
end $$;
