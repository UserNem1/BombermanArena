# Plan de test

## Objectifs

1. Garantir les règles du jeu, qui sont entièrement côté serveur.
2. Garantir le contrat WebSocket entre le serveur et le client.
3. Détecter les régressions avant le merge dans `develop`.

## Stratégie

| Niveau | Outil | Cible | Principe |
|---|---|---|---|
| Unitaire | Jest | `TileMap`, `Player`, `Bonus` | Classes testées seules, sans réseau |
| Composant | Jest | `GameManager` | Sockets simulés, minuteurs factices (`jest.useFakeTimers`), hasard injecté |
| Intégration | Jest + `ws` | `server.ts` | Vrai serveur sur un port libre, vrais clients WebSocket |
| Frontend | Vitest | Menus, lobby, réglages, musique | Logique d'interface testée hors ligne, lobby mocké |
| Manuel | Navigateur | Jeu complet | Partie à 2 onglets sur `game.html` |

## Scénarios couverts côté backend

| Fichier | Scénarios |
|---|---|
| `game.test.js` | Déplacement de base, cases franchissables ou non |
| `gameManager.test.js` | Déplacement continu avec hitbox, arrêt contre un mur |
| `spawn.test.js` | Points d'apparition distincts, y compris après un départ |
| `bombs.test.js` | Croix d'explosion, murs, réactions en chaîne, élimination, victoire, égalité, minuteurs |
| `bombCollision.test.js` | Bombe bloquante dans les 4 directions, sortie du poseur, case libérée |
| `bonus.test.js` | Tirage, effets, plafonds, ramassage unique, destruction, remise à zéro |
| `gameState.test.js` | Contenu du snapshot, réponse ciblée à `GET_GAME_STATE` |
| `server.integration.test.js` | Lobby, pseudo, personnage, état prêt, validation des messages, déplacement synchronisé, partie complète |
| `server.errors.test.js` | Trame WebSocket invalide : le serveur reste en ligne |

## Choix pour des tests fiables

- **Temps** : les 3 secondes d'une bombe sont avancées avec des minuteurs factices dans les tests de composant.
- **Hasard** : `GameManager` reçoit son générateur aléatoire en paramètre, les tests de bonus sont déterministes.
- **Réseau** : les tests d'intégration attendent un message précis au lieu d'une durée fixe, et utilisent le port 0.
- **Régressions** : chaque bug corrigé est accompagné d'un test qui le reproduit.

## Couverture

Mesurée sur le backend le 17 décembre 2026 (86 tests) :

| Instructions | Branches | Fonctions | Lignes |
|---:|---:|---:|---:|
| 94 % | 83 % | 99 % | 94 % |

Pour la recalculer :

```bash
cd backend
npm run build
npx jest --coverage --collectCoverageFrom='dist/**/*.js'
```

## Exécution

- **En local** : `npm test` dans `backend/` et dans `frontend/`.
- **En intégration continue** : GitHub Actions, à chaque push et pull request. Un test en échec met le pipeline au rouge.

## Hors périmètre

- Rendu PixiJS (vérifié manuellement).
- Tests de charge et de latence réseau.
- Tests de bout en bout automatisés de l'application Electron.
