# Cadence

Suivi sportif personnel : muscu (saisie série par série pendant la séance), course et tennis.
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

- Tout est stocké localement (IndexedDB via Dexie). Pas de compte, pas de serveur.
- **Réglages → Exporter** produit un fichier JSON de sauvegarde ; **Importer** le fusionne
  (utile pour changer de téléphone).
- Préparation de la synchro (v2) : chaque enregistrement a un `id` UUID, un `updatedAt`
  indexé et une suppression logique (`deletedAt`). Toutes les écritures passent par
  `src/data/repo.ts`, seul endroit à brancher sur Supabase.

## Structure

```
src/
  data/        types, base Dexie, repo (écritures), hooks (lectures réactives)
  lib/         dates et formats
  components/  éléments partagés (saisie de série, minuteur de repos, etc.)
  screens/     écrans
scripts/make-icons.mjs   génère les icônes PNG (Playwright)
```
