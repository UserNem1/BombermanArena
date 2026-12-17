import type { BonusService } from "./BonusService";
import type { Broadcaster } from "./Broadcaster";
import {
  isRecord,
  PLAYER_HITBOX_SIZE,
  TILE_SIZE,
  tileCenter,
} from "./gameConfig";
import type { GameWorld } from "./GameWorld";
import type { Direction, Player } from "./Player";
import type { TilePosition } from "./TileMap";

const MAX_MOVEMENT_STEP = 2;
const MAX_DELTA_MS = 50;

function isDirection(value: unknown): value is Direction {
  return (
    value === "up" || value === "down" || value === "left" || value === "right"
  );
}

/** Vrai si la hitbox d'un joueur centré en (x, y) recouvre la case donnée. */
function touchesTile(x: number, y: number, tile: TilePosition): boolean {
  const reach = (TILE_SIZE + PLAYER_HITBOX_SIZE) / 2 - 0.0001;
  const center = tileCenter(tile);
  return Math.abs(x - center.x) < reach && Math.abs(y - center.y) < reach;
}

/** Déplacement des joueurs et collisions avec le décor et les bombes. */
export class MovementService {
  constructor(
    private readonly world: GameWorld,
    private readonly out: Broadcaster,
    private readonly bonuses: BonusService,
  ) {}

  /** Enregistre la direction demandée ; le déplacement est appliqué par `update`. */
  start(playerId: string, data: unknown): void {
    const player = this.world.players.get(playerId);
    if (this.world.gameState !== "IN_GAME" || !player) {
      return this.out.error(playerId, "Partie non démarrée");
    }
    if (!player.isAlive) return this.out.error(playerId, "Joueur éliminé");
    const direction = isRecord(data) ? data.direction : undefined;
    if (!isDirection(direction)) {
      return this.out.error(playerId, "Direction invalide");
    }

    const previousDirection = this.world.movementDirections.get(playerId);
    player.direction = direction;
    this.world.movementDirections.set(playerId, direction);
    if (previousDirection !== direction) {
      this.broadcastPosition(player, true);
    }
  }

  /** Arrête le déplacement du joueur et diffuse sa position finale. */
  stop(playerId: string): void {
    const player = this.world.players.get(playerId);
    if (this.world.gameState !== "IN_GAME" || !player) {
      return this.out.error(playerId, "Partie non démarrée");
    }

    if (this.world.movementDirections.delete(playerId)) {
      this.broadcastPosition(player, false);
    }
  }

  /**
   * Fait avancer les joueurs en mouvement.
   * @param deltaMs temps écoulé depuis le tick précédent, en millisecondes (plafonné).
   */
  update(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    const seconds = Math.min(deltaMs, MAX_DELTA_MS) / 1000;

    for (const [playerId, direction] of this.world.movementDirections) {
      const player = this.world.players.get(playerId);
      if (!player) continue;

      if (this.advance(player, direction, player.speed * seconds)) {
        this.broadcastPosition(player, true);
        this.bonuses.collect(player);
      } else {
        this.world.movementDirections.delete(playerId);
        this.broadcastPosition(player, false);
      }
    }
  }

  /**
   * Déplace le joueur par petits pas, pour ne pas traverser un obstacle entre
   * deux ticks.
   * @returns vrai si le joueur a avancé d'au moins un pas.
   */
  private advance(
    player: Player,
    direction: Direction,
    distance: number,
  ): boolean {
    const steps = Math.ceil(distance / MAX_MOVEMENT_STEP);
    const stepDistance = distance / steps;

    let moved = false;
    for (let step = 0; step < steps; step++) {
      const { x, y } = player;
      player.move(direction, stepDistance);
      if (!this.canMove(x, y, player.x, player.y)) {
        player.x = x;
        player.y = y;
        break;
      }
      moved = true;
    }
    return moved;
  }

  /**
   * Vrai si un joueur peut passer d'une position à l'autre : ni mur, ni bombe.
   * Une bombe que le joueur touche déjà ne le bloque pas, ce qui permet au
   * poseur de sortir de sa case ; une fois sorti, il ne peut plus y revenir.
   */
  private canMove(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): boolean {
    const size = PLAYER_HITBOX_SIZE;
    if (!this.world.gameMap.isAreaWalkable(toX, toY, size, size, TILE_SIZE)) {
      return false;
    }
    return [...this.world.bombs.values()].every(
      ({ bomb }) =>
        !touchesTile(toX, toY, bomb) || touchesTile(fromX, fromY, bomb),
    );
  }

  private broadcastPosition(player: Player, moving: boolean): void {
    this.out.broadcast("POSITION_UPDATED", {
      id: player.id,
      x: player.x,
      y: player.y,
      direction: player.direction,
      moving,
    });
  }
}
