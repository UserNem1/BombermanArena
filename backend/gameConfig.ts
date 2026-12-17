import type { TilePosition } from "./TileMap";

/** Côté d'une case, en pixels. */
export const TILE_SIZE = 32;
/** Côté de la hitbox carrée d'un joueur, en pixels. */
export const PLAYER_HITBOX_SIZE = 20;

export const GRID_WIDTH = 21;
export const GRID_HEIGHT = 13;

/** Cases de départ, dans l'ordre d'attribution. */
export const SPAWN_POINTS: readonly TilePosition[] = [
  { x: 1, y: 1 },
  { x: GRID_WIDTH - 2, y: GRID_HEIGHT - 2 },
  { x: GRID_WIDTH - 2, y: 1 },
  { x: 1, y: GRID_HEIGHT - 2 },
];

/** Clé d'indexation d'une case dans les Map de bombes et de bonus. */
export function tileKey({ x, y }: TilePosition): string {
  return `${x},${y}`;
}

/** Case contenant le point (x, y) exprimé en pixels. */
export function tileAt(x: number, y: number): TilePosition {
  return { x: Math.floor(x / TILE_SIZE), y: Math.floor(y / TILE_SIZE) };
}

/** Centre d'une case, en pixels. */
export function tileCenter(tile: TilePosition): TilePosition {
  return { x: (tile.x + 0.5) * TILE_SIZE, y: (tile.y + 0.5) * TILE_SIZE };
}

/** Vrai si la valeur est un objet non nul, dont on peut lire les propriétés. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
