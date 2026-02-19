import * as PIXI from 'pixi.js';
import { TILE_PX } from './tileAtlas';

export { TILE_PX } from './tileAtlas';

/**
 * Load the pre-rendered office tilemap and display it as a single sprite.
 * The map was built using LimeZu Modern Office tiles (room builder + singles)
 * at 32px native resolution, displayed at 1.5× scale (48px per tile).
 *
 * Characters are overlaid separately by CharacterSprite.
 */

let mapTexture: PIXI.Texture | null = null;

export async function loadTileAssets(): Promise<void> {
  mapTexture = await PIXI.Assets.load('/office/office-map.png');
  mapTexture.source.scaleMode = 'nearest';
}

export function renderRichTilemap(): PIXI.Container {
  const container = new PIXI.Container();

  if (!mapTexture) {
    throw new Error('Office map not loaded — call loadTileAssets() first');
  }

  // The map sprite, scaled up from 32px tiles to 48px display
  const mapSprite = new PIXI.Sprite(mapTexture);
  mapSprite.scale.set(1.5); // DISPLAY_SCALE
  container.addChild(mapSprite);

  // ─── Zone labels ───
  const labelStyle = {
    fontSize: 14,
    fill: 0xaaaacc,
    fontFamily: 'monospace',
    fontWeight: 'bold' as const,
    dropShadow: { color: 0x000000, distance: 2, alpha: 0.7 },
  };

  const hqLabel = new PIXI.Text({ text: '🏢 CodeVier HQ', style: labelStyle });
  hqLabel.x = 3 * TILE_PX;
  hqLabel.y = 0.3 * TILE_PX;
  container.addChild(hqLabel);

  const tsLabel = new PIXI.Text({
    text: '🧪 ThreeStack Labs',
    style: { ...labelStyle, fill: 0xbbaacc },
  });
  tsLabel.x = 14 * TILE_PX;
  tsLabel.y = 16.3 * TILE_PX;
  container.addChild(tsLabel);

  return container;
}
