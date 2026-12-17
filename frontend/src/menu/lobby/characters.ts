/**
 * Catalogue des personnages jouables.
 *
 * Chaque personnage a une couleur distinctive. Plusieurs joueurs peuvent
 * porter le même skin. Pour ajouter un skin, déposer sa spritesheet dans
 * public/assets/skins puis ajouter une entrée à ce catalogue.
 *
 * `sprites` référence la planche d'animations (affichée dans le jeu) ; la
 * grille de découpe de chaque planche sera décrite quand les animations
 * seront branchées, pas avant.
 */

/** Un personnage jouable. */
export interface Character {
  /** Identifiant stable (ex. 'perso-1'). */
  readonly id: string;
  /** Nom affiché dans les sélecteurs. */
  readonly label: string;
  /** Couleur distinctive du personnage (0xRRGGBB), unique du catalogue. */
  readonly color: number;
  /** Planche d'animations, chemin relatif à index.html. */
  readonly sprites: string;
}

/** Personnages disponibles (roster extensible). */
export const CHARACTERS: readonly Character[] = [
  {
    id: 'perso-1',
    label: 'Bomberman',
    color: 0x902058,
    sprites: 'public/assets/skins/spriteBombermanNormal.png',
  },
];

/**
 * Personnage du catalogue correspondant à un identifiant, ou `undefined`
 * si l'identifiant est inconnu (identifiant inconnu => aucune affiche).
 */
export function getCharacter(characterId: string): Character | undefined {
  return CHARACTERS.find((c) => c.id === characterId);
}