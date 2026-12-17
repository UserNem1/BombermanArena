import { Bomb } from "./Bomb";
import type { Broadcaster } from "./Broadcaster";
import { tileAt, tileKey } from "./gameConfig";
import type { GameWorld } from "./GameWorld";
import type { TilePosition } from "./TileMap";

const BOMB_TIMER_SECONDS = 3;

/** Résultat d'une explosion, réactions en chaîne comprises. */
export interface Explosion {
  x: number;
  y: number;
  burnedTiles: TilePosition[];
  destroyedTiles: TilePosition[];
}

/** Pose des bombes, minuteurs et propagation des explosions. */
export class BombService {
  /**
   * @param onExplosion appelé après chaque explosion, une fois les murs détruits.
   */
  constructor(
    private readonly world: GameWorld,
    private readonly out: Broadcaster,
    private readonly onExplosion: (explosion: Explosion) => void,
  ) {}

  /** Pose une bombe sur la case du joueur, dans la limite de son quota, et arme son minuteur. */
  place(playerId: string): void {
    const { bombs } = this.world;
    const player = this.world.players.get(playerId);
    if (this.world.gameState !== "IN_GAME" || !player) {
      return this.out.error(playerId, "Partie non démarrée");
    }
    if (!player.isAlive) return this.out.error(playerId, "Joueur éliminé");

    const position = tileAt(player.x, player.y);
    const key = tileKey(position);
    if (bombs.has(key)) {
      return this.out.error(playerId, "Une bombe est déjà posée ici");
    }
    const ownBombs = [...bombs.values()].filter(
      ({ bomb }) => bomb.owner === player,
    ).length;
    if (ownBombs >= player.maxBombs) {
      return this.out.error(playerId, "Trop de bombes posées");
    }

    const bomb = new Bomb(
      player,
      position.x,
      position.y,
      BOMB_TIMER_SECONDS,
      player.bombRange,
    );
    const timeout = setTimeout(() => this.detonate(key), bomb.timer * 1000);
    // Un minuteur de bombe ne doit pas empêcher le processus de s'arrêter.
    timeout.unref?.();
    bombs.set(key, { bomb, timeout });
    this.out.broadcast("BOMB_PLACED", { id: playerId, x: bomb.x, y: bomb.y });
  }

  /** Annule les minuteurs de toutes les bombes en attente. */
  clear(): void {
    for (const { timeout } of this.world.bombs.values()) clearTimeout(timeout);
    this.world.bombs.clear();
  }

  /**
   * Fait exploser la bombe posée sur `startKey` ainsi que toutes les bombes
   * atteintes par les flammes, et détruit les murs touchés.
   */
  private detonate(startKey: string): void {
    const start = this.world.bombs.get(startKey);
    if (!start || this.world.gameState !== "IN_GAME") return;

    const floor = this.world.tileSet.get_tile("floor");
    const burned = new Map<string, TilePosition>();
    const destroyed: TilePosition[] = [];
    const queue = [startKey];

    for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
      const placed = this.world.bombs.get(key);
      if (!placed) continue;
      clearTimeout(placed.timeout);
      this.world.bombs.delete(key);

      const { x, y, explosionRadius } = placed.bomb;
      const blast = this.world.gameMap.computeBlast(x, y, explosionRadius);
      for (const tile of blast.destroyed) {
        if (this.world.gameMap.destroyTile(tile.x, tile.y, floor)) {
          destroyed.push(tile);
        }
      }
      for (const tile of blast.burned) {
        const burnedKey = tileKey(tile);
        burned.set(burnedKey, tile);
        if (this.world.bombs.has(burnedKey)) queue.push(burnedKey);
      }
    }

    this.onExplosion({
      x: start.bomb.x,
      y: start.bomb.y,
      burnedTiles: [...burned.values()],
      destroyedTiles: destroyed,
    });
  }
}
