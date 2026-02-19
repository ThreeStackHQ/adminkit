'use client';

import { useEffect, useRef, useCallback } from 'react';
import * as PIXI from 'pixi.js';
import { buildOfficeGrid, DESK_POSITIONS } from './tilemap';
import { loadTileAssets, renderRichTilemap, TILE_PX } from './tileRenderer';
import { CharacterSpriteRenderer } from './CharacterSprite';
import { updateCharacter, CharacterState } from './characterState';
import { useOfficeStore } from './officeStore';
import { AmbientEffects } from './ambientEffects';

export default function OfficeCanvas() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const worldRef = useRef<PIXI.Container | null>(null);
  const spritesRef = useRef<Map<string, CharacterSpriteRenderer>>(new Map());
  const ambientRef = useRef<AmbientEffects | null>(null);
  const typingSparkTimerRef = useRef(0);
  const draggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const lastTimeRef = useRef(0);

  const characters = useOfficeStore((s) => s.characters);
  const selectCharacter = useOfficeStore((s) => s.selectCharacter);

  const syncSprites = useCallback((chars: Record<string, CharacterState>, container: PIXI.Container) => {
    const sprites = spritesRef.current;
    for (const [id, charState] of Object.entries(chars)) {
      if (!sprites.has(id)) {
        const renderer = new CharacterSpriteRenderer(charState);
        renderer.container.on('pointerdown', (e: PIXI.FederatedPointerEvent) => {
          e.stopPropagation();
          selectCharacter(id);
        });
        sprites.set(id, renderer);
        container.addChild(renderer.container);
      }
    }
  }, [selectCharacter]);

  useEffect(() => {
    if (!canvasRef.current || appRef.current) return;

    const initPixi = async () => {
      const app = new PIXI.Application();
      await app.init({
        resizeTo: canvasRef.current!,
        backgroundColor: 0x08080e,
        antialias: false, // pixel art = no AA
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });

      // Force nearest-neighbor scaling globally
      PIXI.TextureSource.defaultOptions.scaleMode = 'nearest';

      canvasRef.current?.appendChild(app.canvas as HTMLCanvasElement);
      appRef.current = app;

      // World container
      const world = new PIXI.Container();
      world.sortableChildren = true;
      app.stage.addChild(world);
      worldRef.current = world;

      // Load tile assets first
      await loadTileAssets();

      // Tilemap
      const grid = buildOfficeGrid();
      const tilemapContainer = renderRichTilemap(grid);
      tilemapContainer.zIndex = 0;
      world.addChild(tilemapContainer);

      // Characters
      const characterContainer = new PIXI.Container();
      characterContainer.sortableChildren = true;
      characterContainer.zIndex = 1;
      world.addChild(characterContainer);

      // Ambient effects
      const ambient = new AmbientEffects(world);
      ambientRef.current = ambient;

      // Initial sync
      syncSprites(useOfficeStore.getState().characters, characterContainer);

      // Center camera on the office
      const mapW = 32 * TILE_PX;
      const mapH = 24 * TILE_PX;
      world.x = (app.screen.width - mapW) / 2;
      world.y = (app.screen.height - mapH) / 2 + 20;
      world.scale.set(Math.min(app.screen.width / mapW, app.screen.height / mapH, 1));

      // Pan
      app.stage.eventMode = 'static';
      app.stage.hitArea = app.screen;

      app.stage.on('pointerdown', (e: PIXI.FederatedPointerEvent) => {
        draggingRef.current = true;
        dragStartRef.current = { x: e.globalX - world.x, y: e.globalY - world.y };
      });
      app.stage.on('pointermove', (e: PIXI.FederatedPointerEvent) => {
        if (!draggingRef.current) return;
        world.x = e.globalX - dragStartRef.current.x;
        world.y = e.globalY - dragStartRef.current.y;
      });
      app.stage.on('pointerup', () => { draggingRef.current = false; });
      app.stage.on('pointerupoutside', () => { draggingRef.current = false; });

      // Zoom
      canvasRef.current?.addEventListener('wheel', (e: WheelEvent) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.93 : 1.07;
        const newScale = Math.max(0.3, Math.min(3, world.scale.x * factor));
        world.scale.set(newScale);
      }, { passive: false });

      // Game loop
      app.ticker.maxFPS = 30;
      lastTimeRef.current = performance.now();

      app.ticker.add(() => {
        const now = performance.now();
        const deltaMs = now - lastTimeRef.current;
        lastTimeRef.current = now;

        const currentChars = useOfficeStore.getState().characters;
        syncSprites(currentChars, characterContainer);

        // Ambient
        ambientRef.current?.update(deltaMs);

        // Chat bubbles
        const bubbles = useOfficeStore.getState().consumeBubbles();
        for (const b of bubbles) {
          spritesRef.current.get(b.characterId)?.showChatBubble(b.message);
        }

        // Typing sparks
        typingSparkTimerRef.current += deltaMs;

        // Update characters
        for (const [id, charState] of Object.entries(currentChars)) {
          updateCharacter(charState, deltaMs);
          const sprite = spritesRef.current.get(id);
          if (sprite) {
            (sprite as unknown as { charState: CharacterState }).charState = charState;
            sprite.update();

            if (charState.animation === 'working' && typingSparkTimerRef.current > 250) {
              ambientRef.current?.emitTypingSpark(sprite.container.x, sprite.container.y);
            }
          }
        }
        if (typingSparkTimerRef.current > 250) typingSparkTimerRef.current = 0;
      });
    };

    initPixi();

    return () => {
      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
        worldRef.current = null;
        spritesRef.current.clear();
      }
    };
  }, [syncSprites]);

  useEffect(() => {
    if (!worldRef.current) return;
    const characterContainer = worldRef.current.children[1] as PIXI.Container | undefined;
    if (characterContainer) syncSprites(characters, characterContainer);
  }, [characters, syncSprites]);

  return (
    <div
      ref={canvasRef}
      className="w-full h-full"
      style={{ touchAction: 'none' }}
    />
  );
}
