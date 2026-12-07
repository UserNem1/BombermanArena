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
import { Container, Text, TextStyle } from 'pixi.js';
import { Button } from '../components/Button.js';
import { Grid } from '../components/Grid.js';
import { COLORS, DESIGN_HEIGHT, DESIGN_WIDTH, TITLE_Y, titleStyle } from '../design.js';
import { DEFAULT_RESOLUTION, nextResolutionId, resolutionsForScreen, RESOLUTIONS, saveSettings, } from '../../settings.js';
/** Couleur du titre et du contour (tokens du menu). */
const TITLE_COLOR = COLORS.accent;
const TITLE_STROKE = '#0b2545';
/** Style des libellés de réglage. */
const LABEL_STYLE = new TextStyle({
    fontFamily: 'Arial',
    fontSize: 24,
    fontWeight: 'bold',
    letterSpacing: 2,
    fill: COLORS.text,
});
/** Abscisse des libellés (origine à gauche) et des boutons de valeur. */
const LABEL_X = 380;
const VALUE_X = 900;
/** Ordonnées des lignes et du bouton retour, en fraction de la hauteur. */
const FULLSCREEN_Y = 0.5;
const RESOLUTION_Y = 0.64;
const BACK_Y = 0.82;
/** Renvoie le pont Electron s'il est disponible. */
function bombermanBridge() {
    return window.bomberman;
}
/** Implémentation navigateur / Electron du plein écran via le preload. */
export const browserDisplay = {
    resize(width, height) {
        if (typeof window === 'undefined')
            return;
        bombermanBridge()?.setSize(width, height);
    },
    setFullscreen(fullscreen) {
        if (typeof document === 'undefined')
            return;
        if (fullscreen) {
            const request = document.documentElement.requestFullscreen?.();
            void request?.catch(() => {
                // Le plein écran peut être refusé sans geste utilisateur : on ignore.
            });
        }
        else if (document.fullscreenElement) {
            const exit = document.exitFullscreen?.();
            void exit?.catch(() => {
                // La sortie du plein écran peut échouer : on ignore.
            });
        }
    },
};
/**
 * Résolutions qui tiennent sur l'écran courant.
 *
 * Hors navigateur (tests Node), on renvoie le catalogue complet : aucun
 * `window.screen` n'est disponible pour filtrer.
 */
export function screenResolutions() {
    if (typeof window === 'undefined')
        return RESOLUTIONS;
    return resolutionsForScreen(window.screen.availWidth, window.screen.availHeight);
}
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
export function applyDisplaySettings(settings, env, resolutions = RESOLUTIONS) {
    const fallback = resolutions[resolutions.length - 1] ?? DEFAULT_RESOLUTION;
    const resolution = resolutions.find((r) => r.id === settings.display.resolution) ?? fallback;
    env.resize(resolution.width, resolution.height);
    env.setFullscreen(settings.display.fullscreen);
}
export class DisplaySettings extends Container {
    options;
    fullscreenButton;
    resolutionButton;
    resolutions;
    constructor(options) {
        super();
        this.options = options;
        this.resolutions = options.resolutions ?? screenResolutions();
        // Une résolution enregistrée sur un écran plus grand peut ne plus tenir :
        // on la remplace tout de suite par la plus grande disponible.
        if (!this.resolutions.some((r) => r.id === options.settings.display.resolution)) {
            options.settings.display.resolution = this.fallbackResolution().id;
            this.persist();
        }
        this.addChild(new Grid());
        const title = new Text({
            text: 'AFFICHAGE',
            style: titleStyle(TITLE_COLOR, 64, 6, TITLE_STROKE, 7),
        });
        title.anchor.set(0.5);
        title.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * TITLE_Y);
        this.addChild(title);
        // Ligne « plein écran » : libellé + bouton valeur qui bascule.
        this.addChild(this.makeLabel('PLEIN ECRAN', FULLSCREEN_Y));
        this.fullscreenButton = new Button('', () => this.toggleFullscreen());
        this.fullscreenButton.position.set(VALUE_X, DESIGN_HEIGHT * FULLSCREEN_Y);
        this.addChild(this.fullscreenButton);
        // Ligne « résolution » : libellé + bouton de passage à la suivante.
        this.addChild(this.makeLabel('RESOLUTION', RESOLUTION_Y));
        this.resolutionButton = new Button('', () => this.cycleResolution());
        this.resolutionButton.position.set(VALUE_X, DESIGN_HEIGHT * RESOLUTION_Y);
        this.addChild(this.resolutionButton);
        const back = new Button('RETOUR', this.options.onBack);
        back.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * BACK_Y);
        this.addChild(back);
        this.refresh();
    }
    /** Crée un libellé de réglage aligné à gauche. */
    makeLabel(text, y) {
        const label = new Text({ text, style: LABEL_STYLE });
        label.anchor.set(0, 0.5);
        label.position.set(LABEL_X, DESIGN_HEIGHT * y);
        return label;
    }
    /** Active/désactive le plein écran et enregistre le réglage. */
    toggleFullscreen() {
        this.options.settings.display.fullscreen = !this.options.settings.display.fullscreen;
        this.persist();
        this.options.env.setFullscreen(this.options.settings.display.fullscreen);
        this.refresh();
    }
    /** Passe à la résolution suivante, l'applique et enregistre. */
    cycleResolution() {
        this.options.settings.display.resolution = nextResolutionId(this.options.settings.display.resolution, this.resolutions);
        this.persist();
        applyDisplaySettings(this.options.settings, this.options.env, this.resolutions);
        this.refresh();
    }
    /** Enregistre les réglages courants. */
    persist() {
        saveSettings(this.options.settings, this.options.storage);
    }
    /** Plus grande résolution disponible (celle qui tient le mieux à l'écran). */
    fallbackResolution() {
        return this.resolutions[this.resolutions.length - 1] ?? DEFAULT_RESOLUTION;
    }
    /** Met à jour les libellés des boutons avec les valeurs courantes. */
    refresh() {
        const { display } = this.options.settings;
        this.fullscreenButton.setLabel(display.fullscreen ? 'OUI' : 'NON');
        const resolution = this.resolutions.find((r) => r.id === display.resolution) ?? this.fallbackResolution();
        this.resolutionButton.setLabel(resolution.label);
    }
}
