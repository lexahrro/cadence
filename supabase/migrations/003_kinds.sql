-- Partie nutrition : la synchro envoie de nouveaux types d'éléments (weights, nutrition).
-- À exécuter une fois dans le SQL Editor AVANT de publier la version nutrition (réexécutable sans risque).
-- La liste fermée des types est remplacée par une règle de forme, pour ne plus avoir à migrer à chaque
-- nouveau type. L'accès reste protégé par les règles RLS (chacun ses lignes).

alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check check (kind ~ '^[a-z_]{1,40}$');
