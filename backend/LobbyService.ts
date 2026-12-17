import type { Broadcaster } from "./Broadcaster";
import {
  isRecord,
  SPAWN_POINTS,
  tileAt,
  tileCenter,
  tileKey,
} from "./gameConfig";
import type { GameWorld } from "./GameWorld";
import { CHARACTER_IDS, parseName, type LobbyPlayer } from "./Lobby";
import { Player } from "./Player";
import type { TilePosition } from "./TileMap";

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

export type LobbyUpdateType = "SET_NAME" | "SET_CHARACTER" | "SET_READY";

/** Règles de la salle d'attente : inscription, profil des joueurs, démarrage. */
export class LobbyService {
  constructor(
    private readonly world: GameWorld,
    private readonly out: Broadcaster,
  ) {}

  /** Diffuse la composition actuelle de la salle d'attente. */
  broadcastLobby(): void {
    const players: LobbyPlayer[] = [...this.world.players.values()].map(
      ({ id, name, characterId, ready }) => ({ id, name, characterId, ready }),
    );
    this.out.broadcast("LOBBY_UPDATE", {
      playerCount: players.length,
      players,
    });
  }

  /** Inscrit le client comme joueur, s'il reste une place et que la partie n'a pas commencé. */
  join(playerId: string): void {
    const { players } = this.world;
    if (this.world.gameState !== "LOBBY") {
      return this.out.error(playerId, "Partie en cours");
    }
    if (players.has(playerId)) return;
    if (players.size >= MAX_PLAYERS) {
      return this.out.error(playerId, "Lobby plein");
    }

    const spawn = this.findFreeSpawn();
    if (!spawn) return this.out.error(playerId, "Aucune position disponible");

    const { x, y } = tileCenter(spawn);
    const player = new Player(
      playerId,
      x,
      y,
      `Joueur ${SPAWN_POINTS.indexOf(spawn) + 1}`,
    );
    player.characterId =
      CHARACTER_IDS.find((id) => !this.isCharacterTaken(id)) ?? "";
    players.set(playerId, player);
    this.out.send(playerId, "JOINED_LOBBY", { id: playerId });
    this.out.broadcast("GAME_STATE", this.world.snapshot());
    this.broadcastLobby();
  }

  /** Applique un changement de pseudo, de personnage ou d'état « prêt ». */
  update(playerId: string, type: LobbyUpdateType, data: unknown): void {
    if (this.world.gameState !== "LOBBY") {
      return this.out.error(playerId, "Partie en cours");
    }
    const player = this.world.players.get(playerId);
    if (!player) return this.out.error(playerId, "Joueur non inscrit au lobby");

    const error = this.applyChange(player, type, isRecord(data) ? data : {});
    if (error) return this.out.error(playerId, error);
    this.broadcastLobby();
  }

  /** Lance la partie si le demandeur est inscrit et que 2 joueurs ou plus sont tous prêts. */
  start(playerId: string): void {
    const { players } = this.world;
    if (this.world.gameState !== "LOBBY") {
      return this.out.error(playerId, "Partie en cours");
    }
    if (!players.has(playerId)) {
      return this.out.error(playerId, "Joueur non inscrit au lobby");
    }
    if (players.size < MIN_PLAYERS) {
      return this.out.error(playerId, "Pas assez de joueurs");
    }
    if (![...players.values()].every((player) => player.ready)) {
      return this.out.error(playerId, "Tous les joueurs ne sont pas prêts");
    }

    this.world.gameState = "IN_GAME";
    this.out.broadcast("IN_GAME");
  }

  /** @returns le message d'erreur si la demande est refusée. */
  private applyChange(
    player: Player,
    type: LobbyUpdateType,
    data: Record<string, unknown>,
  ): string | undefined {
    switch (type) {
      case "SET_NAME": {
        const name = parseName(data.name);
        if (!name) return "Pseudo invalide";
        player.name = name;
        return undefined;
      }
      case "SET_CHARACTER": {
        const id = data.characterId;
        if (typeof id !== "string" || !CHARACTER_IDS.includes(id)) {
          return "Personnage inconnu";
        }
        if (id !== player.characterId && this.isCharacterTaken(id)) {
          return "Personnage déjà pris";
        }
        player.characterId = id;
        return undefined;
      }
      case "SET_READY": {
        if (typeof data.ready !== "boolean") return "État prêt invalide";
        player.ready = data.ready;
        return undefined;
      }
    }
  }

  private isCharacterTaken(characterId: string): boolean {
    return [...this.world.players.values()].some(
      (player) => player.characterId === characterId,
    );
  }

  /**
   * Premier point d'apparition qu'aucun joueur du lobby n'occupe. Se baser sur
   * le nombre de joueurs ne suffit pas : après un départ, il désignerait la
   * place d'un joueur encore présent.
   */
  private findFreeSpawn(): TilePosition | undefined {
    const occupied = new Set(
      [...this.world.players.values()].map(({ x, y }) => tileKey(tileAt(x, y))),
    );
    return SPAWN_POINTS.find((spawn) => !occupied.has(tileKey(spawn)));
  }
}
