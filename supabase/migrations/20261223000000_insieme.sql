-- YouTube e musica insieme: un'attività in più, e l'ora di ogni evento per sincronizzare.
alter table public.activities drop constraint activities_kind_check;
alter table public.activities add constraint activities_kind_check check (kind in ('board', 'tris', 'chess', 'watch'));
alter table public.activity_events add column created_at timestamptz not null default now();
