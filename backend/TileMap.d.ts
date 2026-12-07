import { Tile } from "./Tile";
export declare class TileMap {
    readonly tiles: Tile[][];
    constructor(tiles?: Tile[][]);
    getTile(x: number, y: number): Tile | null;
    setTile(x: number, y: number, tile: Tile): void;
    isWalkable(x: number, y: number): boolean;
    idBreakable(x: number, y: number): boolean;
}
//# sourceMappingURL=TileMap.d.ts.map