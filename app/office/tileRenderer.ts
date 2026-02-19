import * as PIXI from 'pixi.js';
import { TileType, GRID_COLS, GRID_ROWS } from './tilemap';
import {
  NATIVE_TILE,
  DISPLAY_SCALE,
  TILE_PX,
  ROOM_TILES,
  FURNITURE_TILES,
  TileRect,
} from './tileAtlas';

export { TILE_PX } from './tileAtlas';

/**
 * Load the LimeZu spritesheet textures and render the office tilemap.
 * Uses real pixel art sprites instead of programmatic Graphics.
 */

// Texture cache
let roomTexture: PIXI.Texture | null = null;
let furnitureTexture: PIXI.Texture | null = null;

function ensureTextures(): { room: PIXI.Texture; furniture: PIXI.Texture } {
  if (!roomTexture) {
    roomTexture = PIXI.Texture.from('/office/room-builder.png');
    roomTexture.source.scaleMode = 'nearest';
  }
  if (!furnitureTexture) {
    furnitureTexture = PIXI.Texture.from('/office/furniture.png');
    furnitureTexture.source.scaleMode = 'nearest';
  }
  return { room: roomTexture, furniture: furnitureTexture };
}

function spriteFrom(rect: TileRect, textures: { room: PIXI.Texture; furniture: PIXI.Texture }): PIXI.Sprite {
  const base = rect.sheet === 'room' ? textures.room : textures.furniture;
  const frame = new PIXI.Rectangle(rect.x, rect.y, rect.w, rect.h);
  const tex = new PIXI.Texture({ source: base.source, frame });
  const sprite = new PIXI.Sprite(tex);
  sprite.scale.set(DISPLAY_SCALE);
  return sprite;
}

function placeSprite(
  container: PIXI.Container,
  rect: TileRect,
  textures: { room: PIXI.Texture; furniture: PIXI.Texture },
  col: number,
  row: number,
): PIXI.Sprite {
  const sprite = spriteFrom(rect, textures);
  sprite.x = col * TILE_PX;
  sprite.y = row * TILE_PX;
  container.addChild(sprite);
  return sprite;
}

/**
 * Render the full office map using LimeZu tiles.
 */
export function renderRichTilemap(grid: TileType[][]): PIXI.Container {
  const container = new PIXI.Container();
  const textures = ensureTextures();

  // ─── Layer 1: Floor ───
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile === TileType.EMPTY) continue;

      // All non-empty tiles get a floor underneath
      // Use gray floor for HQ, lavender for ThreeStack Labs
      const inLabs = row >= 16 && col >= 11;
      let floorRect: TileRect;
      const variant = (row + col) % 2;

      if (inLabs) {
        floorRect = variant === 0 ? ROOM_TILES.floorLav_A : ROOM_TILES.floorLav_B;
      } else {
        floorRect = variant === 0 ? ROOM_TILES.floorGray_A : ROOM_TILES.floorGray_B;
      }

      placeSprite(container, floorRect, textures, col, row);
    }
  }

  // ─── Layer 2: Walls ───
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];

      if (tile === TileType.WALL) {
        // Determine which wall tile to use based on neighbors
        const below = row + 1 < GRID_ROWS ? grid[row + 1][col] : TileType.EMPTY;
        if (below !== TileType.WALL && below !== TileType.EMPTY) {
          // This wall has floor below it — show front face
          placeSprite(container, ROOM_TILES.wallFront_gray, textures, col, row);
        } else {
          // Top/side of wall — show brick texture
          placeSprite(container, ROOM_TILES.wallBrick_gray, textures, col, row);
        }
      }

      if (tile === TileType.GLASS_WALL) {
        // Glass wall overlay (use the wall panel tiles for a translucent look)
        const s = placeSprite(container, ROOM_TILES.wallPanel_A, textures, col, row);
        s.alpha = 0.5;
        s.tint = 0x6688aa;
      }
    }
  }

  // ─── Layer 3: Furniture ───
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];

      switch (tile) {
        case TileType.DESK:
          placeSprite(container, FURNITURE_TILES.deskSmall_T, textures, col, row);
          break;

        case TileType.MEETING_TABLE:
          // Use table pieces based on position within the table block
          placeSprite(container, FURNITURE_TILES.tableSmall_TL, textures, col, row);
          break;

        case TileType.COFFEE_MACHINE:
          placeSprite(container, FURNITURE_TILES.coffeeMachine_T, textures, col, row);
          break;

        case TileType.WHITEBOARD:
          placeSprite(container, FURNITURE_TILES.whiteboard_TL, textures, col, row);
          break;
      }
    }
  }

  // ─── Layer 4: Decorations (placed at specific coords) ───
  // Chairs at desks
  const chairPositions = [
    { col: 4, row: 4, rect: FURNITURE_TILES.chairDark_up },   // Quint
    { col: 8, row: 4, rect: FURNITURE_TILES.chairDark_up },   // Corey
    { col: 12, row: 4, rect: FURNITURE_TILES.chairBrown_up },  // Pixie
    { col: 4, row: 11, rect: FURNITURE_TILES.chairDark_up },  // Wally
    { col: 14, row: 20, rect: FURNITURE_TILES.chairDark_up }, // Sage
    { col: 19, row: 20, rect: FURNITURE_TILES.chairDark_up }, // Bolt
    { col: 24, row: 20, rect: FURNITURE_TILES.chairBrown_up }, // Wren
  ];
  for (const cp of chairPositions) {
    placeSprite(container, cp.rect, textures, cp.col, cp.row);
  }

  // Plants in corners
  placeSprite(container, FURNITURE_TILES.plantSmall, textures, 1, 1);
  placeSprite(container, FURNITURE_TILES.plantSmall, textures, 18, 1);
  placeSprite(container, FURNITURE_TILES.plantSmall, textures, 1, 14);
  placeSprite(container, FURNITURE_TILES.plantSmall, textures, 12, 17);
  placeSprite(container, FURNITURE_TILES.plantSmall, textures, 30, 17);

  // Bookshelf along top wall in HQ
  placeSprite(container, FURNITURE_TILES.bookshelf_TL, textures, 14, 1);
  placeSprite(container, FURNITURE_TILES.bookshelf_TR, textures, 15, 1);

  // Printer near Wally
  placeSprite(container, FURNITURE_TILES.printer_T, textures, 7, 10);

  // Water cooler
  placeSprite(container, FURNITURE_TILES.waterCooler_T, textures, 17, 12);

  // Server rack in ThreeStack Labs
  placeSprite(container, FURNITURE_TILES.serverRack_T, textures, 12, 18);
  placeSprite(container, FURNITURE_TILES.serverRack_T, textures, 12, 19);

  // Sofa in HQ lobby area
  placeSprite(container, FURNITURE_TILES.sofaDark_L, textures, 14, 12);
  placeSprite(container, FURNITURE_TILES.sofaDark_M, textures, 15, 12);
  placeSprite(container, FURNITURE_TILES.sofaDark_R, textures, 16, 12);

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
  container.addChild(hqLabel);

  const tsLabel = new PIXI.Text({
    text: '🧪 ThreeStack Labs',
    style: { ...labelStyle, fill: 0xccaadd },
  });
  tsLabel.x = 14 * TILE_PX;
  tsLabel.y = 16.2 * TILE_PX;
  container.addChild(tsLabel);

  return container;
}
