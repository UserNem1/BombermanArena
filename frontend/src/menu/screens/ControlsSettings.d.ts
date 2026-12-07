/**
 * Écran « Commandes » des options.
 *
 * Une ligne par action du Bomberman : le nom de l'action à gauche et un
 * bouton à droite affichant la touche associée. Cliquer sur ce bouton
 * démarre une capture : la prochaine touche pressée devient le raccourci
 * (Échap annule). Les touches de modification seules sont ignorées, et une
 * touche déjà utilisée est échangée avec l'action qui la détenait.
 *
 * Les boutons gardent la taille standard du composant `Button`.
 */
import { Container } from 'pixi.js';
import { type Settings, type SettingsStorage } from '../../settings.js';
/** Options de construction de l'écran des commandes. */
export interface ControlsSettingsOptions {
    /** Réglages en cours ; la table des raccourcis est modifiée puis enregistrée. */
    settings: Settings;
    /** Revient à l'écran des options. */
    onBack: () => void;
    /** Stockage de persistance (par défaut le localStorage du renderer). */
    storage?: SettingsStorage | null;
}
export declare class ControlsSettings extends Container {
    private readonly options;
    private readonly hint;
    private readonly keyButtons;
    /** Action en attente de capture, ou null si aucune. */
    private capturing;
    constructor(options: ControlsSettingsOptions);
    /** Démarre la capture d'une touche pour l'action `action`. */
    private startCapture;
    /** Termine la capture et rétablit l'indication. */
    private stopCapture;
    /** Reçoit les touches pendant une capture. */
    private readonly onKeyDown;
    /** Rétablit les raccourcis par défaut. */
    private reset;
    /** Enregistre les réglages courants. */
    private persist;
    /** Met à jour les libellés des boutons avec les raccourcis courants. */
    private refresh;
}
//# sourceMappingURL=ControlsSettings.d.ts.map