import * as PIXI from 'pixi.js';
import { CharacterState, getInterpolatedPos } from './characterState';
import { TILE_PX } from './tileRenderer';
import { ChatBubble } from './ChatBubble';
import { generateCharacterAtlas, CharacterAtlas } from './assetGenerator';

const CHAR_SCALE = TILE_PX / 16; // Same scale as tiles

// Shared atlas — generated once, used by all characters
let sharedAtlas: CharacterAtlas | null = null;
let sharedBaseTexture: PIXI.Texture | null = null;

const ALL_CHAR_IDS = ['quint', 'corey', 'pixie', 'wally', 'sage', 'bolt', 'wren', 'ruud', 'roland', 'marijn', 'bas'];

function ensureAtlas() {
  if (!sharedAtlas) {
    sharedAtlas = generateCharacterAtlas(ALL_CHAR_IDS);
    sharedBaseTexture = PIXI.Texture.from(sharedAtlas.canvas);
    sharedBaseTexture.source.scaleMode = 'nearest';
  }
  return { atlas: sharedAtlas, baseTexture: sharedBaseTexture! };
}

// Direction indices: down=0, left=1, right=2, up=3
type Dir = 0 | 1 | 2 | 3;

function getCharTexture(
  atlas: CharacterAtlas,
  baseTexture: PIXI.Texture,
  charId: string,
  dir: Dir,
  frame: 0 | 1 | 2
): PIXI.Texture {
  const yBase = atlas.characters.get(charId) ?? 0;
  const fw = atlas.frameWidth;
  const fh = atlas.frameHeight;

  const rect = new PIXI.Rectangle(
    frame * fw,
    yBase + dir * fh,
    fw,
    fh
  );
  return new PIXI.Texture({ source: baseTexture.source, frame: rect });
}

export class CharacterSpriteRenderer {
  container: PIXI.Container;
  private charSprite: PIXI.Sprite;
  private statusDot: PIXI.Graphics;
  private nameLabel: PIXI.Text;
  private taskLabel: PIXI.Text;
  private activeBubble: ChatBubble | null = null;
  private lastFrameKey = '';
  private atlas: CharacterAtlas;
  private baseTexture: PIXI.Texture;

  constructor(private charState: CharacterState) {
    const { atlas, baseTexture } = ensureAtlas();
    this.atlas = atlas;
    this.baseTexture = baseTexture;

    this.container = new PIXI.Container();
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';
    this.container.sortableChildren = true;

    // Character sprite
    const tex = getCharTexture(atlas, baseTexture, charState.id, 0, 0);
    this.charSprite = new PIXI.Sprite(tex);
    this.charSprite.anchor.set(0.5, 0.9); // feet-centered
    this.charSprite.scale.set(CHAR_SCALE);
    this.charSprite.zIndex = 1;
    this.container.addChild(this.charSprite);

    // Status dot
    this.statusDot = new PIXI.Graphics();
    this.drawStatusDot();
    this.statusDot.zIndex = 3;
    this.container.addChild(this.statusDot);

    // Name label
    this.nameLabel = new PIXI.Text({
      text: charState.name,
      style: {
        fontSize: 10,
        fill: 0xcccccc,
        fontFamily: 'monospace',
        fontWeight: 'bold',
        dropShadow: { color: 0x000000, distance: 1, alpha: 0.8 },
      },
    });
    this.nameLabel.anchor.set(0.5, 0);
    this.nameLabel.y = 8;
    this.nameLabel.zIndex = 4;
    this.container.addChild(this.nameLabel);

    // Task label (below name)
    this.taskLabel = new PIXI.Text({
      text: '',
      style: {
        fontSize: 8,
        fill: 0x888888,
        fontFamily: 'monospace',
        dropShadow: { color: 0x000000, distance: 1, alpha: 0.5 },
      },
    });
    this.taskLabel.anchor.set(0.5, 0);
    this.taskLabel.y = 20;
    this.taskLabel.zIndex = 4;
    this.container.addChild(this.taskLabel);
  }

  private drawStatusDot(): void {
    this.statusDot.clear();
    let color = 0x6b7280;
    if (this.charState.apiStatus === 'working') color = 0x22c55e;
    else if (this.charState.apiStatus === 'idle') color = 0xeab308;

    this.statusDot.circle(TILE_PX * 0.4, -TILE_PX * 0.8, 4);
    this.statusDot.fill({ color });
    this.statusDot.stroke({ color: 0x0a0a14, width: 1 });
  }

  private updateFrame(): void {
    let dir: Dir = 0; // default: facing down
    let frame: 0 | 1 | 2 = 0;

    if (this.charState.animation === 'walking' && this.charState.path.length > 1) {
      // Determine direction from path
      const idx = this.charState.pathIndex;
      const next = this.charState.path[Math.min(idx + 1, this.charState.path.length - 1)];
      const curr = this.charState.path[idx];
      const dx = next.col - curr.col;
      const dy = next.row - curr.row;
      if (Math.abs(dx) > Math.abs(dy)) {
        dir = dx > 0 ? 2 : 1; // right / left
      } else {
        dir = dy > 0 ? 0 : 3; // down / up
      }
      // Alternate walk frames
      frame = (Math.floor(this.charState.animTimer / 200) % 2 === 0 ? 1 : 2) as 1 | 2;
    } else if (this.charState.animation === 'working') {
      // Working: alternate between frame 0 and 1 (subtle)
      frame = (Math.floor(this.charState.animTimer / 400) % 2 === 0 ? 0 : 1) as 0 | 1;
    }

    const key = `${this.charState.id}-${dir}-${frame}`;
    if (key === this.lastFrameKey) return;
    this.lastFrameKey = key;

    this.charSprite.texture = getCharTexture(
      this.atlas, this.baseTexture, this.charState.id, dir, frame
    );
  }

  update(): void {
    if (!this.charState.visible) {
      this.container.visible = false;
      return;
    }
    this.container.visible = true;

    // Position
    const pos = getInterpolatedPos(this.charState);
    this.container.x = pos.col * TILE_PX + TILE_PX / 2;
    this.container.y = pos.row * TILE_PX + TILE_PX / 2 + this.charState.bounceOffset;
    this.container.zIndex = Math.floor(pos.row * 100 + pos.col);

    // Frame
    this.updateFrame();

    // Status
    this.drawStatusDot();

    // Task
    if (this.charState.currentTask && this.charState.apiStatus === 'working') {
      const t = this.charState.currentTask;
      this.taskLabel.text = t.length > 20 ? t.slice(0, 20) + '…' : t;
    } else {
      this.taskLabel.text = '';
    }

    // Bubble
    if (this.activeBubble) {
      this.activeBubble.update();
      if (this.activeBubble.expired) {
        this.activeBubble.destroy();
        this.activeBubble = null;
      }
    }
  }

  showChatBubble(message: string): void {
    if (this.activeBubble) {
      this.activeBubble.destroy();
      this.activeBubble = null;
    }
    this.activeBubble = new ChatBubble(message);
    this.activeBubble.container.zIndex = 100;
    this.container.addChild(this.activeBubble.container);
  }

  destroy(): void {
    if (this.activeBubble) this.activeBubble.destroy();
    this.container.destroy({ children: true });
  }
}
