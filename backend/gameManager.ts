import { WebSocket } from "ws";
import { Bomb } from "./Bomb";
import { rollBonus, type Bonus } from "./Bonus";
import { Player, type Direction } from "./Player";
import { TileMap, type TilePosition } from "./TileMap";
import { TileSet } from "./TileSet";

export type ClientMessage = { type: string; data?: unknown };

const TILE_SIZE = 32;
const PLAYER_HITBOX_SIZE = 32;
const MAX_MOVEMENT_STEP = 2;
const MAX_DELTA_MS = 50;
const ALIGNMENT_SPEED = 120;
const BOMB_TIMER_SECONDS = 3;
const DISCONNECT_GRACE_MS = 5000;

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
}

interface GameStateSnapshot {
  map: TileMapSnapshot;
  players: PlayerSnapshot[];
}

interface LobbyPlayerSnapshot {
  id: string;
  name: string;
  characterId: string;
  ready: boolean;
}

interface LobbyStateSnapshot {
  players: LobbyPlayerSnapshot[];
  mapId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDirection(value: unknown): value is Direction {
  return (
    value === "up" || value === "down" || value === "left" || value === "right"
  );
}

interface PlacedBomb {
  bomb: Bomb;
  timeout: NodeJS.Timeout;
}

function tileKey({ x, y }: TilePosition): string {
  return `${x},${y}`;
}

export class GameManager {
  private readonly clients = new Map<string, WebSocket>();
  private readonly connectionPlayers = new Map<string, string>();
  private readonly players = new Map<string, Player>();
  private readonly movementDirections = new Map<string, Direction>();
  private readonly bombs = new Map<string, PlacedBomb>();
  private readonly bonuses = new Map<string, Bonus>();
  private readonly pendingDisconnectTimers = new Map<string, NodeJS.Timeout>();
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
  private initialPlayerCount = 0;
  private selectedMapId = "classic";
  private gameMap = new TileMap(this.createMap());

  /**
   * @param random générateur dans [0, 1[ qui décide des bonus laissés par les
   * murs détruits (injectable pour rendre les tests déterministes).
   */
  constructor(
    private readonly random: () => number = Math.random,
    private readonly disconnectGraceMs = DISCONNECT_GRACE_MS,
  ) {}

  connect(
    connectionId: string,
    socket: WebSocket,
    nombre_joueurs: number,
  ): void {
    this.clients.set(connectionId, socket);
    this.connectionPlayers.set(connectionId, connectionId);
    console.log(
      `Client connecté! ID: ${connectionId} (${nombre_joueurs} connecté(s))`,
    );
  }

  disconnect(connectionId: string, nombre_joueurs: number): void {
    const playerId = this.connectionPlayers.get(connectionId);
    this.clients.delete(connectionId);
    this.connectionPlayers.delete(connectionId);
    if (
      playerId &&
      this.gameState === "IN_GAME" &&
      this.players.has(playerId)
    ) {
      const timeout = setTimeout(() => {
        this.pendingDisconnectTimers.delete(playerId);
        const isReconnected = [...this.connectionPlayers.values()].some(
          (connectedPlayerId) => connectedPlayerId === playerId,
        );
        if (isReconnected || !this.players.has(playerId)) return;

        this.removePlayer(playerId);
        this.broadcast("GAME_STATE", this.getGameState());
      }, this.disconnectGraceMs);
      timeout.unref?.();
      this.pendingDisconnectTimers.set(playerId, timeout);
    }
    console.log(
      `Client déconnecté ID: ${connectionId} (${nombre_joueurs} connecté(s))`,
    );
  }

  handleMessage(connectionId: string, message: ClientMessage): void {
    const socket = this.clients.get(connectionId);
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

    const playerId =
      this.connectionPlayers.get(connectionId) ?? connectionId;
    switch (type) {
      case "RECONNECT":
        this.reconnect(connectionId, socket, data);
        break;
      case "JOIN_LOBBY":
        this.joinLobby(playerId, socket, data);
        break;
      case "LEAVE_LOBBY":
        this.leaveLobby(connectionId, socket);
        break;
      case "START_GAME":
        this.startGame(playerId, socket, data);
        break;
      case "SET_READY":
        this.setReady(playerId, socket, data);
        break;
      case "SET_CHARACTER":
        this.setCharacter(playerId, socket, data);
        break;
      case "SELECT_MAP":
        this.selectMap(playerId, socket, data);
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
      const index = Math.floor(this.random() * breakableCandidates.length);
      const position = breakableCandidates.splice(index, 1)[0];
      const row = position && tiles[position.y];
      if (position && row) {
        row[position.x] = rock;
      }
    }

    return tiles;
  }

  private getGameState(): GameStateSnapshot {
    const tiles = this.gameMap.tiles;
    return {
      map: {
        width: tiles[0]?.length ?? 0,
        height: tiles.length,
        tiles: tiles.map((row) => row.map((tile) => tile.id)),
      },
      players: [...this.players.values()].map(({ id, x, y, direction }) => ({
        id,
        x,
        y,
        direction,
        moving: this.movementDirections.has(id),
      })),
    };
  }

  private getLobbyState(): LobbyStateSnapshot {
    return {
      players: [...this.players.values()].map(
        ({ id, name, characterId, ready }) => ({
          id,
          name,
          characterId,
          ready,
        }),
      ),
      mapId: this.selectedMapId,
    };
  }

  private joinLobby(
    playerId: string,
    socket: WebSocket,
    data: unknown,
  ): void {
    if (this.gameState !== "LOBBY") {
      this.send(socket, "ERROR", { message: "Partie en cours" });
      return;
    }
    if (this.players.has(playerId)) {
      const existing = this.players.get(playerId);
      if (existing) {
        this.send(socket, "JOINED_LOBBY", {
          id: existing.id,
          name: existing.name,
        });
      }
      return;
    }
    if (this.players.size >= 4) {
      this.send(socket, "ERROR", { message: "Lobby plein" });
      return;
    }

    const spawn = this.spawnPoints[this.players.size];
    if (!spawn) {
      this.send(socket, "ERROR", { message: "Aucune position disponible" });
      return;
    }

    const name =
      isRecord(data) && typeof data.name === "string"
        ? data.name.trim().slice(0, 24)
        : `Player ${this.players.size + 1}`;
    const player = new Player(
      playerId,
      (spawn.x + 0.5) * TILE_SIZE,
      (spawn.y + 0.5) * TILE_SIZE,
      name || `Player ${this.players.size + 1}`,
    );
    player.characterId = "perso-1";
    this.players.set(playerId, player);
    this.send(socket, "JOINED_LOBBY", { id: playerId, name: player.name });
    this.broadcastLobbyState();
  }

  private startGame(
    playerId: string,
    socket: WebSocket,
    data: unknown,
  ): void {
    if (this.gameState !== "LOBBY") {
      this.send(socket, "ERROR", { message: "Partie en cours" });
      return;
    }
    if (!this.players.has(playerId)) {
      this.send(socket, "ERROR", { message: "Joueur non inscrit au lobby" });
      return;
    }
    if (
      data !== undefined &&
      (!isRecord(data) ||
        (data.mapId !== undefined && typeof data.mapId !== "string"))
    ) {
      this.send(socket, "ERROR", { message: "Données de lancement invalides" });
      return;
    }
    const requestedMapId = isRecord(data) ? data.mapId : undefined;
    if (requestedMapId !== undefined && requestedMapId !== "classic") {
      this.send(socket, "ERROR", { message: "Map inconnue" });
      return;
    }
    if (requestedMapId !== undefined) {
      this.selectedMapId = requestedMapId;
    }
    if (this.players.size < 2 || this.players.size > 4) {
      this.send(socket, "ERROR", {
        message: "Il faut entre 2 et 4 joueurs",
      });
      return;
    }
    if ([...this.players.values()].some((player) => !player.ready)) {
      this.send(socket, "ERROR", {
        message: "Tous les joueurs doivent être prêts",
      });
      return;
    }
    const characterIds = [...this.players.values()].map(
      (player) => player.characterId,
    );
    if (characterIds.some((characterId) => characterId.length === 0)) {
      this.send(socket, "ERROR", {
        message: "Chaque joueur doit avoir un personnage",
      });
      return;
    }

    this.gameState = "IN_GAME";
    this.initialPlayerCount = this.players.size;
    this.gameMap = new TileMap(this.createMap());
    this.broadcast("GAME_STATE", this.getGameState());
    this.broadcast("IN_GAME", { mapId: this.selectedMapId });
  }

  private reconnect(
    connectionId: string,
    socket: WebSocket,
    data: unknown,
  ): void {
    if (!isRecord(data) || typeof data.playerId !== "string") {
      this.send(socket, "ERROR", { message: "ID joueur invalide" });
      return;
    }
    const playerId = data.playerId;
    const player = this.players.get(playerId);
    if (!player) {
      this.send(socket, "ERROR", { message: "Session introuvable" });
      return;
    }

    const pendingTimeout = this.pendingDisconnectTimers.get(playerId);
    if (pendingTimeout) {
      clearTimeout(pendingTimeout);
      this.pendingDisconnectTimers.delete(playerId);
    }
    this.connectionPlayers.set(connectionId, playerId);
    if (this.gameState === "LOBBY") {
      this.send(socket, "RECONNECTED_LOBBY", {
        id: player.id,
        name: player.name,
      });
      this.send(socket, "LOBBY_STATE", this.getLobbyState());
    } else {
      this.send(socket, "RECONNECTED_GAME", {
        id: player.id,
        mapId: this.selectedMapId,
      });
      this.send(socket, "GAME_STATE", this.getGameState());
      this.send(socket, "IN_GAME", { mapId: this.selectedMapId });
    }
  }

  private setReady(
    playerId: string,
    socket: WebSocket,
    data: unknown,
  ): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "LOBBY" || !player) {
      this.send(socket, "ERROR", { message: "Lobby indisponible" });
      return;
    }
    if (!isRecord(data) || typeof data.ready !== "boolean") {
      this.send(socket, "ERROR", { message: "État prêt invalide" });
      return;
    }
    if (data.ready && player.characterId.length === 0) {
      this.send(socket, "ERROR", {
        message: "Choisissez un personnage avant d'être prêt",
      });
      return;
    }
    player.ready = data.ready;
    this.broadcastLobbyState();
  }

  private setCharacter(
    playerId: string,
    socket: WebSocket,
    data: unknown,
  ): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "LOBBY" || !player) {
      this.send(socket, "ERROR", { message: "Lobby indisponible" });
      return;
    }
    if (
      !isRecord(data) ||
      typeof data.characterId !== "string" ||
      data.characterId.trim().length === 0
    ) {
      this.send(socket, "ERROR", { message: "Personnage invalide" });
      return;
    }
    const characterId = data.characterId.trim();
    player.characterId = characterId;
    player.ready = false;
    this.broadcastLobbyState();
  }

  private selectMap(
    playerId: string,
    socket: WebSocket,
    data: unknown,
  ): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "LOBBY" || !player) {
      this.send(socket, "ERROR", { message: "Lobby indisponible" });
      return;
    }
    if (
      !isRecord(data) ||
      typeof data.mapId !== "string" ||
      data.mapId !== "classic"
    ) {
      this.send(socket, "ERROR", { message: "Map inconnue" });
      return;
    }
    this.selectedMapId = data.mapId;
    this.broadcastLobbyState();
  }

  private leaveLobby(connectionId: string, socket: WebSocket): void {
    const playerId =
      this.connectionPlayers.get(connectionId) ?? connectionId;
    if (!this.players.has(playerId)) {
      this.send(socket, "ERROR", { message: "Joueur non inscrit au lobby" });
      return;
    }
    this.removePlayer(playerId);
    this.connectionPlayers.delete(connectionId);
    this.broadcastLobbyState();
  }

  private broadcastLobbyState(): void {
    this.broadcast("LOBBY_STATE", this.getLobbyState());
  }

  private startMoving(playerId: string, socket: WebSocket, data: unknown): void {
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

  updateMovement(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;

    const seconds = Math.min(deltaMs, MAX_DELTA_MS) / 1000;

    for (const [playerId, direction] of this.movementDirections) {
      const player = this.players.get(playerId);
      if (!player) continue;

      const distance = player.speed * seconds;
      const steps = Math.ceil(distance / MAX_MOVEMENT_STEP);
      const stepDistance = distance / steps;
      const alignmentDistance = (ALIGNMENT_SPEED * seconds) / steps;

      let moved = false;
      for (let step = 0; step < steps; step++) {
        const previousX = player.x;
        const previousY = player.y;
        player.move(direction, stepDistance);
        if (
          !this.isPlayerWalkable(player)
        ) {
          player.x = previousX;
          player.y = previousY;
          const aligned = this.alignToLane(
            player,
            direction,
            alignmentDistance,
          );
          if (!aligned) break;

          const alignedX = player.x;
          const alignedY = player.y;
          moved = true;
          player.move(direction, stepDistance);
          if (!this.isPlayerWalkable(player)) {
            player.x = alignedX;
            player.y = alignedY;
            break;
          }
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

  private isPlayerWalkable(player: Player): boolean {
    return this.gameMap.isAreaWalkable(
      player.x,
      player.y,
      PLAYER_HITBOX_SIZE,
      PLAYER_HITBOX_SIZE,
      TILE_SIZE,
    );
  }

  private alignToLane(
    player: Player,
    direction: Direction,
    alignmentDistance: number,
  ): boolean {
    const isHorizontal = direction === "left" || direction === "right";
    const position = isHorizontal ? player.y : player.x;
    const laneCenter =
      Math.round((position - TILE_SIZE / 2) / TILE_SIZE) * TILE_SIZE +
      TILE_SIZE / 2;
    const delta = laneCenter - position;
    if (Math.abs(delta) < 0.0001) return false;

    const previous = position;
    const next =
      position +
      Math.sign(delta) * Math.min(Math.abs(delta), alignmentDistance);
    if (isHorizontal) {
      player.y = next;
    } else {
      player.x = next;
    }
    if (!this.isPlayerWalkable(player)) {
      if (isHorizontal) {
        player.y = previous;
      } else {
        player.x = previous;
      }
      return false;
    }

    return true;
  }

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

  /**
   * Termine la partie quand il ne reste qu'un survivant (ou aucun).
   * Une partie lancée à un seul joueur (mode solo/debug) ne se termine que
   * lorsque ce joueur est éliminé.
   */
  private checkGameOver(): void {
    if (this.gameState !== "IN_GAME") return;

    const survivors = [...this.players.values()].filter(
      (player) => player.isAlive,
    );
    const isDuel = this.initialPlayerCount >= 2;
    const isOver = isDuel ? survivors.length <= 1 : survivors.length === 0;
    if (!isOver) return;

    this.broadcast("GAME_OVER", {
      winner: isDuel ? (survivors[0]?.id ?? null) : null,
    });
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
      player.direction = "down";
      player.ready = false;
      if (spawn) {
        player.x = (spawn.x + 0.5) * TILE_SIZE;
        player.y = (spawn.y + 0.5) * TILE_SIZE;
      }
    }
    this.broadcast("GAME_STATE", this.getGameState());
    this.broadcastLobbyState();
  }

  /** Retire un joueur ; arrête la partie s'il n'en reste plus assez. */
  private removePlayer(playerId: string): void {
    const pendingTimeout = this.pendingDisconnectTimers.get(playerId);
    if (pendingTimeout) {
      clearTimeout(pendingTimeout);
      this.pendingDisconnectTimers.delete(playerId);
    }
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

  private broadcastPosition(player: Player, moving: boolean): void {
    this.broadcast("POSITION_UPDATED", {
      id: player.id,
      x: player.x,
      y: player.y,
      direction: player.direction,
      moving,
    });
  }

  private send(socket: WebSocket, type: string, data?: unknown): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify(data === undefined ? { type } : { type, data }),
      );
    }
  }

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
