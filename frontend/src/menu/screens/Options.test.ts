/**
 * Tests de l'écran des options (Options.ts).
 *
 * On mocke pixi.js (Container/Graphics/Text) : suffisant pour instancier
 * l'écran et retrouver ses boutons. On vérifie que chaque catégorie
 * déclenche bien le gestionnaire attendu.
 */

import { describe, expect, it, vi } from 'vitest';
import { Container } from 'pixi.js';
import { Button } from '../components/Button.js';

// Mock minimal de pixi.js : suffit à instancier les écrans (Graphics/Text).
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

import { Options } from './Options.js';

/** Libellé courant d'un bouton (accès au caption privé pour le test). */
function labelOf(button: Button): string {
  return (button as unknown as { caption: { text: string } }).caption.text;
}

/** Boutons directs d’un écran, dans l’ordre d’ajout. */
function buttons(screen: Container): Button[] {
  return screen.children.filter((child): child is Button => child instanceof Button);
}

describe('Options', () => {
  it('affiche les quatre catégories dans l’ordre', () => {
    const screen = new Options({
      onDisplay: () => {},
      onSound: () => {},
      onControls: () => {},
      onBack: () => {},
    });
    expect(buttons(screen).map(labelOf)).toEqual([
      'AFFICHAGE',
      'SONS',
      'COMMANDES',
      'RETOUR',
    ]);
  });

  it('déclenche l’action correspondant à chaque bouton', () => {
    const handlers = {
      onDisplay: vi.fn(),
      onSound: vi.fn(),
      onControls: vi.fn(),
      onBack: vi.fn(),
    };
    const screen = new Options(handlers);
    const [affichage, sons, commandes, retour] = buttons(screen);

    affichage.activate();
    sons.activate();
    commandes.activate();
    retour.activate();

    expect(handlers.onDisplay).toHaveBeenCalledTimes(1);
    expect(handlers.onSound).toHaveBeenCalledTimes(1);
    expect(handlers.onControls).toHaveBeenCalledTimes(1);
    expect(handlers.onBack).toHaveBeenCalledTimes(1);
  });
});
