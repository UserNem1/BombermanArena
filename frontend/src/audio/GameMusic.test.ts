/**
 * Tests du directeur musical : choix de la piste et bascule entre pistes.
 *
 * Les éléments audio sont remplacés par des fausses instances indexées par
 * source, pour vérifier qu'une seule piste joue à la fois.
 */

import { describe, expect, it, vi } from 'vitest';
import { GameMusic, musicFor } from './GameMusic.js';

/** Faux élément audio mémorisant son état. */
function makeFakeAudio() {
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
  return audio;
}

/** Directeur branché sur des audios factices, avec accès par source. */
function makeDirector() {
  const audios = new Map<string, ReturnType<typeof makeFakeAudio>>();
  const createAudio = vi.fn((source: string) => {
    const audio = makeFakeAudio();
    audios.set(source, audio);
    return audio as unknown as HTMLAudioElement;
  });
  return { music: new GameMusic(createAudio), audios, createAudio };
}

describe('musicFor', () => {
  it('joue la musique du menu hors partie', () => {
    expect(musicFor({ phase: 'menu' })).toBe('menu');
  });

  it('joue la musique de combat à 3 ou 4 joueurs', () => {
    expect(musicFor({ phase: 'game', alivePlayers: 3 })).toBe('fight');
    expect(musicFor({ phase: 'game', alivePlayers: 4 })).toBe('fight');
  });

  it('joue la musique 1 vs 1 quand il reste 2 joueurs', () => {
    expect(musicFor({ phase: 'game', alivePlayers: 2 })).toBe('duel');
  });

  it('revient au menu en dessous de 2 joueurs (partie terminée)', () => {
    expect(musicFor({ phase: 'game', alivePlayers: 1 })).toBe('menu');
    expect(musicFor({ phase: 'game', alivePlayers: 0 })).toBe('menu');
  });
});

describe('GameMusic', () => {
  it('démarre sur le menu et ne crée que le lecteur utilisé', () => {
    const { music, audios, createAudio } = makeDirector();

    expect(music.track).toBeNull();
    music.showMenu();

    expect(music.track).toBe('menu');
    expect([...audios.keys()]).toEqual(['public/assets/music_menu.ogg']);
    expect(createAudio).toHaveBeenCalledTimes(1);
  });

  it('remplace la musique du menu par la musique de combat au début de la partie', () => {
    const { music, audios } = makeDirector();
    music.showMenu();
    const menu = audios.get('public/assets/music_menu.ogg')!;

    music.startGame(4);

    expect(menu.pause).toHaveBeenCalledTimes(1);
    expect(audios.get('public/assets/music_fight.ogg')!.play).toHaveBeenCalledTimes(1);
    expect(music.track).toBe('fight');
  });

  it('passe en 1 vs 1 quand il reste 2 joueurs, puis revient au menu', () => {
    const { music, audios } = makeDirector();
    music.startGame(3);
    const fight = audios.get('public/assets/music_fight.ogg')!;

    music.setAlivePlayers(2);
    expect(fight.pause).toHaveBeenCalledTimes(1);
    expect(audios.get('public/assets/music_1vs1.ogg')!.play).toHaveBeenCalledTimes(1);
    expect(music.track).toBe('duel');

    music.setAlivePlayers(1);
    expect(audios.get('public/assets/music_1vs1.ogg')!.pause).toHaveBeenCalledTimes(1);
    expect(audios.get('public/assets/music_menu.ogg')!.play).toHaveBeenCalledTimes(1);
    expect(music.track).toBe('menu');
  });

  it('ignore un nombre de joueurs reçu hors partie', () => {
    const { music, audios } = makeDirector();

    music.setAlivePlayers(2);

    expect(music.track).toBeNull();
    expect(audios.size).toBe(0);
  });

  it('ne relance pas la lecture quand la piste ne change pas', () => {
    const { music, audios } = makeDirector();
    music.startGame(4);
    const fight = audios.get('public/assets/music_fight.ogg')!;

    music.startGame(3);
    music.setAlivePlayers(4);

    expect(fight.play).toHaveBeenCalledTimes(1);
    expect(music.state).toEqual({ phase: 'game', alivePlayers: 4 });
  });

  it('applique le volume aux pistes déjà créées', () => {
    const { music, audios } = makeDirector();
    music.setVolume(0.25);

    // Le volume réglé avant la création des éléments audio est conservé.
    music.showMenu();
    music.startGame(4);
    expect([...audios.values()].map((audio) => audio.volume)).toEqual([0.25, 0.25]);

    music.setVolume(0.5);
    expect([...audios.values()].map((audio) => audio.volume)).toEqual([0.5, 0.5]);
  });
});
