import { GRID_HEIGHT, GRID_WIDTH, SPAWN_POINTS } from "./gameConfig";
import { TileMap, type TilePosition } from "./TileMap";
import type { TileSet } from "./TileSet";

const BREAKABLE_WALL_COUNT = 20;

function isFixedWall(x: number, y: number): boolean {
  const isBorder =
    x === 0 || y === 0 || x === GRID_WIDTH - 1 || y === GRID_HEIGHT - 1;
  return isBorder || (x % 2 === 0 && y % 2 === 0);
}

function isNearSpawn(x: number, y: number): boolean {
  return SPAWN_POINTS.some(
    (spawn) => Math.abs(spawn.x - x) <= 1 && Math.abs(spawn.y - y) <= 1,
  );
}

/** Génère une grille : bordure, piliers fixes et murs cassables hors des zones de départ. */
export function generateMap(tileSet: TileSet): TileMap {
  const floor = tileSet.get_tile("floor");
  const wall = tileSet.get_tile("wall");
  const rock = tileSet.get_tile("rock");
  const candidates: TilePosition[] = [];
  const tiles = Array.from({ length: GRID_HEIGHT }, (_, y) =>
    Array.from({ length: GRID_WIDTH }, (_, x) => {
      if (isFixedWall(x, y)) return wall;
      if (!isNearSpawn(x, y)) candidates.push({ x, y });
      return floor;
    }),
  );

  const map = new TileMap(tiles);
  for (let n = 0; n < BREAKABLE_WALL_COUNT && candidates.length > 0; n++) {
    const index = Math.floor(Math.random() * candidates.length);
    const [position] = candidates.splice(index, 1);
    if (position) map.setTile(position.x, position.y, rock);
  }
  return map;
}
