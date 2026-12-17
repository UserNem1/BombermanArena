import { Tile } from "./Tile";

/** Coordonnées d'une case de la grille (en cases, pas en pixels). */
export interface TilePosition {
  x: number;
  y: number;
}

/** Résultat du calcul d'une explosion. */
export interface Blast {
  /** Cases touchées par les flammes (origine incluse). */
  burned: TilePosition[];
  /** Sous-ensemble de `burned` : murs destructibles à détruire. */
  destroyed: TilePosition[];
}

export class TileMap {
  constructor(public readonly tiles: Tile[][] = []) {}

  getTile(x: number, y: number): Tile | null {
    return this.tiles[y]?.[x] ?? null;
  }

  setTile(x: number, y: number, tile: Tile): void {
    const row = this.tiles[y];
    if (row && x >= 0 && x < row.length) {
      row[x] = tile;
    }
  }

  isWalkable(x: number, y: number): boolean {
    return this.getTile(x, y)?.walkable ?? false;
  }

  isAreaWalkable(
    centerX: number,
    centerY: number,
    width: number,
    height: number,
    tileSize: number,
  ): boolean {
    if (
      ![centerX, centerY, width, height, tileSize].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0 ||
      tileSize <= 0
    ) {
      return false;
    }

    const epsilon = 0.0001;
    const minTileX = Math.floor((centerX - width / 2 + epsilon) / tileSize);
    const maxTileX = Math.floor((centerX + width / 2 - epsilon) / tileSize);
    const minTileY = Math.floor((centerY - height / 2 + epsilon) / tileSize);
    const maxTileY = Math.floor((centerY + height / 2 - epsilon) / tileSize);

    for (let y = minTileY; y <= maxTileY; y++) {
      for (let x = minTileX; x <= maxTileX; x++) {
        const tile = this.getTile(x, y);
        if (!tile || tile.solid) return false;
      }
    }

    return true;
  }

  idBreakable(x: number, y: number): boolean {
    return this.getTile(x, y)?.breakable ?? false;
  }

  /**
   * Remplace une case destructible par `replacement` (ex: un mur cassable
   * devient du sol). Sans effet sur une case indestructible.
   * @returns vrai si la case a été détruite.
   */
  destroyTile(x: number, y: number, replacement: Tile): boolean {
    if (!this.idBreakable(x, y)) return false;
    this.setTile(x, y, replacement);
    return true;
  }

  /**
   * Calcule la croix de flammes d'une explosion, sans modifier la carte.
   * Les flammes partent dans les 4 directions sur `radius` cases, sont
   * stoppées par un mur indestructible (non brûlé), et s'arrêtent sur un mur
   * destructible qu'elles brûlent (il sera alors à détruire).
   */
  computeBlast(originX: number, originY: number, radius: number): Blast {
    const burned: TilePosition[] = [{ x: originX, y: originY }];
    const destroyed: TilePosition[] = [];
    const directions = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ];

    for (const { dx, dy } of directions) {
      for (let step = 1; step <= radius; step++) {
        const x = originX + dx * step;
        const y = originY + dy * step;
        const tile = this.getTile(x, y);
        if (!tile || (tile.solid && !tile.breakable)) break;

        burned.push({ x, y });
        if (tile.breakable) {
          destroyed.push({ x, y });
          break;
        }
      }
    }

    return { burned, destroyed };
  }
}
