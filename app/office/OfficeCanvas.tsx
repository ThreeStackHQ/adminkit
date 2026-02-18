'use client';

import { useEffect, useRef, useState } from 'react';
import * as PIXI from 'pixi.js';
import { Character, TeamMember, CharacterStatus } from './types';

interface OfficeCanvasProps {
  agents: Character[];
  teamMembers: TeamMember[];
  onCharacterClick: (character: Character | TeamMember) => void;
}

// Convert grid coordinates to pixel coordinates
const GRID_SCALE = 80;
const GRID_OFFSET = 50;
function gridToPixel(gridX: number, gridY: number): { x: number; y: number } {
  return {
    x: gridX * GRID_SCALE + GRID_OFFSET,
    y: gridY * GRID_SCALE + GRID_OFFSET,
  };
}

export default function OfficeCanvas({ agents, teamMembers, onCharacterClick }: OfficeCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);
  const [isReady, setIsReady] = useState(false);

  // Status color mapping
  const getStatusColor = (status: CharacterStatus): number => {
    switch (status) {
      case 'working': return 0x22c55e;
      case 'idle': return 0xeab308;
      case 'offline': return 0x6b7280;
      default: return 0x6b7280;
    }
  };

  // Initialize Pixi.js app
  useEffect(() => {
    if (!canvasRef.current || appRef.current) return;

    const initPixi = async () => {
      const app = new PIXI.Application();
      await app.init({
        width: 1920,
        height: 1080,
        backgroundColor: 0x1a1a1a,
        antialias: true,
      });

      canvasRef.current?.appendChild(app.canvas as HTMLCanvasElement);
      appRef.current = app;

      // CodeVier HQ zone
      const codevierZone = new PIXI.Graphics();
      codevierZone.rect(50, 50, 900, 550);
      codevierZone.fill({ color: 0x2a2a3a, alpha: 0.5 });
      codevierZone.stroke({ color: 0x4a4a6a, width: 2 });
      app.stage.addChild(codevierZone);

      const codevierLabel = new PIXI.Text({
        text: '🏢 CodeVier HQ',
        style: { fontSize: 24, fill: 0xffffff, fontFamily: 'monospace' },
      });
      codevierLabel.x = 70;
      codevierLabel.y = 70;
      app.stage.addChild(codevierLabel);

      // ThreeStack Labs zone
      const threeStackZone = new PIXI.Graphics();
      threeStackZone.rect(1000, 500, 850, 500);
      threeStackZone.fill({ color: 0x3a2a3a, alpha: 0.5 });
      threeStackZone.stroke({ color: 0x6a4a6a, width: 2 });
      app.stage.addChild(threeStackZone);

      const threeStackLabel = new PIXI.Text({
        text: '🏢 ThreeStack Labs',
        style: { fontSize: 24, fill: 0xffffff, fontFamily: 'monospace' },
      });
      threeStackLabel.x = 1020;
      threeStackLabel.y = 520;
      app.stage.addChild(threeStackLabel);

      setIsReady(true);
    };

    initPixi();

    return () => {
      if (appRef.current) {
        appRef.current.destroy(true, { children: true });
        appRef.current = null;
      }
    };
  }, []);

  // Render characters
  useEffect(() => {
    if (!isReady || !appRef.current) return;

    const app = appRef.current;

    // Clear existing character graphics (keep 4 zone elements)
    while (app.stage.children.length > 4) {
      app.stage.removeChildAt(4);
    }

    const allCharacters = [...agents, ...teamMembers.filter(tm => tm.present)];

    allCharacters.forEach((char) => {
      // Convert grid coords to pixel if values are small (grid range)
      const pos = (char.position.x < 50 && char.position.y < 50)
        ? gridToPixel(char.position.x, char.position.y)
        : char.position;

      const container = new PIXI.Container();
      container.x = pos.x;
      container.y = pos.y;
      container.eventMode = 'static';
      container.cursor = 'pointer';

      // Character circle
      const circle = new PIXI.Graphics();
      circle.circle(0, 0, 32);
      circle.fill({ color: 0x4a5568 });
      circle.stroke({ color: 0x718096, width: 2 });
      container.addChild(circle);

      // Status badge
      const statusBadge = new PIXI.Graphics();
      statusBadge.circle(20, 20, 8);
      statusBadge.fill({ color: getStatusColor(char.status) });
      statusBadge.stroke({ color: 0x000000, width: 2 });
      container.addChild(statusBadge);

      // Emoji label
      const emojiText = new PIXI.Text({
        text: char.emoji,
        style: { fontSize: 32, fontFamily: 'monospace' },
      });
      emojiText.anchor.set(0.5);
      emojiText.x = 0;
      emojiText.y = -2;
      container.addChild(emojiText);

      // Name label
      const nameText = new PIXI.Text({
        text: char.name,
        style: { fontSize: 14, fill: 0xffffff, fontFamily: 'monospace' },
      });
      nameText.anchor.set(0.5, 0);
      nameText.x = 0;
      nameText.y = 45;
      container.addChild(nameText);

      // Click handler
      container.on('pointerdown', () => {
        onCharacterClick(char);
      });

      app.stage.addChild(container);
    });
  }, [agents, teamMembers, isReady, onCharacterClick]);

  return (
    <div className="w-full h-full overflow-auto bg-gray-900">
      <div ref={canvasRef} className="inline-block" />
    </div>
  );
}
