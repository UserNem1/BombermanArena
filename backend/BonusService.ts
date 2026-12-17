import { rollBonus, type Bonus } from "./Bonus";
import type { Broadcaster } from "./Broadcaster";
import { tileAt, tileKey } from "./gameConfig";
import type { GameWorld } from "./GameWorld";
import type { Player } from "./Player";
import type { TilePosition } from "./TileMap";

/** Cycle de vie des bonus : apparition, ramassage, destruction. */
export class BonusService {
  /**
   * @param random générateur dans [0, 1[ qui décide des bonus laissés par les
   * murs détruits (injectable pour rendre les tests déterministes).
   */
  constructor(
    private readonly world: GameWorld,
    private readonly out: Broadcaster,
    private readonly random: () => number,
  ) {}

  /** Détruit les bonus qui se trouvent sur les cases brûlées. */
  destroyOn(burned: Iterable<TilePosition>): void {
    for (const tile of burned) {
      const key = tileKey(tile);
      const bonus = this.world.bonuses.get(key);
      if (!bonus) continue;
      this.world.bonuses.delete(key);
      this.out.broadcast("BONUS_DESTROYED", { x: bonus.x, y: bonus.y });
    }
  }

  /** Chaque mur détruit a une chance de laisser un bonus à sa place. */
  spawnOn(destroyed: readonly TilePosition[]): void {
    for (const tile of destroyed) {
      const kind = rollBonus(this.random);
      if (!kind) continue;
      const bonus: Bonus = { kind, x: tile.x, y: tile.y };
      this.world.bonuses.set(tileKey(tile), bonus);
      this.out.broadcast("BONUS_SPAWNED", bonus);
    }
  }

  /** Fait ramasser au joueur le bonus présent sur sa case, s'il y en a un. */
  collect(player: Player): void {
    if (!player.isAlive) return;
    const key = tileKey(tileAt(player.x, player.y));
    const bonus = this.world.bonuses.get(key);
    if (!bonus) return;

    this.world.bonuses.delete(key);
    player.applyBonus(bonus.kind);
    this.out.broadcast("BONUS_PICKED", {
      id: player.id,
      x: bonus.x,
      y: bonus.y,
      kind: bonus.kind,
      stats: {
        maxBombs: player.maxBombs,
        bombRange: player.bombRange,
        speed: player.speed,
      },
    });
  }
}
