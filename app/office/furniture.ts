import * as PIXI from 'pixi.js';
import { gridToIso, GRID_ROWS, TILE_WIDTH, TILE_HEIGHT } from './tilemap';

const ISO_OFFSET_X = GRID_ROWS * (TILE_WIDTH / 2);
const ISO_OFFSET_Y = 40;

function isoPos(col: number, row: number) {
  const p = gridToIso(col, row);
  return { x: p.x + ISO_OFFSET_X, y: p.y + ISO_OFFSET_Y };
}

/**
 * Mini screen on a desk — shows what the agent is doing.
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
    const pos = isoPos(col, row);
    this.container.x = pos.x;
    this.container.y = pos.y - 18; // Float above desk

    // Monitor body
    this.screenBg = new PIXI.Graphics();
    this.screenBg.roundRect(-14, -10, 28, 18, 2);
    this.screenBg.fill({ color: 0x0a0a1a });
    this.screenBg.stroke({ color: 0x3a3a5a, width: 1 });
    // Stand
    this.screenBg.rect(-2, 8, 4, 4);
    this.screenBg.fill({ color: 0x3a3a4a });
    this.screenBg.rect(-6, 12, 12, 2);
    this.screenBg.fill({ color: 0x3a3a4a });
    this.container.addChild(this.screenBg);

    // Screen content text
    this.screenText = new PIXI.Text({
      text: '💤',
      style: { fontSize: 7, fill: 0x4a90d9, fontFamily: 'monospace' },
    });
    this.screenText.anchor.set(0.5);
    this.screenText.y = -2;
    this.container.addChild(this.screenText);
  }

  update(status: 'working' | 'idle' | 'offline', task: string | null, deltaMs: number): void {
    this.glowTimer += deltaMs;

    if (status === 'working') {
      // Glow effect
      const glow = Math.sin(this.glowTimer / 500) * 0.15 + 0.85;
      this.screenBg.alpha = glow;
      // Show abbreviated task
      this.screenText.text = task ? this.abbreviate(task) : '> _';
      this.screenText.style.fill = 0x4aff4a; // green terminal
    } else if (status === 'idle') {
      this.screenBg.alpha = 0.6;
      this.screenText.text = '💤';
      this.screenText.style.fill = 0xeab308;
    } else {
      this.screenBg.alpha = 0.3;
      this.screenText.text = '⏻';
      this.screenText.style.fill = 0x4a4a4a;
    }
  }

  private abbreviate(text: string): string {
    // Show just a few chars that fit on the tiny screen
    if (text.startsWith('Running:')) return '$ ' + text.slice(9, 16);
    if (text.length > 8) return text.slice(0, 8);
    return text;
  }
}

/**
 * Meeting table — lights up when agents are in a standup/meeting.
 */
export class MeetingTable {
  container: PIXI.Container;
  private tableGlow: PIXI.Graphics;
  private label: PIXI.Text;
  private active = false;
  private glowTimer = 0;

  constructor(col: number, row: number) {
    this.container = new PIXI.Container();
    const pos = isoPos(col, row);
    this.container.x = pos.x;
    this.container.y = pos.y - 5;

    // Glow ring around table
    this.tableGlow = new PIXI.Graphics();
    this.tableGlow.ellipse(0, 0, 40, 20);
    this.tableGlow.fill({ color: 0x3a6aaa, alpha: 0 });
    this.container.addChild(this.tableGlow);

    // Label
    this.label = new PIXI.Text({
      text: '',
      style: { fontSize: 8, fill: 0x8888aa, fontFamily: 'monospace' },
    });
    this.label.anchor.set(0.5);
    this.label.y = -15;
    this.container.addChild(this.label);
  }

  setActive(active: boolean, reason?: string): void {
    this.active = active;
    this.label.text = active ? (reason ?? '📋 Standup') : '';
  }

  update(deltaMs: number): void {
    if (this.active) {
      this.glowTimer += deltaMs;
      const alpha = Math.sin(this.glowTimer / 800) * 0.15 + 0.2;
      this.tableGlow.clear();
      this.tableGlow.ellipse(0, 0, 40, 20);
      this.tableGlow.fill({ color: 0x3a6aaa, alpha });
    } else {
      this.tableGlow.clear();
    }
  }
}

/**
 * Whiteboard in ThreeStack Labs — shows product pipeline.
 */
export class Whiteboard {
  container: PIXI.Container;
  private board: PIXI.Graphics;
  private titleText: PIXI.Text;
  private items: PIXI.Text[] = [];

  constructor(col: number, row: number) {
    this.container = new PIXI.Container();
    const pos = isoPos(col, row);
    this.container.x = pos.x;
    this.container.y = pos.y - 30;

    // Board background
    this.board = new PIXI.Graphics();
    this.board.roundRect(-40, -25, 80, 50, 3);
    this.board.fill({ color: 0xf0f0f0, alpha: 0.95 });
    this.board.stroke({ color: 0x8a8a8a, width: 1 });
    // Frame
    this.board.roundRect(-42, -27, 84, 54, 4);
    this.board.stroke({ color: 0x5a4a3a, width: 2 });
    this.container.addChild(this.board);

    // Title
    this.titleText = new PIXI.Text({
      text: '📋 Pipeline',
      style: { fontSize: 8, fill: 0x333333, fontFamily: 'monospace', fontWeight: 'bold' },
    });
    this.titleText.anchor.set(0.5, 0);
    this.titleText.y = -20;
    this.container.addChild(this.titleText);
  }

  setPipeline(products: Array<{ name: string; status: string }>): void {
    // Clear old items
    for (const item of this.items) {
      item.destroy();
    }
    this.items = [];

    // Draw up to 4 items
    const display = products.slice(0, 4);
    display.forEach((product, i) => {
      const statusIcon = product.status === 'active' ? '🟢' : product.status === 'planning' ? '🟡' : '⚪';
      const text = new PIXI.Text({
        text: `${statusIcon} ${product.name}`,
        style: { fontSize: 7, fill: 0x444444, fontFamily: 'monospace' },
      });
      text.anchor.set(0.5, 0);
      text.y = -10 + i * 10;
      this.container.addChild(text);
      this.items.push(text);
    });
  }
}
