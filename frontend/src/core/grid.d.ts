import { Container } from 'pixi.js';
export declare const TILE_SIZE = 32;
/** Représentation du TileMap transmise par le serveur. */
export interface TileMapSnapshot {
    width: number;
    height: number;
    tiles: string[][];
}
export declare function gridToPixel(gridX: number, gridY: number): {
    x: number;
    y: number;
};
/** Dessine les identifiants de tuiles fournis par le TileMap serveur. */
export declare function drawBoard(map: TileMapSnapshot): Container;
//# sourceMappingURL=grid.d.ts.map