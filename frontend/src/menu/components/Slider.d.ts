/**
 * Curseur de volume (barre horizontale).
 *
 * Une piste avec un remplissage proportionnel à la valeur et une poignée
 * déplaçable à la souris : un clic sur la piste y place la poignée, un
 * glisser la déplace en continu. La valeur est comprise entre 0 et 1 ;
 * `onChange` est appelé à chaque variation avec la nouvelle valeur.
 *
 * Fin de glisser : on ne dépend pas d'un seul événement `pointerup`. Le
 * relâchement peut arriver hors de la zone du curseur (sur un autre bouton,
 * hors de la fenêtre...) ; on écoute donc aussi `pointerupoutside`,
 * `globalpointerup` et un `pointerup` au niveau de la fenêtre, tous
 * idempotents, pour ne jamais « rester bloqué » en mode glisser.
 */
import { Container } from 'pixi.js';
export declare class Slider extends Container {
    private readonly onChange;
    private readonly gfx;
    private dragging;
    private _value;
    /**
     * @param onChange    Appelé avec la nouvelle valeur (0 à 1).
     * @param initialValue Valeur de départ (défaut : 0).
     */
    constructor(onChange: (value: number) => void, initialValue?: number);
    /** Valeur courante (0 à 1). */
    get value(): number;
    private readonly onPress;
    private readonly onMove;
    /** Termine le glisser (déclenchable plusieurs fois, sans effet redondant). */
    private readonly endDrag;
    /** Calcule la valeur depuis les coordonnées locales « x ». */
    private valueFromX;
    private setFromPointer;
    /** Redessine le curseur : piste, remplissage puis poignée. */
    private paint;
}
//# sourceMappingURL=Slider.d.ts.map