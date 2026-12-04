# Montres mécaniques à 200 €

Comparateur de montres mécaniques rondes (automatiques et chronographes) autour de 200 €.

- **Site** : `index.html` + `img/`, publié par GitHub Pages.
- **Historique des prix** : `data/prices.json`, complété chaque nuit par le workflow
  `.github/workflows/prices.yml` (script `scripts/update_prices.py`). Lancement manuel :
  onglet *Actions* → *Relevé quotidien des prix* → *Run workflow*.
- **Likes et liste** : `data/prefs.json`, écrit par la page quand un jeton GitHub est
  enregistré dans le navigateur (page *Ma liste* → *Synchronisation GitHub*).

Le jeton n'est jamais dans le code : il reste dans le navigateur qui l'a saisi.
Créez un jeton *fine-grained* limité à ce seul dépôt, avec la permission
*Contents : Read and write* et rien d'autre.

## Appli Montres (Windows)

Le dossier `app/` contient l'appli de bureau : le comparateur avec Vinted et Leboncoin dans la même fenêtre.
L'appli lit les annonces affichées dans ses onglets, et se met à jour toute seule depuis `maj/`
(`maj/manifest.json` + `maj/montres-app.zip`), comme Salon.
