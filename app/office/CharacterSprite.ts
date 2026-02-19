import * as PIXI from 'pixi.js';
import { CharacterState, getInterpolatedPos } from './characterState';
import { gridToIso, TILE_WIDTH, TILE_HEIGHT, GRID_ROWS } from './tilemap';
import { ChatBubble } from './ChatBubble';
import { drawPixelCharacter, CHARACTER_STYLES } from './PixelCharacter';

const ISO_OFFSET_X = GRID_ROWS * (TILE_WIDTH / 2);
const ISO_OFFSET_Y = 40;

export class CharacterSpriteRenderer {
  container: PIXI.Container;
  private pixelBody: PIXI.Graphics | null = null;
  private statusDot: PIXI.Graphics;
  private nameLabel: PIXI.Text;
  private taskLabel: PIXI.Text;
  private shadowGraphics: PIXI.Graphics;
  private activeBubble: ChatBubble | null = null;
  private lastFrame: string = '';

  constructor(private charState: CharacterState) {
    this.container = new PIXI.Container();
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';
    this.container.sortableChildren = true;

    // Shadow
    this.shadowGraphics = new PIXI.Graphics();
    this.shadowGraphics.ellipse(0, 0, 10, 4);
    this.shadowGraphics.fill({ color: 0x000000, alpha: 0.3 });
    this.shadowGraphics.y = 18;
    this.shadowGraphics.zIndex = 0;
    this.container.addChild(this.shadowGraphics);

    // Pixel art body
    this.drawCharacter('idle');

    // Status dot
    this.statusDot = new PIXI.Graphics();
    this.drawStatusDot();
    this.statusDot.zIndex = 3;
    this.container.addChild(this.statusDot);

    // Name label
    this.nameLabel = new PIXI.Text({
      text: charState.name,
      style: { fontSize: 10, fill: 0xcccccc, fontFamily: 'monospace', fontWeight: 'bold' },
    });
    this.nameLabel.anchor.set(0.5, 0);
    this.nameLabel.y = 22;
    this.nameLabel.zIndex = 4;
    this.container.addChild(this.nameLabel);

    // Task label
    this.taskLabel = new PIXI.Text({
      text: '',
      style: { fontSize: 8, fill: 0x888888, fontFamily: 'monospace' },
    });
    this.taskLabel.anchor.set(0.5, 0);
    this.taskLabel.y = 34;
    this.taskLabel.zIndex = 4;
    this.container.addChild(this.taskLabel);
  }

  private drawCharacter(frame: 'idle' | 'walk1' | 'walk2' | 'work'): void {
    const frameKey = `${this.charState.id}-${frame}`;
    if (frameKey === this.lastFrame) return;
    this.lastFrame = frameKey;

    if (this.pixelBody) {
      this.container.removeChild(this.pixelBody);
      this.pixelBody.destroy();
    }

    const style = CHARACTER_STYLES[this.charState.id] ?? { color: 0x808080 };
    this.pixelBody = drawPixelCharacter(
      style.color,
      style.skinTone,
      style.hairColor,
      frame
    );
    this.pixelBody.zIndex = 1;
    this.container.addChild(this.pixelBody);
  }

  private drawStatusDot(): void {
    this.statusDot.clear();
    let color = 0x6b7280;
    if (this.charState.apiStatus === 'working') color = 0x22c55e;
    else if (this.charState.apiStatus === 'idle') color = 0xeab308;

    this.statusDot.circle(12, -16, 4);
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
    this.container.zIndex = Math.floor(pos.row * 100 + pos.col);

    // Update pixel art frame
    if (this.charState.animation === 'walking') {
      const walkFrame = Math.floor(this.charState.animTimer / 250) % 2 === 0 ? 'walk1' : 'walk2';
      this.drawCharacter(walkFrame);
    } else if (this.charState.animation === 'working') {
      this.drawCharacter('work');
    } else {
      this.drawCharacter('idle');
    }

    // Update status dot
    this.drawStatusDot();

    // Update task label
    if (this.charState.currentTask && this.charState.apiStatus === 'working') {
      const truncated = this.charState.currentTask.length > 25
        ? this.charState.currentTask.slice(0, 25) + '…'
        : this.charState.currentTask;
      this.taskLabel.text = truncated;
    } else {
      this.taskLabel.text = '';
    }

    // Chat bubble
    this.updateBubble();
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

  private updateBubble(): void {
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
