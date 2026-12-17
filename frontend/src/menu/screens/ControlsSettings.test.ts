/**
 * Tests de l'écran « Commandes » (ControlsSettings.ts).
 *
 * On fournit un `window` factice qui capture le listener `keydown` posé
 * pendant une capture de touche, afin de simuler les frappes clavier.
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

import { ControlsSettings } from './ControlsSettings.js';
import { Button } from '../components/Button.js';
import { cloneSettings, DEFAULT_SETTINGS, type SettingsStorage } from '../../settings.js';

function labelOf(button: Button): string {
  return (button as unknown as { caption: { text: string } }).caption.text;
}

function buttons(screen: Container): Button[] {
  return screen.children.filter((child): child is Button => child instanceof Button);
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

/** Listener `keydown` actuellement posé par l'écran. */
let keyListeners: ((event: KeyboardEvent) => void)[] = [];

/** Simule une frappe clavier auprès du listener de capture. */
function press(code: string): void {
  const event = {
    code,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  } as unknown as KeyboardEvent;
  keyListeners.forEach((listener) => listener(event));
}

/** Construit l'écran avec un store propre. */
function makeScreen(onBack: () => void = () => {}) {
  return {
    screen: new ControlsSettings({
      settings: cloneSettings(DEFAULT_SETTINGS),
      onBack,
      storage: makeStore(),
    }),
    onBack,
  };
}

describe('ControlsSettings', () => {
  beforeEach(() => {
    keyListeners = [];
    vi.stubGlobal('window', {
      addEventListener: (_type: string, fn: (event: KeyboardEvent) => void) => {
        keyListeners.push(fn);
      },
      removeEventListener: (_type: string, fn: (event: KeyboardEvent) => void) => {
        keyListeners = keyListeners.filter((listener) => listener !== fn);
      },
    });
  });

  it('affiche chaque action puis les boutons du bas', () => {
    const { screen } = makeScreen();
    expect(buttons(screen).map(labelOf)).toEqual([
      '↑',
      '↓',
      '←',
      '→',
      'ESPACE',
      'REINITIALISER',
      'RETOUR',
    ]);
  });

  it('capture une touche et réaffecte l’action', () => {
    const { screen } = makeScreen();
    const [up] = buttons(screen);
    up.activate();
    expect(keyListeners).toHaveLength(1);

    press('KeyW');

    expect(labelOf(up)).toBe('W');
    expect(keyListeners).toHaveLength(0); // capture terminée
  });

  it('Échap annule la capture', () => {
    const { screen } = makeScreen();
    const [up] = buttons(screen);
    up.activate();
    press('Escape');
    expect(labelOf(up)).toBe('↑');
    expect(keyListeners).toHaveLength(0);
  });

  it('ignore une touche de modification seule', () => {
    const { screen } = makeScreen();
    const [up] = buttons(screen);
    up.activate();
    press('ShiftLeft');
    expect(labelOf(up)).toBe('↑');
    expect(keyListeners).toHaveLength(1); // toujours en capture

    press('KeyW');
    expect(labelOf(up)).toBe('W');
  });

  it('échange deux actions qui visent la même touche', () => {
    const { screen } = makeScreen();
    const [up, , , right] = buttons(screen);
    up.activate();
    press('ArrowRight');

    expect(labelOf(up)).toBe('→');
    expect(labelOf(right)).toBe('↑');
  });

  it('réinitialise tous les raccourcis', () => {
    const { screen } = makeScreen();
    const list = buttons(screen);
    const up = list[0];
    up.activate();
    press('KeyW');
    expect(labelOf(up)).toBe('W');

    const reset = list.find((button) => labelOf(button) === 'REINITIALISER');
    reset?.activate();
    expect(labelOf(up)).toBe('↑');
  });

  it('le bouton retour ramène aux options', () => {
    const onBack = vi.fn();
    const { screen } = makeScreen(onBack);
    const back = buttons(screen).find((button) => labelOf(button) === 'RETOUR');
    back?.activate();
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
