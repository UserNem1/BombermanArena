/**
 * Pont entre les messages du serveur et le directeur musical.
 *
 * Le backend annonce le nombre de joueurs dans la salle (`LOBBY_UPDATE`) puis
 * le début de partie (`IN_GAME` / `GAME_START`). Les messages d'élimination
 * (`ALIVE_PLAYERS` ou `PLAYER_ELIMINATED`) feront passer la musique en duel
 * quand il restera deux joueurs ; la fin de partie ramène la musique du menu.
 *
 * Ce module ne connaît pas WebSocket : il lui suffit d'une source capable
 * d'abonner à un type de message, ce que fournit `NetworkManager.on`.
 */

import type { GameMusic } from './GameMusic.js';

/** Source d'événements réseau (compatible avec `NetworkManager.on`). */
export interface MusicEventSource {
  on(type: string, handler: (data: any) => void): unknown;
}

/** Nombre de joueurs par défaut si la salle n'a jamais annoncé son effectif. */
const DEFAULT_PLAYERS = 4;

/** Vrai si la valeur est un objet exploitable. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Lit le premier champ numérique parmi `keys` (ex. `playerCount`). */
function readCount(data: unknown, keys: readonly string[]): number | undefined {
  if (!isRecord(data)) return undefined;
  for (const key of keys) {
    const value = data[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }
  return undefined;
}

/**
 * Abonne le directeur musical aux événements de la source.
 *
 * @returns Fonction qui désabonne tous les écouteurs.
 */
export function connectGameMusic(
  music: GameMusic,
  source: MusicEventSource,
): () => void {
  /** Effectif de la salle, mémorisé pour démarrer la partie avec le bon compte. */
  let lobbyPlayers: number | undefined;
  /** Joueurs encore en jeu pendant la partie. */
  let alivePlayers: number | undefined;
  /** Vrai entre le début et la fin de la partie. */
  let inGame = false;

  const startGame = (count: number): void => {
    inGame = true;
    alivePlayers = count;
    music.startGame(count);
  };

  const endGame = (): void => {
    inGame = false;
    alivePlayers = undefined;
    music.showMenu();
  };

  const unsubscribes = [
    source.on('LOBBY_UPDATE', (data) => {
      const count = readCount(data, ['playerCount', 'count']);
      if (count !== undefined) lobbyPlayers = count;
      if (!inGame) music.showMenu();
    }),

    source.on('IN_GAME', () => startGame(lobbyPlayers ?? DEFAULT_PLAYERS)),
    source.on('GAME_START', () => startGame(lobbyPlayers ?? DEFAULT_PLAYERS)),

    source.on('ALIVE_PLAYERS', (data) => {
      const count = readCount(data, ['alivePlayers', 'playerCount', 'count']);
      if (count !== undefined) startGame(count);
    }),

    source.on('PLAYER_ELIMINATED', (data) => {
      const remaining = readCount(data, ['alivePlayers', 'remaining', 'count']);
      const count = remaining ?? Math.max(0, (alivePlayers ?? lobbyPlayers ?? DEFAULT_PLAYERS) - 1);
      if (inGame) {
        startGame(count);
      }
    }),

    source.on('GAME_OVER', endGame),
    source.on('RETURN_TO_LOBBY', endGame),
    source.on('LEAVE_LOBBY', endGame),
  ];

  return () => {
    for (const unsubscribe of unsubscribes) {
      if (typeof unsubscribe === 'function') {
        (unsubscribe as () => void)();
      }
    }
  };
}
