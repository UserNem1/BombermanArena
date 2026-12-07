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
export declare const CONTROL_DEFINITIONS: readonly ControlDefinition[];
/** Raccourcis du joueur : une entrée par action. */
export type ControlBindings = Record<ControlAction, KeyBinding>;
/** Raccourcis par défaut : flèches directionnelles et Espace pour la bombe. */
export declare const DEFAULT_CONTROLS: ControlBindings;
/**
 * Touches de modification seules : ignorées pendant une capture de
 * raccourci, car l'utilisateur maintient souvent Maj avant de choisir une
 * lettre.
 */
export declare const MODIFIER_CODES: ReadonlySet<string>;
/**
 * Traduit un `KeyboardEvent.code` en libellé affichable sur une touche.
 *
 * `ArrowUp` devient `↑`, `KeyW` devient `W`, `Digit4` devient `4` et
 * `Numpad5` devient `PAV 5`. Un code inconnu est renvoyé en majuscules.
 *
 * @param code Raccourci à traduire (un `KeyboardEvent.code`).
 */
export declare function keyLabel(code: KeyBinding): string;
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
export declare function assignBinding(bindings: ControlBindings, action: ControlAction, key: KeyBinding): ControlBindings;
//# sourceMappingURL=controls.d.ts.map