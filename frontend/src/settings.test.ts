/**
 * Tests des réglages (settings.ts) : normalisation, résolutions, et
 * chargement/enregistrement via un faux stockage. Logique pure, sans Pixi.
 */

import { describe, expect, it } from 'vitest';
import {
  cloneSettings,
  DEFAULT_SETTINGS,
  findResolution,
  loadSettings,
  nextResolutionId,
  normalizeSettings,
  resolutionsForScreen,
  saveSettings,
  type SettingsStorage,
} from './settings.js';

/** Faux stockage en mémoire, du même contrat que localStorage. */
function makeStore(): SettingsStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe('normalizeSettings', () => {
  it('renvoie les défauts pour une entrée vide', () => {
    const settings = normalizeSettings(undefined);
    expect(settings.display.resolution).toBe('1280x720');
    expect(settings.display.fullscreen).toBe(false);
    expect(settings.sound.music).toBe(1);
    expect(settings.controls.up).toBe('ArrowUp');
  });

  it('ignore une résolution inconnue', () => {
    const settings = normalizeSettings({ display: { resolution: 'gigantesque' } });
    expect(settings.display.resolution).toBe('1280x720');
  });

  it('borne les volumes entre 0 et 1', () => {
    const settings = normalizeSettings({ sound: { music: 5, sfx: -2 } });
    expect(settings.sound.music).toBe(1);
    expect(settings.sound.sfx).toBe(0);
  });

  it('remplace un raccourci manquant par sa valeur par défaut', () => {
    const settings = normalizeSettings({ controls: { up: 'KeyW' } });
    expect(settings.controls.up).toBe('KeyW');
    expect(settings.controls.bomb).toBe('Space');
  });
});

describe('nextResolutionId', () => {
  it('passe à la suivante puis boucle', () => {
    expect(nextResolutionId('1280x720')).toBe('1600x900');
    expect(nextResolutionId('1600x900')).toBe('1920x1080');
    expect(nextResolutionId('1920x1080')).toBe('960x540');
  });

  it('repart de la première résolution pour un identifiant inconnu', () => {
    expect(nextResolutionId('inconnu')).toBe('960x540');
  });

  it('parcourt une liste restreinte', () => {
    const fitting = resolutionsForScreen(1920, 1080);
    expect(nextResolutionId('1152x648', fitting)).toBe('1280x720');
    expect(nextResolutionId('1600x900', fitting)).toBe('960x540');
  });
});

describe('resolutionsForScreen', () => {
  it('ne garde que les résolutions qui tiennent à l’écran', () => {
    const fitting = resolutionsForScreen(1536, 816).map((r) => r.id);
    expect(fitting).toEqual(['960x540', '1024x576', '1152x648', '1280x720']);
  });

  it('garde toujours au moins la plus petite résolution', () => {
    expect(resolutionsForScreen(640, 480).map((r) => r.id)).toEqual(['960x540']);
  });

  it('renvoie le catalogue complet sans taille d’écran valide', () => {
    expect(resolutionsForScreen(Number.NaN, Number.NaN)).toHaveLength(6);
  });
});

describe('findResolution', () => {
  it('retrouve une résolution connue', () => {
    expect(findResolution('1600x900')?.width).toBe(1600);
    expect(findResolution('inconnu')).toBeUndefined();
  });
});

describe('cloneSettings', () => {
  it('copie en profondeur (les tables ne sont pas partagées)', () => {
    const copy = cloneSettings(DEFAULT_SETTINGS);
    copy.controls.up = 'KeyW';
    copy.sound.music = 0;
    expect(DEFAULT_SETTINGS.controls.up).toBe('ArrowUp');
    expect(DEFAULT_SETTINGS.sound.music).toBe(1);
  });
});

describe('chargement et enregistrement', () => {
  it('renvoie les défauts quand rien n’est enregistré', () => {
    expect(loadSettings(makeStore()).sound.music).toBe(1);
  });

  it('relit fidèlement ce qui a été enregistré', () => {
    const storage = makeStore();
    const settings = cloneSettings(DEFAULT_SETTINGS);
    settings.display.resolution = '1600x900';
    settings.sound.music = 0.5;
    settings.controls.bomb = 'KeyB';
    expect(saveSettings(settings, storage)).toBe(true);

    const reloaded = loadSettings(storage);
    expect(reloaded.display.resolution).toBe('1600x900');
    expect(reloaded.sound.music).toBe(0.5);
    expect(reloaded.controls.bomb).toBe('KeyB');
  });

  it('tolère un contenu illisible', () => {
    const storage = makeStore();
    storage.setItem('bomberman.settings.v1', '{pas du json');
    expect(loadSettings(storage).display.resolution).toBe('1280x720');
  });

  it('renvoie les défauts sans stockage', () => {
    expect(loadSettings(null).controls.down).toBe('ArrowDown');
    expect(saveSettings(cloneSettings(DEFAULT_SETTINGS), null)).toBe(false);
  });
});
