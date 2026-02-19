import * as PIXI from 'pixi.js';
import { CharacterState, getInterpolatedPos } from './characterState';
import { TILE_PX } from './tileRenderer';
import { ChatBubble } from './ChatBubble';
import { drawPixelCharacter, CHARACTER_STYLES, AnimFrame } from './PixelCharacter';

export class CharacterSpriteRenderer {
  container: PIXI.Container;
  private pixelBody: PIXI.Graphics | null = null;
  private statusDot: PIXI.Graphics;
  private nameLabel: PIXI.Text;
  private taskLabel: PIXI.Text;
  private activeBubble: ChatBubble | null = null;
  private lastFrame: string = '';

  constructor(private charState: CharacterState) {
    this.container = new PIXI.Container();
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';
    this.container.sortableChildren = true;

    // Draw initial character
    this.drawCharacter('idle');

    // Status dot
    this.statusDot = new PIXI.Graphics();
    this.drawStatusDot();
    this.statusDot.zIndex = 3;
    this.container.addChild(this.statusDot);

    // Name label
    this.nameLabel = new PIXI.Text({
      text: charState.name,
      style: { fontSize: 9, fill: 0xcccccc, fontFamily: 'monospace', fontWeight: 'bold' },
    });
    this.nameLabel.anchor.set(0.5, 0);
    this.nameLabel.y = 6;
    this.nameLabel.zIndex = 4;
    this.container.addChild(this.nameLabel);

    // Task label (below name)
    this.taskLabel = new PIXI.Text({
      text: '',
      style: { fontSize: 7, fill: 0x888888, fontFamily: 'monospace' },
    });
    this.taskLabel.anchor.set(0.5, 0);
    this.taskLabel.y = 16;
    this.taskLabel.zIndex = 4;
    this.container.addChild(this.taskLabel);
  }

  private drawCharacter(frame: AnimFrame): void {
    const frameKey = `${this.charState.id}-${frame}`;
    if (frameKey === this.lastFrame) return;
    this.lastFrame = frameKey;

    if (this.pixelBody) {
      this.container.removeChild(this.pixelBody);
      this.pixelBody.destroy();
    }

    const style = CHARACTER_STYLES[this.charState.id] ?? CHARACTER_STYLES.ruud;
    this.pixelBody = drawPixelCharacter(style, frame);
    this.pixelBody.zIndex = 1;
    this.container.addChild(this.pixelBody);
  }

  private drawStatusDot(): void {
    this.statusDot.clear();
    let color = 0x6b7280;
    if (this.charState.apiStatus === 'working') color = 0x22c55e;
    else if (this.charState.apiStatus === 'idle') color = 0xeab308;

    // Small dot above the character
    this.statusDot.circle(0, -TILE_PX + 2, 3);
    this.statusDot.fill({ color });
    this.statusDot.stroke({ color: 0x0a0a14, width: 1 });
  }

  update(): void {
    if (!this.charState.visible) {
      this.container.visible = false;
      return;
    }
    this.container.visible = true;

    // Top-down position: grid → screen
    const pos = getInterpolatedPos(this.charState);
    this.container.x = pos.col * TILE_PX + TILE_PX / 2;
    this.container.y = pos.row * TILE_PX + TILE_PX / 2 + this.charState.bounceOffset;
    this.container.zIndex = Math.floor(pos.row * 100 + pos.col);

    // Choose animation frame
    if (this.charState.animation === 'walking') {
      const walkFrame: AnimFrame = Math.floor(this.charState.animTimer / 200) % 2 === 0 ? 'walk1' : 'walk2';
      this.drawCharacter(walkFrame);
    } else if (this.charState.animation === 'working') {
      this.drawCharacter('work');
    } else {
      this.drawCharacter('idle');
    }

    // Update status
    this.drawStatusDot();

    // Task label
    if (this.charState.currentTask && this.charState.apiStatus === 'working') {
      const t = this.charState.currentTask;
      this.taskLabel.text = t.length > 20 ? t.slice(0, 20) + '…' : t;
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
