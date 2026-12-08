-- Emoji, sticker e suoni dei server; super reazioni; file fino a 25 MB.
create table public.server_assets (
  id         uuid primary key default gen_random_uuid(),
  server_id  uuid not null references public.servers on delete cascade,
  kind       text not null check (kind in ('emoji', 'sticker', 'sound')),
  name       text not null check (name ~ '^[a-z0-9_]{2,32}$'),
  url        text not null check (url like 'https://%.supabase.co/storage/v1/object/public/attachments/assets/' || created_by::text || '/%'),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (server_id, kind, name)
);
alter table public.server_assets enable row level security;
revoke all on public.server_assets from anon, authenticated;
grant select, delete on public.server_assets to authenticated;
grant insert (server_id, kind, name, url) on public.server_assets to authenticated;
create policy "vedo gli elementi del server" on public.server_assets for select to authenticated
  using (public.is_member(server_id));
create policy "chi gestisce aggiunge" on public.server_assets for insert to authenticated
  with check (created_by = auth.uid() and (public.is_owner(server_id) or public.has_permission(server_id, 'channels')));
create policy "chi gestisce toglie" on public.server_assets for delete to authenticated
  using (public.is_owner(server_id) or public.has_permission(server_id, 'channels'));

create function public.limit_assets() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.server_assets where server_id = new.server_id and kind = new.kind) >= 50 then
    raise exception 'Massimo 50 per tipo in ogni server';
  end if;
  return new;
end $$;
create trigger server_assets_limit before insert on public.server_assets for each row execute function public.limit_assets();

-- La cartella assets/ si può solo riempire: un file già usato nei messaggi non si cancella né si sovrascrive.
drop policy "carico i miei file" on storage.objects;
create policy "carico i miei file" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] in ('avatars', 'chat', 'assets')
              and (storage.foldername(name))[2] = auth.uid()::text);
drop policy "elimino i miei file" on storage.objects;
create policy "elimino i miei file" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] in ('avatars', 'chat')
         and (storage.foldername(name))[2] = auth.uid()::text);
update storage.buckets set file_size_limit = 26214400 where id = 'attachments';

-- Reazioni: anche emoji personalizzate (":nome:indirizzo") e super reazioni.
alter table public.message_reactions drop constraint message_reactions_emoji_check;
alter table public.message_reactions add constraint message_reactions_emoji_check check (
  char_length(emoji) between 1 and 16
  or emoji ~ '^:[a-z0-9_]{2,32}:https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/attachments/assets/[A-Za-z0-9._/-]+$');
alter table public.message_reactions add column is_super boolean not null default false;
grant insert (is_super) on public.message_reactions to authenticated;
