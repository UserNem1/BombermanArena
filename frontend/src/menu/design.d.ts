/**
 * Design tokens de l'interface.
 *
 * Toute l'interface est dessinée dans un repère logique fixe (l'espace de
 * conception), puis mise à l'échelle et centrée par le renderer pour
 * s'adapter à la fenêtre. Ce module centralise aussi les constantes
 * partagées entre les écrans (police des titres, position verticale) et
 * un fabriquant de style de titre, afin d'éviter toute duplication.
 */
import { Graphics, Text, TextStyle } from 'pixi.js';
/** Largeur logique de référence de l'interface (px). */
export declare const DESIGN_WIDTH = 1280;
/** Hauteur logique de référence de l'interface (px). */
export declare const DESIGN_HEIGHT = 720;
/** Police d'affichage des titres (partagée par tous les écrans). */
export declare const DISPLAY_FONT = "\"Arial Black\", Impact, Arial, sans-serif";
/** Palette partagée de l'interface (couleurs 0xRRGGBB). */
export declare const COLORS: {
    /** Fond des panneaux (boutons, emplacements joueur). */
    readonly panel: 2830154;
    /** Bordure des panneaux. */
    readonly border: 7103400;
    /** Texte clair (noms, libellés). */
    readonly text: 14673151;
    /** Texte secondaire (état « pas prêt », emplacement vide). */
    readonly muted: 9080760;
    /** Accent principal (titres d'écran, sous-titre du menu). */
    readonly accent: 5032432;
    /** Accent chaud (survol de bouton, progression d'un curseur). */
    readonly accentHot: 16219904;
    /** Accent clair (bordure de focus, poignée de curseur). */
    readonly accentLight: 10473727;
    /** Vert « prêt » (état à rejoindre lorsque la partie peut démarrer). */
    readonly ready: 4906624;
    /** Traits de la grille de fond. */
    readonly gridLine: 2761552;
};
/** Ordonnée du titre d'un écran, en fraction de la hauteur. */
export declare const TITLE_Y = 0.3;
/**
 * Fabriquant du style de texte compact des états (« prêt », « pas prêt »,
 * compteur) : même police, même interligne ; le remplissage varie selon
 * l'état. Centralise le motif partagé par les emplacements joueurs et la
 * synthèse de la salle d'attente.
 *
 * @param fill     Couleur du texte (0xRRGGBB).
 * @param fontSize Taille (px, défaut 16).
 */
export declare function statusStyle(fill: number, fontSize?: number): TextStyle;
/**
 * Remplit un disque centré sur l'origine du `Graphics` donné (avatar
 * coloré d'un personnage). Retourne le même `Graphics` pour chaînage.
 */
export declare function fillDisc(graphics: Graphics, radius: number, color: number): Graphics;
/**
 * Fabriquant du style de titre d'un écran : police partagée, graisse,
 * interligne des lettres, contour et marge interne.
 *
 * @param fill          Couleur du texte (0xRRGGBB).
 * @param fontSize      Taille (px).
 * @param letterSpacing Interligne des lettres (px).
 * @param strokeColor   Couleur du contour (chaîne CSS).
 * @param strokeWidth   Épaisseur du contour (px).
 */
export declare function titleStyle(fill: number, fontSize: number, letterSpacing: number, strokeColor: string, strokeWidth: number): TextStyle;
/** Options de style pour `createCenteredTitle` (voir `titleStyle`). */
export interface TitleOptions {
    /** Couleur du texte (0xRRGGBB). */
    fill: number;
    /** Taille (px). */
    fontSize: number;
    /** Interligne des lettres (px, défaut 4). */
    letterSpacing?: number;
    /** Couleur du contour (chaîne CSS). */
    strokeColor: string;
    /** Épaisseur du contour (px, défaut 5). */
    strokeWidth?: number;
}
/**
 * Fabriquant du titre d'un écran : texte centré horizontalement à l'écran,
 * ancré sur son centre (la position désigne donc le milieu du titre).
 * Centralise le motif commun à tous les écrans (Menu, salle d'attente...).
 *
 * @param text Libellé affiché.
 * @param y    Ordonnée du centre du titre (dans l'espace de conception).
 * @param opts Style du titre.
 */
export declare function createCenteredTitle(text: string, y: number, opts: TitleOptions): Text;
//# sourceMappingURL=design.d.ts.map