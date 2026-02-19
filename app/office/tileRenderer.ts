import * as PIXI from 'pixi.js';
import { TileType, GRID_COLS, GRID_ROWS } from './tilemap';
import {
  NATIVE_TILE,
  DISPLAY_SCALE,
  TILE_PX,
  WALL_TILES,
  SINGLES,
  TileUV,
} from './tileAtlas';

export { TILE_PX } from './tileAtlas';

// ─── Floor colors (drawn as Graphics, not from tileset) ───
const FLOOR_COLORS = {
  hq: { a: 0x2a2a3e, b: 0x262638 },       // dark blue-gray
  labs: { a: 0x2e2a3e, b: 0x2a2638 },      // dark purple-gray
};

let roomBaseTexture: PIXI.Texture | null = null;

export async function loadTileAssets(): Promise<void> {
  // Load room builder spritesheet
  roomBaseTexture = await PIXI.Assets.load('/office/room-builder.png');
  roomBaseTexture.source.scaleMode = 'nearest';

  // Pre-load all singles
  const singlePaths = Object.values(SINGLES);
  await Promise.all(singlePaths.map(p => PIXI.Assets.load(p)));
}

function wallSprite(uv: TileUV): PIXI.Sprite {
  if (!roomBaseTexture) throw new Error('Assets not loaded');
  const frame = new PIXI.Rectangle(uv.x, uv.y, NATIVE_TILE, NATIVE_TILE);
  const tex = new PIXI.Texture({ source: roomBaseTexture.source, frame });
  const s = new PIXI.Sprite(tex);
  s.scale.set(DISPLAY_SCALE);
  return s;
}

function placeSingle(
  container: PIXI.Container,
  path: string,
  gridCol: number,
  gridRow: number,
  zIndex = 0,
): void {
  const tex = PIXI.Assets.get(path) as PIXI.Texture;
  if (!tex) return;
  tex.source.scaleMode = 'nearest';
  const sprite = new PIXI.Sprite(tex);
  sprite.scale.set(DISPLAY_SCALE);
  sprite.x = gridCol * TILE_PX;
  // Singles are 64×96 (2×3 tiles). Anchor so bottom-center aligns with grid.
  // The sprite occupies 2 cols × 3 rows. Place so the bottom 2 tiles sit at gridRow.
  sprite.y = (gridRow - 1) * TILE_PX; // offset up by 1 tile row (top part overlaps above)
  sprite.zIndex = zIndex || (gridRow * 10);
  container.addChild(sprite);
}

export function renderRichTilemap(grid: TileType[][]): PIXI.Container {
  const container = new PIXI.Container();
  container.sortableChildren = true;

  // ─── Layer 0: Floor (solid colored tiles) ───
  const floorLayer = new PIXI.Container();
  floorLayer.zIndex = 0;
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile === TileType.EMPTY) continue;

      const inLabs = row >= 16 && col >= 11;
      const colors = inLabs ? FLOOR_COLORS.labs : FLOOR_COLORS.hq;
      const color = (row + col) % 2 === 0 ? colors.a : colors.b;

      const g = new PIXI.Graphics();
      g.rect(col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX);
      g.fill({ color });
      // Subtle grid line
      g.rect(col * TILE_PX, row * TILE_PX, TILE_PX, 1);
      g.fill({ color: 0x1a1a2a, alpha: 0.2 });
      g.rect(col * TILE_PX, row * TILE_PX, 1, TILE_PX);
      g.fill({ color: 0x1a1a2a, alpha: 0.2 });
      floorLayer.addChild(g);
    }
  }
  container.addChild(floorLayer);

  // ─── Layer 1: Walls (from room builder spritesheet) ───
  const wallLayer = new PIXI.Container();
  wallLayer.zIndex = 1;
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];

      if (tile === TileType.WALL) {
        const below = row + 1 < GRID_ROWS ? grid[row + 1][col] : TileType.EMPTY;
        const inLabs = row >= 16 && col >= 11;

        let uv: TileUV;
        if (below !== TileType.WALL && below !== TileType.EMPTY) {
          // Front face of wall
          uv = inLabs ? WALL_TILES.lavFront1 : WALL_TILES.grayFront1;
        } else {
          // Top of wall
          uv = inLabs ? WALL_TILES.lavTop1 : WALL_TILES.grayTop1;
        }

        const s = wallSprite(uv);
        s.x = col * TILE_PX;
        s.y = row * TILE_PX;
        wallLayer.addChild(s);
      }

      if (tile === TileType.GLASS_WALL) {
        const uv = WALL_TILES.lightTop1;
        const s = wallSprite(uv);
        s.x = col * TILE_PX;
        s.y = row * TILE_PX;
        s.alpha = 0.4;
        s.tint = 0x8899bb;
        wallLayer.addChild(s);
      }
    }
  }
  container.addChild(wallLayer);

  // ─── Layer 2: Furniture (singles placed at specific positions) ───
  const furnitureLayer = new PIXI.Container();
  furnitureLayer.sortableChildren = true;
  furnitureLayer.zIndex = 2;

  // Desks for each agent
  // HQ desks (row 3 in grid = desk tiles)
  placeSingle(furnitureLayer, SINGLES.deskPC_1, 4, 3, 30);   // Quint
  placeSingle(furnitureLayer, SINGLES.deskPC_2, 8, 3, 30);   // Corey
  placeSingle(furnitureLayer, SINGLES.deskPC_3, 12, 3, 30);  // Pixie
  placeSingle(furnitureLayer, SINGLES.deskPC_1, 4, 10, 100); // Wally

  // ThreeStack Labs desks
  placeSingle(furnitureLayer, SINGLES.deskPC_4, 14, 19, 190); // Sage
  placeSingle(furnitureLayer, SINGLES.deskPC_2, 19, 19, 190); // Bolt
  placeSingle(furnitureLayer, SINGLES.deskPC_3, 24, 19, 190); // Wren

  // Meeting table in HQ
  placeSingle(furnitureLayer, SINGLES.meetingTable1, 9, 8, 80);

  // Coffee machine
  placeSingle(furnitureLayer, SINGLES.coffeeMachine, 16, 12, 120);

  // Whiteboard in ThreeStack Labs
  placeSingle(furnitureLayer, SINGLES.whiteboard1, 27, 21, 210);

  // Plants
  placeSingle(furnitureLayer, SINGLES.plant1, 1, 1, 10);
  placeSingle(furnitureLayer, SINGLES.plant2, 18, 1, 10);
  placeSingle(furnitureLayer, SINGLES.plant3, 12, 17, 170);
  placeSingle(furnitureLayer, SINGLES.plant1, 30, 17, 170);

  // Sofa in lobby
  placeSingle(furnitureLayer, SINGLES.sofa_front, 14, 13, 130);

  // Server rack
  placeSingle(furnitureLayer, SINGLES.serverRack1, 12, 20, 200);

  // Printer
  placeSingle(furnitureLayer, SINGLES.printer, 7, 12, 120);

  // Water cooler
  placeSingle(furnitureLayer, SINGLES.waterCooler, 17, 13, 130);

  // Vending machine
  placeSingle(furnitureLayer, SINGLES.vendingMachine1, 1, 13, 130);

  container.addChild(furnitureLayer);

  // ─── Zone labels ───
  const labelStyle = {
    fontSize: 14,
    fill: 0xccccdd,
    fontFamily: 'monospace',
    fontWeight: 'bold' as const,
    dropShadow: { color: 0x000000, distance: 2, alpha: 0.7 },
  };

  const hqLabel = new PIXI.Text({ text: '🏢 CodeVier HQ', style: labelStyle });
  hqLabel.x = 3 * TILE_PX;
  hqLabel.y = 0.2 * TILE_PX;
  hqLabel.zIndex = 1000;
  container.addChild(hqLabel);

  const tsLabel = new PIXI.Text({
    text: '🧪 ThreeStack Labs',
    style: { ...labelStyle, fill: 0xccaadd },
  });
  tsLabel.x = 14 * TILE_PX;
  tsLabel.y = 16.2 * TILE_PX;
  tsLabel.zIndex = 1000;
  container.addChild(tsLabel);

  return container;
}
