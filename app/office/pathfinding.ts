import { TileType, isWalkable, GRID_COLS, GRID_ROWS } from './tilemap';

interface Node {
  col: number;
  row: number;
  g: number;
  h: number;
  f: number;
  parent: Node | null;
}

function heuristic(a: { col: number; row: number }, b: { col: number; row: number }): number {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

function nodeKey(col: number, row: number): string {
  return `${col},${row}`;
}

const NEIGHBORS = [
  { dc: 0, dr: -1 }, // up
  { dc: 0, dr: 1 },  // down
  { dc: -1, dr: 0 }, // left
  { dc: 1, dr: 0 },  // right
];

export interface GridPos {
  col: number;
  row: number;
}

/**
 * A* pathfinding on the office grid.
 * Returns array of grid positions from start to end (inclusive), or empty array if no path.
 */
export function findPath(
  grid: TileType[][],
  start: GridPos,
  end: GridPos
): GridPos[] {
  // If start or end is out of bounds, return empty
  if (
    start.row < 0 || start.row >= GRID_ROWS || start.col < 0 || start.col >= GRID_COLS ||
    end.row < 0 || end.row >= GRID_ROWS || end.col < 0 || end.col >= GRID_COLS
  ) {
    return [];
  }

  // If end is not walkable, find nearest walkable tile
  if (!isWalkable(grid[end.row][end.col])) {
    const nearest = findNearestWalkable(grid, end);
    if (!nearest) return [];
    end = nearest;
  }

  const openSet: Node[] = [];
  const closedSet = new Set<string>();

  const startNode: Node = {
    col: start.col,
    row: start.row,
    g: 0,
    h: heuristic(start, end),
    f: heuristic(start, end),
    parent: null,
  };

  openSet.push(startNode);

  let iterations = 0;
  const maxIterations = 2000;

  while (openSet.length > 0 && iterations < maxIterations) {
    iterations++;

    // Find node with lowest f
    let lowestIdx = 0;
    for (let i = 1; i < openSet.length; i++) {
      if (openSet[i].f < openSet[lowestIdx].f) lowestIdx = i;
    }
    const current = openSet[lowestIdx];

    // Reached the end
    if (current.col === end.col && current.row === end.row) {
      const path: GridPos[] = [];
      let node: Node | null = current;
      while (node) {
        path.unshift({ col: node.col, row: node.row });
        node = node.parent;
      }
      return path;
    }

    openSet.splice(lowestIdx, 1);
    closedSet.add(nodeKey(current.col, current.row));

    // Check neighbors
    for (const { dc, dr } of NEIGHBORS) {
      const nc = current.col + dc;
      const nr = current.row + dr;

      if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
      if (closedSet.has(nodeKey(nc, nr))) continue;
      if (!isWalkable(grid[nr][nc])) continue;

      const g = current.g + 1;
      const h = heuristic({ col: nc, row: nr }, end);
      const f = g + h;

      // Check if already in open set with better g
      const existing = openSet.find(n => n.col === nc && n.row === nr);
      if (existing && existing.g <= g) continue;

      if (existing) {
        existing.g = g;
        existing.h = h;
        existing.f = f;
        existing.parent = current;
      } else {
        openSet.push({ col: nc, row: nr, g, h, f, parent: current });
      }
    }
  }

  return []; // No path found
}

function findNearestWalkable(grid: TileType[][], pos: GridPos): GridPos | null {
  for (let radius = 1; radius <= 5; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        const r = pos.row + dr;
        const c = pos.col + dc;
        if (r >= 0 && r < GRID_ROWS && c >= 0 && c < GRID_COLS && isWalkable(grid[r][c])) {
          return { col: c, row: r };
        }
      }
    }
  }
  return null;
}
