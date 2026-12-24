-- Catalogue commun de recettes : lu par tous les comptes, modifié par Alex seul.
-- À exécuter une fois dans le SQL Editor (réexécutable sans risque). Les recettes elles-mêmes ne sont
-- pas dans ce dépôt public : elles sont ajoutées par un script à part, puis depuis l'app.

create table if not exists public.recipes (
  id         uuid   primary key,
  updated_at bigint not null,          -- updatedAt de l'app (ms)
  deleted_at bigint,                   -- suppression logique
  data       jsonb  not null,
  synced_at  timestamptz not null default now()
);

alter table public.recipes enable row level security;
drop policy if exists recipes_select on public.recipes;
drop policy if exists recipes_insert on public.recipes;
drop policy if exists recipes_update on public.recipes;
create policy recipes_select on public.recipes for select to authenticated using (true);
create policy recipes_insert on public.recipes for insert to authenticated
  with check ((select auth.uid()) = '37bad6d8-9db4-43f7-a6a3-0233ec6529ef');
create policy recipes_update on public.recipes for update to authenticated
  using ((select auth.uid()) = '37bad6d8-9db4-43f7-a6a3-0233ec6529ef')
  with check ((select auth.uid()) = '37bad6d8-9db4-43f7-a6a3-0233ec6529ef');

revoke all on public.recipes from anon, authenticated;
grant select, insert, update on public.recipes to authenticated;

-- Même règle que pour records : la version la plus récente gagne, synced_at suit chaque écriture.
drop trigger if exists recipes_keep_newest on public.recipes;
create trigger recipes_keep_newest before update on public.recipes
  for each row execute function public.records_keep_newest();
