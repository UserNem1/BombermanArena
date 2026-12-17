import { LobbyBus, type Player } from './LobbyBus.js';

export interface LobbyTransport {
  waitUntilOpen(): Promise<void>;
  on(type: string, handler: (data: unknown) => void): () => void;
  send(type: string, data?: unknown): void;
}

export interface LobbyStorage {
  getItem?(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface LobbyClientOptions {
  storage?: LobbyStorage;
  onJoined?: (playerId: string, name: string) => void;
  onInGame?: (mapId: string) => void;
  onError?: (message: string) => void;
}

interface LobbyState {
  players: Player[];
  mapId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPlayer(value: unknown): value is Player {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.characterId === 'string' &&
    typeof value.ready === 'boolean'
  );
}

function parseLobbyState(value: unknown): LobbyState {
  if (
    !isRecord(value) ||
    !Array.isArray(value.players) ||
    !value.players.every(isPlayer) ||
    typeof value.mapId !== 'string'
  ) {
    throw new Error('État du lobby reçu du serveur invalide');
  }
  return { players: value.players, mapId: value.mapId };
}

/**
 * Adaptateur WebSocket entre le protocole du lobby et le LobbyBus.
 *
 * La couche transport reste injectable pour que les actions et la
 * synchronisation soient testables sans ouvrir une vraie socket.
 */
export class LobbyClient {
  private readonly bus: LobbyBus;
  private readonly transport: LobbyTransport;
  private readonly storage: LobbyStorage | undefined;
  private readonly onJoined: ((playerId: string, name: string) => void) | undefined;
  private readonly onInGame: ((mapId: string) => void) | undefined;
  private readonly onError: ((message: string) => void) | undefined;
  private connectPromise: Promise<void> | undefined = undefined;
  private playerId?: string;
  private reconnecting = false;

  constructor(
    bus: LobbyBus,
    transport: LobbyTransport,
    options: LobbyClientOptions = {},
  ) {
    this.bus = bus;
    this.transport = transport;
    this.storage = options.storage;
    this.onJoined = options.onJoined;
    this.onInGame = options.onInGame;
    this.onError = options.onError;

    const handleJoined = (data: unknown): void => {
      if (
        !isRecord(data) ||
        typeof data.id !== 'string' ||
        typeof data.name !== 'string'
      ) {
        throw new Error('Réponse JOINED_LOBBY invalide');
      }
      this.playerId = data.id;
      this.reconnecting = false;
      this.storage?.setItem('playerId', data.id);
      this.onJoined?.(data.id, data.name);
    };

    this.transport.on('JOINED_LOBBY', handleJoined);
    this.transport.on('RECONNECTED_LOBBY', handleJoined);

    this.transport.on('LOBBY_STATE', (data) => {
      const state = parseLobbyState(data);
      this.bus.syncState(state.players, state.mapId);
    });

    this.transport.on('IN_GAME', (data) => {
      if (!isRecord(data) || typeof data.mapId !== 'string') {
        throw new Error('Réponse IN_GAME invalide');
      }
      this.onInGame?.(data.mapId);
    });

    this.transport.on('ERROR', (data) => {
      if (
        !isRecord(data) ||
        typeof data.message !== 'string'
      ) {
        throw new Error('Réponse ERROR invalide');
      }
      if (this.reconnecting && data.message === 'Session introuvable') {
        this.reconnecting = false;
        this.transport.send('JOIN_LOBBY');
        return;
      }
      this.onError?.(data.message);
    });
  }

  get selfId(): string | undefined {
    return this.playerId;
  }

  /** Ouvre la connexion puis rejoint le lobby. */
  connect(): Promise<void> {
    if (!this.connectPromise) {
      this.connectPromise = this.transport.waitUntilOpen()
        .then(() => {
          const storedPlayerId = this.storage?.getItem?.('playerId');
          if (storedPlayerId) {
            this.reconnecting = true;
            this.transport.send('RECONNECT', { playerId: storedPlayerId });
          } else {
            this.transport.send('JOIN_LOBBY');
          }
        })
        .catch((error: unknown) => {
          this.connectPromise = undefined;
          throw error;
        });
    }
    return this.connectPromise;
  }

  setReady(ready: boolean): void {
    this.transport.send('SET_READY', { ready });
  }

  setCharacter(characterId: string): void {
    this.transport.send('SET_CHARACTER', { characterId });
  }

  selectMap(mapId: string): void {
    this.transport.send('SELECT_MAP', { mapId });
  }

  /** Lance la partie uniquement si les règles du lobby sont réunies. */
  startGame(): boolean {
    if (!this.bus.canStart) {
      return false;
    }
    this.transport.send('START_GAME', { mapId: this.bus.mapId });
    return true;
  }
}
