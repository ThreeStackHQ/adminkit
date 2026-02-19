import * as PIXI from 'pixi.js';

const BUBBLE_PADDING = 8;
const BUBBLE_MAX_WIDTH = 160;
const BUBBLE_FONT_SIZE = 10;
const BUBBLE_LIFETIME_MS = 5000;
const FADE_DURATION_MS = 500;

export class ChatBubble {
  container: PIXI.Container;
  private background: PIXI.Graphics;
  private textObj: PIXI.Text;
  private createdAt: number;
  private lifetime: number;
  public expired = false;

  constructor(message: string, lifetime = BUBBLE_LIFETIME_MS) {
    this.container = new PIXI.Container();
    this.createdAt = performance.now();
    this.lifetime = lifetime;

    // Text
    this.textObj = new PIXI.Text({
      text: this.truncate(message, 60),
      style: {
        fontSize: BUBBLE_FONT_SIZE,
        fill: 0xffffff,
        fontFamily: 'monospace',
        wordWrap: true,
        wordWrapWidth: BUBBLE_MAX_WIDTH - BUBBLE_PADDING * 2,
      },
    });
    this.textObj.x = BUBBLE_PADDING;
    this.textObj.y = BUBBLE_PADDING;

    // Background bubble
    const width = Math.min(this.textObj.width + BUBBLE_PADDING * 2, BUBBLE_MAX_WIDTH);
    const height = this.textObj.height + BUBBLE_PADDING * 2;

    this.background = new PIXI.Graphics();
    // Rounded rect
    this.background.roundRect(0, 0, width, height, 6);
    this.background.fill({ color: 0x2a2a4a, alpha: 0.9 });
    this.background.stroke({ color: 0x4a4a6a, width: 1 });

    // Speech triangle
    this.background.poly([
      width / 2 - 5, height,
      width / 2, height + 6,
      width / 2 + 5, height,
    ]);
    this.background.fill({ color: 0x2a2a4a, alpha: 0.9 });

    this.container.addChild(this.background);
    this.container.addChild(this.textObj);

    // Position above character (centered)
    this.container.pivot.set(width / 2, height + 10);
  }

  private truncate(text: string, maxLen: number): string {
    return text.length > maxLen ? text.slice(0, maxLen - 1) + '…' : text;
  }

  update(): void {
    const age = performance.now() - this.createdAt;

    if (age > this.lifetime) {
      this.expired = true;
      this.container.alpha = 0;
      return;
    }

    // Fade in
    if (age < FADE_DURATION_MS) {
      this.container.alpha = age / FADE_DURATION_MS;
    }
    // Fade out
    else if (age > this.lifetime - FADE_DURATION_MS) {
      this.container.alpha = (this.lifetime - age) / FADE_DURATION_MS;
    }
    // Float up slightly
    this.container.y = -50 - (age / this.lifetime) * 10;
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
