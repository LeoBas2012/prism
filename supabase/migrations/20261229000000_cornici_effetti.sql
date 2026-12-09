-- Più cornici e più effetti: l'elenco fisso diventa un formato (minuscole e cifre), così nuovi stili non richiedono una migrazione.
-- Il client usa le chiavi solo come nome di classe e ignora quelle che non conosce.
alter table public.profiles drop constraint profiles_decoration_check, drop constraint profiles_effect_check;
alter table public.profiles
  add constraint profiles_decoration_check check (decoration ~ '^[a-z0-9]{0,20}$'),
  add constraint profiles_effect_check check (effect ~ '^[a-z0-9]{0,20}$');
