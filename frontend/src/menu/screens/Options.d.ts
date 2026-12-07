/**
 * Écran des options : choix entre les trois catégories.
 *
 * Options ne contient pas le contenu des réglages : il affiche la liste
 * des catégories (Affichage, Sons, Commandes) et délègue chacune d'elles à
 * son propre écran, appelé par le renderer. Le bouton « Retour » renvoie
 * au menu principal.
 */
import { Container } from 'pixi.js';
/** Actions déclenchées par les quatre boutons de l'écran. */
export interface OptionsHandlers {
    /** Ouvre les réglages d'affichage (résolution, plein écran). */
    onDisplay: () => void;
    /** Ouvre les réglages sonores (volumes). */
    onSound: () => void;
    /** Ouvre les réglages de commandes (raccourcis). */
    onControls: () => void;
    /** Revient au menu principal. */
    onBack: () => void;
}
export declare class Options extends Container {
    constructor(handlers: OptionsHandlers);
}
//# sourceMappingURL=Options.d.ts.map