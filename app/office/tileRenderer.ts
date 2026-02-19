import * as PIXI from 'pixi.js';
import { TileType, GRID_COLS, GRID_ROWS } from './tilemap';

/**
 * RPG Maker-style tile renderer.
 * Top-down ¾ view with rich detail, shadows, and highlights.
 * Each tile is TILE_PX x TILE_PX pixels on screen.
 */
export const TILE_PX = 32;

// Palette — dark office theme
const P = {
  // Floors
  floorDark: 0x1c1c2e,
  floorLight: 0x22223a,
  floorLine: 0x181828,
  carpet: 0x1e2a40,
  carpetLight: 0x253552,
  // Walls
  wallTop: 0x3a3a52,
  wallFace: 0x2a2a42,
  wallEdge: 0x4a4a62,
  wallHighlight: 0x5a5a72,
  // Wood
  woodDark: 0x3a2820,
  woodMid: 0x4a3830,
  woodLight: 0x5a4840,
  woodHighlight: 0x6a5850,
  // Metal
  metalDark: 0x2a2a3a,
  metalMid: 0x3a3a4a,
  metalLight: 0x4a4a5a,
  metalHighlight: 0x6a6a7a,
  // Glass
  glassBase: 0x3a5a7a,
  glassHighlight: 0x5a8aaa,
  glassEdge: 0x2a4a6a,
  // Screen
  screenOn: 0x2a5a3a,
  screenGlow: 0x3a7a4a,
  screenOff: 0x1a1a2a,
  // Accent
  accent1: 0xff6b35, // orange (CodeVier)
  accent2: 0x9b59b6, // purple (ThreeStack)
  accent3: 0x4a90d9, // blue
  // Misc
  black: 0x0a0a14,
  shadow: 0x0a0a14,
  white: 0xd0d0e0,
  green: 0x4aaa5a,
  red: 0xaa4a4a,
};

// Helper: draw a filled rect
function rect(g: PIXI.Graphics, x: number, y: number, w: number, h: number, color: number, alpha = 1) {
  g.rect(x, y, w, h);
  g.fill({ color, alpha });
}

// Helper: draw a single pixel (at scale)
function px(g: PIXI.Graphics, x: number, y: number, color: number, alpha = 1) {
  rect(g, x, y, 1, 1, color, alpha);
}

/**
 * Draw a rich tile at position. Returns a Graphics object.
 */
export function drawTile(tile: TileType, col: number, row: number): PIXI.Graphics {
  const g = new PIXI.Graphics();
  const x = col * TILE_PX;
  const y = row * TILE_PX;
  g.position.set(x, y);

  switch (tile) {
    case TileType.FLOOR:
      drawFloor(g);
      break;
    case TileType.WALL:
      drawWall(g, col, row);
      break;
    case TileType.DESK:
      drawFloor(g);
      drawDesk(g);
      break;
    case TileType.MEETING_TABLE:
      drawFloor(g);
      drawMeetingTable(g);
      break;
    case TileType.COFFEE_MACHINE:
      drawFloor(g);
      drawCoffeeMachine(g);
      break;
    case TileType.WHITEBOARD:
      drawFloor(g);
      drawWhiteboard(g);
      break;
    case TileType.GLASS_WALL:
      drawFloor(g);
      drawGlassWall(g);
      break;
    default:
      break;
  }

  return g;
}

function drawFloor(g: PIXI.Graphics) {
  // Base floor
  rect(g, 0, 0, TILE_PX, TILE_PX, P.floorDark);

  // Subtle tile pattern (every other tile lighter)
  rect(g, 1, 1, TILE_PX - 2, TILE_PX - 2, P.floorLight);

  // Grid lines
  rect(g, 0, 0, TILE_PX, 1, P.floorLine, 0.3);
  rect(g, 0, 0, 1, TILE_PX, P.floorLine, 0.3);

  // Subtle noise/texture (random-ish dots)
  for (let i = 0; i < 6; i++) {
    const nx = 4 + (i * 5) % 24;
    const ny = 3 + (i * 7) % 24;
    px(g, nx, ny, P.floorLine, 0.15);
  }
}

function drawWall(g: PIXI.Graphics, col: number, row: number) {
  // Wall face (bottom half - the visible front)
  rect(g, 0, 0, TILE_PX, TILE_PX, P.wallFace);

  // Top surface (lighter, indicating top-down view)
  rect(g, 0, 0, TILE_PX, 10, P.wallTop);

  // Horizontal line detail
  rect(g, 0, 10, TILE_PX, 1, P.wallEdge, 0.5);
  rect(g, 0, 20, TILE_PX, 1, P.wallEdge, 0.3);

  // Edge highlights
  rect(g, 0, 0, TILE_PX, 1, P.wallHighlight, 0.4);
  rect(g, 0, 0, 1, TILE_PX, P.wallHighlight, 0.2);

  // Bottom shadow
  rect(g, 0, TILE_PX - 1, TILE_PX, 1, P.black, 0.5);

  // Vertical panel lines
  rect(g, 10, 0, 1, TILE_PX, P.wallEdge, 0.15);
  rect(g, 21, 0, 1, TILE_PX, P.wallEdge, 0.15);
}

function drawDesk(g: PIXI.Graphics) {
  // Shadow
  rect(g, 4, 22, 26, 4, P.shadow, 0.3);

  // Desk surface (wood)
  rect(g, 2, 6, 28, 16, P.woodMid);
  rect(g, 3, 7, 26, 14, P.woodLight);
  // Wood grain
  rect(g, 5, 10, 20, 1, P.woodDark, 0.3);
  rect(g, 4, 14, 22, 1, P.woodDark, 0.2);
  // Highlight edge
  rect(g, 2, 6, 28, 1, P.woodHighlight, 0.5);

  // Monitor
  rect(g, 10, 2, 12, 8, P.metalDark);
  rect(g, 11, 3, 10, 6, P.screenOn);
  // Screen glow
  rect(g, 12, 4, 8, 4, P.screenGlow, 0.5);
  // Screen text lines
  rect(g, 12, 4, 6, 1, P.green, 0.6);
  rect(g, 12, 6, 4, 1, P.green, 0.4);
  // Monitor stand
  rect(g, 14, 10, 4, 2, P.metalMid);
  rect(g, 13, 11, 6, 1, P.metalLight);

  // Keyboard
  rect(g, 10, 14, 10, 4, P.metalDark);
  rect(g, 11, 15, 8, 2, P.metalMid);
  // Key dots
  for (let kx = 0; kx < 4; kx++) {
    px(g, 12 + kx * 2, 15, P.metalHighlight, 0.5);
    px(g, 12 + kx * 2, 16, P.metalHighlight, 0.4);
  }

  // Mouse
  rect(g, 22, 15, 3, 4, P.metalMid);
  px(g, 23, 15, P.metalHighlight, 0.5);

  // Desk legs (visible at bottom)
  rect(g, 3, 20, 2, 6, P.woodDark);
  rect(g, 27, 20, 2, 6, P.woodDark);
}

function drawMeetingTable(g: PIXI.Graphics) {
  // Shadow
  rect(g, 3, 24, 26, 4, P.shadow, 0.3);

  // Table surface
  rect(g, 2, 4, 28, 20, P.woodMid);
  rect(g, 3, 5, 26, 18, P.woodLight);

  // Wood grain detail
  rect(g, 5, 8, 22, 1, P.woodDark, 0.2);
  rect(g, 4, 14, 24, 1, P.woodDark, 0.15);
  rect(g, 6, 20, 20, 1, P.woodDark, 0.2);

  // Highlight
  rect(g, 2, 4, 28, 1, P.woodHighlight, 0.4);

  // Center accent strip
  rect(g, 12, 6, 8, 16, P.accent1, 0.08);
}

function drawCoffeeMachine(g: PIXI.Graphics) {
  // Shadow
  rect(g, 8, 26, 18, 4, P.shadow, 0.3);

  // Counter surface
  rect(g, 2, 14, 28, 14, P.metalDark);
  rect(g, 3, 15, 26, 12, P.metalMid);

  // Coffee machine body
  rect(g, 8, 2, 16, 16, P.metalDark);
  rect(g, 9, 3, 14, 14, P.metalMid);

  // Display
  rect(g, 11, 4, 10, 4, P.screenOff);
  rect(g, 12, 5, 8, 2, P.accent3, 0.6);

  // Drip area
  rect(g, 12, 10, 8, 4, P.black);
  // Cup
  rect(g, 13, 11, 6, 3, P.white, 0.7);
  rect(g, 14, 11, 4, 2, P.woodMid, 0.4); // coffee

  // Buttons
  px(g, 10, 9, P.green, 0.8);
  px(g, 10, 11, P.red, 0.6);

  // Steam particles (static dots)
  px(g, 15, 9, P.white, 0.2);
  px(g, 17, 8, P.white, 0.15);
  px(g, 14, 7, P.white, 0.1);
}

function drawWhiteboard(g: PIXI.Graphics) {
  // Shadow
  rect(g, 4, 28, 24, 2, P.shadow, 0.3);

  // Board frame
  rect(g, 2, 2, 28, 24, P.woodDark);

  // White surface
  rect(g, 4, 4, 24, 20, P.white, 0.95);

  // Written content (scribbles)
  rect(g, 6, 6, 12, 1, P.accent1, 0.6);
  rect(g, 6, 9, 8, 1, P.accent3, 0.5);
  rect(g, 6, 12, 14, 1, P.accent2, 0.4);
  rect(g, 6, 15, 10, 1, P.accent1, 0.3);

  // Sticky notes
  rect(g, 20, 6, 5, 5, 0xffd700, 0.7);
  rect(g, 20, 13, 5, 5, 0x70d0ff, 0.7);

  // Marker tray
  rect(g, 8, 24, 16, 2, P.metalMid);
  rect(g, 10, 24, 3, 2, P.red, 0.7);
  rect(g, 14, 24, 3, 2, P.accent3, 0.7);
  rect(g, 18, 24, 3, 2, P.green, 0.7);
}

function drawGlassWall(g: PIXI.Graphics) {
  // Floor underneath
  drawFloor(g);

  // Glass panel
  rect(g, 0, 0, TILE_PX, TILE_PX, P.glassBase, 0.25);

  // Frame
  rect(g, 0, 0, 2, TILE_PX, P.metalMid, 0.8);
  rect(g, TILE_PX - 2, 0, 2, TILE_PX, P.metalMid, 0.8);
  rect(g, 0, 0, TILE_PX, 2, P.metalLight, 0.8);
  rect(g, 0, TILE_PX - 2, TILE_PX, 2, P.metalMid, 0.7);

  // Reflection highlights
  rect(g, 6, 4, 1, 12, P.glassHighlight, 0.2);
  rect(g, 10, 8, 1, 8, P.glassHighlight, 0.15);

  // Horizontal bar
  rect(g, 0, TILE_PX / 2 - 1, TILE_PX, 2, P.metalMid, 0.6);
}

/**
 * Render the full tilemap to a container using the new rich tiles.
 */
export function renderRichTilemap(grid: TileType[][]): PIXI.Container {
  const container = new PIXI.Container();

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile === TileType.EMPTY) continue;
      const tileGraphics = drawTile(tile, col, row);
      container.addChild(tileGraphics);
    }
  }

  // Zone labels
  const labelStyle = { fontSize: 12, fill: 0x8888aa, fontFamily: 'monospace', fontWeight: 'bold' as const };

  const hqLabel = new PIXI.Text({ text: '🏢 CodeVier HQ', style: { ...labelStyle } });
  hqLabel.x = 2 * TILE_PX;
  hqLabel.y = 0.2 * TILE_PX;
  container.addChild(hqLabel);

  const tsLabel = new PIXI.Text({ text: '🧪 ThreeStack Labs', style: { ...labelStyle, fill: 0xaa88cc } });
  tsLabel.x = 13 * TILE_PX;
  tsLabel.y = 16.2 * TILE_PX;
  container.addChild(tsLabel);

  return container;
}
