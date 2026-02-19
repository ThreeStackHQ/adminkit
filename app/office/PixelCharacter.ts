import * as PIXI from 'pixi.js';

const PX = 2; // pixel scale — each "pixel" is 2x2 screen pixels

/**
 * Draw a pixel-art character using Graphics primitives.
 * Each character has a unique color scheme.
 * Returns a container with the drawn character.
 */
export function drawPixelCharacter(
  color: number,
  skinTone: number = 0xf0c8a0,
  hairColor: number = 0x3a2a1a,
  frame: 'idle' | 'walk1' | 'walk2' | 'work' = 'idle'
): PIXI.Graphics {
  const g = new PIXI.Graphics();

  // Helper to draw a pixel
  const px = (x: number, y: number, c: number) => {
    g.rect(x * PX, y * PX, PX, PX);
    g.fill({ color: c });
  };

  // Darker shade of main color
  const dark = darken(color, 0.3);
  const light = lighten(color, 0.2);

  // --- Hair (rows 0-2) ---
  for (let x = 2; x <= 5; x++) px(x, 0, hairColor);
  for (let x = 1; x <= 6; x++) px(x, 1, hairColor);

  // --- Head (rows 2-5) ---
  for (let x = 2; x <= 5; x++) px(x, 2, skinTone);
  px(1, 3, skinTone); px(6, 3, skinTone);
  for (let x = 1; x <= 6; x++) px(x, 3, skinTone);
  // Eyes
  px(2, 3, 0x222222); px(5, 3, 0x222222);
  // Mouth
  px(3, 4, 0xd09080); px(4, 4, 0xd09080);
  for (let x = 2; x <= 5; x++) px(x, 5, skinTone);

  // --- Body (rows 6-11) ---
  // Shirt
  for (let x = 1; x <= 6; x++) px(x, 6, color);
  for (let x = 0; x <= 7; x++) px(x, 7, color);
  for (let x = 0; x <= 7; x++) px(x, 8, color);
  for (let x = 1; x <= 6; x++) px(x, 9, dark);
  for (let x = 1; x <= 6; x++) px(x, 10, dark);

  // Arms depend on frame
  if (frame === 'work') {
    // Arms forward (typing)
    px(0, 7, skinTone); px(7, 7, skinTone);
    px(-1, 8, skinTone); px(8, 8, skinTone);
  } else if (frame === 'walk1') {
    // Left arm forward, right back
    px(0, 7, skinTone); px(7, 8, skinTone);
  } else if (frame === 'walk2') {
    // Right arm forward, left back
    px(0, 8, skinTone); px(7, 7, skinTone);
  } else {
    // Idle — arms at sides
    px(0, 8, skinTone); px(7, 8, skinTone);
    px(0, 9, skinTone); px(7, 9, skinTone);
  }

  // Belt
  for (let x = 1; x <= 6; x++) px(x, 11, 0x2a2a2a);

  // --- Legs (rows 12-15) ---
  const legColor = 0x2a3a5a; // dark jeans
  if (frame === 'walk1') {
    // Left leg forward
    px(2, 12, legColor); px(3, 12, legColor); px(4, 12, legColor); px(5, 12, legColor);
    px(1, 13, legColor); px(2, 13, legColor); px(5, 13, legColor); px(6, 13, legColor);
    px(1, 14, legColor); px(2, 14, legColor); px(5, 14, legColor); px(6, 14, legColor);
    px(0, 15, 0x1a1a1a); px(1, 15, 0x1a1a1a); px(5, 15, 0x1a1a1a); px(6, 15, 0x1a1a1a);
  } else if (frame === 'walk2') {
    px(2, 12, legColor); px(3, 12, legColor); px(4, 12, legColor); px(5, 12, legColor);
    px(2, 13, legColor); px(3, 13, legColor); px(4, 13, legColor); px(5, 13, legColor);
    px(2, 14, legColor); px(3, 14, legColor); px(4, 14, legColor); px(5, 14, legColor);
    px(2, 15, 0x1a1a1a); px(3, 15, 0x1a1a1a); px(4, 15, 0x1a1a1a); px(5, 15, 0x1a1a1a);
  } else {
    // Standing
    px(2, 12, legColor); px(3, 12, legColor); px(4, 12, legColor); px(5, 12, legColor);
    px(2, 13, legColor); px(3, 13, legColor); px(4, 13, legColor); px(5, 13, legColor);
    px(1, 14, legColor); px(2, 14, legColor); px(5, 14, legColor); px(6, 14, legColor);
    // Shoes
    px(0, 15, 0x1a1a1a); px(1, 15, 0x1a1a1a); px(2, 15, 0x1a1a1a);
    px(5, 15, 0x1a1a1a); px(6, 15, 0x1a1a1a); px(7, 15, 0x1a1a1a);
  }

  // Center the sprite
  g.pivot.set(4 * PX, 8 * PX);

  return g;
}

// Character-specific accents
export const CHARACTER_STYLES: Record<string, {
  color: number;
  skinTone?: number;
  hairColor?: number;
}> = {
  quint: { color: 0xff6b35, hairColor: 0x222222 },          // Orange shirt, dark hair
  corey: { color: 0x4a90d9, hairColor: 0x3a2a1a },          // Blue shirt
  pixie: { color: 0xd94a8c, skinTone: 0xf0c8a0, hairColor: 0xd4a030 }, // Pink, blonde
  wally: { color: 0x4ad97a, hairColor: 0x1a1a1a },          // Green shirt
  sage: { color: 0x9b59b6, hairColor: 0x4a3a2a },           // Purple
  bolt: { color: 0xf1c40f, hairColor: 0x2a1a0a },           // Yellow
  wren: { color: 0x85c1e9, hairColor: 0x6a4a3a },           // Light blue
  ruud: { color: 0x808080, hairColor: 0x2a1a0a },           // Gray
  roland: { color: 0x707070, hairColor: 0x3a2a1a },
  marijn: { color: 0x707070, hairColor: 0x4a3a2a },
  bas: { color: 0x707070, hairColor: 0x2a2a2a },
};

function darken(color: number, amount: number): number {
  const r = Math.max(0, ((color >> 16) & 0xff) * (1 - amount));
  const g = Math.max(0, ((color >> 8) & 0xff) * (1 - amount));
  const b = Math.max(0, (color & 0xff) * (1 - amount));
  return (Math.floor(r) << 16) | (Math.floor(g) << 8) | Math.floor(b);
}

function lighten(color: number, amount: number): number {
  const r = Math.min(255, ((color >> 16) & 0xff) * (1 + amount));
  const g = Math.min(255, ((color >> 8) & 0xff) * (1 + amount));
  const b = Math.min(255, (color & 0xff) * (1 + amount));
  return (Math.floor(r) << 16) | (Math.floor(g) << 8) | Math.floor(b);
}
