# Consignes pour Claude

## Appli Montres (dossier `app/`)

Publier une mise à jour de l'appli :
1. Augmenter `version` dans `app/package.json`. L'appli ne voit une mise à jour que si la version de
   `maj/manifest.json` sur `main` est plus récente que la sienne.
2. Copier la page du comparateur (version appli) dans `app/site/` (avec `img/`), puis lancer
   `python app/scripts/build_update.py maj "notes en français"` : cela régénère `maj/montres-app.zip`
   et `maj/manifest.json` (version, electron `45.6.1`, sha256, notes).
3. Vérifier que `node --test app/test/*.test.js` passe avant de pousser sur `main`.

L'appli télécharge la mise à jour toute seule, la vérifie (sha256) et l'installe au lancement suivant
(ou tout de suite avec le bouton « Installer Montres x.y.z »). Ne jamais changer la version d'Electron
sans le dire : cela impose de retélécharger l'appli en entier.

## Style de l'utilisateur
D'après ses favoris Vinted (28 décembre 2026) : montres habillées classiques, bracelet cuir brun ou noir,
cadran blanc ou crème, phase de lune ou cœur ouvert (Orient Sun & Moon, Certina phase de lune), chiffres
romains, boîtier acier ou doré, 39–42 mm, 60 à 270 €. Ce style sert de point de départ aux suggestions
(`STYLE` dans le comparateur ; bouton « Oublier mon style Vinted ») et oriente les recherches « Actualiser »
(`DISC` dans `app/site`).
