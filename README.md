# Cadence

Suivi sportif personnel : muscu (saisie série par série pendant la séance), course, tennis et ski.
PWA installable, fonctionne hors ligne, données stockées sur l'appareil (IndexedDB).

## Développement

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # build de production dans dist/
npm run preview   # sert le build (service worker actif)
```

## Déploiement gratuit

### Option 1 : GitHub Pages (déjà configuré)

1. Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
2. Chaque push sur `main` lance `.github/workflows/deploy.yml`, qui publie l'app sur
   `https://<utilisateur>.github.io/cadence/`.
3. Relancer manuellement : onglet **Actions → Déploiement GitHub Pages → Run workflow**.

### Option 2 : Vercel ou Netlify

Importer le dépôt, puis : commande de build `npm run build`, dossier de sortie `dist`.
Aucune autre configuration (l'app utilise un routage par `#`, pas de réécriture d'URL nécessaire).

## Installer sur le téléphone

- **iPhone (Safari)** : ouvrir l'URL → bouton Partager → **Sur l'écran d'accueil**.
- **Android (Chrome)** : ouvrir l'URL → menu ⋮ → **Installer l'application**.

Après la première ouverture, l'app fonctionne sans réseau. Les mises à jour s'installent
automatiquement à l'ouverture suivante.

## Données

- Tout est stocké localement (IndexedDB via Dexie). Synchronisé avec Supabase (compte obligatoire).
- **Réglages → Exporter** produit un fichier JSON de sauvegarde ; **Importer** le fusionne
  (utile pour changer de téléphone).
- Préparation de la synchro (v2) : chaque enregistrement a un `id` UUID, un `updatedAt`
  indexé et une suppression logique (`deletedAt`). Toutes les écritures passent par
  `src/data/repo.ts`, seul endroit à brancher sur Supabase.

## Comptes

Pas d'inscription libre : **Réglages → Utilisateurs** (visible pour le compte d'Alex seulement) crée un
compte ou donne un nouveau mot de passe, sans envoi d'e-mail. L'écran appelle la fonction Supabase
`supabase/functions/admin-users`, qui vérifie côté serveur que l'appel vient bien de ce compte.

Mise en ligne (une fois) : `supabase functions deploy admin-users --no-verify-jwt`, ou tableau de bord →
**Edge Functions → Deploy a new function → Via Editor**, nom `admin-users`, coller `index.ts`, puis
désactiver **Verify JWT**. Aucun secret à ajouter.

## Nutrition

Onglet **Nutrition** : cibles du jour, suivi du poids, objectif et activité. Les informations stables
(naissance, sexe, taille, masse grasse) sont dans **Réglages → Profil**. Calculs dans `src/lib/nutrition.ts`.

- Métabolisme de base : Katch-McArdle si la masse grasse est renseignée, sinon Mifflin-St Jeor ; multiplié
  par le niveau d'activité moyen (séances comprises, elles n'ajoutent donc pas de calories le jour même).
- Cibles : dépense ± 1 100 kcal/jour par kg/semaine visé ; 2 g de protéines et 0,9 g de lipides par kg, le
  reste en glucides. Jamais de proposition sous 1 500 kcal (homme) ou 1 200 kcal (femme).
- Correction : 3 semaines après le début du plan, avec au moins 9 pesées, la tendance réelle est comparée au
  rythme prévu ; au-delà de 0,15 kg/semaine d'écart, une correction (250 kcal max) est proposée.

Prérequis : exécuter `supabase/migrations/003_kinds.sql` avant de publier, sinon la synchro est refusée.

### Journal alimentaire

Quatre repas par jour, avec les calories et macros restantes. Chaque ligne du journal garde une copie des
valeurs : corriger un aliment ne change pas le passé.

- **Aliments courants** : table Ciqual 2025 de l'Anses (`src/data/ciqual.json`, disponible hors ligne),
  générée par `scripts/make-ciqual.py`. Source à citer : « Anses. 2025. Table de composition nutritionnelle
  des aliments Ciqual ».
- **Produits emballés** : Open Food Facts (licence ODbL), appelé directement depuis l'app. Recherche lancée
  sur demande seulement (limite : 10 recherches et 15 produits par minute). Un produit déjà utilisé reste
  disponible hors ligne.
- **Code-barres** : lecteur du navigateur sur Android, sinon décodeur embarqué (`barcode-detector`), chargé
  seulement si besoin.
- **Compléter ma journée** (`src/lib/suggest.ts`, sans IA) : 5 suggestions au plus, avec la quantité, sans dépasser
  les calories restantes. Protéines d'abord, puis glucides, puis lipides ; écarts sous 10 % de la cible ignorés.
  En perte de poids, une fois les protéines atteintes, rien n'est proposé s'il reste 20 % des calories ou moins.
  Aliments et repas de l'utilisateur en premier, puis une liste courte d'aliments Ciqual.

## Structure

```
src/
  data/        types, base Dexie, repo (écritures), hooks (lectures réactives)
  lib/         dates et formats
  components/  éléments partagés (saisie de série, minuteur de repos, etc.)
  screens/     écrans
scripts/make-icons.mjs   génère les icônes PNG (Playwright)
```

## Créneaux tennis (Balle Jaune)

L'écran **Tennis** affiche les créneaux libres du club (aujourd'hui / demain). Balle Jaune n'a pas
d'API publique et n'accepte pas d'appels depuis un autre site : un petit relais Supabase
(`supabase/functions/ballejaune-slots`) se connecte avec ton compte, lit le planning et renvoie
la liste des créneaux libres. Toucher un terrain ouvre une feuille de réservation : choix du
partenaire (récents en tête, recherche parmi les membres), puis réservation via le relais.
En haut de l'écran, **Mes réservations** liste les réservations à venir, avec un bouton Annuler
(confirmation dans Cadence ; le relais vérifie que la réservation est bien à toi et à venir).
Les séances terminées sur Balle Jaune (12 derniers mois) sont importées automatiquement comme
séances de tennis à l'ouverture de l'écran (au plus toutes les 30 min), sans doublon
(`externalId`), et sans écraser un jour où une séance de tennis a été saisie à la main.
Le relais ne touche jamais aux favoris et ne relance jamais une réservation.

Mise en place (une fois) :

1. Créer un projet gratuit sur https://supabase.com et noter son *Project ref*.
2. Installer la CLI Supabase, puis depuis ce dépôt :
   ```bash
   supabase login
   supabase link --project-ref <ref>
   KEY=$(openssl rand -hex 24); echo "$KEY"   # clé à recopier dans Cadence
   supabase secrets set BJ_CLUB=tclafrette BJ_USERNAME='<identifiant>' BJ_PASSWORD='<mot de passe>' CADENCE_KEY="$KEY"
   supabase secrets list            # vérifier (les valeurs restent masquées)
   supabase functions deploy ballejaune-slots --no-verify-jwt
   ```
3. Dans Cadence → **Réglages → Balle Jaune** : adresse
   `https://<ref>.supabase.co/functions/v1/ballejaune-slots` et la clé `CADENCE_KEY`.

Sans CLI : tableau de bord Supabase → **Edge Functions → Deploy a new function → Via Editor**,
nom `ballejaune-slots`, coller `index.ts`, puis désactiver **Verify JWT** dans les détails de la fonction
et ajouter les 4 secrets dans **Edge Functions → Secrets**.

## Ski (import Slopes)

Slopes n'a pas d'API publique. L'historique est importé une fois : chaque journée de l'export Slopes
(fichiers `.slopes`, des zip contenant `Metadata.xml`) est résumée en une ligne
`AAAA-MM-JJ,HH:MM,durée min,descentes,dénivelé m,distance km,vitesse max km/h,Station`
(lignes séparées par « ; ») dans le secret `SKI_CSV` du relais. L'action `?action=ski` la renvoie, et
Cadence crée les séances de ski à l'ouverture de l'accueil (au plus une fois par jour), sans doublon
(`externalId` « ski:<date> ») et sans écraser un jour saisi à la main. Plusieurs fichiers d'un même
jour sont fusionnés. Les données restent hors du dépôt.

Journées suivantes : dans Slopes, exporter puis **Partager → Cadence** (un `.slopes`, plusieurs, ou le zip de l'export complet : seules les journées absentes de Cadence sont ajoutées). Le manifeste déclare un
`share_target` (POST multipart) ; `public/share-target.js`, ajouté au service worker, met le fichier
de côté et ouvre `#/import-ski`, qui lit `Metadata.xml` dans le zip sur l'appareil. Un 2e fichier du
même jour est ajouté à la séance (identifiants d'activité gardés dans `ski.sources`, pas de double
comptage). Le même écran permet de choisir un fichier à la main (bouton sur la saisie Ski).

Si le site Balle Jaune change, c'est la partie « Lecture du HTML » de `index.ts` qu'il faut ajuster.
