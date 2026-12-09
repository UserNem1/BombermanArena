import type { Player } from "./Player";

/**
 * Bombe posée sur une case de la grille.
 *
 * C'est une simple donnée : le minuteur et l'explosion sont gérés par le
 * `GameManager`, qui peut ainsi annuler les bombes (fin de partie,
 * déconnexion) et déclencher les réactions en chaîne.
 */
export class Bomb {
  constructor(
    public readonly owner: Player,
    /** Colonne de la case (en cases). */
    public readonly x: number,
    /** Ligne de la case (en cases). */
    public readonly y: number,
    /** Délai avant explosion, en secondes. */
    public readonly timer: number,
    /** Portée des flammes, en cases. */
    public readonly explosionRadius: number,
  ) {}
}
