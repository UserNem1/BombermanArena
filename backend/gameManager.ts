import { WebSocket } from "ws";
import { Bomb } from "./Bomb";
import { rollBonus, type Bonus } from "./Bonus";
import { CHARACTER_IDS, parseName, type LobbyPlayer } from "./Lobby";
import { Player, type Direction } from "./Player";
import { TileMap, type TilePosition } from "./TileMap";
import { TileSet } from "./TileSet";

/** Enveloppe JSON de tout message envoyé par un client. */
export type ClientMessage = { type: string; data?: unknown };

const TILE_SIZE = 32;
const PLAYER_HITBOX_SIZE = 20;
const MAX_MOVEMENT_STEP = 2;
const MAX_DELTA_MS = 50;
const BOMB_TIMER_SECONDS = 3;
const MIN_PLAYERS = 2;

interface TileMapSnapshot {
  width: number;
  height: number;
  tiles: string[][];
}

interface PlayerSnapshot {
  id: string;
  x: number;
  y: number;
  direction: Direction;
  moving: boolean;
  isAlive: boolean;
  stats: { maxBombs: number; bombRange: number; speed: number };
}

interface BombSnapshot {
  ownerId: string;
  x: number;
  y: number;
  range: number;
}

/** Tout ce dont un client a besoin pour afficher la partie en cours. */
interface GameStateSnapshot {
  map: TileMapSnapshot;
  players: PlayerSnapshot[];
  bombs: BombSnapshot[];
  bonuses: Bonus[];
}

/** Vrai si la valeur est un objet non nul, dont on peut lire les propriétés. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Vrai si la valeur est une direction de déplacement valide. */
function isDirection(value: unknown): value is Direction {
  return (
    value === "up" || value === "down" || value === "left" || value === "right"
  );
}

interface PlacedBomb {
  bomb: Bomb;
  timeout: NodeJS.Timeout;
}

/** Clé d'indexation d'une case dans les Map de bombes et de bonus. */
function tileKey({ x, y }: TilePosition): string {
  return `${x},${y}`;
}

/**
 * Autorité de la partie : détient l'état du jeu, applique les règles
 * (déplacements, bombes, bonus, fin de partie) et diffuse les changements
 * aux clients connectés.
 */
export class GameManager {
  private readonly clients = new Map<string, WebSocket>();
  private readonly players = new Map<string, Player>();
  private readonly movementDirections = new Map<string, Direction>();
  private readonly bombs = new Map<string, PlacedBomb>();
  private readonly bonuses = new Map<string, Bonus>();
  private readonly tileSet = new TileSet();
  private readonly gridWidth = 21;
  private readonly gridHeight = 13;
  /** Cases de départ, dans l'ordre d'arrivée des joueurs dans le lobby. */
  private readonly spawnPoints: TilePosition[] = [
    { x: 1, y: 1 },
    { x: this.gridWidth - 2, y: this.gridHeight - 2 },
    { x: this.gridWidth - 2, y: 1 },
    { x: 1, y: this.gridHeight - 2 },
  ];
  private gameState: "LOBBY" | "IN_GAME" = "LOBBY";
  private gameMap = new TileMap(this.createMap());

  /**
   * @param random générateur dans [0, 1[ qui décide des bonus laissés par les
   * murs détruits (injectable pour rendre les tests déterministes).
   */
  constructor(private readonly random: () => number = Math.random) {}

  /**
   * Enregistre un client. Il ne devient un joueur qu'après `JOIN_LOBBY`.
   * @param playerId identifiant attribué par le serveur.
   * @param socket connexion WebSocket du client.
   * @param nombre_joueurs nombre de clients connectés, pour le journal.
   */
  connect(playerId: string, socket: WebSocket, nombre_joueurs: number): void {
    this.clients.set(playerId, socket);
    console.log(
      `Client connecté! ID: ${playerId} (${nombre_joueurs} connecté(s))`,
    );
  }

  /**
   * Oublie un client et retire son joueur du lobby ou de la partie.
   * @param playerId identifiant du client parti.
   * @param nombre_joueurs nombre de clients connectés, pour le journal.
   */
  disconnect(playerId: string, nombre_joueurs: number): void {
    this.clients.delete(playerId);
    this.removePlayer(playerId);
    this.broadcastLobby();
    console.log(
      `Client déconnecté ID: ${playerId} (${nombre_joueurs} connecté(s))`,
    );
  }

  /**
   * Point d'entrée des messages clients : route la commande selon son type.
   * Accepte aussi les commandes enveloppées dans un message `IN_GAME`.
   * @param playerId identifiant de l'expéditeur.
   * @param message message déjà désérialisé.
   */
  handleMessage(playerId: string, message: ClientMessage): void {
    const socket = this.clients.get(playerId);
    if (!socket) return;

    let { type, data } = message;
    if (type === "IN_GAME") {
      if (typeof data === "string") {
        try {
          data = JSON.parse(data) as unknown;
        } catch {
          this.send(socket, "ERROR", { message: "Action de jeu invalide" });
          return;
        }
      }
      if (!isRecord(data) || typeof data.type !== "string") {
        this.send(socket, "ERROR", { message: "Action de jeu invalide" });
        return;
      }
      type = data.type;
      data = data.data ?? data;
    }

    switch (type) {
      case "JOIN_LOBBY":
        this.joinLobby(playerId, socket);
        break;
      case "LEAVE_LOBBY":
        this.removePlayer(playerId);
        this.broadcast("GAME_STATE", this.getGameState());
        this.broadcastLobby();
        break;
      case "SET_NAME":
      case "SET_CHARACTER":
      case "SET_READY":
        this.updateLobbyPlayer(playerId, socket, type, data);
        break;
      case "GET_GAME_STATE":
        this.send(socket, "GAME_STATE", this.getGameState());
        break;
      case "START_GAME":
        this.startGame(playerId, socket);
        break;
      case "MOVE":
        this.startMoving(playerId, socket, data);
        break;
      case "STOP_MOVE":
        this.stopMoving(playerId, socket);
        break;
      case "PLACE_BOMB":
        this.placeBomb(playerId, socket);
        break;
      default:
        this.send(socket, "ERROR", { message: "Commande inconnue" });
    }
  }

  /** Génère une grille : bordure, piliers fixes et 20 murs cassables hors des zones de départ. */
  private createMap(): TileMap["tiles"] {
    const floor = this.tileSet.get_tile("floor");
    const wall = this.tileSet.get_tile("wall");
    const rock = this.tileSet.get_tile("rock");
    const breakableCandidates: { x: number; y: number }[] = [];
    const tiles = Array.from({ length: this.gridHeight }, (_, y) =>
      Array.from({ length: this.gridWidth }, (_, x) => {
        const isBorder =
          x === 0 ||
          y === 0 ||
          x === this.gridWidth - 1 ||
          y === this.gridHeight - 1;
        if (isBorder || (x % 2 === 0 && y % 2 === 0)) {
          return wall;
        }

        const nearSpawn = this.spawnPoints.some(
          (spawn) => Math.abs(spawn.x - x) <= 1 && Math.abs(spawn.y - y) <= 1,
        );
        if (!nearSpawn) {
          breakableCandidates.push({ x, y });
        }
        return floor;
      }),
    );

    for (let count = 0; count < 20 && breakableCandidates.length > 0; count++) {
      const index = Math.floor(Math.random() * breakableCandidates.length);
      const position = breakableCandidates.splice(index, 1)[0];
      const row = position && tiles[position.y];
      if (position && row) {
        row[position.x] = rock;
      }
    }

    return tiles;
  }

  /** Construit le snapshot sérialisable de la partie. */
  private getGameState(): GameStateSnapshot {
    const tiles = this.gameMap.tiles;
    return {
      map: {
        width: tiles[0]?.length ?? 0,
        height: tiles.length,
        tiles: tiles.map((row) => row.map((tile) => tile.id)),
      },
      players: [...this.players.values()].map((player) => ({
        id: player.id,
        x: player.x,
        y: player.y,
        direction: player.direction,
        moving: this.movementDirections.has(player.id),
        isAlive: player.isAlive,
        stats: {
          maxBombs: player.maxBombs,
          bombRange: player.bombRange,
          speed: player.speed,
        },
      })),
      bombs: [...this.bombs.values()].map(({ bomb }) => ({
        ownerId: bomb.owner.id,
        x: bomb.x,
        y: bomb.y,
        range: bomb.explosionRadius,
      })),
      bonuses: [...this.bonuses.values()],
    };
  }

  /** Inscrit le client comme joueur, s'il reste une place et que la partie n'a pas commencé. */
  private joinLobby(playerId: string, socket: WebSocket): void {
    if (this.gameState !== "LOBBY") {
      this.send(socket, "ERROR", { message: "Partie en cours" });
      return;
    }
    if (this.players.has(playerId)) return;
    if (this.players.size >= 4) {
      this.send(socket, "ERROR", { message: "Lobby plein" });
      return;
    }

    const spawn = this.findFreeSpawn();
    if (!spawn) {
      this.send(socket, "ERROR", { message: "Aucune position disponible" });
      return;
    }

    const player = new Player(
      playerId,
      (spawn.x + 0.5) * TILE_SIZE,
      (spawn.y + 0.5) * TILE_SIZE,
      `Joueur ${this.spawnPoints.indexOf(spawn) + 1}`,
    );
    player.characterId =
      CHARACTER_IDS.find((id) => !this.isCharacterTaken(id)) ?? "";
    this.players.set(playerId, player);
    this.send(socket, "JOINED_LOBBY", { id: playerId });
    this.broadcast("GAME_STATE", this.getGameState());
    this.broadcastLobby();
  }

  /** Vrai si un joueur inscrit porte déjà ce personnage. */
  private isCharacterTaken(characterId: string): boolean {
    return [...this.players.values()].some(
      (player) => player.characterId === characterId,
    );
  }

  /** Applique un changement de pseudo, de personnage ou d'état « prêt ». */
  private updateLobbyPlayer(
    playerId: string,
    socket: WebSocket,
    type: "SET_NAME" | "SET_CHARACTER" | "SET_READY",
    data: unknown,
  ): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "LOBBY") {
      this.send(socket, "ERROR", { message: "Partie en cours" });
      return;
    }
    if (!player) {
      this.send(socket, "ERROR", { message: "Joueur non inscrit au lobby" });
      return;
    }

    const error = this.applyLobbyChange(
      player,
      type,
      isRecord(data) ? data : {},
    );
    if (error) {
      this.send(socket, "ERROR", { message: error });
      return;
    }
    this.broadcastLobby();
  }

  /** @returns le message d'erreur si la demande est refusée. */
  private applyLobbyChange(
    player: Player,
    type: "SET_NAME" | "SET_CHARACTER" | "SET_READY",
    data: Record<string, unknown>,
  ): string | undefined {
    switch (type) {
      case "SET_NAME": {
        const name = parseName(data.name);
        if (!name) return "Pseudo invalide";
        player.name = name;
        return undefined;
      }
      case "SET_CHARACTER": {
        const id = data.characterId;
        if (typeof id !== "string" || !CHARACTER_IDS.includes(id)) {
          return "Personnage inconnu";
        }
        if (id !== player.characterId && this.isCharacterTaken(id)) {
          return "Personnage déjà pris";
        }
        player.characterId = id;
        return undefined;
      }
      case "SET_READY": {
        if (typeof data.ready !== "boolean") return "État prêt invalide";
        player.ready = data.ready;
        return undefined;
      }
    }
  }

  /** Diffuse la composition actuelle de la salle d'attente. */
  private broadcastLobby(): void {
    const players: LobbyPlayer[] = [...this.players.values()].map(
      ({ id, name, characterId, ready }) => ({ id, name, characterId, ready }),
    );
    this.broadcast("LOBBY_UPDATE", { playerCount: players.length, players });
  }

  /**
   * Premier point d'apparition qu'aucun joueur du lobby n'occupe. Se baser sur
   * le nombre de joueurs ne suffit pas : après un départ, il désignerait la
   * place d'un joueur encore présent.
   */
  private findFreeSpawn(): TilePosition | undefined {
    const players = [...this.players.values()];
    return this.spawnPoints.find(
      (spawn) =>
        !players.some(
          (player) =>
            Math.floor(player.x / TILE_SIZE) === spawn.x &&
            Math.floor(player.y / TILE_SIZE) === spawn.y,
        ),
    );
  }

  /** Lance la partie si le demandeur est inscrit et que 2 joueurs ou plus sont tous prêts. */
  private startGame(playerId: string, socket: WebSocket): void {
    if (this.gameState !== "LOBBY") {
      this.send(socket, "ERROR", { message: "Partie en cours" });
      return;
    }
    if (!this.players.has(playerId)) {
      this.send(socket, "ERROR", { message: "Joueur non inscrit au lobby" });
      return;
    }
    if (this.players.size < MIN_PLAYERS) {
      this.send(socket, "ERROR", { message: "Pas assez de joueurs" });
      return;
    }

    if (![...this.players.values()].every((player) => player.ready)) {
      this.send(socket, "ERROR", {
        message: "Tous les joueurs ne sont pas prêts",
      });
      return;
    }

    this.gameState = "IN_GAME";
    this.broadcast("IN_GAME");
  }

  /** Enregistre la direction demandée ; le déplacement est appliqué par `updateMovement`. */
  private startMoving(
    playerId: string,
    socket: WebSocket,
    data: unknown,
  ): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "IN_GAME" || !player) {
      this.send(socket, "ERROR", { message: "Partie non démarrée" });
      return;
    }
    if (!player.isAlive) {
      this.send(socket, "ERROR", { message: "Joueur éliminé" });
      return;
    }
    const direction = isRecord(data) ? data.direction : undefined;
    if (!isDirection(direction)) {
      this.send(socket, "ERROR", { message: "Direction invalide" });
      return;
    }

    const previousDirection = this.movementDirections.get(playerId);
    player.direction = direction;
    this.movementDirections.set(playerId, direction);
    if (previousDirection !== direction) {
      this.broadcastPosition(player, true);
    }
  }

  /** Arrête le déplacement du joueur et diffuse sa position finale. */
  private stopMoving(playerId: string, socket: WebSocket): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "IN_GAME" || !player) {
      this.send(socket, "ERROR", { message: "Partie non démarrée" });
      return;
    }

    if (this.movementDirections.delete(playerId)) {
      this.broadcastPosition(player, false);
    }
  }

  /**
   * Fait avancer les joueurs en mouvement. Le trajet est découpé en petits pas
   * pour ne pas traverser un obstacle entre deux ticks.
   * @param deltaMs temps écoulé depuis le tick précédent, en millisecondes (plafonné).
   */
  updateMovement(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;

    const seconds = Math.min(deltaMs, MAX_DELTA_MS) / 1000;

    for (const [playerId, direction] of this.movementDirections) {
      const player = this.players.get(playerId);
      if (!player) continue;

      const distance = player.speed * seconds;
      const steps = Math.ceil(distance / MAX_MOVEMENT_STEP);
      const stepDistance = distance / steps;

      let moved = false;
      for (let step = 0; step < steps; step++) {
        const previousX = player.x;
        const previousY = player.y;
        player.move(direction, stepDistance);
        if (!this.canMove(previousX, previousY, player.x, player.y)) {
          player.x = previousX;
          player.y = previousY;
          break;
        }
        moved = true;
      }

      if (moved) {
        this.broadcastPosition(player, true);
        this.collectBonus(player);
      } else {
        this.movementDirections.delete(playerId);
        this.broadcastPosition(player, false);
      }
    }
  }

  /**
   * Vrai si un joueur peut passer d'une position à l'autre : ni mur, ni bombe.
   * Une bombe que le joueur touche déjà ne le bloque pas, ce qui permet au
   * poseur de sortir de sa case ; une fois sorti, il ne peut plus y revenir.
   */
  private canMove(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): boolean {
    const size = PLAYER_HITBOX_SIZE;
    if (!this.gameMap.isAreaWalkable(toX, toY, size, size, TILE_SIZE)) {
      return false;
    }
    return [...this.bombs.values()].every(
      ({ bomb }) =>
        !this.touchesTile(toX, toY, bomb) ||
        this.touchesTile(fromX, fromY, bomb),
    );
  }

  /** Vrai si la hitbox d'un joueur centré en (x, y) recouvre la case donnée. */
  private touchesTile(x: number, y: number, tile: TilePosition): boolean {
    const reach = (TILE_SIZE + PLAYER_HITBOX_SIZE) / 2 - 0.0001;
    return (
      Math.abs(x - (tile.x + 0.5) * TILE_SIZE) < reach &&
      Math.abs(y - (tile.y + 0.5) * TILE_SIZE) < reach
    );
  }

  /** Pose une bombe sur la case du joueur, dans la limite de son quota, et arme son minuteur. */
  private placeBomb(playerId: string, socket: WebSocket): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "IN_GAME" || !player) {
      this.send(socket, "ERROR", { message: "Partie non démarrée" });
      return;
    }
    if (!player.isAlive) {
      this.send(socket, "ERROR", { message: "Joueur éliminé" });
      return;
    }

    const position = {
      x: Math.floor(player.x / TILE_SIZE),
      y: Math.floor(player.y / TILE_SIZE),
    };
    const key = tileKey(position);
    if (this.bombs.has(key)) {
      this.send(socket, "ERROR", { message: "Une bombe est déjà posée ici" });
      return;
    }
    const ownBombs = [...this.bombs.values()].filter(
      ({ bomb }) => bomb.owner === player,
    ).length;
    if (ownBombs >= player.maxBombs) {
      this.send(socket, "ERROR", { message: "Trop de bombes posées" });
      return;
    }

    const bomb = new Bomb(
      player,
      position.x,
      position.y,
      BOMB_TIMER_SECONDS,
      player.bombRange,
    );
    const timeout = setTimeout(() => this.detonate(key), bomb.timer * 1000);
    // Un minuteur de bombe ne doit pas empêcher le processus de s'arrêter.
    timeout.unref?.();
    this.bombs.set(key, { bomb, timeout });
    this.broadcast("BOMB_PLACED", { id: playerId, x: bomb.x, y: bomb.y });
  }

  /**
   * Fait exploser la bombe posée sur `startKey`, ainsi que, en réaction en
   * chaîne, toutes les bombes atteintes par les flammes. Détruit les murs
   * touchés, élimine les joueurs brûlés puis vérifie la fin de partie.
   */
  private detonate(startKey: string): void {
    const start = this.bombs.get(startKey);
    if (!start || this.gameState !== "IN_GAME") return;

    const floor = this.tileSet.get_tile("floor");
    const burned = new Map<string, TilePosition>();
    const destroyed: TilePosition[] = [];
    const queue = [startKey];

    for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
      const placed = this.bombs.get(key);
      if (!placed) continue;
      clearTimeout(placed.timeout);
      this.bombs.delete(key);

      const { bomb } = placed;
      const blast = this.gameMap.computeBlast(
        bomb.x,
        bomb.y,
        bomb.explosionRadius,
      );
      for (const tile of blast.destroyed) {
        if (this.gameMap.destroyTile(tile.x, tile.y, floor)) {
          destroyed.push(tile);
        }
      }
      for (const tile of blast.burned) {
        const burnedKey = tileKey(tile);
        burned.set(burnedKey, tile);
        if (this.bombs.has(burnedKey)) queue.push(burnedKey);
      }
    }

    this.broadcast("BOMB_EXPLODED", {
      x: start.bomb.x,
      y: start.bomb.y,
      burnedTiles: [...burned.values()],
      destroyedTiles: destroyed,
    });
    this.destroyBonusesOn(burned);
    this.spawnBonusesOn(destroyed);
    this.eliminatePlayersOn(burned);
    this.checkGameOver();
  }

  /** Les flammes détruisent les bonus qui se trouvent déjà sur leur chemin. */
  private destroyBonusesOn(burned: Map<string, TilePosition>): void {
    for (const key of burned.keys()) {
      const bonus = this.bonuses.get(key);
      if (!bonus) continue;
      this.bonuses.delete(key);
      this.broadcast("BONUS_DESTROYED", { x: bonus.x, y: bonus.y });
    }
  }

  /** Chaque mur détruit a une chance de laisser un bonus à sa place. */
  private spawnBonusesOn(destroyed: TilePosition[]): void {
    for (const tile of destroyed) {
      const kind = rollBonus(this.random);
      if (!kind) continue;
      const bonus: Bonus = { kind, x: tile.x, y: tile.y };
      this.bonuses.set(tileKey(tile), bonus);
      this.broadcast("BONUS_SPAWNED", bonus);
    }
  }

  /** Fait ramasser au joueur le bonus présent sur sa case, s'il y en a un. */
  private collectBonus(player: Player): void {
    if (!player.isAlive) return;
    const tile = {
      x: Math.floor(player.x / TILE_SIZE),
      y: Math.floor(player.y / TILE_SIZE),
    };
    const key = tileKey(tile);
    const bonus = this.bonuses.get(key);
    if (!bonus) return;

    this.bonuses.delete(key);
    player.applyBonus(bonus.kind);
    this.broadcast("BONUS_PICKED", {
      id: player.id,
      x: bonus.x,
      y: bonus.y,
      kind: bonus.kind,
      stats: {
        maxBombs: player.maxBombs,
        bombRange: player.bombRange,
        speed: player.speed,
      },
    });
  }

  /** Élimine les joueurs vivants dont la case est dans les flammes. */
  private eliminatePlayersOn(burned: Map<string, TilePosition>): void {
    for (const [id, player] of this.players) {
      if (!player.isAlive) continue;
      const tile = {
        x: Math.floor(player.x / TILE_SIZE),
        y: Math.floor(player.y / TILE_SIZE),
      };
      if (burned.has(tileKey(tile))) {
        player.die();
        this.movementDirections.delete(id);
        this.broadcast("PLAYER_DEAD", { id });
      }
    }
  }

  /** Termine la partie quand il ne reste qu'un survivant (ou aucun). */
  private checkGameOver(): void {
    if (this.gameState !== "IN_GAME") return;

    const survivors = [...this.players.values()].filter(
      (player) => player.isAlive,
    );
    if (survivors.length > 1) return;

    this.broadcast("GAME_OVER", { winner: survivors[0]?.id ?? null });
    this.resetGame();
  }

  /** Retourne au lobby : nouvelle carte, bombes annulées, joueurs ressuscités. */
  private resetGame(): void {
    this.clearBombs();
    this.bonuses.clear();
    this.movementDirections.clear();
    this.gameState = "LOBBY";
    this.gameMap = new TileMap(this.createMap());

    let index = 0;
    for (const player of this.players.values()) {
      const spawn = this.spawnPoints[index++];
      player.revive();
      player.ready = false;
      player.direction = "down";
      if (spawn) {
        player.x = (spawn.x + 0.5) * TILE_SIZE;
        player.y = (spawn.y + 0.5) * TILE_SIZE;
      }
    }
    this.broadcast("GAME_STATE", this.getGameState());
    this.broadcastLobby();
  }

  /** Retire un joueur ; arrête la partie s'il n'en reste plus assez. */
  private removePlayer(playerId: string): void {
    const existed = this.players.delete(playerId);
    this.movementDirections.delete(playerId);
    if (this.players.size === 0) {
      this.clearBombs();
      this.bonuses.clear();
      this.gameState = "LOBBY";
    } else if (existed) {
      this.checkGameOver();
    }
  }

  /** Annule les minuteurs de toutes les bombes en attente. */
  private clearBombs(): void {
    for (const { timeout } of this.bombs.values()) clearTimeout(timeout);
    this.bombs.clear();
  }

  /** Diffuse la position d'un joueur à tous les clients. */
  private broadcastPosition(player: Player, moving: boolean): void {
    this.broadcast("POSITION_UPDATED", {
      id: player.id,
      x: player.x,
      y: player.y,
      direction: player.direction,
      moving,
    });
  }

  /** Envoie un message à un seul client, si sa connexion est ouverte. */
  private send(socket: WebSocket, type: string, data?: unknown): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify(data === undefined ? { type } : { type, data }),
      );
    }
  }

  /** Envoie un message à tous les clients dont la connexion est ouverte. */
  private broadcast(type: string, data?: unknown): void {
    const payload = JSON.stringify(
      data === undefined ? { type } : { type, data },
    );
    for (const socket of this.clients.values()) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(payload);
      }
    }
  }
}
