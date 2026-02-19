import * as PIXI from 'pixi.js';
import { TileType, GRID_COLS, GRID_ROWS } from './tilemap';
import { generateTileAtlas, TileAtlas } from './assetGenerator';

/**
 * Sprite-based tile renderer using pre-generated atlas textures.
 * Each tile is rendered as a Sprite (GPU-accelerated) instead of Graphics.
 *
 * Display scale: each 16px tile → TILE_PX screen pixels.
 */
export const TILE_PX = 48; // 16px tiles at 3x scale
const TILE_SCALE = TILE_PX / 16;

// Map TileType enum to atlas keys
const TILE_KEY_MAP: Record<TileType, string | null> = {
  [TileType.FLOOR]: 'floor', // will alternate floor0/floor1
  [TileType.WALL]: 'wall',
  [TileType.DESK]: 'desk',
  [TileType.MEETING_TABLE]: 'meetingTable',
  [TileType.COFFEE_MACHINE]: 'coffeeMachine',
  [TileType.WHITEBOARD]: 'whiteboard',
  [TileType.GLASS_WALL]: 'glassWall',
  [TileType.EMPTY]: null,
};

let cachedAtlas: TileAtlas | null = null;
let cachedBaseTexture: PIXI.Texture | null = null;

function getAtlas(): { atlas: TileAtlas; baseTexture: PIXI.Texture } {
  if (!cachedAtlas) {
    cachedAtlas = generateTileAtlas();
    cachedBaseTexture = PIXI.Texture.from(cachedAtlas.canvas);
    // Ensure pixel-perfect rendering
    cachedBaseTexture.source.scaleMode = 'nearest';
  }
  return { atlas: cachedAtlas, baseTexture: cachedBaseTexture! };
}

function getTileTexture(atlas: TileAtlas, baseTexture: PIXI.Texture, key: string): PIXI.Texture {
  const pos = atlas.tiles.get(key);
  if (!pos) return baseTexture;

  const frame = new PIXI.Rectangle(pos.x, pos.y, atlas.tileSize, atlas.tileSize);
  return new PIXI.Texture({ source: baseTexture.source, frame });
}

/**
 * Render the full tilemap as sprites.
 */
export function renderRichTilemap(grid: TileType[][]): PIXI.Container {
  const container = new PIXI.Container();
  const { atlas, baseTexture } = getAtlas();

  // Pre-create textures for each tile type
  const textures: Record<string, PIXI.Texture> = {};
  for (const key of atlas.tiles.keys()) {
    textures[key] = getTileTexture(atlas, baseTexture, key);
  }

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile === TileType.EMPTY) continue;

      let key: string;
      if (tile === TileType.FLOOR) {
        // Checkerboard pattern
        key = (row + col) % 2 === 0 ? 'floor0' : 'floor1';
      } else {
        key = TILE_KEY_MAP[tile] ?? 'floor0';
      }

      const tex = textures[key];
      if (!tex) continue;

      const sprite = new PIXI.Sprite(tex);
      sprite.x = col * TILE_PX;
      sprite.y = row * TILE_PX;
      sprite.scale.set(TILE_SCALE);
      container.addChild(sprite);
    }
  }

  // Zone labels
  const labelStyle = {
    fontSize: 14,
    fill: 0x8888aa,
    fontFamily: 'monospace',
    fontWeight: 'bold' as const,
    dropShadow: { color: 0x000000, distance: 1, alpha: 0.5 },
  };

  const hqLabel = new PIXI.Text({ text: '🏢 CodeVier HQ', style: labelStyle });
  hqLabel.x = 2 * TILE_PX;
  hqLabel.y = 0.15 * TILE_PX;
  container.addChild(hqLabel);

  const tsLabel = new PIXI.Text({
    text: '🧪 ThreeStack Labs',
    style: { ...labelStyle, fill: 0xaa88cc },
  });
  tsLabel.x = 13 * TILE_PX;
  tsLabel.y = 16.15 * TILE_PX;
  container.addChild(tsLabel);

  return container;
}
