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

import { Container, Text, TextStyle } from 'pixi.js';
import { Button } from '../components/Button.js';
import { Grid } from '../components/Grid.js';
import { COLORS, DESIGN_HEIGHT, DESIGN_WIDTH, TITLE_Y, titleStyle } from '../design.js';
import {
  assignBinding,
  CONTROL_DEFINITIONS,
  DEFAULT_CONTROLS,
  keyLabel,
  MODIFIER_CODES,
  type ControlAction,
} from '../../controls.js';
import { saveSettings, type Settings, type SettingsStorage } from '../../settings.js';

/** Couleur du titre et du contour (tokens du menu). */
const TITLE_COLOR = COLORS.accent;
const TITLE_STROKE = '#0b2545';

/** Style des libellés d'action. */
const LABEL_STYLE = new TextStyle({
  fontFamily: 'Arial',
  fontSize: 22,
  fontWeight: 'bold',
  letterSpacing: 1,
  fill: COLORS.text,
});

/** Style de l'indication sous le titre. */
const HINT_STYLE = new TextStyle({
  fontFamily: 'Arial',
  fontSize: 18,
  fill: COLORS.accentLight,
});

/** Textes d'indication, selon que l'on capture ou non une touche. */
const HINT_IDLE = 'CLIQUE SUR UNE TOUCHE POUR LA CHANGER';
const HINT_CAPTURE = 'APPUIE SUR UNE TOUCHE  (ECHAP POUR ANNULER)';

/** Positions (abscisses) des libellés et des boutons de touche. */
const LABEL_X = 320;
const VALUE_X = 900;

/** Ordonnée de l'indication, de la première ligne et pas vertical. */
const HINT_Y = 0.37;
const FIRST_ROW_Y = 0.46;
const ROW_GAP = 0.085;

/** Ordonnée et écart horizontal des boutons du bas. */
const BOTTOM_Y = 0.9;
const BOTTOM_OFFSET = 170;

/** Options de construction de l'écran des commandes. */
export interface ControlsSettingsOptions {
  /** Réglages en cours ; la table des raccourcis est modifiée puis enregistrée. */
  settings: Settings;
  /** Revient à l'écran des options. */
  onBack: () => void;
  /** Stockage de persistance (par défaut le localStorage du renderer). */
  storage?: SettingsStorage | null;
}

export class ControlsSettings extends Container {
  private readonly hint: Text;
  private readonly keyButtons = new Map<ControlAction, Button>();
  /** Action en attente de capture, ou null si aucune. */
  private capturing: ControlAction | null = null;

  constructor(private readonly options: ControlsSettingsOptions) {
    super();

    this.addChild(new Grid());

    const title = new Text({
      text: 'COMMANDES',
      style: titleStyle(TITLE_COLOR, 64, 6, TITLE_STROKE, 7),
    });
    title.anchor.set(0.5);
    title.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * TITLE_Y);
    this.addChild(title);

    this.hint = new Text({ text: HINT_IDLE, style: HINT_STYLE });
    this.hint.anchor.set(0.5);
    this.hint.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * HINT_Y);
    this.addChild(this.hint);

    // Une ligne par action : nom à gauche, bouton de touche à droite.
    CONTROL_DEFINITIONS.forEach((definition, index) => {
      const y = DESIGN_HEIGHT * (FIRST_ROW_Y + index * ROW_GAP);

      const label = new Text({ text: definition.label, style: LABEL_STYLE });
      label.anchor.set(0, 0.5);
      label.position.set(LABEL_X, y);
      this.addChild(label);

      const button = new Button('', () => this.startCapture(definition.id));
      button.position.set(VALUE_X, y);
      this.addChild(button);
      this.keyButtons.set(definition.id, button);
    });

    const reset = new Button('REINITIALISER', () => this.reset());
    reset.position.set(DESIGN_WIDTH / 2 - BOTTOM_OFFSET, DESIGN_HEIGHT * BOTTOM_Y);
    this.addChild(reset);

    const back = new Button('RETOUR', this.options.onBack);
    back.position.set(DESIGN_WIDTH / 2 + BOTTOM_OFFSET, DESIGN_HEIGHT * BOTTOM_Y);
    this.addChild(back);

    this.refresh();
  }

  /** Démarre la capture d'une touche pour l'action `action`. */
  private startCapture(action: ControlAction): void {
    this.capturing = action;
    this.hint.text = HINT_CAPTURE;
    window.addEventListener('keydown', this.onKeyDown, true);
  }

  /** Termine la capture et rétablit l'indication. */
  private stopCapture(): void {
    if (this.capturing === null) return;
    this.capturing = null;
    this.hint.text = HINT_IDLE;
    window.removeEventListener('keydown', this.onKeyDown, true);
  }

  /** Reçoit les touches pendant une capture. */
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.capturing === null) return;
    // Neutralise la touche capturée pour la navigation clavier des menus.
    event.preventDefault();
    event.stopPropagation();

    if (event.code === 'Escape') {
      this.stopCapture();
      return;
    }
    if (MODIFIER_CODES.has(event.code)) return;

    const action = this.capturing;
    this.options.settings.controls = assignBinding(
      this.options.settings.controls,
      action,
      event.code,
    );
    this.persist();
    this.refresh();
    this.stopCapture();
  };

  /** Rétablit les raccourcis par défaut. */
  private reset(): void {
    this.options.settings.controls = { ...DEFAULT_CONTROLS };
    this.persist();
    this.refresh();
  }

  /** Enregistre les réglages courants. */
  private persist(): void {
    saveSettings(this.options.settings, this.options.storage);
  }

  /** Met à jour les libellés des boutons avec les raccourcis courants. */
  private refresh(): void {
    for (const definition of CONTROL_DEFINITIONS) {
      this.keyButtons.get(definition.id)?.setLabel(
        keyLabel(this.options.settings.controls[definition.id]),
      );
    }
  }
}
