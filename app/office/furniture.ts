import * as PIXI from 'pixi.js';
import { TILE_PX } from './tileRenderer';

/**
 * Furniture overlay elements — positioned on top of tiles.
 * Uses top-down coordinates (col * TILE_PX, row * TILE_PX).
 */

export class DeskScreen {
  container: PIXI.Container;
  private screenBg: PIXI.Graphics;
  private screenText: PIXI.Text;
  private glowTimer = 0;

  constructor(
    public agentId: string,
    col: number,
    row: number,
  ) {
    this.container = new PIXI.Container();
    this.container.x = col * TILE_PX + TILE_PX / 2;
    this.container.y = row * TILE_PX + TILE_PX / 2;

    // Mini monitor overlay
    this.screenBg = new PIXI.Graphics();
    this.screenBg.roundRect(-10, -8, 20, 12, 2);
    this.screenBg.fill({ color: 0x0a0a1a, alpha: 0.9 });
    this.screenBg.stroke({ color: 0x3a3a5a, width: 1 });
    this.container.addChild(this.screenBg);

    this.screenText = new PIXI.Text({
      text: '💤',
      style: { fontSize: 6, fill: 0x4a90d9, fontFamily: 'monospace' },
    });
    this.screenText.anchor.set(0.5);
    this.screenText.y = -2;
    this.container.addChild(this.screenText);
  }

  update(status: 'working' | 'idle' | 'offline', task: string | null, deltaMs: number): void {
    this.glowTimer += deltaMs;
    if (status === 'working') {
      const glow = Math.sin(this.glowTimer / 500) * 0.15 + 0.85;
      this.screenBg.alpha = glow;
      this.screenText.text = task ? task.slice(0, 6) : '> _';
      this.screenText.style.fill = 0x4aff4a;
    } else if (status === 'idle') {
      this.screenBg.alpha = 0.5;
      this.screenText.text = '💤';
      this.screenText.style.fill = 0xeab308;
    } else {
      this.screenBg.alpha = 0.3;
      this.screenText.text = '⏻';
      this.screenText.style.fill = 0x4a4a4a;
    }
  }
}

export class MeetingTable {
  container: PIXI.Container;
  private tableGlow: PIXI.Graphics;
  private label: PIXI.Text;
  private active = false;
  private glowTimer = 0;

  constructor(col: number, row: number) {
    this.container = new PIXI.Container();
    this.container.x = col * TILE_PX + TILE_PX / 2;
    this.container.y = row * TILE_PX + TILE_PX / 2;

    this.tableGlow = new PIXI.Graphics();
    this.container.addChild(this.tableGlow);

    this.label = new PIXI.Text({
      text: '',
      style: { fontSize: 7, fill: 0x8888aa, fontFamily: 'monospace' },
    });
    this.label.anchor.set(0.5);
    this.label.y = -12;
    this.container.addChild(this.label);
  }

  setActive(active: boolean, reason?: string): void {
    this.active = active;
    this.label.text = active ? (reason ?? '📋 Standup') : '';
  }

  update(deltaMs: number): void {
    if (this.active) {
      this.glowTimer += deltaMs;
      const alpha = Math.sin(this.glowTimer / 800) * 0.12 + 0.15;
      this.tableGlow.clear();
      this.tableGlow.ellipse(0, 0, 50, 25);
      this.tableGlow.fill({ color: 0x3a6aaa, alpha });
    } else {
      this.tableGlow.clear();
    }
  }
}

export class Whiteboard {
  container: PIXI.Container;
  private items: PIXI.Text[] = [];

  constructor(col: number, row: number) {
    this.container = new PIXI.Container();
    this.container.x = col * TILE_PX + TILE_PX / 2;
    this.container.y = row * TILE_PX - 10;
  }

  setPipeline(products: Array<{ name: string; status: string }>): void {
    for (const item of this.items) item.destroy();
    this.items = [];

    products.slice(0, 4).forEach((product, i) => {
      const icon = product.status === 'active' ? '🟢' : '🟡';
      const text = new PIXI.Text({
        text: `${icon} ${product.name}`,
        style: { fontSize: 6, fill: 0x444444, fontFamily: 'monospace' },
      });
      text.anchor.set(0.5, 0);
      text.y = i * 8;
      this.container.addChild(text);
      this.items.push(text);
    });
  }
}
