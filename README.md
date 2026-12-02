# ᛟ Odin — L'œil d'Odin

> Odin a sacrifié l'un de ses yeux dans le puits de Mimir pour obtenir une sagesse et une clairvoyance profondes.

Revue de produit en situation réelle : une surcouche posée sur votre site pour signaler les défauts directement sur les pages. Application statique, sans build, sans serveur. Les commentaires sont stockés dans les **Issues GitHub** du dépôt (une issue par commentaire, avec capture et position).

## Installation sur le site à relire

Ajoutez une ligne avant `</body>` :

```html
<script src="https://luxmodernis.github.io/Odin/odin.js" data-repo="luxmodernis/Odin"></script>
```

Puis ouvrez le site avec `?odin` dans l'adresse (`?odin=off` pour désactiver). Sans ce paramètre, Odin reste invisible pour les visiteurs.

## Utilisation

- **Commenter** : cliquez sur le bouton, puis à l'endroit du défaut sur la page. Une épingle numérotée est posée, ancrée sur l'élément cliqué (elle suit la mise en page sur mobile).
- **Appliquer partout** : dans la fenêtre de commentaire, pour une correction valable sur tout le site (issue marquée « Global »).
- **Liste** : tous les commentaires de la page, les globaux, ou tous. Réponses et « Marquer résolu » depuis l'épingle.
- **Vue d'ensemble** (`index.html`) : compilation de tous les commentaires, filtres par statut, page, auteur, export Markdown.
- **Split** : onglet « Split » de `index.html` (ou bouton Split de la barre) : desktop, portable, tablette, iPhone, Android, petit mobile côte à côte, rotation par appareil. Un commentaire posé dans un cadre apparaît dans les autres.

## Multi-utilisateurs

Chaque relecteur a un compte GitHub et colle un **jeton d'accès personnel** (scope `public_repo`) dans « Connexion ». Il reste dans son navigateur. Les commentaires sont attribués à son compte. La lecture est publique, sans jeton.

## Hébergement

Publiez ce dépôt avec GitHub Pages (Settings → Pages → branche `main`, dossier racine). Les captures (optionnelles, via html2canvas) sont enregistrées dans `odin-captures/` du dépôt : le jeton doit pouvoir écrire dans le dépôt, sinon le commentaire part sans capture.

## Essai local

```powershell
python -m http.server 8080
```

Puis ouvrir `http://localhost:8080/demo.html?odin` et `http://localhost:8080/`.
