/**
 * Écran « Sons » des options.
 *
 * Deux barres de volume (musique et bruitages du jeu). Chaque variation est
 * enregistrée dans les réglages ; le bouton « Retour » ramène aux options.
 * Le volume de musique peut être appliqué à une lecture en cours via
 * `onMusicVolume` (non branché tant que la musique n'est pas intégrée).
 */
import { Container } from 'pixi.js';
import { type Settings, type SettingsStorage } from '../../settings.js';
/** Options de construction de l'écran des sons. */
export interface SoundSettingsOptions {
    /** Réglages en cours ; les volumes sont modifiés puis enregistrés. */
    settings: Settings;
    /** Revient à l'écran des options. */
    onBack: () => void;
    /** Stockage de persistance (par défaut le localStorage du renderer). */
    storage?: SettingsStorage | null;
    /** Applique le volume de musique à la lecture en cours (0 à 1). */
    onMusicVolume?: (value: number) => void;
}
export declare class SoundSettings extends Container {
    private readonly options;
    constructor(options: SoundSettingsOptions);
    /** Enregistre les réglages courants. */
    private persist;
    /**
     * Ajoute une rangée « libellé + barre de volume » à l'ordonnée `y`.
     *
     * @param label        Nom du canal (ex. : « MUSIQUE »).
     * @param y            Ordonnée de la barre, en fraction de la hauteur.
     * @param initialValue Valeur de départ (0 à 1).
     * @param onChange     Applique la nouvelle valeur aux réglages.
     */
    private addVolumeRow;
}
//# sourceMappingURL=SoundSettings.d.ts.map