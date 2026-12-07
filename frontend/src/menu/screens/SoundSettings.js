/**
 * Écran « Sons » des options.
 *
 * Deux barres de volume (musique et bruitages du jeu). Chaque variation est
 * enregistrée dans les réglages ; le bouton « Retour » ramène aux options.
 * Le volume de musique peut être appliqué à une lecture en cours via
 * `onMusicVolume` (non branché tant que la musique n'est pas intégrée).
 */
import { Container, Text, TextStyle } from 'pixi.js';
import { Button } from '../components/Button.js';
import { Slider } from '../components/Slider.js';
import { Grid } from '../components/Grid.js';
import { COLORS, DESIGN_HEIGHT, DESIGN_WIDTH, TITLE_Y, titleStyle } from '../design.js';
import { saveSettings } from '../../settings.js';
/** Couleur du titre et du contour (tokens du menu). */
const TITLE_COLOR = COLORS.accent;
const TITLE_STROKE = '#0b2545';
/** Style des libellés de volume. */
const VOLUME_LABEL_STYLE = new TextStyle({
    fontFamily: 'Arial',
    fontSize: 20,
    fontWeight: 'bold',
    letterSpacing: 2,
    fill: COLORS.text,
});
/** Ordonnées des deux curseurs et du bouton retour, en fraction de hauteur. */
const MUSIC_Y = 0.55;
const SFX_Y = 0.68;
const BACK_Y = 0.82;
/** Décalage vertical du libellé au-dessus de son curseur (px). */
const LABEL_OFFSET = 40;
export class SoundSettings extends Container {
    options;
    constructor(options) {
        super();
        this.options = options;
        this.addChild(new Grid());
        const title = new Text({
            text: 'SONS',
            style: titleStyle(TITLE_COLOR, 64, 6, TITLE_STROKE, 7),
        });
        title.anchor.set(0.5);
        title.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * TITLE_Y);
        this.addChild(title);
        this.addVolumeRow('MUSIQUE', MUSIC_Y, this.options.settings.sound.music, (value) => {
            this.options.settings.sound.music = value;
            this.persist();
            this.options.onMusicVolume?.(value);
        });
        this.addVolumeRow('SONS', SFX_Y, this.options.settings.sound.sfx, (value) => {
            this.options.settings.sound.sfx = value;
            this.persist();
        });
        const back = new Button('RETOUR', this.options.onBack);
        back.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * BACK_Y);
        this.addChild(back);
    }
    /** Enregistre les réglages courants. */
    persist() {
        saveSettings(this.options.settings, this.options.storage);
    }
    /**
     * Ajoute une rangée « libellé + barre de volume » à l'ordonnée `y`.
     *
     * @param label        Nom du canal (ex. : « MUSIQUE »).
     * @param y            Ordonnée de la barre, en fraction de la hauteur.
     * @param initialValue Valeur de départ (0 à 1).
     * @param onChange     Applique la nouvelle valeur aux réglages.
     */
    addVolumeRow(label, y, initialValue, onChange) {
        const text = new Text({
            text: `${label} : ${Math.round(initialValue * 100)} %`,
            style: VOLUME_LABEL_STYLE,
        });
        text.anchor.set(0.5);
        text.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * y - LABEL_OFFSET);
        this.addChild(text);
        const slider = new Slider((value) => {
            text.text = `${label} : ${Math.round(value * 100)} %`;
            onChange(value);
        }, initialValue);
        slider.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * y);
        this.addChild(slider);
    }
}
