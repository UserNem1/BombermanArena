import { randomUUID } from "node:crypto";
import {
  BOMB_RANGE_CAP,
  DEFAULT_BOMB_RANGE,
  DEFAULT_MAX_BOMBS,
  DEFAULT_SPEED,
  MAX_BOMBS_CAP,
  SPEED_CAP,
  SPEED_STEP,
  type BonusKind,
} from "./Bonus";

/** Directions de déplacement possibles sur la grille. */
export type Direction = "up" | "down" | "left" | "right";

/** État d'un joueur côté serveur. Les coordonnées sont en pixels. */
export class Player {
  constructor(
    public readonly id: string = randomUUID(),
    public x = 1,
    public y = 1,
    public name = "Player 1",
    public health = 5,
    public direction: Direction = "down",
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.name = name;
    this.health = health;
  }

  /** Personnage choisi dans le lobby (identifiant du catalogue). */
  characterId = "";
  /** Vrai si le joueur s'est déclaré prêt à commencer. */
  ready = false;
  /** Vrai tant que le joueur n'a pas été éliminé. */
  isAlive = true;
  /** Nombre de bombes que le joueur peut avoir posées en même temps. */
  maxBombs = DEFAULT_MAX_BOMBS;
  /** Portée des flammes de ses bombes, en cases. */
  bombRange = DEFAULT_BOMB_RANGE;
  /** Vitesse de déplacement, en pixels par seconde. */
  speed = DEFAULT_SPEED;

  /** Affiche l'état du joueur dans la console (aide au débogage). */
  debug(): void {
    console.log(`Position du joueur: (${this.x}, ${this.y})`);
    console.log(
      `Nom: ${this.name}, Santé: ${this.health}, Vivant: ${this.isAlive}`,
    );
  }

  /** Élimine le joueur : plus de santé, plus d'action possible. */
  die(): void {
    this.isAlive = false;
    this.health = 0;
  }

  /** Remet le joueur en jeu (nouvelle partie), bonus perdus. */
  revive(health = 5): void {
    this.isAlive = true;
    this.health = health;
    this.maxBombs = DEFAULT_MAX_BOMBS;
    this.bombRange = DEFAULT_BOMB_RANGE;
    this.speed = DEFAULT_SPEED;
  }

  /** Applique l'effet d'un bonus ramassé, dans la limite des plafonds. */
  applyBonus(kind: BonusKind): void {
    switch (kind) {
      case "bomb":
        this.maxBombs = Math.min(this.maxBombs + 1, MAX_BOMBS_CAP);
        break;
      case "range":
        this.bombRange = Math.min(this.bombRange + 1, BOMB_RANGE_CAP);
        break;
      case "speed":
        this.speed = Math.min(this.speed + SPEED_STEP, SPEED_CAP);
        break;
    }
  }

  /** Déplace le joueur ; un joueur éliminé ne bouge plus. */
  move(direction: Direction, distance = 1): void {
    if (!this.isAlive) return;
    switch (direction) {
      case "up":
        this.y -= distance;
        break;
      case "down":
        this.y += distance;
        break;
      case "left":
        this.x -= distance;
        break;
      case "right":
        this.x += distance;
        break;
    }
  }
}
