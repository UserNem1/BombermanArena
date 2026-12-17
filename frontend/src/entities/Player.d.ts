import { Container, Texture } from 'pixi.js';
export declare const PLAYER_VISUAL_SIZE = 32;
declare const DIRECTION_ORDER: readonly ['down', 'left', 'right', 'up'];
type Direction = (typeof DIRECTION_ORDER)[number];
export declare class Player extends Container {
    private sprite;
    private frames;
    private frameIndex;
    private frameTimer;
    private readonly frameDuration;
    private currentDirection;
    constructor(baseTexture: Texture);
    private fitTextureToHitbox;
    update(isMoving: boolean, direction?: Direction): void;
}
export {};
//# sourceMappingURL=Player.d.ts.map