# Bomberman Arena

Jeu Bomberman multijoueur en réseau (2 à 4 joueurs), réalisé dans le cadre du module Qualité de développement (BUT 3, UPJV).

- **Serveur** : Node.js + TypeScript + [ws](https://github.com/websockets/ws). Il détient l'état du jeu et applique toutes les règles.
- **Client** : Electron + TypeScript + PixiJS. Il affiche l'état reçu et envoie les entrées du joueur.

![Partie à deux joueurs](docs/images/partie.png)

## Prérequis

- Node.js 24
- npm
- Docker (facultatif, pour lancer le serveur en conteneur)

## Lancer le serveur

```bash
cd backend
npm ci
npm start
```

Le serveur écoute sur `ws://localhost:8080`.

Avec Docker, depuis la racine du dépôt :

```bash
docker compose up --build
```

## Lancer une partie

L'écran de jeu est la page `frontend/game.html`. Le serveur doit être lancé.

```bash
cd frontend
npm ci
npm run build
npx vite
```

Ouvrir `http://localhost:5173/game.html` dans **deux onglets** (quatre au maximum) : la partie démarre dès que deux joueurs sont connectés. Déplacement avec les flèches ou `W` `A` `S` `D`.

## Lancer l'application de bureau (menu)

```bash
cd frontend
npm ci
npm start
```

L'application Electron ouvre le menu, les options et la salle d'attente. La salle d'attente utilise pour l'instant des joueurs simulés et n'est pas encore reliée au serveur.

## Générer l’exécutable Windows

```bash
cd frontend
npm ci
npm run dist
```

L’exécutable portable est créé dans `frontend/release/`, sans installation nécessaire.

Il est aussi construit automatiquement par GitHub Actions :

- à chaque push et pull request, il est téléchargeable dans l’onglet **Actions** (workflow *Client build*, artefact `bomberman-arena-windows`) ;
- à chaque tag `v*` (par exemple `v1.0.0`), il est attaché à une **Release** GitHub.

## Tests

```bash
cd backend
npm test
```

```bash
cd frontend
npm test
```

## Documentation technique

| Document | Contenu |
|---|---|
| [Architecture](docs/architecture.md) | Composants, responsabilités, diagrammes, captures d'écran |
| [Protocole WebSocket](docs/protocole-websocket.md) | Format JSON de tous les messages |
| [Plan de test](docs/plan-de-test.md) | Stratégie, niveaux de test, couverture |
| [Bilan qualitatif](docs/bilan-qualitatif.md) | Post-mortem du projet |
