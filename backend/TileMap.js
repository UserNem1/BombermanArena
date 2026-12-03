export class TileMap {
    tiles;
    constructor(tiles = []) {
        this.tiles = tiles;
    }
    getTile(x, y) {
        return this.tiles[y]?.[x] ?? null;
    }
    setTile(x, y, tile) {
        const row = this.tiles[y];
        if (row && x >= 0 && x < row.length) {
            row[x] = tile;
        }
    }
    isWalkable(x, y) {
        return this.getTile(x, y)?.walkable ?? false;
    }
    idBreakable(x, y) {
        return this.getTile(x, y)?.breakable ?? false;
    }
}
