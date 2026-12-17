import type { Bomb } from "./Bomb";
import type { Bonus } from "./Bonus";
import { generateMap } from "./MapGenerator";
import type { Direction, Player } from "./Player";
import type { TileMap } from "./TileMap";
import { TileSet } from "./TileSet";

/** Bombe en attente d'explosion, avec le minuteur qui la déclenchera. */
export interface PlacedBomb {
  bomb: Bomb;
  timeout: NodeJS.Timeout;
}

/** Tout ce dont un client a besoin pour afficher la partie en cours. */
export interface GameStateSnapshot {
  map: { width: number; height: number; tiles: string[][] };
  players: {
    id: string;
    x: number;
    y: number;
    direction: Direction;
    moving: boolean;
    isAlive: boolean;
    stats: { maxBombs: number; bombRange: number; speed: number };
  }[];
  bombs: { ownerId: string; x: number; y: number; range: number }[];
  bonuses: Bonus[];
}

/**
 * État partagé d'une partie. Il ne contient aucune règle : celles-ci sont
 * appliquées par les services (lobby, déplacements, bombes, bonus).
 */
export class GameWorld {
  readonly players = new Map<string, Player>();
  readonly movementDirections = new Map<string, Direction>();
  readonly bombs = new Map<string, PlacedBomb>();
  readonly bonuses = new Map<string, Bonus>();
  readonly tileSet = new TileSet();
  gameState: "LOBBY" | "IN_GAME" = "LOBBY";
  gameMap: TileMap = generateMap(this.tileSet);

  /** Construit le snapshot sérialisable de la partie. */
  snapshot(): GameStateSnapshot {
    const { tiles } = this.gameMap;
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
}
