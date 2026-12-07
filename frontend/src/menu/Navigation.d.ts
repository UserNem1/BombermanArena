/**
 * Navigation clavier des écrans (accessibilité).
 *
 * Pixi délègue la souris mais la navigation au clavier n'est fournie que
 * par son plugin d'accessibilité (basé sur un DOM d'ombre). Ici on reste
 * sur du DOM réel, simple et prévisible : le canvas est focusable et on
 * écoute `keydown` dessus.
 *
 * - Tab / Maj+Tab     : déplace le focus entre les boutons de l'écran affiché.
 * - Entrée / Espace   : active le bouton focus.
 * - Clic              : ramène le focus sur le bouton cliqué.
 */
import { Application, Container } from 'pixi.js';
export declare class Navigation {
    private readonly app;
    private readonly getCurrent;
    /** Index du bouton focus dans la liste des boutons de l'écran courant. */
    private index;
    /**
     * @param app        Application Pixi : son canvas devient le support focus.
     * @param getCurrent Renvoie l'écran actuellement affiché (menu, options...)
     *                   pour n'explorer que les boutons visibles à l'écran.
     */
    constructor(app: Application, getCurrent: () => Container);
    /** Boutons de l'écran affiché (uniquement ses enfants directs). */
    private buttons;
    /**
     * Réinitialise le focus après un changement d'écran : l'index revient au
     * premier bouton et aucune couronne ne reste affichée sur l'ancien écran.
     */
    reset(): void;
    /** Applique la couronne de focus au bouton `index` (cyclique). */
    private focusIndex;
    private onKey;
}
//# sourceMappingURL=Navigation.d.ts.map