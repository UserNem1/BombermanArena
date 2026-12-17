# Protocole WebSocket

Adresse par défaut : `ws://localhost:8080`.

Chaque message est un objet JSON de la forme :

```json
{ "type": "NOM_DU_MESSAGE", "data": {} }
```

`data` est omis quand le message n'a pas de contenu. Les coordonnées des **joueurs** sont en pixels (centre du joueur). Celles des **bombes, bonus et cases** sont en cases.

## Client vers serveur

| Type | `data` | Effet | Réponse |
|---|---|---|---|
| `JOIN_LOBBY` | aucun | Rejoint la salle d'attente | `JOINED_LOBBY`, puis `GAME_STATE` et `LOBBY_UPDATE` à tous |
| `LEAVE_LOBBY` | aucun | Quitte la salle ou la partie | `GAME_STATE` et `LOBBY_UPDATE` à tous |
| `SET_NAME` | `{ "name": "Alice" }` | Change de pseudo (1 à 20 caractères) | `LOBBY_UPDATE` à tous |
| `SET_CHARACTER` | `{ "characterId": "perso-3" }` | Change de personnage (`perso-1` à `perso-6`, unique) | `LOBBY_UPDATE` à tous |
| `SET_READY` | `{ "ready": true }` | Se déclare prêt ou non | `LOBBY_UPDATE` à tous |
| `START_GAME` | aucun | Lance la partie (2 joueurs minimum, tous prêts) | `IN_GAME` à tous |
| `MOVE` | `{ "direction": "up" }` | Commence à avancer (`up`, `down`, `left`, `right`) | `POSITION_UPDATED` à tous |
| `STOP_MOVE` | aucun | S'arrête | `POSITION_UPDATED` à tous |
| `PLACE_BOMB` | aucun | Pose une bombe sur sa case | `BOMB_PLACED` à tous |
| `GET_GAME_STATE` | aucun | Demande un snapshot | `GAME_STATE` au demandeur seul |

Une commande peut aussi être enveloppée dans un message `IN_GAME` :

```json
{ "type": "IN_GAME", "data": { "type": "MOVE", "data": { "direction": "left" } } }
```

## Serveur vers client

### `JOINED_LOBBY`

Envoyé au seul client qui vient de rejoindre.

```json
{ "type": "JOINED_LOBBY", "data": { "id": "0b6f…" } }
```

### `LOBBY_UPDATE`

```json
{
  "type": "LOBBY_UPDATE",
  "data": {
    "playerCount": 2,
    "players": [
      { "id": "0b6f…", "name": "Alice", "characterId": "perso-1", "ready": true },
      { "id": "7c21…", "name": "Joueur 2", "characterId": "perso-2", "ready": false }
    ]
  }
}
```

### `GAME_STATE`

```json
{
  "type": "GAME_STATE",
  "data": {
    "map": { "width": 21, "height": 13, "tiles": [["wall", "floor", "rock"]] },
    "players": [
      {
        "id": "0b6f…",
        "x": 48,
        "y": 48,
        "direction": "down",
        "moving": false,
        "isAlive": true,
        "stats": { "maxBombs": 1, "bombRange": 2, "speed": 180 }
      }
    ],
    "bombs": [{ "ownerId": "0b6f…", "x": 1, "y": 1, "range": 2 }],
    "bonuses": [{ "kind": "speed", "x": 4, "y": 3 }]
  }
}
```

`tiles` est indexé par ligne puis par colonne. Valeurs possibles : `floor`, `wall`, `rock` (mur cassable).

### `IN_GAME`

La partie commence.

```json
{ "type": "IN_GAME" }
```

### `POSITION_UPDATED`

```json
{ "type": "POSITION_UPDATED", "data": { "id": "0b6f…", "x": 51, "y": 48, "direction": "right", "moving": true } }
```

### `BOMB_PLACED`

`id` est l'identifiant du poseur.

```json
{ "type": "BOMB_PLACED", "data": { "id": "0b6f…", "x": 1, "y": 1 } }
```

### `BOMB_EXPLODED`

Un seul message par explosion, réactions en chaîne comprises.

```json
{
  "type": "BOMB_EXPLODED",
  "data": {
    "x": 3,
    "y": 3,
    "burnedTiles": [{ "x": 3, "y": 3 }, { "x": 4, "y": 3 }],
    "destroyedTiles": [{ "x": 4, "y": 3 }]
  }
}
```

### `BONUS_SPAWNED`, `BONUS_PICKED`, `BONUS_DESTROYED`

`kind` vaut `bomb`, `range` ou `speed`.

```json
{ "type": "BONUS_SPAWNED", "data": { "kind": "range", "x": 4, "y": 3 } }
```

```json
{ "type": "BONUS_PICKED", "data": { "id": "0b6f…", "x": 4, "y": 3, "kind": "range", "stats": { "maxBombs": 1, "bombRange": 3, "speed": 180 } } }
```

```json
{ "type": "BONUS_DESTROYED", "data": { "x": 4, "y": 3 } }
```

### `PLAYER_DEAD`

```json
{ "type": "PLAYER_DEAD", "data": { "id": "7c21…" } }
```

### `GAME_OVER`

`winner` vaut `null` s'il n'y a aucun survivant. Le serveur revient ensuite au lobby : nouvelle carte, joueurs ressuscités et « pas prêts ».

```json
{ "type": "GAME_OVER", "data": { "winner": "0b6f…" } }
```

### `ERROR`

Envoyé au seul client fautif.

```json
{ "type": "ERROR", "data": { "message": "Lobby plein" } }
```

| Message | Cause |
|---|---|
| `Format JSON invalide` | Le message n'est pas du JSON |
| `Message invalide` | Le champ `type` est absent |
| `Commande inconnue` | `type` non reconnu |
| `Action de jeu invalide` | Enveloppe `IN_GAME` mal formée |
| `Lobby plein` | 4 joueurs sont déjà inscrits |
| `Aucune position disponible` | Aucun point d'apparition libre |
| `Partie en cours` | Action de lobby pendant une partie |
| `Joueur non inscrit au lobby` | Action de lobby sans `JOIN_LOBBY` préalable |
| `Pseudo invalide` | Pseudo vide, trop long ou non textuel |
| `Personnage inconnu` | `characterId` hors catalogue |
| `Personnage déjà pris` | Personnage porté par un autre joueur |
| `État prêt invalide` | `ready` n'est pas un booléen |
| `Pas assez de joueurs` | `START_GAME` à moins de 2 joueurs |
| `Tous les joueurs ne sont pas prêts` | `START_GAME` alors qu'un joueur n'est pas prêt |
| `Partie non démarrée` | Action de jeu hors partie |
| `Joueur éliminé` | Action de jeu d'un joueur mort |
| `Direction invalide` | `direction` non reconnue |
| `Une bombe est déjà posée ici` | La case porte déjà une bombe |
| `Trop de bombes posées` | Quota de bombes du joueur atteint |
