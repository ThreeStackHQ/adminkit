'use client';

import { useEffect, useRef, useCallback } from 'react';
import * as PIXI from 'pixi.js';
import { buildOfficeGrid, DESK_POSITIONS } from './tilemap';
import { renderRichTilemap, TILE_PX } from './tileRenderer';
import { CharacterSpriteRenderer } from './CharacterSprite';
import { updateCharacter, CharacterState } from './characterState';
import { useOfficeStore } from './officeStore';
import { AmbientEffects } from './ambientEffects';
import { DeskScreen, MeetingTable, Whiteboard } from './furniture';

export default function OfficeCanvas() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const worldRef = useRef<PIXI.Container | null>(null);
  const spritesRef = useRef<Map<string, CharacterSpriteRenderer>>(new Map());
  const ambientRef = useRef<AmbientEffects | null>(null);
  const deskScreensRef = useRef<Map<string, DeskScreen>>(new Map());
  const meetingTableRef = useRef<MeetingTable | null>(null);
  const whiteboardRef = useRef<Whiteboard | null>(null);
  const typingSparkTimerRef = useRef(0);
  const draggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const lastTimeRef = useRef(0);

  const characters = useOfficeStore((s) => s.characters);
  const selectCharacter = useOfficeStore((s) => s.selectCharacter);

  // Create or update character sprites
  const syncSprites = useCallback((chars: Record<string, CharacterState>, characterContainer: PIXI.Container) => {
    const sprites = spritesRef.current;

    for (const [id, charState] of Object.entries(chars)) {
      if (!sprites.has(id)) {
        const renderer = new CharacterSpriteRenderer(charState);
        renderer.container.on('pointerdown', (e: PIXI.FederatedPointerEvent) => {
          e.stopPropagation();
          selectCharacter(id);
        });
        sprites.set(id, renderer);
        characterContainer.addChild(renderer.container);
      }
    }
  }, [selectCharacter]);

  // Initialize Pixi
  useEffect(() => {
    if (!canvasRef.current || appRef.current) return;

    const initPixi = async () => {
      const app = new PIXI.Application();
      await app.init({
        resizeTo: canvasRef.current!,
        backgroundColor: 0x0d0d15,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });

      canvasRef.current?.appendChild(app.canvas as HTMLCanvasElement);
      appRef.current = app;

      // World container (pannable)
      const world = new PIXI.Container();
      world.sortableChildren = true;
      app.stage.addChild(world);
      worldRef.current = world;

      // Tilemap layer (new rich renderer)
      const grid = buildOfficeGrid();
      const tilemapContainer = renderRichTilemap(grid);
      tilemapContainer.zIndex = 0;
      world.addChild(tilemapContainer);

      // Character layer
      const characterContainer = new PIXI.Container();
      characterContainer.sortableChildren = true;
      characterContainer.zIndex = 1;
      world.addChild(characterContainer);

      // Ambient effects
      const ambient = new AmbientEffects(world);
      ambientRef.current = ambient;

      // Furniture layer
      const furnitureContainer = new PIXI.Container();
      furnitureContainer.sortableChildren = true;
      furnitureContainer.zIndex = 2;
      world.addChild(furnitureContainer);

      // Desk screens for each agent
      const agentIds = ['quint', 'corey', 'pixie', 'wally', 'sage', 'bolt', 'wren'];
      for (const id of agentIds) {
        const desk = DESK_POSITIONS[id];
        if (desk) {
          // Place screen on the desk tile (1 row above the character's floor position)
          const screen = new DeskScreen(id, desk.col, desk.row - 1);
          screen.container.zIndex = desk.row * 100;
          furnitureContainer.addChild(screen.container);
          deskScreensRef.current.set(id, screen);
        }
      }

      // Meeting table (center of HQ, row 8, col 10)
      const mt = new MeetingTable(10, 8);
      mt.container.zIndex = 800;
      furnitureContainer.addChild(mt.container);
      meetingTableRef.current = mt;

      // Whiteboard (ThreeStack Labs, row 21, col 28)
      const wb = new Whiteboard(28, 21);
      wb.container.zIndex = 2100;
      furnitureContainer.addChild(wb.container);
      wb.setPipeline([
        { name: 'WebhookHub', status: 'active' },
        { name: 'OnboardKit', status: 'active' },
        { name: 'RecoverHub', status: 'planning' },
        { name: 'BackupHub', status: 'planning' },
      ]);
      whiteboardRef.current = wb;

      // Initial sprite sync
      const chars = useOfficeStore.getState().characters;
      syncSprites(chars, characterContainer);

      // Center the world
      world.x = app.screen.width / 2 - 500;
      world.y = 50;

      // Drag to pan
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

      // Scroll to zoom
      canvasRef.current?.addEventListener('wheel', (e: WheelEvent) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.95 : 1.05;
        const newScale = Math.max(0.4, Math.min(2.5, world.scale.x * factor));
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

        // Sync sprites if new characters appeared
        syncSprites(currentChars, characterContainer);

        // Update ambient effects
        ambientRef.current?.update(deltaMs);

        // Process pending chat bubbles
        const bubbles = useOfficeStore.getState().consumeBubbles();
        for (const bubble of bubbles) {
          const sprite = spritesRef.current.get(bubble.characterId);
          if (sprite) {
            sprite.showChatBubble(bubble.message);
          }
        }

        // Typing spark timer
        typingSparkTimerRef.current += deltaMs;

        // Update each character
        for (const [id, charState] of Object.entries(currentChars)) {
          updateCharacter(charState, deltaMs);
          const sprite = spritesRef.current.get(id);
          if (sprite) {
            (sprite as unknown as { charState: CharacterState }).charState = charState;
            sprite.update();

            // Emit typing sparks for working characters
            if (charState.animation === 'working' && typingSparkTimerRef.current > 200) {
              ambientRef.current?.emitTypingSpark(
                sprite.container.x,
                sprite.container.y
              );
            }
          }
        }
        if (typingSparkTimerRef.current > 200) typingSparkTimerRef.current = 0;

        // Update desk screens
        for (const [id, screen] of deskScreensRef.current) {
          const charState = currentChars[id];
          if (charState) {
            screen.update(charState.apiStatus, charState.currentTask, deltaMs);
          }
        }

        // Update meeting table
        meetingTableRef.current?.update(deltaMs);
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

  // Sync sprites when characters change
  useEffect(() => {
    if (!worldRef.current) return;
    const characterContainer = worldRef.current.children[1] as PIXI.Container | undefined;
    if (characterContainer) {
      syncSprites(characters, characterContainer);
    }
  }, [characters, syncSprites]);

  return (
    <div
      ref={canvasRef}
      className="w-full h-full"
      style={{ touchAction: 'none' }}
    />
  );
}
