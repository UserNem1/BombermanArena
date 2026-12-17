# Architecture

## Vue d'ensemble

Le serveur fait autorité : le client n'envoie que des intentions (« je vais à droite », « je pose une bombe »). Positions, collisions, explosions, bonus et fin de partie sont calculés côté serveur, ce qui empêche un client modifié de tricher.

```mermaid
flowchart LR
  subgraph Client["Client (Electron / PixiJS)"]
    IM[InputManager<br/>clavier] --> M[main.ts]
    M --> NM[NetworkManager<br/>WebSocket]
    NM -->|événements par type| M
    M --> R[Rendu PixiJS<br/>grille, joueurs, HUD]
  end
  subgraph Serveur["Serveur (Node.js)"]
    S[server.ts<br/>transport] --> GM[GameManager<br/>routage, cycle de partie]
    GM --> L[LobbyService]
    GM --> MV[MovementService]
    GM --> BS[BombService]
    GM --> BO[BonusService]
    L & MV & BS & BO --> W[GameWorld<br/>état partagé]
    L & MV & BS & BO --> BC[Broadcaster<br/>envoi des messages]
    W --> TM[TileMap, Player, Bomb, Bonus]
  end
  NM <-->|JSON sur WebSocket| S
```

## Backend

| Fichier | Responsabilité |
|---|---|
| `server.ts` | Serveur HTTP + WebSocket, analyse du JSON, boucle de jeu à 60 Hz |
| `gameManager.ts` | Routage des messages, éliminations, fin de partie |
| `GameWorld.ts` | État partagé de la partie et construction du snapshot |
| `Broadcaster.ts` | Clients connectés, envoi ciblé ou diffusion |
| `LobbyService.ts` | Inscription, pseudo, personnage, état prêt, démarrage |
| `MovementService.ts` | Déplacements, collisions avec le décor et les bombes |
| `BombService.ts` | Pose, minuteurs, explosions et réactions en chaîne |
| `BonusService.ts` | Apparition, ramassage et destruction des bonus |
| `MapGenerator.ts` | Génération aléatoire de la grille |
| `gameConfig.ts` | Constantes et conversions pixels / cases |
| `TileMap.ts` | Grille, collisions avec le décor, calcul de la croix d'explosion |
| `Tile.ts`, `TileSet.ts` | Types de cases : sol, mur, mur cassable |
| `Player.ts` | État d'un joueur : position, vie, statistiques |
| `Bomb.ts` | Données d'une bombe posée |
| `Bonus.ts` | Types de bonus, probabilités, plafonds |
| `Lobby.ts` | Catalogue des personnages, validation des pseudos |

## Frontend

| Dossier | Responsabilité |
|---|---|
| `src/core/` | Réseau (`NetworkManager`), entrées (`InputManager`), dessin de la grille |
| `src/entities/`, `src/ui/` | Sprites des joueurs, HUD |
| `src/menu/` | Menu, options, salle d'attente. Bus d'événements `LobbyBus`, données simulées `LobbyMock` |
| `src/audio/` | Musique du menu et de la partie |
| `electron/` | Processus principal Electron |

## Cycle de vie d'une partie

```mermaid
stateDiagram-v2
  [*] --> LOBBY
  LOBBY --> LOBBY: JOIN_LOBBY, SET_READY, départ d'un joueur
  LOBBY --> IN_GAME: START_GAME (2 à 4 joueurs, tous prêts)
  IN_GAME --> IN_GAME: déplacements, bombes, bonus
  IN_GAME --> LOBBY: GAME_OVER (un survivant ou aucun)
```

## Explosion d'une bombe

```mermaid
sequenceDiagram
  participant A as Client A
  participant S as GameManager
  participant B as Client B
  A->>S: PLACE_BOMB
  S->>S: vérifie état, vie, quota, case libre
  S-->>A: BOMB_PLACED
  S-->>B: BOMB_PLACED
  Note over S: 3 secondes
  S->>S: calcule les flammes et les réactions en chaîne
  S-->>A: BOMB_EXPLODED
  S-->>B: BOMB_EXPLODED
  S-->>B: BONUS_SPAWNED (éventuel)
  S-->>B: PLAYER_DEAD (éventuel)
  S-->>B: GAME_OVER (si au plus un survivant)
```

Tous les événements sont diffusés à tous les clients connectés.

## Règles principales

- Grille de 21 x 13 cases de 32 px. Hitbox d'un joueur : 20 px.
- Une bombe explose au bout de 3 s. Ses flammes partent en croix, s'arrêtent sur un mur et détruisent le premier mur cassable rencontré.
- Une bombe atteinte par des flammes explose immédiatement.
- Une bombe bloque les joueurs, sauf ceux qui la touchent déjà.
- Un mur détruit laisse un bonus avec une probabilité de 35 % : bombe supplémentaire (max 5), portée (max 6) ou vitesse (max 270 px/s).

## Fonctionnalités en images

### Menu principal

![Menu principal avec les boutons Jouer, Options et Quitter](images/menu.png)

### Salle d'attente

Affichée ici avec les joueurs simulés de `LobbyMock`.

![Salle d'attente avec quatre joueurs](images/salle-attente.png)

### Partie en cours

Deux clients connectés au même serveur, chacun à son point d'apparition.

![Grille de jeu avec deux joueurs](images/partie.png)
