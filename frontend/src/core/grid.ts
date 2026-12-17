import { Assets, Container, Graphics, Texture } from 'pixi.js';

export const TILE_SIZE = 32;

/** Représentation du TileMap transmise par le serveur. */
export interface TileMapSnapshot {
  width: number;
  height: number;
  tiles: string[][];
}

const textureByTileId: Record<string, Texture> = {
  floor: await Assets.load('./public/assets/sol.png'),
  wall: await Assets.load('./public/assets/murIncassable.png'),
  rock: await Assets.load('./public/assets/murCassable.png'),
};

for (const texture of Object.values(textureByTileId)) {
  texture.source.scaleMode = 'nearest';
}

export function gridToPixel(gridX: number, gridY: number) {
  return { x: gridX * TILE_SIZE, y: gridY * TILE_SIZE };
}

/** Dessine les identifiants de tuiles fournis par le TileMap serveur. */
export function drawBoard(map: TileMapSnapshot): Container {
  if (
    map.tiles.length !== map.height ||
    map.tiles.some((row) => row.length !== map.width)
  ) {
    throw new Error('TileMap reçu avec des dimensions invalides');
  }

  const board = new Container();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const tileId = map.tiles[y]?.[x];
      if (tileId === undefined) {
        throw new Error(`Tuile absente à la position (${x}, ${y})`);
      }

      const texture = textureByTileId[tileId];
      if (!texture) {
        throw new Error(`Type de tuile serveur inconnu : ${tileId}`);
      }

      const position = gridToPixel(x, y);
      const graphic = new Graphics()
        .rect(0, 0, TILE_SIZE, TILE_SIZE)
        .fill(texture);
      graphic.position.set(position.x, position.y);
      board.addChild(graphic);
    }
  }

  return board;
}
