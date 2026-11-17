/**
 * Tests du pont entre les messages réseau et le directeur musical.
 *
 * Aucun WebSocket : une source factice enregistre les abonnements et permet
 * d'émettre des messages comme le ferait `NetworkManager`.
 */

import { describe, expect, it, vi } from 'vitest';
import { GameMusic } from './GameMusic.js';
import { connectGameMusic, type MusicEventSource } from './connectGameMusic.js';

/** Source d'événements factice. */
function makeSource() {
  const handlers = new Map<string, (data: any) => void>();
  const source: MusicEventSource = {
    on(type, handler) {
      handlers.set(type, handler);
      return () => handlers.delete(type);
    },
  };
  return { source, emit: (type: string, data?: unknown) => handlers.get(type)?.(data) };
}

/** Directeur musical sans audio réel. */
function makeMusic() {
  const createAudio = vi.fn(() => {
    const audio = {
      loop: false,
      preload: '',
      volume: 1,
      paused: true,
      play: vi.fn(() => {
        audio.paused = false;
        return Promise.resolve();
      }),
      pause: vi.fn(() => {
        audio.paused = true;
      }),
    };
    return audio as unknown as HTMLAudioElement;
  });
  return new GameMusic(createAudio);
}

describe('connectGameMusic', () => {
  it('joue le menu, puis combat, puis 1 vs 1, puis de nouveau le menu', () => {
    const music = makeMusic();
    const { source, emit } = makeSource();
    connectGameMusic(music, source);

    emit('LOBBY_UPDATE', { playerCount: 3 });
    expect(music.track).toBe('menu');

    emit('IN_GAME');
    expect(music.track).toBe('fight');

    emit('ALIVE_PLAYERS', { alivePlayers: 2 });
    expect(music.track).toBe('duel');

    emit('GAME_OVER');
    expect(music.track).toBe('menu');
  });

  it('utilise le nombre de joueurs de la salle au début de la partie', () => {
    const music = makeMusic();
    const { source, emit } = makeSource();
    connectGameMusic(music, source);

    emit('LOBBY_UPDATE', { playerCount: 2 });
    emit('GAME_START');
    expect(music.track).toBe('duel');
  });

  it('décompte les éliminations jusqu\'au duel', () => {
    const music = makeMusic();
    const { source, emit } = makeSource();
    connectGameMusic(music, source);

    emit('LOBBY_UPDATE', { playerCount: 4 });
    emit('IN_GAME');
    expect(music.track).toBe('fight');

    emit('PLAYER_ELIMINATED', { id: 'joueur-1' });
    expect(music.track).toBe('fight');

    emit('PLAYER_ELIMINATED', { id: 'joueur-2' });
    expect(music.track).toBe('duel');
  });

  it('ignore une mise à jour du lobby pendant la partie', () => {
    const music = makeMusic();
    const { source, emit } = makeSource();
    connectGameMusic(music, source);

    emit('LOBBY_UPDATE', { playerCount: 2 });
    emit('IN_GAME');
    emit('LOBBY_UPDATE', { playerCount: 4 });

    expect(music.track).toBe('duel');
  });

  it('permet de désabonner tous les écouteurs', () => {
    const music = makeMusic();
    const { source, emit } = makeSource();
    const disconnect = connectGameMusic(music, source);

    disconnect();
    emit('LOBBY_UPDATE', { playerCount: 3 });

    expect(music.track).toBeNull();
  });
});
