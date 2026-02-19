/**
 * LimeZu Modern Office tileset atlas definitions.
 * Maps tile names to source rectangles in the spritesheet PNGs.
 *
 * Tile size: 32×32 pixels (native), displayed at DISPLAY_SCALE.
 * Spritesheets:
 *   /office/room-builder.png (512×448, 16×14 grid)
 *   /office/furniture.png    (512×1696, 16×53 grid)
 */

export const NATIVE_TILE = 32;
export const DISPLAY_SCALE = 1.5; // 32px tiles at 1.5x = 48px on screen
export const TILE_PX = NATIVE_TILE * DISPLAY_SCALE; // 48

// Spritesheet source identifier
export type SheetId = 'room' | 'furniture';

export interface TileRect {
  sheet: SheetId;
  x: number;     // pixel X in source
  y: number;     // pixel Y in source
  w: number;     // width (usually 32)
  h: number;     // height (usually 32, but some items span multiple)
}

function r(sheet: SheetId, col: number, row: number, cw = 1, ch = 1): TileRect {
  return {
    sheet,
    x: col * NATIVE_TILE,
    y: row * NATIVE_TILE,
    w: cw * NATIVE_TILE,
    h: ch * NATIVE_TILE,
  };
}

// ─── Room Builder Tiles ───
// Rows 0-2: wall structure outlines
// Rows 4-9: wall textures (each row = different color)
// Rows 10-11: floor tiles

export const ROOM_TILES = {
  // Wall structure (dark outline/wireframe for auto-tiling)
  wallOutline_TL: r('room', 1, 0),
  wallOutline_T:  r('room', 2, 0),
  wallOutline_TR: r('room', 3, 0),
  wallOutline_L:  r('room', 0, 1),
  wallOutline_C:  r('room', 1, 1),
  wallOutline_R:  r('room', 3, 1),
  wallOutline_BL: r('room', 0, 2),
  wallOutline_B:  r('room', 1, 2),
  wallOutline_BR: r('room', 3, 2),
  wallSolid:      r('room', 6, 0),

  // Gray wall variant (row 4-5) — best for modern office
  wallFront_gray:    r('room', 0, 4),   // dark front face
  wallBrick_gray:    r('room', 1, 4),   // stone/brick texture
  wallSmooth_gray:   r('room', 2, 4),   // smooth panel
  wallBrick2_gray:   r('room', 3, 4),   // brick variant
  wallShadow_gray:   r('room', 8, 4),   // shadow overlay

  // Tan/beige wall variant (row 7)
  wallFront_tan:     r('room', 0, 7),
  wallBrick_tan:     r('room', 1, 7),
  wallSmooth_tan:    r('room', 2, 7),

  // Gray floor tiles (row 10-11, cols 8-9)
  floorGray_A:  r('room', 8, 10),
  floorGray_B:  r('room', 9, 10),
  floorGray_C:  r('room', 8, 11),
  floorGray_D:  r('room', 9, 11),

  // Lavender floor (row 10-11, cols 0-1)
  floorLav_A:   r('room', 0, 10),
  floorLav_B:   r('room', 1, 10),
  floorLav_C:   r('room', 0, 11),
  floorLav_D:   r('room', 1, 11),

  // Dark floor (row 10-11, cols 12-13)
  floorDark_A:  r('room', 12, 10),
  floorDark_B:  r('room', 13, 10),
  floorDark_C:  r('room', 12, 11),
  floorDark_D:  r('room', 13, 11),

  // Light panel (for wall tops visible from ¾ view)
  wallPanel_A:  r('room', 9, 0),
  wallPanel_B:  r('room', 10, 0),
  wallPanel_C:  r('room', 9, 1),
  wallPanel_D:  r('room', 10, 1),
} as const;

// ─── Furniture Tiles ───
export const FURNITURE_TILES = {
  // Desks (with monitors)
  deskMonitor_A:    r('furniture', 8, 11),   // left part of desk+monitor
  deskMonitor_B:    r('furniture', 9, 11),   // right part
  deskMonitor_C:    r('furniture', 10, 11),  // monitor standalone
  deskWide_TL:      r('furniture', 8, 12),   // wide desk top-left
  deskWide_TR:      r('furniture', 9, 12),
  deskWide_BL:      r('furniture', 8, 13),
  deskWide_BR:      r('furniture', 9, 13),

  // Small desk
  deskSmall_T:      r('furniture', 10, 12),
  deskSmall_B:      r('furniture', 10, 13),

  // Monitors
  monitorDual:      r('furniture', 12, 12),
  monitorSingle:    r('furniture', 13, 12),

  // Computer tower
  computerTower:    r('furniture', 13, 11),

  // Office chairs
  chairDark_down:   r('furniture', 0, 14),
  chairDark_left:   r('furniture', 1, 14),
  chairDark_right:  r('furniture', 2, 14),
  chairDark_up:     r('furniture', 3, 14),
  chairBrown_down:  r('furniture', 0, 15),
  chairBrown_left:  r('furniture', 1, 15),
  chairBrown_right: r('furniture', 2, 15),
  chairBrown_up:    r('furniture', 3, 15),

  // Potted plants
  plantSmall:       r('furniture', 4, 14),
  plantLarge_T:     r('furniture', 4, 15),
  plantLarge_B:     r('furniture', 4, 16),

  // Meeting/conference table pieces
  tableLong_TL:     r('furniture', 0, 8),
  tableLong_TR:     r('furniture', 1, 8),
  tableLong_ML:     r('furniture', 0, 9),
  tableLong_MR:     r('furniture', 1, 9),
  tableLong_BL:     r('furniture', 0, 10),
  tableLong_BR:     r('furniture', 1, 10),

  // Small table
  tableSmall_TL:    r('furniture', 4, 10),
  tableSmall_TR:    r('furniture', 5, 10),
  tableSmall_BL:    r('furniture', 4, 11),
  tableSmall_BR:    r('furniture', 5, 11),

  // Coffee machine / appliances
  coffeeMachine_T:  r('furniture', 5, 13),
  coffeeMachine_B:  r('furniture', 5, 14),

  // Water cooler
  waterCooler_T:    r('furniture', 13, 15),
  waterCooler_B:    r('furniture', 13, 16),

  // Whiteboard
  whiteboard_TL:    r('furniture', 6, 18),
  whiteboard_TR:    r('furniture', 7, 18),
  whiteboard_BL:    r('furniture', 6, 19),
  whiteboard_BR:    r('furniture', 7, 19),

  // Bookshelf
  bookshelf_TL:     r('furniture', 4, 18),
  bookshelf_TR:     r('furniture', 5, 18),
  bookshelf_BL:     r('furniture', 4, 19),
  bookshelf_BR:     r('furniture', 5, 19),

  // Couch / sofa
  sofaDark_L:       r('furniture', 0, 22),
  sofaDark_M:       r('furniture', 1, 22),
  sofaDark_R:       r('furniture', 2, 22),

  // Server rack
  serverRack_T:     r('furniture', 0, 31),
  serverRack_B:     r('furniture', 0, 32),

  // Keyboard standalone
  keyboard:         r('furniture', 6, 14),

  // Printer
  printer_T:        r('furniture', 6, 28),
  printer_B:        r('furniture', 6, 29),

  // Partition wall
  partition_L:      r('furniture', 0, 35),
  partition_M:      r('furniture', 1, 35),
  partition_R:      r('furniture', 2, 35),
} as const;
