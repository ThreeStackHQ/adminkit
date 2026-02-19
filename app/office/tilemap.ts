import * as PIXI from 'pixi.js';

// Isometric tile dimensions
export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
export const GRID_COLS = 26;
export const GRID_ROWS = 22;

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

// Build the office grid — 26×22, 4 rooms in one building
export function buildOfficeGrid(): TileType[][] {
  const grid: TileType[][] = Array.from({ length: GRID_ROWS }, () =>
    Array(GRID_COLS).fill(TileType.EMPTY)
  );

  // All interior = floor
  for (let r = 2; r <= 20; r++) {
    for (let c = 1; c <= 24; c++) {
      grid[r][c] = TileType.FLOOR;
    }
  }

  // Outer walls (top 2 rows for wall height)
  for (let c = 0; c < 26; c++) { grid[0][c] = TileType.WALL; grid[1][c] = TileType.WALL; grid[21][c] = TileType.WALL; }
  for (let r = 0; r < 22; r++) { grid[r][0] = TileType.WALL; grid[r][25] = TileType.WALL; }

  // Horizontal divider (row 11) with 2 doorways
  for (let c = 0; c < 26; c++) grid[11][c] = TileType.WALL;
  grid[11][6] = TileType.FLOOR; grid[11][7] = TileType.FLOOR;
  grid[11][18] = TileType.FLOOR; grid[11][19] = TileType.FLOOR;

  // Vertical divider (col 13) with 2 doorways
  for (let r = 0; r < 22; r++) grid[r][13] = TileType.WALL;
  grid[5][13] = TileType.FLOOR; grid[6][13] = TileType.FLOOR;
  grid[15][13] = TileType.FLOOR; grid[16][13] = TileType.FLOOR;

  // Furniture tiles (for collision/pathfinding only — visuals come from PNG)
  // Room 1: Open Office desks
  grid[5][2] = TileType.DESK; grid[5][3] = TileType.DESK;   // Quint
  grid[5][5] = TileType.DESK; grid[5][6] = TileType.DESK;   // Corey
  grid[5][8] = TileType.DESK; grid[5][9] = TileType.DESK;   // Pixie
  grid[8][2] = TileType.DESK; grid[8][3] = TileType.DESK;   // Wally

  // Room 2: Meeting table
  for (let r = 6; r <= 8; r++) {
    for (let c = 17; c <= 20; c++) {
      grid[r][c] = TileType.MEETING_TABLE;
    }
  }

  // Room 3: Coffee machine
  grid[13][4] = TileType.COFFEE_MACHINE;

  // Room 4: Labs desks
  grid[16][15] = TileType.DESK; grid[16][16] = TileType.DESK; // Sage
  grid[16][18] = TileType.DESK; grid[16][19] = TileType.DESK; // Bolt
  grid[16][21] = TileType.DESK; grid[16][22] = TileType.DESK; // Wren

  return grid;
}

// Character desk positions (floor tile where they sit)
export const DESK_POSITIONS: Record<string, { col: number; row: number }> = {
  // Room 1: Open Office
  quint: { col: 2, row: 6 },
  corey: { col: 5, row: 6 },
  pixie: { col: 8, row: 6 },
  wally: { col: 2, row: 9 },
  // Room 2: Conference (team members)
  ruud: { col: 16, row: 7 },
  roland: { col: 21, row: 7 },
  marijn: { col: 18, row: 5 },
  bas: { col: 18, row: 10 },
  // Room 4: ThreeStack Labs
  sage: { col: 15, row: 17 },
  bolt: { col: 18, row: 17 },
  wren: { col: 21, row: 17 },
};

// Points of interest
export const POI = {
  coffee: { col: 4, row: 14 },
  meetingTable: { col: 18, row: 7 },
  whiteboard: { col: 19, row: 14 },
  entrance: { col: 6, row: 11 },
  threeStackDoor: { col: 15, row: 15 },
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
