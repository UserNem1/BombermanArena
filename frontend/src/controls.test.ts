/**
 * Tests des commandes (controls.ts) : logique pure, sans Pixi ni DOM.
 */

import { describe, expect, it } from 'vitest';
import {
  assignBinding,
  CONTROL_DEFINITIONS,
  DEFAULT_CONTROLS,
  keyLabel,
  MODIFIER_CODES,
} from './controls.js';

describe('DEFAULT_CONTROLS', () => {
  it('associe la touche par défaut à chaque action définie', () => {
    for (const definition of CONTROL_DEFINITIONS) {
      expect(DEFAULT_CONTROLS[definition.id]).toBe(definition.defaultKey);
    }
  });
});

describe('keyLabel', () => {
  it('traduit les flèches', () => {
    expect(keyLabel('ArrowUp')).toBe('↑');
    expect(keyLabel('ArrowDown')).toBe('↓');
    expect(keyLabel('ArrowLeft')).toBe('←');
    expect(keyLabel('ArrowRight')).toBe('→');
  });

  it('traduit les lettres et chiffres', () => {
    expect(keyLabel('KeyW')).toBe('W');
    expect(keyLabel('KeyA')).toBe('A');
  });

  it('nomme les touches spéciales', () => {
    expect(keyLabel('Space')).toBe('ESPACE');
    expect(keyLabel('Numpad5')).toBe('PAV 5');
  });

  it('retombe sur le code brut pour l’inconnu', () => {
    expect(keyLabel('F5')).toBe('F5');
  });
});

describe('MODIFIER_CODES', () => {
  it('contient les touches de modification', () => {
    expect(MODIFIER_CODES.has('ShiftLeft')).toBe(true);
    expect(MODIFIER_CODES.has('ControlLeft')).toBe(true);
    expect(MODIFIER_CODES.has('KeyW')).toBe(false);
  });
});

describe('assignBinding', () => {
  it('réaffecte une action', () => {
    const next = assignBinding(DEFAULT_CONTROLS, 'up', 'KeyW');
    expect(next.up).toBe('KeyW');
  });

  it('échange une touche déjà utilisée (pas de doublon)', () => {
    const next = assignBinding(DEFAULT_CONTROLS, 'up', 'ArrowDown');
    expect(next.up).toBe('ArrowDown');
    expect(next.down).toBe('ArrowUp');
  });

  it('ne modifie pas l’objet d’origine', () => {
    const before = { ...DEFAULT_CONTROLS };
    assignBinding(DEFAULT_CONTROLS, 'up', 'KeyW');
    expect(DEFAULT_CONTROLS).toEqual(before);
  });
});
