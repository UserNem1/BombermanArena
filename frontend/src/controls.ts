/**
 * Commandes du Bomberman : actions rejouables et raccourcis associés.
 *
 * L'identifiant d'une action est stable (il sert de clé dans les réglages
 * enregistrés) alors que son libellé est destiné à l'écran des options et
 * peut être réécrit. Un raccourci est stocké comme un
 * `KeyboardEvent.code` ('ArrowUp', 'KeyW', 'Space'...) : contrairement à
 * `KeyboardEvent.key`, cette valeur ne dépend pas de la langue du clavier.
 */

/** Action du Bomberman à laquelle un raccourci peut être associé. */
export type ControlAction = 'up' | 'down' | 'left' | 'right' | 'bomb';

/** Raccourci d'une action, sous forme de `KeyboardEvent.code`. */
export type KeyBinding = string;

/** Description d'une action, affichable dans l'écran des options. */
export interface ControlDefinition {
  /** Identifiant stable de l'action. */
  readonly id: ControlAction;
  /** Libellé affiché à gauche de la touche dans l'écran des options. */
  readonly label: string;
  /** Raccourci proposé par défaut. */
  readonly defaultKey: KeyBinding;
}

/** Actions proposées, dans l'ordre d'affichage de l'écran des options. */
export const CONTROL_DEFINITIONS: readonly ControlDefinition[] = [
  { id: 'up', label: 'ALLER EN HAUT', defaultKey: 'ArrowUp' },
  { id: 'down', label: 'ALLER EN BAS', defaultKey: 'ArrowDown' },
  { id: 'left', label: 'ALLER A GAUCHE', defaultKey: 'ArrowLeft' },
  { id: 'right', label: 'ALLER A DROITE', defaultKey: 'ArrowRight' },
  { id: 'bomb', label: 'POSER UNE BOMBE', defaultKey: 'Space' },
];

/** Raccourcis du joueur : une entrée par action. */
export type ControlBindings = Record<ControlAction, KeyBinding>;

/** Construit les raccourcis par défaut à partir des définitions d'actions. */
function buildDefaultControls(): ControlBindings {
  const bindings = {} as ControlBindings;
  for (const definition of CONTROL_DEFINITIONS) {
    bindings[definition.id] = definition.defaultKey;
  }
  return bindings;
}

/** Raccourcis par défaut : flèches directionnelles et Espace pour la bombe. */
export const DEFAULT_CONTROLS: ControlBindings = buildDefaultControls();

/**
 * Touches de modification seules : ignorées pendant une capture de
 * raccourci, car l'utilisateur maintient souvent Maj avant de choisir une
 * lettre.
 */
export const MODIFIER_CODES: ReadonlySet<string> = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'CapsLock',
  'NumLock',
]);

/** Libellés lisibles des touches qui n'ont pas de nom lisible direct. */
const KEY_LABELS: Readonly<Record<string, string>> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Space: 'ESPACE',
  Enter: 'ENTREE',
  Escape: 'ECHAP',
  Backspace: 'RET. ARR.',
  Tab: 'TAB',
  ShiftLeft: 'MAJ G',
  ShiftRight: 'MAJ D',
  ControlLeft: 'CTRL G',
  ControlRight: 'CTRL D',
  AltLeft: 'ALT G',
  AltRight: 'ALT D',
};

/**
 * Traduit un `KeyboardEvent.code` en libellé affichable sur une touche.
 *
 * `ArrowUp` devient `↑`, `KeyW` devient `W`, `Digit4` devient `4` et
 * `Numpad5` devient `PAV 5`. Un code inconnu est renvoyé en majuscules.
 *
 * @param code Raccourci à traduire (un `KeyboardEvent.code`).
 */
export function keyLabel(code: KeyBinding): string {
  const known = KEY_LABELS[code];
  if (known !== undefined) return known;
  if (code.startsWith('Key')) return code.slice('Key'.length);
  if (code.startsWith('Digit')) return code.slice('Digit'.length);
  if (code.startsWith('Numpad')) return `PAV ${code.slice('Numpad'.length)}`;
  return code.toUpperCase();
}

/**
 * Affecte `key` à l'action `action` et rend le raccourci unique.
 *
 * Si la touche était déjà utilisée par une autre action, les deux
 * raccourcis sont inversés (comme dans la plupart des jeux) : l'action
 * modifiée récupère la nouvelle touche et l'autre reçoit l'ancienne.
 *
 * @param bindings Raccourcis actuels (non modifiés).
 * @param action   Action à réaffecter.
 * @param key      Nouvelle touche (`KeyboardEvent.code`).
 * @returns Une nouvelle table de raccourcis ; l'entrée reçue est intacte.
 */
export function assignBinding(
  bindings: ControlBindings,
  action: ControlAction,
  key: KeyBinding,
): ControlBindings {
  const next = { ...bindings };
  const previous = next[action];
  for (const definition of CONTROL_DEFINITIONS) {
    if (next[definition.id] === key) next[definition.id] = previous;
  }
  next[action] = key;
  return next;
}
