/**
 * Tests de l'écran « Affichage » (DisplaySettings.ts).
 *
 * Un environnement d'affichage factice enregistre les demandes de
 * redimensionnement / plein écran, ce qui permet de vérifier le
 * comportement des boutons sans Electron.
 */

import { describe, expect, it, vi } from 'vitest';
import { Container } from 'pixi.js';
import { Button } from '../components/Button.js';

vi.mock('pixi.js', () => {
  class Container {
    children: unknown[] = [];
    position = { set(_x?: number, _y?: number): void {} };
    scale = { set(): void {} };
    eventMode = '';
    cursor = '';
    hitArea: unknown = null;
    parent: unknown = null;
    addChild(...children: unknown[]): unknown {
      for (const child of children) this.children.push(child);
      return children[children.length - 1];
    }
    addChildAt(child: unknown, index: number): unknown {
      this.children.splice(index, 0, child);
      return child;
    }
    removeChild(child: unknown): unknown {
      this.children = this.children.filter((c) => c !== child);
      return child;
    }
    on(): void {}
  }
  class Graphics {
    clear(): this {
      return this;
    }
    roundRect(): this {
      return this;
    }
    fill(): this {
      return this;
    }
    stroke(): this {
      return this;
    }
    circle(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
  }
  class Text {
    text: string;
    anchor = { set(_x: number, _y?: number): void {} };
    position = { set(_x?: number, _y?: number): void {} };
    constructor(options?: { text?: string }) {
      this.text = options?.text ?? '';
    }
  }
  class TextStyle {}
  class Rectangle {}
  return { Container, Graphics, Text, TextStyle, Rectangle };
});

import {
  DisplaySettings,
  applyDisplaySettings,
  type DisplayEnvironment,
} from './DisplaySettings.js';
import {
  cloneSettings,
  DEFAULT_SETTINGS,
  resolutionsForScreen,
  type SettingsStorage,
} from '../../settings.js';

function labelOf(button: Button): string {
  return (button as unknown as { caption: { text: string } }).caption.text;
}

function buttons(screen: Container): Button[] {
  return screen.children.filter((child): child is Button => child instanceof Button);
}

/** Environnement factice qui note les appels. */
function makeEnv(): DisplayEnvironment & {
  resizes: [number, number][];
  fullscreens: boolean[];
} {
  const resizes: [number, number][] = [];
  const fullscreens: boolean[] = [];
  return {
    resizes,
    fullscreens,
    resize: (width, height) => resizes.push([width, height]),
    setFullscreen: (value) => fullscreens.push(value),
  };
}

function makeStore(): SettingsStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe('DisplaySettings', () => {
  it('affiche les valeurs courantes', () => {
    const screen = new DisplaySettings({
      settings: cloneSettings(DEFAULT_SETTINGS),
      env: makeEnv(),
      storage: makeStore(),
      onBack: () => {},
    });
    expect(buttons(screen).map(labelOf)).toEqual(['NON', '1280 x 720', 'RETOUR']);
  });

  it('change de résolution, l’applique et l’enregistre', () => {
    const env = makeEnv();
    const storage = makeStore();
    const screen = new DisplaySettings({
      settings: cloneSettings(DEFAULT_SETTINGS),
      env,
      storage,
      onBack: () => {},
    });
    const [, resolution] = buttons(screen);

    resolution.activate();

    expect(env.resizes).toEqual([[1600, 900]]);
    expect(labelOf(resolution)).toBe('1600 x 900');
    expect(storage.getItem('bomberman.settings.v1')).toContain('1600x900');
  });

  it('bascule le plein écran et l’enregistre', () => {
    const env = makeEnv();
    const storage = makeStore();
    const screen = new DisplaySettings({
      settings: cloneSettings(DEFAULT_SETTINGS),
      env,
      storage,
      onBack: () => {},
    });
    const [fullscreen] = buttons(screen);

    fullscreen.activate();

    expect(env.fullscreens).toEqual([true]);
    expect(labelOf(fullscreen)).toBe('OUI');
    expect(storage.getItem('bomberman.settings.v1')).toContain('"fullscreen":true');
  });

  it('se limite aux résolutions qui tiennent à l’écran', () => {
    const env = makeEnv();
    const storage = makeStore();
    const settings = cloneSettings(DEFAULT_SETTINGS);
    settings.display.resolution = '1920x1080';

    const screen = new DisplaySettings({
      settings,
      env,
      storage,
      resolutions: resolutionsForScreen(1536, 816),
      onBack: () => {},
    });

    const [, resolution] = buttons(screen);
    expect(labelOf(resolution)).toBe('1280 x 720');
    expect(settings.display.resolution).toBe('1280x720');

    resolution.activate();
    expect(env.resizes).toEqual([[960, 540]]);
    expect(storage.getItem('bomberman.settings.v1')).toContain('960x540');
  });

  it('le bouton retour ramène aux options', () => {
    const onBack = vi.fn();
    const screen = new DisplaySettings({
      settings: cloneSettings(DEFAULT_SETTINGS),
      env: makeEnv(),
      storage: makeStore(),
      onBack,
    });
    buttons(screen)[2].activate();
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('applyDisplaySettings', () => {
  it('applique la résolution et le plein écran enregistrés', () => {
    const env = makeEnv();
    const settings = cloneSettings(DEFAULT_SETTINGS);
    settings.display.resolution = '1920x1080';
    settings.display.fullscreen = true;

    applyDisplaySettings(settings, env);

    expect(env.resizes).toEqual([[1920, 1080]]);
    expect(env.fullscreens).toEqual([true]);
  });
});
