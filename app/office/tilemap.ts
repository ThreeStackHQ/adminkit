import * as PIXI from 'pixi.js';

// Isometric tile dimensions
export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
export const GRID_COLS = 32;
export const GRID_ROWS = 24;

// Convert grid (col, row) to isometric screen (x, y)
export function gridToIso(col: number, row: number): { x: number; y: number } {
  return {
    x: (col - row) * (TILE_WIDTH / 2),
    y: (col + row) * (TILE_HEIGHT / 2),
  };
}

// Convert screen (x, y) back to grid (col, row)
export function isoToGrid(screenX: number, screenY: number): { col: number; row: number } {
  const col = Math.floor((screenX / (TILE_WIDTH / 2) + screenY / (TILE_HEIGHT / 2)) / 2);
  const row = Math.floor((screenY / (TILE_HEIGHT / 2) - screenX / (TILE_WIDTH / 2)) / 2);
  return { col, row };
}

// Tile types
export enum TileType {
  FLOOR = 0,
  WALL = 1,
  DESK = 2,
  MEETING_TABLE = 3,
  COFFEE_MACHINE = 4,
  WHITEBOARD = 5,
  GLASS_WALL = 6,
  EMPTY = 7,
}

// Whether a tile blocks movement
export function isWalkable(tile: TileType): boolean {
  return tile === TileType.FLOOR;
}

// Color scheme
const TILE_COLORS: Record<TileType, { fill: number; alpha: number; stroke?: number }> = {
  [TileType.FLOOR]: { fill: 0x1e1e2e, alpha: 1, stroke: 0x2a2a3e },
  [TileType.WALL]: { fill: 0x3a3a4a, alpha: 1, stroke: 0x4a4a5a },
  [TileType.DESK]: { fill: 0x2a3a5a, alpha: 1, stroke: 0x3a4a6a },
  [TileType.MEETING_TABLE]: { fill: 0x3a3a4a, alpha: 1, stroke: 0x4a4a5a },
  [TileType.COFFEE_MACHINE]: { fill: 0x5a3a2a, alpha: 1, stroke: 0x6a4a3a },
  [TileType.WHITEBOARD]: { fill: 0xd0d0d0, alpha: 0.9, stroke: 0xe0e0e0 },
  [TileType.GLASS_WALL]: { fill: 0x6a4a6a, alpha: 0.4, stroke: 0x8a6a8a },
  [TileType.EMPTY]: { fill: 0x0a0a0a, alpha: 0 },
};

// Build the office grid
export function buildOfficeGrid(): TileType[][] {
  const grid: TileType[][] = Array.from({ length: GRID_ROWS }, () =>
    Array(GRID_COLS).fill(TileType.EMPTY)
  );

  // === CodeVier HQ (rows 1-14, cols 1-18) ===
  // Floor
  for (let r = 1; r <= 14; r++) {
    for (let c = 1; c <= 18; c++) {
      grid[r][c] = TileType.FLOOR;
    }
  }
  // Walls (top + left + right + bottom border of HQ)
  for (let c = 0; c <= 19; c++) { grid[0][c] = TileType.WALL; grid[15][c] = TileType.WALL; }
  for (let r = 0; r <= 15; r++) { grid[r][0] = TileType.WALL; grid[r][19] = TileType.WALL; }

  // Desks — Quint, Corey, Pixie (row 3)
  grid[3][4] = TileType.DESK;  grid[3][5] = TileType.DESK;   // Quint
  grid[3][8] = TileType.DESK;  grid[3][9] = TileType.DESK;   // Corey
  grid[3][12] = TileType.DESK; grid[3][13] = TileType.DESK;  // Pixie

  // Wally desk (row 10)
  grid[10][4] = TileType.DESK; grid[10][5] = TileType.DESK;

  // Meeting table (rows 7-9, cols 8-12)
  for (let r = 7; r <= 9; r++) {
    for (let c = 8; c <= 12; c++) {
      grid[r][c] = TileType.MEETING_TABLE;
    }
  }

  // Coffee machine (row 12, col 16)
  grid[12][16] = TileType.COFFEE_MACHINE;
  grid[12][17] = TileType.COFFEE_MACHINE;

  // === ThreeStack Labs (rows 16-23, cols 12-30) ===
  // Glass walls
  for (let c = 11; c <= 31; c++) { grid[16][c] = TileType.GLASS_WALL; grid[23][c] = TileType.GLASS_WALL; }
  for (let r = 16; r <= 23; r++) { grid[r][11] = TileType.GLASS_WALL; grid[r][31] = TileType.GLASS_WALL; }
  // Door opening
  grid[16][20] = TileType.FLOOR; grid[16][21] = TileType.FLOOR;

  // Floor
  for (let r = 17; r <= 22; r++) {
    for (let c = 12; c <= 30; c++) {
      grid[r][c] = TileType.FLOOR;
    }
  }

  // Desks — Sage, Bolt, Wren (row 19)
  grid[19][14] = TileType.DESK; grid[19][15] = TileType.DESK; // Sage
  grid[19][19] = TileType.DESK; grid[19][20] = TileType.DESK; // Bolt
  grid[19][24] = TileType.DESK; grid[19][25] = TileType.DESK; // Wren

  // Whiteboard (row 21, cols 27-29)
  grid[21][27] = TileType.WHITEBOARD;
  grid[21][28] = TileType.WHITEBOARD;
  grid[21][29] = TileType.WHITEBOARD;

  // Team member standing areas (row 6, open floor in HQ)
  // These are just floor — team members stand here

  return grid;
}

// Character desk positions (where they sit — the floor tile IN FRONT of their desk)
export const DESK_POSITIONS: Record<string, { col: number; row: number }> = {
  quint: { col: 4, row: 4 },
  corey: { col: 8, row: 4 },
  pixie: { col: 12, row: 4 },
  wally: { col: 4, row: 11 },
  sage: { col: 14, row: 20 },
  bolt: { col: 19, row: 20 },
  wren: { col: 24, row: 20 },
  // Team members — open area in HQ
  ruud: { col: 6, row: 6 },
  roland: { col: 9, row: 6 },
  marijn: { col: 12, row: 6 },
  bas: { col: 15, row: 6 },
};

// Points of interest
export const POI = {
  coffee: { col: 16, row: 13 },
  meetingTable: { col: 10, row: 8 },
  whiteboard: { col: 28, row: 22 },
  entrance: { col: 10, row: 14 },
  threeStackDoor: { col: 20, row: 17 },
};

// Render the tilemap to a Pixi container
export function renderTilemap(grid: TileType[][]): PIXI.Container {
  const container = new PIXI.Container();

  // Center offset so the isometric map looks centered
  const offsetX = GRID_ROWS * (TILE_WIDTH / 2);
  const offsetY = 40;

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile === TileType.EMPTY) continue;

      const colors = TILE_COLORS[tile];
      const { x, y } = gridToIso(col, row);

      const g = new PIXI.Graphics();

      // Draw isometric diamond
      const points = [
        x + offsetX, y + offsetY - TILE_HEIGHT / 2,    // top
        x + offsetX + TILE_WIDTH / 2, y + offsetY,     // right
        x + offsetX, y + offsetY + TILE_HEIGHT / 2,    // bottom
        x + offsetX - TILE_WIDTH / 2, y + offsetY,     // left
      ];

      g.poly(points);
      g.fill({ color: colors.fill, alpha: colors.alpha });
      if (colors.stroke) {
        g.poly(points);
        g.stroke({ color: colors.stroke, width: 0.5, alpha: 0.5 });
      }

      // Add height for furniture
      if (tile === TileType.DESK || tile === TileType.MEETING_TABLE || tile === TileType.COFFEE_MACHINE || tile === TileType.WHITEBOARD) {
        const height = tile === TileType.WHITEBOARD ? 20 : tile === TileType.COFFEE_MACHINE ? 15 : 8;
        const topPoints = [
          x + offsetX, y + offsetY - TILE_HEIGHT / 2 - height,
          x + offsetX + TILE_WIDTH / 2, y + offsetY - height,
          x + offsetX, y + offsetY + TILE_HEIGHT / 2 - height,
          x + offsetX - TILE_WIDTH / 2, y + offsetY - height,
        ];
        g.poly(topPoints);
        g.fill({ color: colors.fill, alpha: colors.alpha });
        g.stroke({ color: colors.stroke ?? colors.fill, width: 0.5 });

        // Left face
        const leftFace = [
          x + offsetX - TILE_WIDTH / 2, y + offsetY - height,
          x + offsetX, y + offsetY + TILE_HEIGHT / 2 - height,
          x + offsetX, y + offsetY + TILE_HEIGHT / 2,
          x + offsetX - TILE_WIDTH / 2, y + offsetY,
        ];
        g.poly(leftFace);
        g.fill({ color: colors.fill - 0x101010, alpha: colors.alpha });

        // Right face
        const rightFace = [
          x + offsetX + TILE_WIDTH / 2, y + offsetY - height,
          x + offsetX, y + offsetY + TILE_HEIGHT / 2 - height,
          x + offsetX, y + offsetY + TILE_HEIGHT / 2,
          x + offsetX + TILE_WIDTH / 2, y + offsetY,
        ];
        g.poly(rightFace);
        g.fill({ color: colors.fill - 0x080808, alpha: colors.alpha });
      }

      container.addChild(g);
    }
  }

  // Zone labels
  const hqLabel = new PIXI.Text({ text: '🏢 CodeVier HQ', style: { fontSize: 18, fill: 0x8888aa, fontFamily: 'monospace' } });
  const hqPos = gridToIso(2, 1);
  hqLabel.x = hqPos.x + offsetX - 30;
  hqLabel.y = hqPos.y + offsetY - 25;
  container.addChild(hqLabel);

  const tsLabel = new PIXI.Text({ text: '🧪 ThreeStack Labs', style: { fontSize: 18, fill: 0xaa88aa, fontFamily: 'monospace' } });
  const tsPos = gridToIso(14, 17);
  tsLabel.x = tsPos.x + offsetX - 30;
  tsLabel.y = tsPos.y + offsetY - 25;
  container.addChild(tsLabel);

  return container;
}
