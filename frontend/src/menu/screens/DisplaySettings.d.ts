/**
 * Écran « Affichage » des options.
 *
 * Deux réglages, chacun affiché sous la forme d'une ligne :
 * un libellé à gauche et un bouton de valeur à droite (résolution /
 * plein écran). Le bouton « Retour » ramène à l'écran des options.
 *
 * Les boutons gardent la taille standard du composant `Button` : ils ne
 * sont pas redimensionnés, seule leur position change. La résolution est
 * appliquée à la fenêtre Electron via `window.bomberman` (fourni par le
 * preload) ; à défaut le navigateur est retaillé au mieux.
 */
import { Container } from 'pixi.js';
import { type Settings, type SettingsStorage } from '../../settings.js';
/**
 * Accès minimal à l'affichage de la fenêtre, abstrait pour les tests :
 * on n'a pas besoin d'Electron pour vérifier ce que l'écran demande.
 */
export interface DisplayEnvironment {
    /** Applique une nouvelle taille de contenu (en pixels). */
    resize(width: number, height: number): void;
    /** Active ou désactive le plein écran. */
    setFullscreen(fullscreen: boolean): void;
}
/** Implémentation navigateur / Electron du plein écran via le preload. */
export declare const browserDisplay: DisplayEnvironment;
/**
 * Applique les réglages d'affichage à l'environnement (au démarrage).
 *
 * @param settings Réglages enregistrés/normalisés.
 * @param env      Environnement d'affichage (navigateur en production).
 */
export declare function applyDisplaySettings(settings: Settings, env: DisplayEnvironment): void;
/** Options de construction de l'écran d'affichage. */
export interface DisplaySettingsOptions {
    /** Réglages en cours ; la table est modifiée puis enregistrée. */
    settings: Settings;
    /** Environnement d'affichage cible. */
    env: DisplayEnvironment;
    /** Revient à l'écran des options. */
    onBack: () => void;
    /** Stockage de persistance (par défaut le localStorage du renderer). */
    storage?: SettingsStorage | null;
}
export declare class DisplaySettings extends Container {
    private readonly options;
    private readonly fullscreenButton;
    private readonly resolutionButton;
    constructor(options: DisplaySettingsOptions);
    /** Crée un libellé de réglage aligné à gauche. */
    private makeLabel;
    /** Active/désactive le plein écran et enregistre le réglage. */
    private toggleFullscreen;
    /** Passe à la résolution suivante, l'applique et enregistre. */
    private cycleResolution;
    /** Enregistre les réglages courants. */
    private persist;
    /** Met à jour les libellés des boutons avec les valeurs courantes. */
    private refresh;
}
//# sourceMappingURL=DisplaySettings.d.ts.map