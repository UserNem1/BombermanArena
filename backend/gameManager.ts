import type { WebSocket } from "ws";
import { BombService, type Explosion } from "./BombService";
import { BonusService } from "./BonusService";
import { Broadcaster } from "./Broadcaster";
import {
  isRecord,
  SPAWN_POINTS,
  tileAt,
  tileCenter,
  tileKey,
} from "./gameConfig";
import { GameWorld } from "./GameWorld";
import { LobbyService } from "./LobbyService";
import { generateMap } from "./MapGenerator";
import { MovementService } from "./MovementService";

/** Enveloppe JSON de tout message envoyé par un client. */
export type ClientMessage = { type: string; data?: unknown };

/**
 * Déballe une commande éventuellement enveloppée dans un message `IN_GAME`.
 * @returns la commande, ou `undefined` si l'enveloppe est mal formée.
 */
function unwrap(message: ClientMessage): ClientMessage | undefined {
  if (message.type !== "IN_GAME") return message;

  let { data } = message;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data) as unknown;
    } catch {
      return undefined;
    }
  }
  if (!isRecord(data) || typeof data.type !== "string") return undefined;
  return { type: data.type, data: data.data ?? data };
}

/**
 * Point d'entrée de la logique serveur. Route les messages vers les services
 * spécialisés (lobby, déplacements, bombes, bonus) et pilote le cycle de la
 * partie : éliminations, fin de partie, retour au lobby.
 */
export class GameManager {
  private readonly world = new GameWorld();
  private readonly out = new Broadcaster();
  private readonly lobby = new LobbyService(this.world, this.out);
  private readonly bombs = new BombService(this.world, this.out, (explosion) =>
    this.resolveExplosion(explosion),
  );
  private readonly bonuses: BonusService;
  private readonly movement: MovementService;

  /**
   * @param random générateur dans [0, 1[ qui décide des bonus laissés par les
   * murs détruits (injectable pour rendre les tests déterministes).
   */
  constructor(random: () => number = Math.random) {
    this.bonuses = new BonusService(this.world, this.out, random);
    this.movement = new MovementService(this.world, this.out, this.bonuses);
  }

  /**
   * Enregistre un client. Il ne devient un joueur qu'après `JOIN_LOBBY`.
   * @param playerId identifiant attribué par le serveur.
   * @param socket connexion WebSocket du client.
   * @param nombre_joueurs nombre de clients connectés, pour le journal.
   */
  connect(playerId: string, socket: WebSocket, nombre_joueurs: number): void {
    this.out.add(playerId, socket);
    console.log(
      `Client connecté! ID: ${playerId} (${nombre_joueurs} connecté(s))`,
    );
  }

  /**
   * Oublie un client et retire son joueur du lobby ou de la partie.
   * @param playerId identifiant du client parti.
   * @param nombre_joueurs nombre de clients connectés, pour le journal.
   */
  disconnect(playerId: string, nombre_joueurs: number): void {
    this.out.remove(playerId);
    this.removePlayer(playerId);
    this.lobby.broadcastLobby();
    console.log(
      `Client déconnecté ID: ${playerId} (${nombre_joueurs} connecté(s))`,
    );
  }

  /**
   * Route un message client vers le service concerné.
   * @param playerId identifiant de l'expéditeur.
   * @param message message déjà désérialisé.
   */
  handleMessage(playerId: string, message: ClientMessage): void {
    if (!this.out.has(playerId)) return;

    const command = unwrap(message);
    if (!command) return this.out.error(playerId, "Action de jeu invalide");

    const { type, data } = command;
    switch (type) {
      case "JOIN_LOBBY":
        return this.lobby.join(playerId);
      case "LEAVE_LOBBY":
        this.removePlayer(playerId);
        this.out.broadcast("GAME_STATE", this.world.snapshot());
        return this.lobby.broadcastLobby();
      case "SET_NAME":
      case "SET_CHARACTER":
      case "SET_READY":
        return this.lobby.update(playerId, type, data);
      case "GET_GAME_STATE":
        return this.out.send(playerId, "GAME_STATE", this.world.snapshot());
      case "START_GAME":
        return this.lobby.start(playerId);
      case "MOVE":
        return this.movement.start(playerId, data);
      case "STOP_MOVE":
        return this.movement.stop(playerId);
      case "PLACE_BOMB":
        return this.bombs.place(playerId);
      default:
        return this.out.error(playerId, "Commande inconnue");
    }
  }

  /**
   * Fait avancer les joueurs en mouvement.
   * @param deltaMs temps écoulé depuis le tick précédent, en millisecondes.
   */
  updateMovement(deltaMs: number): void {
    this.movement.update(deltaMs);
  }

  /** Diffuse une explosion et applique ses conséquences. */
  private resolveExplosion(explosion: Explosion): void {
    this.out.broadcast("BOMB_EXPLODED", explosion);
    this.bonuses.destroyOn(explosion.burnedTiles);
    this.bonuses.spawnOn(explosion.destroyedTiles);
    this.eliminatePlayersOn(explosion.burnedTiles);
    this.checkGameOver();
  }

  /** Élimine les joueurs vivants dont la case est dans les flammes. */
  private eliminatePlayersOn(burned: Explosion["burnedTiles"]): void {
    const burnedKeys = new Set(burned.map(tileKey));
    for (const [id, player] of this.world.players) {
      if (!player.isAlive) continue;
      if (!burnedKeys.has(tileKey(tileAt(player.x, player.y)))) continue;
      player.die();
      this.world.movementDirections.delete(id);
      this.out.broadcast("PLAYER_DEAD", { id });
    }
  }

  /** Termine la partie quand il ne reste qu'un survivant (ou aucun). */
  private checkGameOver(): void {
    if (this.world.gameState !== "IN_GAME") return;

    const survivors = [...this.world.players.values()].filter(
      (player) => player.isAlive,
    );
    if (survivors.length > 1) return;

    this.out.broadcast("GAME_OVER", { winner: survivors[0]?.id ?? null });
    this.resetGame();
  }

  /** Retourne au lobby : nouvelle carte, bombes annulées, joueurs ressuscités. */
  private resetGame(): void {
    this.bombs.clear();
    this.world.bonuses.clear();
    this.world.movementDirections.clear();
    this.world.gameState = "LOBBY";
    this.world.gameMap = generateMap(this.world.tileSet);

    let index = 0;
    for (const player of this.world.players.values()) {
      const spawn = SPAWN_POINTS[index++];
      player.revive();
      player.ready = false;
      player.direction = "down";
      if (spawn) Object.assign(player, tileCenter(spawn));
    }
    this.out.broadcast("GAME_STATE", this.world.snapshot());
    this.lobby.broadcastLobby();
  }

  /** Retire un joueur ; arrête la partie s'il n'en reste plus assez. */
  private removePlayer(playerId: string): void {
    const existed = this.world.players.delete(playerId);
    this.world.movementDirections.delete(playerId);
    if (this.world.players.size === 0) {
      this.bombs.clear();
      this.world.bonuses.clear();
      this.world.gameState = "LOBBY";
    } else if (existed) {
      this.checkGameOver();
    }
  }
}
