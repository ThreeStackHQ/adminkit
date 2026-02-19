import * as PIXI from 'pixi.js';
import { TILE_PX } from './tileRenderer';

/**
 * RPG Maker-style top-down character sprites.
 * ¾ view: we see the top of the head and the front of the body.
 * Each character is ~16x20 pixels, drawn at TILE_PX scale.
 *
 * Frame system: idle, walk1, walk2, work (typing at desk)
 */

const SCALE = TILE_PX / 16; // Each "sprite pixel" = 2 screen pixels

// Per-character color config
export const CHARACTER_STYLES: Record<string, CharacterStyle> = {
  quint:  { shirt: 0xff6b35, pants: 0x2a2a42, hair: 0x1a1a2a, skin: 0xf0c8a0, hairStyle: 'short', accent: 0xff8855 },
  corey:  { shirt: 0x4a90d9, pants: 0x2a3a52, hair: 0x3a2a1a, skin: 0xe8c098, hairStyle: 'short', accent: 0x5aa0e9 },
  pixie:  { shirt: 0xd94a8c, pants: 0x2a2a42, hair: 0xd4a030, skin: 0xf0c8a0, hairStyle: 'long', accent: 0xe95a9c },
  wally:  { shirt: 0x4ad97a, pants: 0x2a3a42, hair: 0x1a1a1a, skin: 0xd0a880, hairStyle: 'short', accent: 0x5ae98a },
  sage:   { shirt: 0x9b59b6, pants: 0x2a2a42, hair: 0x4a3a2a, skin: 0xe8c098, hairStyle: 'medium', accent: 0xab69c6 },
  bolt:   { shirt: 0xf1c40f, pants: 0x2a2a3a, hair: 0x2a1a0a, skin: 0xf0c8a0, hairStyle: 'short', accent: 0xffd420 },
  wren:   { shirt: 0x85c1e9, pants: 0x2a3a52, hair: 0x6a4a3a, skin: 0xe8c098, hairStyle: 'medium', accent: 0x95d1f9 },
  ruud:   { shirt: 0x555568, pants: 0x2a2a3a, hair: 0x2a1a0a, skin: 0xf0c8a0, hairStyle: 'short', accent: 0x656578 },
  roland: { shirt: 0x5a5a6a, pants: 0x2a2a3a, hair: 0x3a2a1a, skin: 0xe0b888, hairStyle: 'short', accent: 0x6a6a7a },
  marijn: { shirt: 0x5a6a5a, pants: 0x2a2a3a, hair: 0x4a3a2a, skin: 0xf0c8a0, hairStyle: 'medium', accent: 0x6a7a6a },
  bas:    { shirt: 0x6a5a5a, pants: 0x2a2a3a, hair: 0x2a2a2a, skin: 0xd8b890, hairStyle: 'short', accent: 0x7a6a6a },
};

interface CharacterStyle {
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  hairStyle: 'short' | 'medium' | 'long';
  accent: number;
}

function darken(c: number, amt: number): number {
  const r = Math.max(0, ((c >> 16) & 0xff) * (1 - amt));
  const g = Math.max(0, ((c >> 8) & 0xff) * (1 - amt));
  const b = Math.max(0, (c & 0xff) * (1 - amt));
  return (Math.floor(r) << 16) | (Math.floor(g) << 8) | Math.floor(b);
}

function lighten(c: number, amt: number): number {
  const r = Math.min(255, ((c >> 16) & 0xff) * (1 + amt));
  const g = Math.min(255, ((c >> 8) & 0xff) * (1 + amt));
  const b = Math.min(255, (c & 0xff) * (1 + amt));
  return (Math.floor(r) << 16) | (Math.floor(g) << 8) | Math.floor(b);
}

export type AnimFrame = 'idle' | 'walk1' | 'walk2' | 'work';

/**
 * Draw a character. Returns a PIXI.Graphics positioned at (0,0).
 * Character is drawn centered so (0,0) is the feet position.
 */
export function drawPixelCharacter(style: CharacterStyle, frame: AnimFrame = 'idle'): PIXI.Graphics {
  const g = new PIXI.Graphics();
  const s = SCALE;

  // Helper to draw a sprite pixel
  const p = (x: number, y: number, c: number, a = 1) => {
    g.rect(x * s, y * s, s, s);
    g.fill({ color: c, alpha: a });
  };

  const shirtDark = darken(style.shirt, 0.25);
  const shirtLight = lighten(style.shirt, 0.15);
  const skinDark = darken(style.skin, 0.15);
  const hairDark = darken(style.hair, 0.2);
  const pantsDark = darken(style.pants, 0.2);

  // === Shadow on ground ===
  g.ellipse(8 * s, 19 * s, 5 * s, 2 * s);
  g.fill({ color: 0x000000, alpha: 0.25 });

  // Walking offsets
  const legOffL = frame === 'walk1' ? -1 : frame === 'walk2' ? 1 : 0;
  const legOffR = frame === 'walk1' ? 1 : frame === 'walk2' ? -1 : 0;
  const armOffL = frame === 'walk1' ? 1 : frame === 'walk2' ? -1 : 0;
  const armOffR = frame === 'walk1' ? -1 : frame === 'walk2' ? 1 : 0;
  const bodyBob = (frame === 'walk1' || frame === 'walk2') ? -0.5 : 0;

  const by = bodyBob; // body Y offset for walking bob

  // === Shoes ===
  p(4, 18 + legOffL, 0x1a1a2a); p(5, 18 + legOffL, 0x1a1a2a);
  p(10, 18 + legOffR, 0x1a1a2a); p(11, 18 + legOffR, 0x1a1a2a);

  // === Pants / Legs ===
  p(5, 16 + legOffL + by, style.pants); p(5, 17 + legOffL, style.pants);
  p(10, 16 + legOffR + by, style.pants); p(10, 17 + legOffR, style.pants);
  // Belt area
  for (let x = 5; x <= 10; x++) p(x, 15 + by, pantsDark);

  // === Shirt / Torso ===
  for (let x = 4; x <= 11; x++) p(x, 11 + by, style.shirt);
  for (let x = 4; x <= 11; x++) p(x, 12 + by, style.shirt);
  for (let x = 5; x <= 10; x++) p(x, 13 + by, shirtDark);
  for (let x = 5; x <= 10; x++) p(x, 14 + by, shirtDark);
  // Shirt highlight
  p(6, 11 + by, shirtLight, 0.5);
  p(7, 11 + by, shirtLight, 0.3);
  // Collar
  p(7, 10 + by, style.shirt); p(8, 10 + by, style.shirt);

  // === Arms ===
  if (frame === 'work') {
    // Arms forward (typing)
    p(3, 12 + by, style.skin); p(2, 13 + by, style.skin);
    p(12, 12 + by, style.skin); p(13, 13 + by, style.skin);
    // Sleeves
    p(3, 11 + by, style.shirt); p(12, 11 + by, style.shirt);
  } else {
    // Arms at sides / swinging
    p(3, 12 + armOffL + by, style.shirt);
    p(3, 13 + armOffL + by, style.skin);
    p(12, 12 + armOffR + by, style.shirt);
    p(12, 13 + armOffR + by, style.skin);
  }

  // === Head ===
  // Neck
  p(7, 9 + by, style.skin); p(8, 9 + by, style.skin);
  // Face
  for (let x = 5; x <= 10; x++) {
    p(x, 6 + by, style.skin);
    p(x, 7 + by, style.skin);
    p(x, 8 + by, style.skin);
  }
  // Sides of head
  p(4, 7 + by, style.skin); p(11, 7 + by, style.skin);
  // Face detail
  p(4, 7 + by, skinDark, 0.3); p(11, 7 + by, skinDark, 0.3); // ear shadows

  // Eyes
  p(6, 7 + by, 0x1a1a2a); p(9, 7 + by, 0x1a1a2a);
  // Eye whites
  p(6, 7 + by, 0xffffff, 0.3); p(9, 7 + by, 0xffffff, 0.3);
  // Pupils
  p(6, 7 + by, 0x1a1a2a, 0.8); p(9, 7 + by, 0x1a1a2a, 0.8);

  // Mouth
  p(7, 8 + by, skinDark, 0.4); p(8, 8 + by, skinDark, 0.4);

  // === Hair ===
  // Top of head
  for (let x = 5; x <= 10; x++) p(x, 4 + by, style.hair);
  for (let x = 4; x <= 11; x++) p(x, 5 + by, style.hair);
  // Hair highlight
  p(6, 4 + by, lighten(style.hair, 0.3), 0.4);
  p(7, 4 + by, lighten(style.hair, 0.3), 0.3);

  if (style.hairStyle === 'long') {
    // Long hair — extends down sides
    p(4, 6 + by, style.hair); p(11, 6 + by, style.hair);
    p(4, 8 + by, style.hair); p(11, 8 + by, style.hair);
    p(4, 9 + by, hairDark); p(11, 9 + by, hairDark);
    p(4, 10 + by, hairDark, 0.5); p(11, 10 + by, hairDark, 0.5);
  } else if (style.hairStyle === 'medium') {
    p(4, 6 + by, style.hair); p(11, 6 + by, style.hair);
    p(4, 7 + by, hairDark, 0.5); p(11, 7 + by, hairDark, 0.5);
  }
  // Short hair just has the top cap

  // Center pivot at feet
  g.pivot.set(8 * s, 19 * s);

  return g;
}
