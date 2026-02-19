/**
 * LimeZu Modern Office — asset definitions.
 *
 * TILES: 32×32 from room-builder.png spritesheet
 * SINGLES: 64×96 individual PNGs (2×3 tiles each) from /office/singles/
 *
 * Display scale: 1.5× (32px → 48px on screen)
 */

export const NATIVE_TILE = 32;
export const DISPLAY_SCALE = 1.5;
export const TILE_PX = NATIVE_TILE * DISPLAY_SCALE; // 48

// ─── Room Builder wall/floor tile positions ───
// The room builder sheet (512×448) is organized as:
// Rows 0-3: wall autotile outlines
// Rows 5-6: lavender wall set (col 0-3 = textured walls)
// Rows 7-8: gray wall set
// Rows 9-10: tan/brown wall set
// Rows 11-12: light/white wall set
// Right columns have floor variants

export interface TileUV {
  x: number;
  y: number;
}

// Gray wall textures (rows 7-8)
export const WALL_TILES = {
  // Row 7: wall top surface (visible from above)
  grayTop1:  { x: 0 * 32, y: 7 * 32 },
  grayTop2:  { x: 1 * 32, y: 7 * 32 },
  grayTop3:  { x: 2 * 32, y: 7 * 32 },
  // Row 8: wall front face (darker, visible facing player)
  grayFront1: { x: 0 * 32, y: 8 * 32 },
  grayFront2: { x: 1 * 32, y: 8 * 32 },
  grayFront3: { x: 2 * 32, y: 8 * 32 },

  // Lavender walls for ThreeStack (rows 5-6)
  lavTop1:   { x: 0 * 32, y: 5 * 32 },
  lavTop2:   { x: 1 * 32, y: 5 * 32 },
  lavFront1: { x: 0 * 32, y: 6 * 32 },
  lavFront2: { x: 1 * 32, y: 6 * 32 },

  // Light walls (rows 11-12) — can use for glass effect
  lightTop1: { x: 0 * 32, y: 11 * 32 },
  lightTop2: { x: 1 * 32, y: 11 * 32 },
};

// ─── Singles catalog ───
// Each single is 64×96 (2×3 tiles). Placed at grid positions.
export const SINGLES = {
  // Desks with computer monitor
  deskPC_1: '/office/singles/4.png',
  deskPC_2: '/office/singles/14.png',
  deskPC_3: '/office/singles/27.png',
  deskPC_4: '/office/singles/44.png',

  // Office chairs
  chairGray_front: '/office/singles/111.png',
  chairGray_side1: '/office/singles/112.png',
  chairGray_back:  '/office/singles/113.png',
  chairBrown_front: '/office/singles/117.png',
  chairBrown_side:  '/office/singles/118.png',

  // Plants
  plant1: '/office/singles/108.png',
  plant2: '/office/singles/109.png',
  plant3: '/office/singles/110.png',

  // Whiteboard
  whiteboard1: '/office/singles/181.png',
  whiteboard2: '/office/singles/182.png',

  // Coffee machine
  coffeeMachine: '/office/singles/235.png',

  // Vending machine
  vendingMachine1: '/office/singles/245.png',
  vendingMachine2: '/office/singles/246.png',

  // Bookshelf
  bookshelf: '/office/singles/189.png', // filing cabinet works too

  // Server rack
  serverRack1: '/office/singles/175.png',
  serverRack2: '/office/singles/176.png',

  // Sofa
  sofa_L: '/office/singles/201.png',
  sofa_R: '/office/singles/202.png',
  sofa_front: '/office/singles/205.png',

  // Water cooler
  waterCooler: '/office/singles/207.png',

  // Meeting table
  meetingTable1: '/office/singles/258.png',
  meetingTable2: '/office/singles/263.png',

  // Printer
  printer: '/office/singles/157.png',
} as const;
