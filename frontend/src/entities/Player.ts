import {
  Container,
  Texture,
  type TextureSource,
  Rectangle,
  Sprite,
} from 'pixi.js';

const FRAME_SIZE = 32;
const STEP = 33;
export const PLAYER_VISUAL_SIZE = 32;

const DIRECTION_ORDER = ['down', 'left', 'right', 'up'] as const;
type Direction = (typeof DIRECTION_ORDER)[number];

const DIRECTIONS: Record<
  Direction,
  { row: number; frameCount: number }
> = {
  down: { row: 0, frameCount: 3 },
  right: { row: 1, frameCount: 3 },
  up: { row: 2, frameCount: 3 },
  left: { row: 3, frameCount: 3 },
};

function opaqueBounds(source: TextureSource, frame: Rectangle): Rectangle {
  const resource = source.resource;
  const isImageBitmap =
    typeof ImageBitmap !== 'undefined' && resource instanceof ImageBitmap;
  if (
    !(resource instanceof HTMLImageElement) &&
    !isImageBitmap
  ) {
    return frame;
  }

  const canvas = document.createElement('canvas');
  canvas.width = source.resourceWidth;
  canvas.height = source.resourceHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('Canvas 2D indisponible');
  }
  context.drawImage(resource, 0, 0);

  const pixels = context.getImageData(
    frame.x,
    frame.y,
    frame.width,
    frame.height,
  ).data;
  let minX = frame.width;
  let minY = frame.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      if (pixels[(y * frame.width + x) * 4 + 3] === 0) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  if (maxX < minX || maxY < minY) {
    return frame;
  }
  return new Rectangle(
    frame.x + minX,
    frame.y + minY,
    maxX - minX + 1,
    maxY - minY + 1,
  );
}

export class Player extends Container {
  private sprite: Sprite;
  private frames: Record<Direction, Texture[]> = {
    down: [],
    left: [],
    right: [],
    up: [],
  };
  private frameIndex = 0;
  private frameTimer = 0;
  private readonly frameDuration = 30;
  private currentDirection: Direction = 'down';

  constructor(baseTexture: Texture) {
    super();

    // Découpe les frames pour chaque direction définie
    for (const direction of DIRECTION_ORDER) {
      const config = DIRECTIONS[direction];
      const textures: Texture[] = [];
      for (let col = 0; col < config.frameCount; col++) {
        const frame = new Rectangle(col * STEP, config.row * STEP, FRAME_SIZE, FRAME_SIZE);
        textures.push(
          new Texture({
            source: baseTexture.source,
            frame: opaqueBounds(baseTexture.source, frame),
          }),
        );
      }
      this.frames[direction] = textures;
    }

    this.sprite = new Sprite(this.frames.down![0]!);
    this.sprite.anchor.set(0.5);
    this.fitTextureToHitbox();

    this.addChild(this.sprite);
  }

  private fitTextureToHitbox(): void {
    const scale = PLAYER_VISUAL_SIZE / this.sprite.texture.frame.height;
    this.sprite.scale.set(scale, scale);
  }

  update(isMoving: boolean, direction?: Direction) {
    if (direction) {
      // Si on change de direction, on repart de la frame 0
      if (direction !== this.currentDirection) {
        this.frameIndex = 0;
        this.frameTimer = 0;
      }
      this.currentDirection = direction;
    }

    const frameSet = this.frames[this.currentDirection];

    if (isMoving) {
      this.frameTimer++;
      if (this.frameTimer >= this.frameDuration) {
        this.frameTimer = 0;
        this.frameIndex = this.frameIndex === 1 ? 2 : 1;
      }
    } else {
      this.frameIndex = 0;
      this.frameTimer = 0;
      this.sprite.texture = frameSet[0]!;
    }

    this.sprite.texture = frameSet[this.frameIndex]!;
    this.fitTextureToHitbox();
  }
}