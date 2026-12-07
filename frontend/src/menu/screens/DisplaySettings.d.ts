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
import { type Resolution, type Settings, type SettingsStorage } from '../../settings.js';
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
 * Résolutions qui tiennent sur l'écran courant.
 *
 * Hors navigateur (tests Node), on renvoie le catalogue complet : aucun
 * `window.screen` n'est disponible pour filtrer.
 */
export declare function screenResolutions(): readonly Resolution[];
/**
 * Applique les réglages d'affichage à l'environnement (au démarrage).
 *
 * Si la résolution enregistrée ne fait pas partie des choix disponibles
 * (écran devenu trop petit, ancienne valeur), on retombe sur la plus grande
 * résolution qui tient à l'écran.
 *
 * @param settings    Réglages enregistrés/normalisés.
 * @param env         Environnement d'affichage (navigateur en production).
 * @param resolutions Résolutions autorisées (par défaut le catalogue complet).
 */
export declare function applyDisplaySettings(settings: Settings, env: DisplayEnvironment, resolutions?: readonly Resolution[]): void;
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
    /** Résolutions proposées (par défaut celles qui tiennent à l'écran). */
    resolutions?: readonly Resolution[];
}
export declare class DisplaySettings extends Container {
    private readonly options;
    private readonly fullscreenButton;
    private readonly resolutionButton;
    private readonly resolutions;
    constructor(options: DisplaySettingsOptions);
    /** Crée un libellé de réglage aligné à gauche. */
    private makeLabel;
    /** Active/désactive le plein écran et enregistre le réglage. */
    private toggleFullscreen;
    /** Passe à la résolution suivante, l'applique et enregistre. */
    private cycleResolution;
    /** Enregistre les réglages courants. */
    private persist;
    /** Plus grande résolution disponible (celle qui tient le mieux à l'écran). */
    private fallbackResolution;
    /** Met à jour les libellés des boutons avec les valeurs courantes. */
    private refresh;
}
//# sourceMappingURL=DisplaySettings.d.ts.map