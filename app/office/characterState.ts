import { GridPos } from './pathfinding';

export type CharacterAnimation = 'idle' | 'walking' | 'working' | 'talking';

export interface CharacterState {
  id: string;
  name: string;
  emoji: string;
  role: string;
  color: number;
  apiStatus: 'working' | 'idle' | 'offline';
  animation: CharacterAnimation;
  // Grid position (current)
  gridCol: number;
  gridRow: number;
  // Screen position (interpolated for smooth movement)
  screenX: number;
  screenY: number;
  // Movement
  path: GridPos[];
  pathIndex: number;
  moveProgress: number; // 0-1 between current and next path node
  // Desk position (home)
  deskCol: number;
  deskRow: number;
  // Idle wander
  wanderCooldown: number;
  // Animation
  animFrame: number;
  animTimer: number;
  bounceOffset: number;
  // Visibility
  visible: boolean;
  isAgent: boolean;
  // Extra data from API
  currentTask: string | null;
  lastActivity: string | null;
}

// Movement speed: tiles per second
const WALK_SPEED = 3;

// Character colors
export const CHARACTER_COLORS: Record<string, number> = {
  quint: 0xff6b35,
  corey: 0x4a90d9,
  pixie: 0xd94a8c,
  wally: 0x4ad97a,
  sage: 0x9b59b6,
  bolt: 0xf1c40f,
  wren: 0x85c1e9,
  ruud: 0xa0a0a0,
  roland: 0x909090,
  marijn: 0x909090,
  bas: 0x909090,
};

/**
 * Update a character's state for one frame
 */
export function updateCharacter(char: CharacterState, deltaMs: number): void {
  const dt = deltaMs / 1000;

  // Update animation timer
  char.animTimer += deltaMs;

  if (char.animation === 'walking' && char.path.length > 0) {
    // Move along path
    char.moveProgress += WALK_SPEED * dt;

    while (char.moveProgress >= 1 && char.pathIndex < char.path.length - 1) {
      char.moveProgress -= 1;
      char.pathIndex++;
      char.gridCol = char.path[char.pathIndex].col;
      char.gridRow = char.path[char.pathIndex].row;
    }

    if (char.pathIndex >= char.path.length - 1) {
      // Arrived at destination
      char.moveProgress = 0;
      char.path = [];
      char.pathIndex = 0;
      // Switch to working or idle based on API status
      char.animation = char.apiStatus === 'working' ? 'working' : 'idle';
    }
  } else if (char.animation === 'working') {
    // Bounce animation for working
    char.bounceOffset = Math.sin(char.animTimer / 500) * 2;
    // Animation frame cycling
    char.animFrame = Math.floor(char.animTimer / 300) % 4;
  } else if (char.animation === 'idle') {
    // Subtle breathing
    char.bounceOffset = Math.sin(char.animTimer / 1000) * 1;
    char.animFrame = 0;

    // Wander cooldown
    char.wanderCooldown -= deltaMs;
    if (char.wanderCooldown <= 0) {
      char.wanderCooldown = 5000 + Math.random() * 10000; // 5-15 sec
      // Don't actually wander in v2 — just reset cooldown
      // Wandering will be added when we have proper idle destinations
    }
  }
}

/**
 * Start moving a character to a grid position
 */
export function startMoveTo(char: CharacterState, path: GridPos[]): void {
  if (path.length < 2) return;
  char.path = path;
  char.pathIndex = 0;
  char.moveProgress = 0;
  char.animation = 'walking';
}

/**
 * Get interpolated grid position for smooth rendering
 */
export function getInterpolatedPos(char: CharacterState): { col: number; row: number } {
  if (char.animation !== 'walking' || char.path.length === 0 || char.pathIndex >= char.path.length - 1) {
    return { col: char.gridCol, row: char.gridRow };
  }

  const current = char.path[char.pathIndex];
  const next = char.path[char.pathIndex + 1];
  const t = Math.min(char.moveProgress, 1);

  return {
    col: current.col + (next.col - current.col) * t,
    row: current.row + (next.row - current.row) * t,
  };
}
