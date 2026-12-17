import { describe, expect, it } from 'vitest';
import { CHARACTERS, getCharacter } from './characters.js';

describe('CHARACTERS', () => {
  it('ne propose que le spritesheet réellement utilisable', () => {
    expect(CHARACTERS).toHaveLength(1);
    expect(CHARACTERS[0]).toMatchObject({
      id: 'perso-1',
      label: 'Bomberman',
      sprites: 'public/assets/skins/spriteBombermanNormal.png',
    });
    expect(getCharacter('perso-1')).toBe(CHARACTERS[0]);
  });
});
