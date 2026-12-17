/**
 * Menu principal du jeu.
 *
 * Construit le fond (image du menu), le titre et les trois boutons dans
 * l'espace de conception (1280x720). Le renderer met cette scène à
 * l'échelle et la centre, puis étire le fond pour couvrir toute la fenêtre
 * via `coverBackdrop`.
 */
import { Container, Texture } from "pixi.js";
/**
 * Un menu est un `Container` : un groupe d'objets graphiques que l'on
 * peut déplacer, mettre à l'échelle et afficher d'un seul bloc.
 */
export declare class Menu extends Container {
    /** Fond conservé pour pouvoir le redimensionner à chaque changement de
     *  taille de la fenêtre. Absent si le chargement de l'image a échoué. */
    private readonly backdrop?;
    /**
     * @param background Image de fond du menu (1920x1080), si disponible.
     * @param onPlay     Action déclenchée par le bouton JOUER.
     * @param onOptions  Action déclenchée par le bouton OPTIONS.
     */
    constructor(background?: Texture, onPlay?: () => void, onOptions?: () => void);
    /**
     * Redimensionne le fond pour couvrir toute la zone visible de l'écran.
     * La zone est exprimée dans le repère du menu (espace de conception) :
     * elle déborde donc de la grille quand la fenêtre n'est pas en 16:9, ce
     * qui évite les bandes du letterbox autour de l'image. L'image garde son
     * ratio (recadrage centré). Sans fond, cette méthode ne fait rien.
     */
    coverBackdrop(x: number, y: number, width: number, height: number): void;
    /**
     * Ajoute un élément dans le repère du fond : il suivra donc
     * exactement les redimensionnements du décor.
     */
    addToBackdrop(child: Container): boolean;
}
//# sourceMappingURL=Menu.d.ts.map