import * as PIXI from 'pixi.js';
import { gridToIso, GRID_ROWS, TILE_WIDTH, TILE_HEIGHT } from './tilemap';

const ISO_OFFSET_X = GRID_ROWS * (TILE_WIDTH / 2);
const ISO_OFFSET_Y = 40;

interface Particle {
  sprite: PIXI.Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

/**
 * Ambient effects manager — adds life to the office.
 * - Coffee machine steam
 * - Typing particle effects for working agents
 */
export class AmbientEffects {
  private container: PIXI.Container;
  private particles: Particle[] = [];
  private steamTimer = 0;

  // Coffee machine position
  private coffeePos: { x: number; y: number };

  constructor(parentContainer: PIXI.Container) {
    this.container = new PIXI.Container();
    this.container.zIndex = 50;
    parentContainer.addChild(this.container);

    // Coffee machine at grid (16, 13)
    const iso = gridToIso(16, 13);
    this.coffeePos = {
      x: iso.x + ISO_OFFSET_X,
      y: iso.y + ISO_OFFSET_Y - 20,
    };
  }

  update(deltaMs: number): void {
    this.steamTimer += deltaMs;

    // Emit coffee steam every 800ms
    if (this.steamTimer > 800) {
      this.steamTimer = 0;
      this.emitSteam();
    }

    // Update particles
    const dt = deltaMs / 1000;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      p.life -= deltaMs;
      p.sprite.alpha = Math.max(0, p.life / p.maxLife) * 0.6;

      if (p.life <= 0) {
        p.sprite.destroy();
        this.particles.splice(i, 1);
      }
    }
  }

  private emitSteam(): void {
    for (let i = 0; i < 2; i++) {
      const g = new PIXI.Graphics();
      g.circle(0, 0, 2 + Math.random() * 2);
      g.fill({ color: 0xcccccc, alpha: 0.4 });
      g.x = this.coffeePos.x + (Math.random() - 0.5) * 8;
      g.y = this.coffeePos.y;

      this.container.addChild(g);
      this.particles.push({
        sprite: g,
        vx: (Math.random() - 0.5) * 5,
        vy: -15 - Math.random() * 10,
        life: 1500 + Math.random() * 1000,
        maxLife: 2500,
      });
    }
  }

  /**
   * Emit typing sparkles at a screen position.
   */
  emitTypingSpark(screenX: number, screenY: number): void {
    const g = new PIXI.Graphics();
    g.rect(0, 0, 2, 2);
    g.fill({ color: 0x4a90d9, alpha: 0.8 });
    g.x = screenX + (Math.random() - 0.5) * 20;
    g.y = screenY - 10;

    this.container.addChild(g);
    this.particles.push({
      sprite: g,
      vx: (Math.random() - 0.5) * 20,
      vy: -20 - Math.random() * 15,
      life: 400 + Math.random() * 300,
      maxLife: 700,
    });
  }

  destroy(): void {
    for (const p of this.particles) p.sprite.destroy();
    this.particles = [];
    this.container.destroy({ children: true });
  }
}
