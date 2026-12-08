-- Da spostare in migrations/ solo quando si pubblica la versione con le amicizie:
-- le app più vecchie non possono accettare richieste.
-- Le conversazioni nate nel frattempo con le app vecchie restano normali.
update public.friendships set status = 'accepted' where status = 'pending'
  and exists (select 1 from public.direct_messages d where d.author_id = a and d.recipient_id = b);

drop policy "chiamo" on public.calls;
create policy "chiamo" on public.calls for insert to authenticated
  with check (caller_id = auth.uid() and public.are_friends(callee_id));
