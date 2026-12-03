import { Tile } from "./Tile";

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
}
