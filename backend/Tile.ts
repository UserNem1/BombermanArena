/**
 * Type de case de la grille. `walkable` : on peut marcher dessus ;
 * `breakable` : une explosion la détruit ; `solid` : elle bloque la hitbox
 * des joueurs et les flammes.
 */
export class Tile {
  constructor(
    public readonly id: string,
    public readonly walkable: boolean,
    public readonly breakable: boolean,
    public readonly solid = !walkable,
  ) {}
}
