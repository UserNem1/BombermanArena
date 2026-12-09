import { randomUUID } from "node:crypto";

export type Direction = "up" | "down" | "left" | "right";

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

  /** Vrai tant que le joueur n'a pas été éliminé. */
  isAlive = true;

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

  /** Remet le joueur en jeu (nouvelle partie). */
  revive(health = 5): void {
    this.isAlive = true;
    this.health = health;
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
