/**
 * Generates pixel art tileset + character spritesheet textures at runtime.
 * Draws to offscreen Canvas2D, then converts to PIXI.Texture.
 * This gives us pixel-perfect tiles rendered as GPU-accelerated sprites.
 *
 * Tile size: 16x16 pixels (drawn), displayed at 2x or 3x scale.
 * Character size: 16x24 pixels per frame, 4 directions × 3 frames.
 */

// ─── Color Palette ───
// Consistent RPG Maker-style palette for a dark modern office
const PAL = {
  // Floor
  floor1: '#1c1e2e',     // dark tile
  floor2: '#22243a',     // lighter tile (checkerboard)
  floorGrid: '#181a28',  // grid lines
  floorSpeck: '#262844', // noise specks

  // Walls
  wallTop: '#3a3c52',
  wallFace: '#2c2e44',
  wallLine: '#44466a',
  wallHi: '#4e5072',

  // Wood
  wood1: '#4a3828',
  wood2: '#5a4838',
  wood3: '#6a5848',
  woodGrain: '#3a2818',
  woodHi: '#7a6858',

  // Metal / tech
  metal1: '#2a2c3c',
  metal2: '#3a3c4c',
  metal3: '#4a4c5c',
  metalHi: '#5a5c6c',

  // Screens
  screenBg: '#0a0c1a',
  screenGreen: '#3aaa4a',
  screenBlue: '#4a8ada',
  screenGlow: '#2a6a3a',

  // Glass
  glass: '#3a5a7a',
  glassHi: '#5a8aaa',
  glassFrame: '#3a3c4c',

  // Misc
  black: '#08080e',
  shadow: '#0a0a14',
  white: '#d8d8e8',
  cream: '#f0e8d8',
  red: '#aa4444',
  green: '#44aa55',
  blue: '#4488cc',
  orange: '#ff6b35',
  purple: '#9b59b6',
  yellow: '#e8c840',
  plant: '#3a8a4a',
  plantDark: '#2a6a3a',
  soil: '#3a2a1a',

  // Skin tones
  skin1: '#f0c8a0',
  skin2: '#e0b890',
  skin3: '#d0a880',
  skinShade: '#c09878',
} as const;

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

// ─── Tile Drawing Primitives ───

class TileCanvas {
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;

  constructor(public width: number, public height: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
  }

  px(x: number, y: number, color: string, alpha = 1) {
    if (alpha < 1) {
      const [r, g, b] = hexToRgb(color);
      this.ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
    } else {
      this.ctx.fillStyle = color;
    }
    this.ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
  }

  rect(x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    if (alpha < 1) {
      const [r, g, b] = hexToRgb(color);
      this.ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
    } else {
      this.ctx.fillStyle = color;
    }
    this.ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: string, alpha = 1) {
    // Bresenham for pixel-perfect lines
    const dx = Math.abs(x2 - x1);
    const dy = Math.abs(y2 - y1);
    const sx = x1 < x2 ? 1 : -1;
    const sy = y1 < y2 ? 1 : -1;
    let err = dx - dy;
    let cx = x1, cy = y1;
    while (true) {
      this.px(cx, cy, color, alpha);
      if (cx === x2 && cy === y2) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: string, alpha = 1) {
    for (let y = -ry; y <= ry; y++) {
      for (let x = -rx; x <= rx; x++) {
        if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) {
          this.px(cx + x, cy + y, color, alpha);
        }
      }
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  // Draw one tile into a region of a larger atlas canvas
  static drawInto(target: CanvasRenderingContext2D, source: HTMLCanvasElement, tx: number, ty: number) {
    target.drawImage(source, tx, ty);
  }
}

// ─── Individual Tile Drawers (16x16) ───

function drawFloorTile(variant: 0 | 1 = 0): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);
  const bg = variant === 0 ? PAL.floor1 : PAL.floor2;
  t.rect(0, 0, 16, 16, bg);

  // Subtle grid edge
  t.rect(0, 0, 16, 1, PAL.floorGrid, 0.25);
  t.rect(0, 0, 1, 16, PAL.floorGrid, 0.25);

  // Specks for texture
  const specks = variant === 0
    ? [[3, 5], [8, 2], [12, 10], [5, 13], [14, 7]]
    : [[2, 3], [7, 11], [10, 6], [13, 14], [4, 9]];
  for (const [sx, sy] of specks) {
    t.px(sx, sy, PAL.floorSpeck, 0.2);
  }

  return t.getCanvas();
}

function drawWallTile(): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);

  // Wall face (lower portion — the visible front of the wall)
  t.rect(0, 0, 16, 16, PAL.wallFace);

  // Top cap (we see the top surface from ¾ view)
  t.rect(0, 0, 16, 5, PAL.wallTop);

  // Highlight on very top
  t.rect(0, 0, 16, 1, PAL.wallHi, 0.5);

  // Horizontal mortar/panel lines
  t.rect(0, 5, 16, 1, PAL.wallLine, 0.3);
  t.rect(0, 10, 16, 1, PAL.wallLine, 0.2);

  // Vertical panels
  t.rect(5, 5, 1, 11, PAL.wallLine, 0.12);
  t.rect(11, 5, 1, 11, PAL.wallLine, 0.12);

  // Bottom edge shadow
  t.rect(0, 15, 16, 1, PAL.black, 0.4);

  // Subtle left edge highlight
  t.rect(0, 0, 1, 16, PAL.wallHi, 0.15);

  return t.getCanvas();
}

function drawDeskTile(): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);

  // Floor under desk
  t.rect(0, 0, 16, 16, PAL.floor1);
  t.rect(0, 0, 16, 1, PAL.floorGrid, 0.25);
  t.rect(0, 0, 1, 16, PAL.floorGrid, 0.25);

  // Drop shadow
  t.rect(2, 12, 13, 3, PAL.shadow, 0.3);

  // Desk surface (wood)
  t.rect(1, 3, 14, 9, PAL.wood2);
  t.rect(2, 4, 12, 7, PAL.wood3);

  // Wood grain lines
  t.rect(3, 6, 10, 1, PAL.woodGrain, 0.2);
  t.rect(2, 9, 12, 1, PAL.woodGrain, 0.15);

  // Top highlight
  t.rect(1, 3, 14, 1, PAL.woodHi, 0.5);

  // Monitor
  t.rect(5, 0, 7, 5, PAL.metal1);        // frame
  t.rect(6, 1, 5, 3, PAL.screenBg);      // screen
  t.px(7, 2, PAL.screenGreen, 0.8);      // text line 1
  t.px(8, 2, PAL.screenGreen, 0.7);
  t.px(9, 2, PAL.screenGreen, 0.6);
  t.px(7, 3, PAL.screenGreen, 0.5);      // text line 2
  t.px(8, 3, PAL.screenGreen, 0.4);
  t.rect(7, 5, 3, 1, PAL.metal2);        // stand

  // Keyboard
  t.rect(4, 7, 6, 2, PAL.metal1);
  t.px(5, 7, PAL.metal3, 0.5);
  t.px(6, 7, PAL.metal3, 0.5);
  t.px(7, 7, PAL.metal3, 0.5);
  t.px(8, 7, PAL.metal3, 0.5);

  // Mouse
  t.rect(11, 7, 2, 2, PAL.metal2);
  t.px(11, 7, PAL.metalHi, 0.4);

  // Legs
  t.rect(2, 11, 1, 4, PAL.wood1);
  t.rect(13, 11, 1, 4, PAL.wood1);

  return t.getCanvas();
}

function drawMeetingTableTile(): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);
  t.rect(0, 0, 16, 16, PAL.floor1);
  t.rect(0, 0, 16, 1, PAL.floorGrid, 0.25);
  t.rect(0, 0, 1, 16, PAL.floorGrid, 0.25);

  // Shadow
  t.rect(1, 13, 14, 2, PAL.shadow, 0.25);

  // Table surface
  t.rect(1, 2, 14, 11, PAL.wood2);
  t.rect(2, 3, 12, 9, PAL.wood3);

  // Grain
  t.rect(3, 5, 10, 1, PAL.woodGrain, 0.15);
  t.rect(2, 8, 12, 1, PAL.woodGrain, 0.12);
  t.rect(4, 11, 8, 1, PAL.woodGrain, 0.1);

  // Highlight
  t.rect(1, 2, 14, 1, PAL.woodHi, 0.35);

  // Center accent stripe
  t.rect(6, 3, 4, 9, PAL.orange, 0.06);

  return t.getCanvas();
}

function drawCoffeeMachineTile(): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);
  t.rect(0, 0, 16, 16, PAL.floor1);
  t.rect(0, 0, 16, 1, PAL.floorGrid, 0.25);

  // Counter
  t.rect(1, 8, 14, 7, PAL.metal1);
  t.rect(2, 9, 12, 5, PAL.metal2);

  // Machine body
  t.rect(4, 1, 9, 9, PAL.metal1);
  t.rect(5, 2, 7, 7, PAL.metal2);

  // Display
  t.rect(6, 3, 5, 2, PAL.screenBg);
  t.rect(7, 3, 3, 1, PAL.screenBlue, 0.6);

  // Drip area
  t.rect(7, 6, 4, 2, PAL.black);
  // Cup
  t.rect(8, 6, 2, 2, PAL.cream, 0.8);
  t.px(8, 6, PAL.wood2, 0.5); // coffee

  // Buttons
  t.px(5, 4, PAL.green, 0.8);
  t.px(5, 6, PAL.red, 0.6);

  // Steam dots
  t.px(9, 4, PAL.white, 0.15);
  t.px(8, 3, PAL.white, 0.1);
  t.px(10, 2, PAL.white, 0.1);

  return t.getCanvas();
}

function drawWhiteboardTile(): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);
  t.rect(0, 0, 16, 16, PAL.floor1);

  // Shadow
  t.rect(2, 14, 12, 2, PAL.shadow, 0.2);

  // Frame
  t.rect(1, 1, 14, 13, PAL.wood1);

  // White surface
  t.rect(2, 2, 12, 11, PAL.white, 0.95);

  // Scribbled lines
  t.rect(3, 3, 6, 1, PAL.orange, 0.5);
  t.rect(3, 5, 4, 1, PAL.blue, 0.4);
  t.rect(3, 7, 7, 1, PAL.purple, 0.35);
  t.rect(3, 9, 5, 1, PAL.orange, 0.25);

  // Sticky note
  t.rect(10, 3, 3, 3, PAL.yellow, 0.7);
  t.rect(10, 7, 3, 3, '#80d0ff', 0.6);

  // Marker tray
  t.rect(4, 13, 8, 1, PAL.metal2);
  t.px(5, 13, PAL.red, 0.7);
  t.px(7, 13, PAL.blue, 0.7);
  t.px(9, 13, PAL.green, 0.7);

  return t.getCanvas();
}

function drawGlassWallTile(): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);

  // Floor underneath
  t.rect(0, 0, 16, 16, PAL.floor1);
  t.rect(0, 0, 16, 1, PAL.floorGrid, 0.25);
  t.rect(0, 0, 1, 16, PAL.floorGrid, 0.25);

  // Glass fill
  t.rect(0, 0, 16, 16, PAL.glass, 0.2);

  // Metal frame edges
  t.rect(0, 0, 1, 16, PAL.glassFrame, 0.8);
  t.rect(15, 0, 1, 16, PAL.glassFrame, 0.8);
  t.rect(0, 0, 16, 1, PAL.metalHi, 0.7);
  t.rect(0, 15, 16, 1, PAL.glassFrame, 0.7);

  // Horizontal bar
  t.rect(1, 7, 14, 2, PAL.glassFrame, 0.5);

  // Reflection streaks
  t.rect(3, 2, 1, 4, PAL.glassHi, 0.15);
  t.rect(8, 9, 1, 3, PAL.glassHi, 0.1);

  return t.getCanvas();
}

function drawPlantTile(): HTMLCanvasElement {
  const t = new TileCanvas(16, 16);
  t.rect(0, 0, 16, 16, PAL.floor1);
  t.rect(0, 0, 16, 1, PAL.floorGrid, 0.25);

  // Pot
  t.rect(5, 11, 6, 4, PAL.soil);
  t.rect(4, 10, 8, 2, PAL.wood2);
  t.rect(4, 10, 8, 1, PAL.woodHi, 0.4);

  // Plant leaves (bushy)
  t.ellipse(8, 6, 4, 4, PAL.plant, 0.9);
  t.ellipse(6, 5, 3, 3, PAL.plant, 0.8);
  t.ellipse(10, 5, 3, 3, PAL.plantDark, 0.8);
  t.ellipse(8, 4, 3, 2, PAL.plant, 0.7);

  // Highlights
  t.px(6, 4, PAL.green, 0.4);
  t.px(9, 3, PAL.green, 0.3);
  t.px(7, 6, PAL.plantDark, 0.3);

  // Stem
  t.rect(7, 8, 2, 3, PAL.plantDark);

  return t.getCanvas();
}

// ─── Character Spritesheet (16x24 per frame) ───
// Layout: 3 columns (walk frames) × 4 rows (directions: down, left, right, up)

interface CharStyle {
  shirt: string;
  shirtDark: string;
  pants: string;
  hair: string;
  hairDark: string;
  skin: string;
  skinDark: string;
  hairStyle: 'short' | 'medium' | 'long';
}

export const CHAR_STYLES: Record<string, CharStyle> = {
  quint:  { shirt: '#ff6b35', shirtDark: '#cc5528', pants: '#2a2a42', hair: '#1a1a2a', hairDark: '#0e0e1a', skin: '#f0c8a0', skinDark: '#d0a880', hairStyle: 'short' },
  corey:  { shirt: '#4a90d9', shirtDark: '#3870aa', pants: '#2a3452', hair: '#3a2a1a', hairDark: '#2a1a0a', skin: '#e8c098', skinDark: '#c8a078', hairStyle: 'short' },
  pixie:  { shirt: '#d94a8c', shirtDark: '#aa3870', pants: '#2a2a42', hair: '#d4a030', hairDark: '#b48020', skin: '#f0c8a0', skinDark: '#d0a880', hairStyle: 'long' },
  wally:  { shirt: '#4ad97a', shirtDark: '#38aa60', pants: '#2a3442', hair: '#1a1a1a', hairDark: '#0a0a0a', skin: '#d0a880', skinDark: '#b08860', hairStyle: 'short' },
  sage:   { shirt: '#9b59b6', shirtDark: '#7a4090', pants: '#2a2a42', hair: '#4a3a2a', hairDark: '#3a2a1a', skin: '#e8c098', skinDark: '#c8a078', hairStyle: 'medium' },
  bolt:   { shirt: '#f1c40f', shirtDark: '#c09a0c', pants: '#2a2a3a', hair: '#2a1a0a', hairDark: '#1a0a00', skin: '#f0c8a0', skinDark: '#d0a880', hairStyle: 'short' },
  wren:   { shirt: '#85c1e9', shirtDark: '#6898ba', pants: '#2a3452', hair: '#6a4a3a', hairDark: '#5a3a2a', skin: '#e8c098', skinDark: '#c8a078', hairStyle: 'medium' },
  ruud:   { shirt: '#555568', shirtDark: '#444458', pants: '#2a2a3a', hair: '#2a1a0a', hairDark: '#1a0a00', skin: '#f0c8a0', skinDark: '#d0a880', hairStyle: 'short' },
  roland: { shirt: '#5a5a6a', shirtDark: '#4a4a5a', pants: '#2a2a3a', hair: '#3a2a1a', hairDark: '#2a1a0a', skin: '#e0b890', skinDark: '#c09870', hairStyle: 'short' },
  marijn: { shirt: '#5a6a5a', shirtDark: '#4a5a4a', pants: '#2a2a3a', hair: '#4a3a2a', hairDark: '#3a2a1a', skin: '#f0c8a0', skinDark: '#d0a880', hairStyle: 'medium' },
  bas:    { shirt: '#6a5a5a', shirtDark: '#5a4a4a', pants: '#2a2a3a', hair: '#2a2a2a', hairDark: '#1a1a1a', skin: '#d8b890', skinDark: '#b89870', hairStyle: 'short' },
};

function drawCharFrame(style: CharStyle, dir: 'down' | 'left' | 'right' | 'up', frame: 0 | 1 | 2): HTMLCanvasElement {
  const t = new TileCanvas(16, 24);

  // Frame 0 = stand, 1 = walk left foot, 2 = walk right foot
  const legOff = frame === 1 ? 1 : frame === 2 ? -1 : 0;

  // === Shadow ===
  t.ellipse(8, 22, 4, 1, PAL.shadow, 0.3);

  // === Shoes ===
  t.rect(4 + legOff, 20, 3, 2, PAL.black);
  t.rect(9 - legOff, 20, 3, 2, PAL.black);

  // === Legs / Pants ===
  t.rect(5, 17 + (frame === 1 ? -1 : 0), 2, 3, style.pants);
  t.rect(9, 17 + (frame === 2 ? -1 : 0), 2, 3, style.pants);
  // Belt
  t.rect(4, 16, 8, 1, style.shirtDark);

  // === Torso ===
  t.rect(3, 10, 10, 6, style.shirt);
  t.rect(4, 11, 8, 4, style.shirt);

  // Shirt shading (sides darker)
  t.rect(3, 10, 1, 6, style.shirtDark, 0.4);
  t.rect(12, 10, 1, 6, style.shirtDark, 0.4);

  // Collar
  if (dir === 'down') {
    t.rect(6, 9, 4, 1, style.shirt);
    t.px(6, 9, style.shirtDark, 0.3);
    t.px(9, 9, style.shirtDark, 0.3);
  }

  // === Arms ===
  const armOff1 = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  const armOff2 = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  // Left arm
  t.rect(2, 11 + armOff1, 2, 4, style.shirt);
  t.rect(2, 14 + armOff1, 2, 1, style.skin);
  // Right arm
  t.rect(12, 11 + armOff2, 2, 4, style.shirt);
  t.rect(12, 14 + armOff2, 2, 1, style.skin);

  // === Head ===
  // Neck
  t.rect(6, 8, 4, 2, style.skin);

  if (dir === 'down') {
    // Face (front view)
    t.rect(4, 4, 8, 5, style.skin);
    t.rect(3, 5, 1, 3, style.skin); // ears
    t.rect(12, 5, 1, 3, style.skin);
    // Ear shadows
    t.px(3, 5, style.skinDark, 0.3);
    t.px(12, 5, style.skinDark, 0.3);
    // Eyes
    t.rect(5, 5, 2, 2, '#ffffff', 0.8);
    t.rect(9, 5, 2, 2, '#ffffff', 0.8);
    t.px(6, 6, '#1a1a2a');  // pupil L
    t.px(10, 6, '#1a1a2a'); // pupil R
    t.px(6, 5, '#1a1a2a', 0.5); // upper eyelid
    t.px(10, 5, '#1a1a2a', 0.5);
    // Nose
    t.px(7, 7, style.skinDark, 0.3);
    t.px(8, 7, style.skinDark, 0.3);
    // Mouth
    t.rect(6, 8, 4, 1, style.skinDark, 0.25);
  } else if (dir === 'up') {
    // Back of head
    t.rect(4, 4, 8, 5, style.hair);
    t.rect(3, 5, 1, 3, style.hairDark);
    t.rect(12, 5, 1, 3, style.hairDark);
    t.rect(5, 8, 6, 1, style.skin); // neck visible
  } else {
    // Side view
    const flip = dir === 'right';
    const fx = flip ? 1 : 0;
    t.rect(4, 4, 8, 5, style.skin);
    // Eye (one visible)
    t.px(flip ? 9 : 6, 6, '#1a1a2a');
    // Nose bump
    const noseX = flip ? 12 : 3;
    t.px(noseX, 6, style.skin);
    t.px(noseX, 7, style.skinDark, 0.4);
  }

  // === Hair ===
  // Top of head
  t.rect(4, 2, 8, 3, style.hair);
  t.rect(3, 3, 10, 2, style.hair);
  // Hair highlight
  t.px(6, 2, style.hairDark, 0.3);
  t.px(7, 2, style.hairDark, 0.2);

  if (style.hairStyle === 'long') {
    // Long hair drapes down sides
    if (dir === 'down' || dir === 'up') {
      t.rect(3, 4, 1, 6, style.hair);
      t.rect(12, 4, 1, 6, style.hair);
      t.rect(3, 9, 1, 2, style.hairDark, 0.5);
      t.rect(12, 9, 1, 2, style.hairDark, 0.5);
    }
  } else if (style.hairStyle === 'medium') {
    t.rect(3, 4, 1, 3, style.hair);
    t.rect(12, 4, 1, 3, style.hair);
  }

  // Top spiky highlight
  t.px(5, 2, style.hair);
  t.px(10, 2, style.hair);

  return t.getCanvas();
}

// ─── Atlas Builder ───

export interface TileAtlas {
  canvas: HTMLCanvasElement;
  tileSize: number;
  // Tile UV coordinates: tileType → {x, y} in atlas
  tiles: Map<string, { x: number; y: number }>;
}

export interface CharacterAtlas {
  canvas: HTMLCanvasElement;
  frameWidth: number;
  frameHeight: number;
  // char ID → row offset in atlas
  characters: Map<string, number>;
}

/**
 * Generate the tile atlas (all tiles in one texture).
 */
export function generateTileAtlas(): TileAtlas {
  const tileSize = 16;
  const tilesPerRow = 4;
  const tileTypes = [
    { key: 'floor0', draw: () => drawFloorTile(0) },
    { key: 'floor1', draw: () => drawFloorTile(1) },
    { key: 'wall', draw: drawWallTile },
    { key: 'desk', draw: drawDeskTile },
    { key: 'meetingTable', draw: drawMeetingTableTile },
    { key: 'coffeeMachine', draw: drawCoffeeMachineTile },
    { key: 'whiteboard', draw: drawWhiteboardTile },
    { key: 'glassWall', draw: drawGlassWallTile },
    { key: 'plant', draw: drawPlantTile },
  ];

  const rows = Math.ceil(tileTypes.length / tilesPerRow);
  const atlasW = tilesPerRow * tileSize;
  const atlasH = rows * tileSize;

  const atlas = document.createElement('canvas');
  atlas.width = atlasW;
  atlas.height = atlasH;
  const ctx = atlas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const tiles = new Map<string, { x: number; y: number }>();

  tileTypes.forEach((tt, i) => {
    const col = i % tilesPerRow;
    const row = Math.floor(i / tilesPerRow);
    const tileCanvas = tt.draw();
    ctx.drawImage(tileCanvas, col * tileSize, row * tileSize);
    tiles.set(tt.key, { x: col * tileSize, y: row * tileSize });
  });

  return { canvas: atlas, tileSize, tiles };
}

/**
 * Generate character spritesheet atlas.
 * Each character: 3 frames × 4 directions = 12 cells of 16×24 each.
 * All characters stacked vertically.
 */
export function generateCharacterAtlas(charIds: string[]): CharacterAtlas {
  const fw = 16, fh = 24;
  const cols = 3; // 3 walk frames
  const rowsPerChar = 4; // 4 directions

  const atlasW = cols * fw;
  const atlasH = charIds.length * rowsPerChar * fh;

  const atlas = document.createElement('canvas');
  atlas.width = atlasW;
  atlas.height = atlasH;
  const ctx = atlas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const characters = new Map<string, number>();
  const dirs: Array<'down' | 'left' | 'right' | 'up'> = ['down', 'left', 'right', 'up'];

  charIds.forEach((id, charIdx) => {
    characters.set(id, charIdx * rowsPerChar * fh);
    const style = CHAR_STYLES[id] ?? CHAR_STYLES.ruud;

    dirs.forEach((dir, dirIdx) => {
      for (let frame = 0; frame < 3; frame++) {
        const frameCanvas = drawCharFrame(style, dir, frame as 0 | 1 | 2);
        const dx = frame * fw;
        const dy = (charIdx * rowsPerChar + dirIdx) * fh;
        ctx.drawImage(frameCanvas, dx, dy);
      }
    });
  });

  return { canvas: atlas, frameWidth: fw, frameHeight: fh, characters };
}
