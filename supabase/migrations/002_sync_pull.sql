-- Synchro multi-appareils : récupération par date de réception (synced_at).
-- À exécuter une fois dans le SQL Editor (réexécutable sans risque).

create index if not exists records_user_synced on public.records (user_id, synced_at);

-- Version identique ou plus ancienne que celle stockée : ignorée (évite les allers-retours entre appareils).
create or replace function public.records_keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at <= old.updated_at then
    return null;
  end if;
  new.synced_at := now();
  return new;
end $$;
