/**
 * Tests du menu principal.
 *
 * Le menu affiche l'image de fond fournie et sait l'étirer pour couvrir la
 * fenêtre. Sans image, il n'ajoute aucun décor de secours. On simule Pixi
 * pour observer la structure construite sans avoir besoin d'un contexte
 * WebGL.
 */

import { Sprite, Container, Text, Texture } from 'pixi.js';
import { Button } from '../components/Button.js';
import { Menu } from '../screens/Menu.js';
import { describe, expect, it, vi } from 'vitest';

vi.mock('pixi.js', () => {
  class Container {
    children: unknown[] = [];
    eventMode = 'auto';
    cursor = 'default';
    position = {
      x: 0,
      y: 0,
      set: (x = 0, y = 0): void => {
        this.position.x = x;
        this.position.y = y;
      },
    };
    scale = { set: (): void => undefined };

    addChild(...kids: unknown[]): this {
      this.children.push(...kids);
      return this;
    }

    on(): void {
      /* enregistrement des évènements inutile ici */
    }
  }

  class Sprite extends Container {
    anchor = { set: (): void => undefined };
    size = { width: 0, height: 0 };

    constructor(readonly texture: { width: number; height: number }) {
      super();
    }

    setSize(width: number, height: number): void {
      this.size = { width, height };
    }
  }

  class Text extends Container {
    anchor = { set: (): void => undefined };
    constructor(readonly options?: unknown) {
      super();
    }
  }

  class Graphics extends Container {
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
    moveTo(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
  }

  class TextStyle {
    constructor(readonly options?: unknown) {
      /* style ignoré */
    }
  }

  class Rectangle {
    constructor(
      readonly x: number,
      readonly y: number,
      readonly width: number,
      readonly height: number,
    ) {}
  }

  return {
    Container,
    Sprite,
    Text,
    Graphics,
    TextStyle,
    Rectangle,
    Texture: class Texture {},
  };
});

/** Fausse texture d'image carrée 100x100 pour les tests. */
const IMAGE: Texture = { width: 100, height: 100 } as unknown as Texture;

describe('Menu', () => {
  it('place l’image de fond en premier quand une texture est fournie', () => {
    const menu = new Menu(IMAGE);
    expect(menu.children[0]).toBeInstanceOf(Sprite);
  });

  it('n’ajoute aucun décor de secours sans image de fond', () => {
    const menu = new Menu();
    const first = menu.children[0];
    expect(first).toBeInstanceOf(Text);
    expect(first).not.toBeInstanceOf(Sprite);
  });

  it('étire le fond pour couvrir la fenêtre (recadrage centré)', () => {
    const menu = new Menu(IMAGE);
    menu.coverBackdrop(0, 0, 200, 100);
    const backdrop = menu.children[0] as Sprite & {
      size: { width: number; height: number };
      position: { x: number; y: number };
    };
    // Image 100x100 dans une zone 200x100 : le facteur « cover » vaut 2.
    expect(backdrop.size).toEqual({ width: 200, height: 200 });
    expect(backdrop.position.x).toBe(100);
    expect(backdrop.position.y).toBe(50);
  });

  it('ne fait rien si aucun fond n’est chargé', () => {
    const menu = new Menu();
    expect(() => menu.coverBackdrop(0, 0, 200, 100)).not.toThrow();
  });
  it('ajoute un élément dans le fond quand une texture est fournie', () => {
    const menu = new Menu(IMAGE);
    const child = new Container();

    expect(menu.addToBackdrop(child)).toBe(true);
    expect((menu.children[0] as Container).children).toContain(child);
  });

   it('n’ajoute pas d’élément s’il n’y a pas de fond', () => {
    const menu = new Menu();
    const child = new Container();

    expect(menu.addToBackdrop(child)).toBe(false);
  });

   it('déclenche le lancement du jeu quand le bouton JOUER est activé', () => {
     const onPlay = vi.fn();
     const menu = new Menu(undefined, onPlay);
     const playButton = menu.children.find(
       (child) => typeof (child as Button).activate === 'function',
     ) as Button | undefined;

     expect(playButton).toBeDefined();
     playButton?.activate();
     expect(onPlay).toHaveBeenCalledOnce();
   });

   it('déclenche les options quand le bouton OPTIONS est activé', () => {
     const onOptions = vi.fn();
     const menu = new Menu(undefined, () => {}, onOptions);
     const buttons = menu.children.filter(
       (child) => typeof (child as Button).activate === 'function',
     ) as Button[];
     // Ordre du menu : JOUER (0), OPTIONS (1), QUITTER (2).
     const optionsButton = buttons[1];

     expect(optionsButton).toBeDefined();
     optionsButton?.activate();
     expect(onOptions).toHaveBeenCalledOnce();
   });
});
