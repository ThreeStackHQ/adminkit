import * as PIXI from 'pixi.js';
import { TileType, GRID_COLS, GRID_ROWS } from './tilemap';
import { DISPLAY_SCALE, TILE_PX, SINGLES } from './tileAtlas';

export { TILE_PX } from './tileAtlas';

/*
 * LimeZu Room Builder Wall System
 * ================================
 * The room builder sheet is an autotile system. Rows 0-3 are wall outlines
 * (transparent tiles with edge details). Rows 5-12 are colored wall fills.
 *
 * For simplicity we use a 2-layer approach:
 * 1. Colored wall fill tile (from rows 5-12)
 * 2. Wall outline overlay (from rows 0-3) — adds edge detail
 *
 * Wall anatomy in top-down ¾ view:
 * - Wall TOP: the surface seen from above (1 tile)
 * - Wall FRONT: the vertical face seen from below (1-2 tiles tall)
 *
 * We render south-facing walls with a 2-tile visual: top + front face.
 */

const T = 32; // native tile size

// ─── Wall fill tiles (rows 5-12, fully opaque) ───
// Gray set: rows 7-8
const GRAY_WALL = {
  // Row 7, cols 0-2: wall top variants
  top: [
    { x: 0 * T, y: 7 * T },
    { x: 1 * T, y: 7 * T },
    { x: 2 * T, y: 7 * T },
  ],
  // Row 8, cols 0-2: wall front face variants
  front: [
    { x: 0 * T, y: 8 * T },
    { x: 1 * T, y: 8 * T },
    { x: 2 * T, y: 8 * T },
  ],
};

// Lavender set: rows 5-6
const LAV_WALL = {
  top: [
    { x: 0 * T, y: 5 * T },
    { x: 1 * T, y: 5 * T },
    { x: 2 * T, y: 5 * T },
  ],
  front: [
    { x: 0 * T, y: 6 * T },
    { x: 1 * T, y: 6 * T },
    { x: 2 * T, y: 6 * T },
  ],
};

// Light/white set: rows 11-12 (for glass wall tinting)
const LIGHT_WALL = {
  top: [
    { x: 4 * T, y: 11 * T },
    { x: 5 * T, y: 11 * T },
  ],
};

// Wall outline / structure overlay (rows 0-3, partially transparent)
// These are placed ON TOP of the fill tiles to add edge detail
const WALL_OUTLINE = {
  topLeft:     { x: 1 * T, y: 0 * T },  // corner TL
  topEdge:     { x: 2 * T, y: 0 * T },  // horizontal top edge
  topRight:    { x: 3 * T, y: 0 * T },  // corner TR

  leftEdge:    { x: 1 * T, y: 1 * T },  // vertical left edge
  center:      { x: 2 * T, y: 1 * T },  // center fill (mostly transparent)
  rightEdge:   { x: 3 * T, y: 1 * T },  // vertical right edge

  bottomLeft:  { x: 1 * T, y: 2 * T },  // bottom-left
  bottomEdge:  { x: 2 * T, y: 2 * T },  // horizontal bottom
  bottomRight: { x: 3 * T, y: 2 * T },  // bottom-right

  frontLeft:   { x: 1 * T, y: 3 * T },  // front face left
  frontCenter: { x: 2 * T, y: 3 * T },  // front face center
  frontRight:  { x: 3 * T, y: 3 * T },  // front face right
};

// Floor colors
const FLOOR_HQ = { a: 0x3a3a4e, b: 0x363648 };
const FLOOR_LABS = { a: 0x3e3a4e, b: 0x3a3648 };

let roomTexture: PIXI.Texture | null = null;

export async function loadTileAssets(): Promise<void> {
  roomTexture = await PIXI.Assets.load('/office/room-builder.png');
  roomTexture.source.scaleMode = 'nearest';

  // Pre-load all singles
  const paths = Object.values(SINGLES);
  await Promise.all(paths.map(p => PIXI.Assets.load(p)));
}

function makeSprite(uv: { x: number; y: number }, w = T, h = T): PIXI.Sprite {
  if (!roomTexture) throw new Error('Assets not loaded');
  const frame = new PIXI.Rectangle(uv.x, uv.y, w, h);
  const tex = new PIXI.Texture({ source: roomTexture.source, frame });
  const s = new PIXI.Sprite(tex);
  s.scale.set(DISPLAY_SCALE);
  return s;
}

function placeTile(
  container: PIXI.Container,
  uv: { x: number; y: number },
  col: number,
  row: number,
  opts?: { alpha?: number; tint?: number },
): PIXI.Sprite {
  const s = makeSprite(uv);
  s.x = col * TILE_PX;
  s.y = row * TILE_PX;
  if (opts?.alpha !== undefined) s.alpha = opts.alpha;
  if (opts?.tint !== undefined) s.tint = opts.tint;
  container.addChild(s);
  return s;
}

function placeSingle(
  container: PIXI.Container,
  path: string,
  gridCol: number,
  gridRow: number,
): void {
  const tex = PIXI.Assets.get(path) as PIXI.Texture;
  if (!tex) return;
  tex.source.scaleMode = 'nearest';
  const sprite = new PIXI.Sprite(tex);
  sprite.scale.set(DISPLAY_SCALE);
  sprite.x = gridCol * TILE_PX;
  // Singles are 64×96 (2×3 tiles). Offset up by 1 row so bottom aligns with gridRow.
  sprite.y = (gridRow - 1) * TILE_PX;
  sprite.zIndex = gridRow * 10;
  container.addChild(sprite);
}

export function renderRichTilemap(grid: TileType[][]): PIXI.Container {
  const container = new PIXI.Container();
  container.sortableChildren = true;

  // ─── Layer 0: Floor ───
  const floorLayer = new PIXI.Container();
  floorLayer.zIndex = 0;

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile === TileType.EMPTY || tile === TileType.WALL) continue;

      const inLabs = row >= 16 && col >= 11;
      const colors = inLabs ? FLOOR_LABS : FLOOR_HQ;
      const color = (row + col) % 2 === 0 ? colors.a : colors.b;

      const g = new PIXI.Graphics();
      g.rect(col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX);
      g.fill({ color });
      floorLayer.addChild(g);
    }
  }
  container.addChild(floorLayer);

  // ─── Layer 1: Walls ───
  const wallLayer = new PIXI.Container();
  wallLayer.zIndex = 1;

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];

      if (tile === TileType.WALL) {
        const inLabs = row >= 16 && col >= 11;
        const wallSet = inLabs ? LAV_WALL : GRAY_WALL;

        // Check neighbor below — if it's walkable floor, this wall faces the player
        const below = row + 1 < GRID_ROWS ? grid[row + 1][col] : TileType.EMPTY;
        const isFrontFacing = below !== TileType.WALL && below !== TileType.EMPTY && below !== TileType.GLASS_WALL;

        // Pick variant based on position
        const variant = (col + row) % 3;

        if (isFrontFacing) {
          // Front-facing wall: show the wall face (the darker texture)
          placeTile(wallLayer, wallSet.front[variant % wallSet.front.length], col, row);
        } else {
          // Top of wall or interior wall: show the wall top texture
          placeTile(wallLayer, wallSet.top[variant % wallSet.top.length], col, row);
        }

        // Also add outline overlay for edge definition
        const above = row > 0 ? grid[row - 1][col] : TileType.EMPTY;
        const left = col > 0 ? grid[row][col - 1] : TileType.EMPTY;
        const right = col + 1 < GRID_COLS ? grid[row][col + 1] : TileType.EMPTY;

        let outline = WALL_OUTLINE.center;
        const aboveIsWall = above === TileType.WALL || above === TileType.GLASS_WALL;
        const belowIsWall = below === TileType.WALL || below === TileType.GLASS_WALL;
        const leftIsWall = left === TileType.WALL || left === TileType.GLASS_WALL;
        const rightIsWall = right === TileType.WALL || right === TileType.GLASS_WALL;

        // Determine outline type based on neighbors
        if (!aboveIsWall && !leftIsWall) outline = WALL_OUTLINE.topLeft;
        else if (!aboveIsWall && !rightIsWall) outline = WALL_OUTLINE.topRight;
        else if (!belowIsWall && !leftIsWall) outline = WALL_OUTLINE.bottomLeft;
        else if (!belowIsWall && !rightIsWall) outline = WALL_OUTLINE.bottomRight;
        else if (!aboveIsWall) outline = WALL_OUTLINE.topEdge;
        else if (!belowIsWall) outline = WALL_OUTLINE.bottomEdge;
        else if (!leftIsWall) outline = WALL_OUTLINE.leftEdge;
        else if (!rightIsWall) outline = WALL_OUTLINE.rightEdge;

        placeTile(wallLayer, outline, col, row, { alpha: 0.6 });
      }

      if (tile === TileType.GLASS_WALL) {
        // Translucent glass wall
        const g = new PIXI.Graphics();
        g.rect(col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX);
        g.fill({ color: 0x4466aa, alpha: 0.25 });
        g.stroke({ color: 0x6688cc, width: 1, alpha: 0.5 });
        wallLayer.addChild(g);
      }
    }
  }
  container.addChild(wallLayer);

  // ─── Layer 2: Furniture (singles) ───
  const furnitureLayer = new PIXI.Container();
  furnitureLayer.sortableChildren = true;
  furnitureLayer.zIndex = 2;

  // === CodeVier HQ ===
  // Desks with PCs
  placeSingle(furnitureLayer, SINGLES.deskPC_1, 4, 3);   // Quint desk
  placeSingle(furnitureLayer, SINGLES.deskPC_2, 8, 3);   // Corey desk
  placeSingle(furnitureLayer, SINGLES.deskPC_3, 12, 3);  // Pixie desk
  placeSingle(furnitureLayer, SINGLES.deskPC_4, 4, 10);  // Wally desk

  // Meeting table
  placeSingle(furnitureLayer, SINGLES.meetingTable1, 9, 8);

  // Coffee area
  placeSingle(furnitureLayer, SINGLES.coffeeMachine, 16, 12);
  placeSingle(furnitureLayer, SINGLES.waterCooler, 17, 13);

  // Sofa
  placeSingle(furnitureLayer, SINGLES.sofa_front, 14, 13);

  // Printer
  placeSingle(furnitureLayer, SINGLES.printer, 7, 12);

  // Plants
  placeSingle(furnitureLayer, SINGLES.plant1, 1, 2);
  placeSingle(furnitureLayer, SINGLES.plant2, 18, 2);

  // Bookshelf / cabinet
  placeSingle(furnitureLayer, SINGLES.bookshelf, 14, 2);

  // === ThreeStack Labs ===
  // Agent desks
  placeSingle(furnitureLayer, SINGLES.deskPC_1, 14, 19); // Sage
  placeSingle(furnitureLayer, SINGLES.deskPC_2, 19, 19); // Bolt
  placeSingle(furnitureLayer, SINGLES.deskPC_3, 24, 19); // Wren

  // Lab furniture
  placeSingle(furnitureLayer, SINGLES.whiteboard1, 27, 21);
  placeSingle(furnitureLayer, SINGLES.serverRack1, 12, 20);
  placeSingle(furnitureLayer, SINGLES.plant3, 30, 18);
  placeSingle(furnitureLayer, SINGLES.plant1, 12, 17);

  container.addChild(furnitureLayer);

  // ─── Zone labels ───
  const labelStyle = {
    fontSize: 14,
    fill: 0xaaaacc,
    fontFamily: 'monospace',
    fontWeight: 'bold' as const,
    dropShadow: { color: 0x000000, distance: 2, alpha: 0.7 },
  };

  const hqLabel = new PIXI.Text({ text: '🏢 CodeVier HQ', style: labelStyle });
  hqLabel.x = 3 * TILE_PX;
  hqLabel.y = 0.3 * TILE_PX;
  hqLabel.zIndex = 1000;
  container.addChild(hqLabel);

  const tsLabel = new PIXI.Text({
    text: '🧪 ThreeStack Labs',
    style: { ...labelStyle, fill: 0xbbaacc },
  });
  tsLabel.x = 14 * TILE_PX;
  tsLabel.y = 16.3 * TILE_PX;
  tsLabel.zIndex = 1000;
  container.addChild(tsLabel);

  return container;
}
