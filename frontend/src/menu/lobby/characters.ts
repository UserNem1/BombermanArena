/**
 * Catalogue des personnages jouables.
 *
 * Une partie n'accepte qu'un joueur par personnage : chaque personnage a
 * une couleur distinctive, et c'est par elle qu'on garantit que deux
 * joueurs ne peuvent pas avoir « le même perso ». Le catalogue est
 * volontairement une simple liste : pour ajouter un personnage, on ajoute
 * une entrée (l'écran d'attente construit automatiquement la parcelle de
 * sélection à partir de cette liste).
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
    label: 'Perso 1',
    color: 0x902058,
    sprites: 'public/assets/spriteBombermanNormal.png',
  },
  {
    id: 'perso-2',
    label: 'Perso 2',
    color: 0x601030,
    sprites: 'public/assets/murCassable.png',
  },
  {
    id: 'perso-3',
    label: 'Perso 3',
    color: 0x0040f0,
    sprites: 'public/assets/murIncassable.png',
  },
  {
    id: 'perso-4',
    label: 'Perso 4',
    color: 0xd02810,
    sprites: 'public/assets/sol.png',
  },
  {
    id: 'perso-5',
    label: 'Perso 5',
    color: 0x208040,
    sprites: 'public/assets/spriteBombermanNormal.png',
  },
  {
    id: 'perso-6',
    label: 'Perso 6',
    color: 0x502070,
    sprites: 'public/assets/murCassable.png',
  },
];

/**
 * Personnage du catalogue correspondant à un identifiant, ou `undefined`
 * si l'identifiant est inconnu (identifiant inconnu => aucune affiche).
 */
export function getCharacter(characterId: string): Character | undefined {
  return CHARACTERS.find((c) => c.id === characterId);
}