/**
 * Écran des options : choix entre les trois catégories.
 *
 * Options ne contient pas le contenu des réglages : il affiche la liste
 * des catégories (Affichage, Sons, Commandes) et délègue chacune d'elles à
 * son propre écran, appelé par le renderer. Le bouton « Retour » renvoie
 * au menu principal.
 */

import { Container, Text } from 'pixi.js';
import { Button } from '../components/Button.js';
import { Grid } from '../components/Grid.js';
import { COLORS, DESIGN_HEIGHT, DESIGN_WIDTH, TITLE_Y, titleStyle } from '../design.js';

/** Couleur du titre et du contour (tokens du menu). */
const TITLE_COLOR = COLORS.accent;
const TITLE_STROKE = '#0b2545';

/** Ordonnée du premier bouton (fraction de la hauteur) et écart vertical. */
const BUTTONS_Y = 0.44;
const BUTTON_GAP = 64;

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

export class Options extends Container {
  constructor(handlers: OptionsHandlers) {
    super();

    // Décor de fond identique aux autres écrans : la grille de l'arène.
    this.addChild(new Grid());

    const title = new Text({
      text: 'OPTIONS',
      style: titleStyle(TITLE_COLOR, 64, 6, TITLE_STROKE, 7),
    });
    title.anchor.set(0.5);
    title.position.set(DESIGN_WIDTH / 2, DESIGN_HEIGHT * TITLE_Y);
    this.addChild(title);

    // Les trois catégories, puis le retour au menu.
    const entries: [string, () => void][] = [
      ['AFFICHAGE', handlers.onDisplay],
      ['SONS', handlers.onSound],
      ['COMMANDES', handlers.onControls],
      ['RETOUR', handlers.onBack],
    ];
    entries.forEach(([label, onClick], index) => {
      const button = new Button(label, onClick);
      button.position.set(
        DESIGN_WIDTH / 2,
        DESIGN_HEIGHT * BUTTONS_Y + index * BUTTON_GAP,
      );
      this.addChild(button);
    });
  }
}
