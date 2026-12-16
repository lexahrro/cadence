-- Sauvegarde en ligne de Cadence : une ligne par élément (séance, exercice, série, modèle),
-- contenu en JSON pour qu'un changement du modèle côté app n'impose pas de migration ici.
-- À coller une fois dans le dashboard Supabase → SQL Editor → Run. Réexécutable sans risque.

create table if not exists public.records (
  user_id    uuid   not null default auth.uid() references auth.users on delete cascade,
  kind       text   not null check (kind in ('sessions', 'exercises', 'sets', 'templates')),
  id         text   not null,
  updated_at bigint not null,          -- updatedAt de l'app (ms)
  deleted_at bigint,                   -- suppression logique
  data       jsonb  not null,
  synced_at  timestamptz not null default now(),
  primary key (user_id, kind, id)
);
create index if not exists records_user_updated on public.records (user_id, updated_at);

-- Chacun ne voit et ne modifie que ses lignes. Pas de suppression physique depuis l'app.
alter table public.records enable row level security;
drop policy if exists records_select_own on public.records;
drop policy if exists records_insert_own on public.records;
drop policy if exists records_update_own on public.records;
create policy records_select_own on public.records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy records_insert_own on public.records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy records_update_own on public.records for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update on public.records to authenticated;

-- La version la plus récente gagne : un envoi plus ancien que ce qui est déjà stocké est ignoré
-- (utile dès qu'il y aura plusieurs appareils).
create or replace function public.records_keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at := now();
  return new;
end $$;

drop trigger if exists records_keep_newest on public.records;
create trigger records_keep_newest before update on public.records
  for each row execute function public.records_keep_newest();
