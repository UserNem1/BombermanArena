/**
 * Tests de l'écran « Sons » (SoundSettings.ts).
 *
 * Le composant Slider utilise `window` (pour suivre le relâchement souris
 * hors du curseur) : on fournit un `window` factice avant de construire
 * l'écran. On vérifie que les barres reprennent les réglages et que le
 * bouton retour fonctionne.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Container } from 'pixi.js';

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

import { SoundSettings } from './SoundSettings.js';
import { Slider } from '../components/Slider.js';
import { Button } from '../components/Button.js';
import { cloneSettings, DEFAULT_SETTINGS, type SettingsStorage } from '../../settings.js';

function makeStore(): SettingsStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function sliders(screen: Container): Slider[] {
  return screen.children.filter((child): child is Slider => child instanceof Slider);
}

function lastButton(screen: Container): Button {
  const list = screen.children.filter((child): child is Button => child instanceof Button);
  return list[list.length - 1];
}

describe('SoundSettings', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  it('reflète les volumes enregistrés (musique puis sons)', () => {
    const settings = cloneSettings(DEFAULT_SETTINGS);
    settings.sound.music = 0.4;
    settings.sound.sfx = 0.7;

    const screen = new SoundSettings({ settings, onBack: () => {}, storage: makeStore() });

    const [music, sfx] = sliders(screen);
    expect(music.value).toBeCloseTo(0.4);
    expect(sfx.value).toBeCloseTo(0.7);
  });

  it('le bouton retour ramène aux options', () => {
    const onBack = vi.fn();
    const screen = new SoundSettings({
      settings: cloneSettings(DEFAULT_SETTINGS),
      onBack,
      storage: makeStore(),
    });
    lastButton(screen).activate();
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
