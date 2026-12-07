/**
 * Réglages du jeu et leur persistance.
 *
 * Les réglages sont stockés en frontal dans le `localStorage` du renderer :
 * aucune donnée ne part sur le réseau, aucune clé backend n'est nécessaire.
 * La structure est versionnée (`SETTINGS_STORAGE_KEY`) : si le format
 * change, une version différente invalide simplement les anciennes valeurs.
 *
 * Toute valeur relue depuis le disque passe par `normalizeSettings`, qui
 * ignore ce qu'il ne connaît pas et remet le reste dans ses bornes : un
 * réglage corrompu ou un champ abandonné par une version antérieure ne
 * peuvent pas casser le lancement du jeu.
 */
import { type ControlBindings } from './controls.js';
/** Résolution de fenêtre proposée dans les options d'affichage. */
export interface Resolution {
    /** Identifiant persisté ('1280x720'). */
    readonly id: string;
    /** Largeur en pixels. */
    readonly width: number;
    /** Hauteur en pixels. */
    readonly height: number;
    /** Libellé affiché sur le bouton. */
    readonly label: string;
}
/** Résolutions proposées, de la plus petite à la plus grande (16:9). */
export declare const RESOLUTIONS: readonly Resolution[];
/** Résolution de repli (première de la liste). */
export declare const DEFAULT_RESOLUTION: Resolution;
/**
 * Renvoie les résolutions du catalogue qui tiennent sur un écran donné.
 *
 * La comparaison inclut une marge pour l'encadrement de la fenêtre : une
 * résolution de contenu 1280x720 occupe environ 1295x784 à l'écran. On garde
 * toujours au moins la plus petite résolution, même sur un écran plus petit
 * qu'elle : le rendu PixiJS s'adapte de toute façon à la taille disponible.
 *
 * @param screenWidth  Largeur disponible de l'écran, en pixels.
 * @param screenHeight Hauteur disponible de l'écran, en pixels.
 */
export declare function resolutionsForScreen(screenWidth: number, screenHeight: number): readonly Resolution[];
/** Clé d'entrée du `localStorage`. */
export declare const SETTINGS_STORAGE_KEY = "bomberman.settings.v1";
/** Réglages de la catégorie « Affichage ». */
export interface DisplaySettings {
    /** Identifiant de la résolution choisie (`RESOLUTIONS[].id`). */
    resolution: string;
    /** True si le jeu doit être affiché en plein écran. */
    fullscreen: boolean;
}
/** Réglages de la catégorie « Sons ». */
export interface SoundSettings {
    /** Volume de la musique, de 0 à 1. */
    music: number;
    /** Volume des bruitages, de 0 à 1. */
    sfx: number;
}
/** Ensemble complet des réglages. */
export interface Settings {
    display: DisplaySettings;
    sound: SoundSettings;
    controls: ControlBindings;
}
/** Valeurs de départ, utilisées quand rien n'a encore été enregistré. */
export declare const DEFAULT_SETTINGS: Settings;
/** Stockage minimal sur lequel on peut écrire (localStorage ou faux disque). */
export interface SettingsStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
/** Copie profonde des réglages, pour ne jamais modifier une table partagée. */
export declare function cloneSettings(settings: Settings): Settings;
/** Renvoie la résolution d'identifiant `id`, si elle fait partie des choix. */
export declare function findResolution(id: string): Resolution | undefined;
/**
 * Renvoie l'identifiant de la résolution suivante, en revenant au début
 * après la dernière. Un identifiant inconnu redémarre depuis la première.
 *
 * @param id          Identifiant de la résolution courante.
 * @param resolutions Liste parcourue (par défaut le catalogue complet).
 */
export declare function nextResolutionId(id: string, resolutions?: readonly Resolution[]): string;
/**
 * Valide une table de réglages relue (JSON) et complète ce qui manque.
 *
 * @param raw Valeur déserialisée, de n'importe quelle forme.
 * @returns Des réglages toujours utilisables : chaque champ inconnu ou
 *          invalide est remplacé par sa valeur par défaut.
 */
export declare function normalizeSettings(raw: unknown): Settings;
/**
 * Lit les réglages persistés.
 *
 * @param storage Stockage à lire ; par défaut le `localStorage` du renderer.
 * @returns Les réglages normalisés, ou leurs valeurs par défaut si rien
 *          n'est enregistré ou si le stockage est illisible.
 */
export declare function loadSettings(storage?: SettingsStorage | null): Settings;
/**
 * Enregistre les réglages.
 *
 * @param settings Réglages à écrire (jamais modifiés).
 * @param storage  Stockage cible ; par défaut le `localStorage` du renderer.
 * @returns True si les réglages ont bien été écrits.
 */
export declare function saveSettings(settings: Settings, storage?: SettingsStorage | null): boolean;
//# sourceMappingURL=settings.d.ts.map