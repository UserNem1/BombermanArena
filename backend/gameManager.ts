import { WebSocket } from "ws";
import { Bomb } from "./Bomb";
import { Player, type Direction } from "./Player";
import { TileMap } from "./TileMap";
import { TileSet } from "./TileSet";

export type ClientMessage = { type: string; data?: unknown };

const TILE_SIZE = 32;
const PLAYER_HITBOX_SIZE = 20;
const PLAYER_SPEED = 180;
const MAX_MOVEMENT_STEP = 2;
const MAX_DELTA_MS = 50;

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDirection(value: unknown): value is Direction {
  return (
    value === "up" || value === "down" || value === "left" || value === "right"
  );
}

export class GameManager {
  private readonly clients = new Map<string, WebSocket>();
  private readonly players = new Map<string, Player>();
  private readonly movementDirections = new Map<string, Direction>();
  private readonly tileSet = new TileSet();
  private readonly gridWidth = 21;
  private readonly gridHeight = 13;
  private gameState: "LOBBY" | "IN_GAME" = "LOBBY";
  private readonly gameMap = new TileMap(this.createMap());

  connect(playerId: string, socket: WebSocket, nombre_joueurs: number): void {
    this.clients.set(playerId, socket);
    console.log(
      `Client connecté! ID: ${playerId} (${nombre_joueurs} connecté(s))`,
    );
  }

  disconnect(playerId: string, nombre_joueurs: number): void {
    this.clients.delete(playerId);
    this.players.delete(playerId);
    this.movementDirections.delete(playerId);
    if (this.players.size === 0) {
      this.gameState = "LOBBY";
    }
    this.broadcast("LOBBY_UPDATE", { playerCount: this.players.size });
    console.log(
      `Client déconnecté ID: ${playerId} (${nombre_joueurs} connecté(s))`,
    );
  }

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
        this.players.delete(playerId);
        this.movementDirections.delete(playerId);
        if (this.players.size === 0) {
          this.gameState = "LOBBY";
        }
        this.broadcast("GAME_STATE", this.getGameState());
        this.broadcast("LOBBY_UPDATE", { playerCount: this.players.size });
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

  private createMap(): TileMap["tiles"] {
    const floor = this.tileSet.get_tile("floor");
    const wall = this.tileSet.get_tile("wall");
    const rock = this.tileSet.get_tile("rock");
    const spawnPoints = [
      { x: 1, y: 1 },
      { x: this.gridWidth - 2, y: 1 },
      { x: 1, y: this.gridHeight - 2 },
      { x: this.gridWidth - 2, y: this.gridHeight - 2 },
    ];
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

        const nearSpawn = spawnPoints.some(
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

    const spawnPoints = [
      { x: 1, y: 1 },
      { x: this.gridWidth - 2, y: this.gridHeight - 2 },
      { x: this.gridWidth - 2, y: 1 },
      { x: 1, y: this.gridHeight - 2 },
    ];
    const spawn = spawnPoints[this.players.size];
    if (!spawn) {
      this.send(socket, "ERROR", { message: "Aucune position disponible" });
      return;
    }

    this.players.set(
      playerId,
      new Player(
        playerId,
        (spawn.x + 0.5) * TILE_SIZE,
        (spawn.y + 0.5) * TILE_SIZE,
      ),
    );
    this.send(socket, "JOINED_LOBBY", { id: playerId });
    this.broadcast("GAME_STATE", this.getGameState());
    this.broadcast("LOBBY_UPDATE", { playerCount: this.players.size });
  }

  private startGame(playerId: string, socket: WebSocket): void {
    if (this.gameState !== "LOBBY") {
      this.send(socket, "ERROR", { message: "Partie en cours" });
      return;
    }
    if (!this.players.has(playerId)) {
      this.send(socket, "ERROR", { message: "Joueur non inscrit au lobby" });
      return;
    }
    if (this.players.size < 1) {
      this.send(socket, "ERROR", { message: "Pas assez de joueurs" });
      return;
    }

    this.gameState = "IN_GAME";
    this.broadcast("IN_GAME");
  }

  private startMoving(playerId: string, socket: WebSocket, data: unknown): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "IN_GAME" || !player) {
      this.send(socket, "ERROR", { message: "Partie non démarrée" });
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

    const distance = PLAYER_SPEED * (Math.min(deltaMs, MAX_DELTA_MS) / 1000);
    const steps = Math.ceil(distance / MAX_MOVEMENT_STEP);
    const stepDistance = distance / steps;

    for (const [playerId, direction] of this.movementDirections) {
      const player = this.players.get(playerId);
      if (!player) continue;

      let moved = false;
      for (let step = 0; step < steps; step++) {
        const previousX = player.x;
        const previousY = player.y;
        player.move(direction, stepDistance);
        if (
          !this.gameMap.isAreaWalkable(
            player.x,
            player.y,
            PLAYER_HITBOX_SIZE,
            PLAYER_HITBOX_SIZE,
            TILE_SIZE,
          )
        ) {
          player.x = previousX;
          player.y = previousY;
          break;
        }
        moved = true;
      }

      if (moved) {
        this.broadcastPosition(player, true);
      } else {
        this.movementDirections.delete(playerId);
        this.broadcastPosition(player, false);
      }
    }
  }

  private placeBomb(playerId: string, socket: WebSocket): void {
    const player = this.players.get(playerId);
    if (this.gameState !== "IN_GAME" || !player) {
      this.send(socket, "ERROR", { message: "Partie non démarrée" });
      return;
    }

    const bomb = new Bomb(
      player,
      Math.floor(player.x / TILE_SIZE),
      Math.floor(player.y / TILE_SIZE),
      3,
      2,
    );
    this.broadcast("BOMB_PLACED", { id: playerId, x: bomb.x, y: bomb.y });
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
