import * as PIXI from 'pixi.js';
import { TILE_PX } from './tileRenderer';

interface Particle {
  sprite: PIXI.Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export class AmbientEffects {
  private container: PIXI.Container;
  private particles: Particle[] = [];
  private steamTimer = 0;
  private coffeeX: number;
  private coffeeY: number;

  constructor(parentContainer: PIXI.Container) {
    this.container = new PIXI.Container();
    this.container.zIndex = 50;
    parentContainer.addChild(this.container);

    // Coffee machine at grid (16, 12)
    this.coffeeX = 16 * TILE_PX + TILE_PX / 2;
    this.coffeeY = 12 * TILE_PX + TILE_PX * 0.2;
  }

  update(deltaMs: number): void {
    this.steamTimer += deltaMs;
    if (this.steamTimer > 900) {
      this.steamTimer = 0;
      this.emitSteam();
    }

    const dt = deltaMs / 1000;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      p.life -= deltaMs;
      p.sprite.alpha = Math.max(0, p.life / p.maxLife) * 0.4;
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
      g.fill({ color: 0xcccccc, alpha: 0.3 });
      g.x = this.coffeeX + (Math.random() - 0.5) * 8;
      g.y = this.coffeeY;
      this.container.addChild(g);
      this.particles.push({
        sprite: g,
        vx: (Math.random() - 0.5) * 4,
        vy: -12 - Math.random() * 8,
        life: 1500 + Math.random() * 1000,
        maxLife: 2500,
      });
    }
  }

  emitTypingSpark(x: number, y: number): void {
    const g = new PIXI.Graphics();
    g.rect(0, 0, 2, 2);
    g.fill({ color: 0x4a90d9, alpha: 0.6 });
    g.x = x + (Math.random() - 0.5) * 16;
    g.y = y - 12;
    this.container.addChild(g);
    this.particles.push({
      sprite: g,
      vx: (Math.random() - 0.5) * 15,
      vy: -12 - Math.random() * 10,
      life: 300 + Math.random() * 200,
      maxLife: 500,
    });
  }

  destroy(): void {
    for (const p of this.particles) p.sprite.destroy();
    this.particles = [];
    this.container.destroy({ children: true });
  }
}
