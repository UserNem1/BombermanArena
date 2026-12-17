import { describe, expect, it, vi } from 'vitest';
import { LobbyBus, type Player } from './LobbyBus.js';
import { LobbyClient, type LobbyTransport } from './LobbyClient.js';

class FakeTransport implements LobbyTransport {
  readonly sent: { type: string; data?: unknown }[] = [];
  private readonly handlers = new Map<string, (data: unknown) => void>();

  waitUntilOpen(): Promise<void> {
    return Promise.resolve();
  }

  on(type: string, handler: (data: unknown) => void): () => void {
    this.handlers.set(type, handler);
    return () => this.handlers.delete(type);
  }

  send(type: string, data?: unknown): void {
    this.sent.push({ type, data });
  }

  emit(type: string, data: unknown): void {
    this.handlers.get(type)?.(data);
  }
}

function storageWithPlayer(playerId: string | null): {
  getItem: ReturnType<typeof vi.fn>;
  setItem: ReturnType<typeof vi.fn>;
} {
  return {
    getItem: vi.fn(() => playerId),
    setItem: vi.fn(),
  };
}

const alix: Player = {
  id: 'p1',
  name: 'Alix',
  characterId: 'perso-1',
  ready: true,
};
const basile: Player = {
  id: 'p2',
  name: 'Basile',
  characterId: 'perso-2',
  ready: true,
};

describe('LobbyClient', () => {
  it('rejoint le lobby après ouverture puis synchronise son état', async () => {
    const bus = new LobbyBus();
    const transport = new FakeTransport();
    const storage = { setItem: vi.fn() };
    const onJoined = vi.fn();
    const client = new LobbyClient(bus, transport, { storage, onJoined });

    await client.connect();
    expect(transport.sent).toEqual([{ type: 'JOIN_LOBBY', data: undefined }]);

    transport.emit('JOINED_LOBBY', { id: 'p1', name: 'Alix' });
    expect(storage.setItem).toHaveBeenCalledWith('playerId', 'p1');
    expect(onJoined).toHaveBeenCalledWith('p1', 'Alix');

    transport.emit('LOBBY_STATE', {
      players: [alix, basile],
      mapId: 'classic',
    });
    expect(bus.players).toEqual([alix, basile]);
    expect(bus.mapId).toBe('classic');
  });

  it('reconnecte la session enregistrée puis synchronise le lobby', async () => {
    const bus = new LobbyBus();
    const transport = new FakeTransport();
    const storage = storageWithPlayer('p1');
    const onJoined = vi.fn();
    const client = new LobbyClient(bus, transport, { storage, onJoined });

    await client.connect();
    expect(transport.sent).toEqual([
      { type: 'RECONNECT', data: { playerId: 'p1' } },
    ]);

    transport.emit('RECONNECTED_LOBBY', { id: 'p1', name: 'Alix' });
    expect(onJoined).toHaveBeenCalledWith('p1', 'Alix');
    expect(client.selfId).toBe('p1');
  });

  it('repart sur JOIN_LOBBY quand la session enregistrée est inconnue', async () => {
    const bus = new LobbyBus();
    const transport = new FakeTransport();
    const storage = storageWithPlayer('old-player');
    const onError = vi.fn();
    const client = new LobbyClient(bus, transport, { storage, onError });

    await client.connect();
    transport.emit('ERROR', { message: 'Session introuvable' });

    expect(transport.sent).toEqual([
      { type: 'RECONNECT', data: { playerId: 'old-player' } },
      { type: 'JOIN_LOBBY', data: undefined },
    ]);
    expect(onError).not.toHaveBeenCalled();
  });

  it('notifie les erreurs serveur visibles par le menu', () => {
    const bus = new LobbyBus();
    const transport = new FakeTransport();
    const onError = vi.fn();
    new LobbyClient(bus, transport, { onError });

    transport.emit('ERROR', { message: 'Lobby plein' });
    expect(onError).toHaveBeenCalledWith('Lobby plein');
  });

  it('envoie les actions de lobby avec les données convenues', () => {
    const bus = new LobbyBus();
    const transport = new FakeTransport();
    const client = new LobbyClient(bus, transport);

    client.setReady(true);
    client.setCharacter('perso-3');
    client.selectMap('classic');

    expect(transport.sent).toEqual([
      { type: 'SET_READY', data: { ready: true } },
      { type: 'SET_CHARACTER', data: { characterId: 'perso-3' } },
      { type: 'SELECT_MAP', data: { mapId: 'classic' } },
    ]);
  });

  it('ne lance pas tant que canStart est faux', () => {
    const bus = new LobbyBus();
    const transport = new FakeTransport();
    const client = new LobbyClient(bus, transport);

    expect(client.startGame()).toBe(false);
    expect(transport.sent).toHaveLength(0);

    bus.syncState([alix, basile], 'classic');
    expect(client.startGame()).toBe(true);
    expect(transport.sent).toEqual([
      { type: 'START_GAME', data: { mapId: 'classic' } },
    ]);
  });

  it('notifie IN_GAME avec la carte', () => {
    const bus = new LobbyBus();
    const transport = new FakeTransport();
    const onInGame = vi.fn();
    new LobbyClient(bus, transport, { onInGame });

    transport.emit('IN_GAME', { mapId: 'classic' });
    expect(onInGame).toHaveBeenCalledWith('classic');
  });
});
