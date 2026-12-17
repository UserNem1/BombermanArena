import { Tile } from "./Tile";

/** Catalogue des types de cases disponibles : sol, mur et mur cassable. */
export class TileSet {
  tiles: Tile[] = [
    new Tile("floor", true, false, false),
    new Tile("wall", false, false, true),
    new Tile("rock", false, true, true),
  ];

  /**
   * @param id identifiant du type de case ("floor", "wall" ou "rock").
   * @returns le type de case correspondant.
   * @throws {Error} si l'identifiant est inconnu.
   */
  get_tile(id: string): Tile {
    const tile = this.tiles.find((tile: Tile) => tile.id === id);
    if (tile === undefined) {
      throw new Error(`Tile not found: ${id}`);
    }
    return tile;
  }
}
