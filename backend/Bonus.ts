/** Types de bonus ramassables. */
export type BonusKind = "bomb" | "range" | "speed";

/** Tous les types de bonus, dans un ordre fixe (utilisé pour le tirage). */
export const BONUS_KINDS: readonly BonusKind[] = ["bomb", "range", "speed"];

/** Bonus posé sur une case de la grille. */
export interface Bonus {
  kind: BonusKind;
  /** Colonne de la case (en cases). */
  x: number;
  /** Ligne de la case (en cases). */
  y: number;
}

/** Probabilité qu'un mur détruit laisse un bonus. */
export const BONUS_DROP_CHANCE = 0.35;

/** Valeurs de départ et plafonds des caractéristiques d'un joueur. */
export const DEFAULT_MAX_BOMBS = 1;
export const MAX_BOMBS_CAP = 5;
export const DEFAULT_BOMB_RANGE = 2;
export const BOMB_RANGE_CAP = 6;
/** Vitesse en pixels par seconde. */
export const DEFAULT_SPEED = 180;
export const SPEED_STEP = 30;
export const SPEED_CAP = 270;

/**
 * Tire au sort le bonus laissé par un mur détruit.
 * @param random générateur dans [0, 1[ (injectable pour les tests).
 * @returns le type de bonus, ou `undefined` si le mur ne laisse rien.
 */
export function rollBonus(
  random: () => number,
  dropChance = BONUS_DROP_CHANCE,
): BonusKind | undefined {
  if (random() >= dropChance) return undefined;
  return BONUS_KINDS[Math.floor(random() * BONUS_KINDS.length)];
}
