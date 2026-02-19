import * as PIXI from 'pixi.js';
import { CharacterState, getInterpolatedPos } from './characterState';
import { gridToIso, TILE_WIDTH, TILE_HEIGHT, GRID_ROWS } from './tilemap';
import { ChatBubble } from './ChatBubble';

const BODY_WIDTH = 18;
const BODY_HEIGHT = 24;
const HEAD_RADIUS = 8;

// Offset to center isometric map
const ISO_OFFSET_X = GRID_ROWS * (TILE_WIDTH / 2);
const ISO_OFFSET_Y = 40;

/**
 * Renders a character as a small pixel-art-style figure.
 * Body = colored rectangle, head = circle on top, name below, status dot.
 */
export class CharacterSpriteRenderer {
  container: PIXI.Container;
  private body: PIXI.Graphics;
  private head: PIXI.Graphics;
  private statusDot: PIXI.Graphics;
  private nameLabel: PIXI.Text;
  private taskLabel: PIXI.Text;
  private shadowGraphics: PIXI.Graphics;
  private activeBubble: ChatBubble | null = null;

  constructor(private charState: CharacterState) {
    this.container = new PIXI.Container();
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';
    this.container.sortableChildren = true;

    // Shadow
    this.shadowGraphics = new PIXI.Graphics();
    this.shadowGraphics.ellipse(0, 0, 12, 5);
    this.shadowGraphics.fill({ color: 0x000000, alpha: 0.3 });
    this.shadowGraphics.y = BODY_HEIGHT / 2 + 2;
    this.shadowGraphics.zIndex = 0;
    this.container.addChild(this.shadowGraphics);

    // Body
    this.body = new PIXI.Graphics();
    this.drawBody();
    this.body.zIndex = 1;
    this.container.addChild(this.body);

    // Head
    this.head = new PIXI.Graphics();
    this.drawHead();
    this.head.zIndex = 2;
    this.container.addChild(this.head);

    // Status dot
    this.statusDot = new PIXI.Graphics();
    this.drawStatusDot();
    this.statusDot.zIndex = 3;
    this.container.addChild(this.statusDot);

    // Name label
    this.nameLabel = new PIXI.Text({
      text: charState.name,
      style: {
        fontSize: 11,
        fill: 0xcccccc,
        fontFamily: 'monospace',
        fontWeight: 'bold',
      },
    });
    this.nameLabel.anchor.set(0.5, 0);
    this.nameLabel.y = BODY_HEIGHT / 2 + 8;
    this.nameLabel.zIndex = 4;
    this.container.addChild(this.nameLabel);

    // Task label (small, below name)
    this.taskLabel = new PIXI.Text({
      text: '',
      style: {
        fontSize: 9,
        fill: 0x888888,
        fontFamily: 'monospace',
      },
    });
    this.taskLabel.anchor.set(0.5, 0);
    this.taskLabel.y = BODY_HEIGHT / 2 + 22;
    this.taskLabel.zIndex = 4;
    this.container.addChild(this.taskLabel);
  }

  private drawBody(): void {
    this.body.clear();
    // Main body
    this.body.roundRect(-BODY_WIDTH / 2, -BODY_HEIGHT / 2, BODY_WIDTH, BODY_HEIGHT, 3);
    this.body.fill({ color: this.charState.color });
    // Darker bottom half for "legs"
    this.body.rect(-BODY_WIDTH / 2, 2, BODY_WIDTH, BODY_HEIGHT / 2 - 2);
    this.body.fill({ color: this.charState.color - 0x202020, alpha: 0.5 });
  }

  private drawHead(): void {
    this.head.clear();
    this.head.circle(0, -BODY_HEIGHT / 2 - HEAD_RADIUS + 2, HEAD_RADIUS);
    this.head.fill({ color: 0xf0d0b0 }); // Skin tone
    this.head.stroke({ color: this.charState.color, width: 1.5 });
  }

  private drawStatusDot(): void {
    this.statusDot.clear();
    let color = 0x6b7280; // gray = offline
    if (this.charState.apiStatus === 'working') color = 0x22c55e; // green
    else if (this.charState.apiStatus === 'idle') color = 0xeab308; // yellow

    this.statusDot.circle(HEAD_RADIUS + 2, -BODY_HEIGHT / 2 - HEAD_RADIUS, 4);
    this.statusDot.fill({ color });
    this.statusDot.stroke({ color: 0x000000, width: 1 });
  }

  update(): void {
    if (!this.charState.visible) {
      this.container.visible = false;
      return;
    }
    this.container.visible = true;

    // Get interpolated position
    const pos = getInterpolatedPos(this.charState);
    const isoPos = gridToIso(pos.col, pos.row);

    this.container.x = isoPos.x + ISO_OFFSET_X;
    this.container.y = isoPos.y + ISO_OFFSET_Y - 16 + this.charState.bounceOffset;

    // Sort order based on row for depth
    this.container.zIndex = Math.floor(pos.row * 100 + pos.col);

    // Update status dot color
    this.drawStatusDot();

    // Update task label
    if (this.charState.currentTask && this.charState.apiStatus === 'working') {
      const truncated = this.charState.currentTask.length > 20
        ? this.charState.currentTask.slice(0, 20) + '…'
        : this.charState.currentTask;
      this.taskLabel.text = truncated;
    } else {
      this.taskLabel.text = '';
    }

    // Walking animation — lean in direction of movement
    if (this.charState.animation === 'walking') {
      this.body.rotation = Math.sin(this.charState.animTimer / 150) * 0.1;
    } else {
      this.body.rotation = 0;
    }

    // Update chat bubble
    this.updateBubble();
  }

  showChatBubble(message: string): void {
    // Remove existing bubble
    if (this.activeBubble) {
      this.activeBubble.destroy();
      this.activeBubble = null;
    }
    this.activeBubble = new ChatBubble(message);
    this.activeBubble.container.zIndex = 100;
    this.container.addChild(this.activeBubble.container);
  }

  updateBubble(): void {
    if (!this.activeBubble) return;
    this.activeBubble.update();
    if (this.activeBubble.expired) {
      this.activeBubble.destroy();
      this.activeBubble = null;
    }
  }

  destroy(): void {
    if (this.activeBubble) this.activeBubble.destroy();
    this.container.destroy({ children: true });
  }
}
