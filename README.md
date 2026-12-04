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
- **Tableau de bord** (`index.html`) : compilation de tous les commentaires, filtres par statut, page, auteur, export Markdown.
- **Affichage** : onglet « Affichage » du hub (ou bouton Affichage de la barre) : desktop, portable, tablette, iPhone, Android, petit mobile côte à côte, rotation par écran. Un panneau **Commentaires** s'ouvre à droite : « Poser un pin », clic sur un élément dans l'un des écrans, texte, Publier ou Appliquer partout. **Chaque pin est rattaché à l'écran** où il est posé (affiché sur son écran, avec filtre Desktop / Tablette / Mobile).

## Validation et brief pour Claude

Les modifications ne partent **jamais** directement dans le code. Circuit :

1. Les invités posent leurs commentaires (sur le site avec `?odin`, ou dans l'onglet Affichage). Chaque commentaire arrive **« À valider »**.
2. L'admin relit dans le **Tableau de bord** (ou le panneau de l'Affichage) et clique **Approuver** ou **Rejeter**. Les invités ne voient pas ces boutons.
3. **Générer le brief** : un texte structuré (consignes, puis chaque point avec page, écran, élément visé, demande, capture) à copier dans la conversation de votre projet. Décochez « Dans le brief » pour exclure un point.
4. **Marquer comme envoyés** met les points à « Dans un brief ». Une fois corrigé et déployé, « Résoudre » clôt le commentaire.

Les statuts sont stockés comme étiquettes GitHub (`odin:approved`, `odin:rejected`, `odin:briefed`). Les boutons sont réservés au rôle administrateur dans l'interface, mais le jeton partagé garde la limite décrite ci-dessous.

## Connexion et invitations (sans serveur)

Odin gère lui-même les accès : les relecteurs n'ont **aucun compte** à créer et ne voient jamais GitHub.

**Une seule fois, l'administrateur :**

1. Crée un compte GitHub « robot » (ou utilise un compte existant) ajouté au dépôt, puis un jeton limité à ce dépôt (Issues et Contents en écriture).
2. Ouvre le hub, onglet **Admin**, colle le jeton et choisit un mot de passe. Odin crée une clé de signature, chiffrée par ce mot de passe dans le navigateur, et publie la clé publique dans `odin-config.json`.
3. **Sauvegarde la clé admin** (bouton dans l'onglet Admin) : sans elle, impossible d'inviter depuis un autre navigateur.

**Pour chaque relecteur :** menu rose → Gestion des invités → nom, e-mail, rôle, durée → « Créer l'invitation » → **« Envoyer par e-mail »** (ou « Via Gmail ») : Odin copie le message (le lien est un bouton cliquable « Relire avec Odin », pas une longue adresse) et ouvre votre messagerie : collez avec Ctrl+V, puis envoyez. Sans serveur, Odin ne peut pas expédier le mail lui-même. « Copier le lien » reste disponible. La personne l'ouvre et est connectée à Odin sous son nom, sans mot de passe.

**Plusieurs projets par invité :** à la création, cochez les projets accessibles (rien de coché = tous). La liste est signée dans le lien : l'invité ne voit que ces projets dans le sélecteur du hub et, depuis la barre Odin (bouton à son nom), peut ouvrir ses autres projets sans se reconnecter. « Projets… » dans le tableau change les projets d'un invité (nouveau lien, l'ancien est révoqué). Le bouton « Affichage » transmet la session au hub, qui est sur une autre adresse.

**Limites à connaître :** le jeton robot voyage dans le lien d'invitation. Quiconque obtient un lien peut écrire des issues sur ce dépôt, rien d'autre. « Révoquer » bloque l'invitation dans Odin (elle cesse d'ouvrir une session), mais ne retire pas le jeton à qui l'a déjà : pour une coupure totale, changez le jeton robot et renvoyez les invitations. Les noms affichés sont ceux de l'invitation, non vérifiés par GitHub.

## Plusieurs projets

Odin peut suivre plusieurs sites, chacun avec son dépôt GitHub (ex. `luxmodernis/clarins`). Espace admin → **Projets** : nom, dépôt, adresse du site, « Ajouter le projet ». La liste est publiée dans `odin-config.json` : le sélecteur en haut du hub permet à tous de passer d'un projet à l'autre. Le jeton robot doit avoir accès à chaque dépôt ajouté (jeton GitHub limité à ces dépôts, Issues et Contents en écriture).

## Hébergement

Publiez ce dépôt avec GitHub Pages (Settings → Pages → branche `main`, dossier racine). Les captures (optionnelles, via html2canvas) sont enregistrées dans `odin-captures/` du dépôt : le jeton robot doit pouvoir écrire dans le dépôt, sinon le commentaire part sans capture.

## Essai local

```powershell
python -m http.server 8080
```

Puis ouvrir `http://localhost:8080/demo.html?odin` et `http://localhost:8080/`.
