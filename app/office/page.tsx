'use client';

import { useEffect, useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import DetailPanel from './DetailPanel';
import { OfficeStatus } from './types';
import { useOfficeStore } from './officeStore';
import { useOfficeWebSocket } from './useOfficeWebSocket';

// Dynamic import to avoid SSR issues with Pixi.js
const OfficeCanvas = dynamic(() => import('./OfficeCanvas'), { ssr: false });

export default function OfficePage() {
  const initCharacters = useOfficeStore((s) => s.initCharacters);
  const updateFromAPI = useOfficeStore((s) => s.updateFromAPI);
  const characters = useOfficeStore((s) => s.characters);
  const selectedCharacterId = useOfficeStore((s) => s.selectedCharacterId);
  const selectCharacter = useOfficeStore((s) => s.selectCharacter);
  const [connectionMode, setConnectionMode] = useState<'ws' | 'poll'>('poll');

  // Initialize characters on mount
  useEffect(() => {
    initCharacters();
  }, [initCharacters]);

  // Fetch office status from API (used as fallback + initial load)
  const fetchStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/office/status');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: OfficeStatus = await response.json();
      updateFromAPI(data);
    } catch (error) {
      console.error('Failed to fetch office status:', error);
    }
  }, [updateFromAPI]);

  // WebSocket with polling fallback
  const handleWsUpdate = useCallback((data: OfficeStatus) => {
    setConnectionMode('ws');
    updateFromAPI(data);
  }, [updateFromAPI]);

  useOfficeWebSocket({
    onStatusUpdate: handleWsUpdate,
    fallbackPoll: fetchStatus,
  });

  // Heartbeat — mark current user as present
  useEffect(() => {
    const sendHeartbeat = () => {
      fetch('/api/office/heartbeat', { method: 'POST' }).catch(() => {});
    };
    sendHeartbeat();
    const hbInterval = setInterval(sendHeartbeat, 30000);
    return () => clearInterval(hbInterval);
  }, []);

  // Count online
  const agentCount = Object.values(characters).filter(c => c.isAgent).length;
  const onlineTeam = Object.values(characters).filter(c => !c.isAgent && c.visible).length;

  // Find selected character data for detail panel
  const selectedChar = selectedCharacterId ? characters[selectedCharacterId] : null;
  const selectedForPanel = selectedChar ? {
    id: selectedChar.id,
    name: selectedChar.name,
    emoji: selectedChar.emoji,
    role: selectedChar.role,
    status: selectedChar.apiStatus,
    position: { x: selectedChar.gridCol, y: selectedChar.gridRow },
    lastActivity: selectedChar.lastActivity ?? undefined,
    ...(selectedChar.isAgent ? {
      isAgent: true as const,
      zone: 'codevierHQ' as const,
      currentTask: selectedChar.currentTask ?? undefined,
    } : {
      present: selectedChar.visible,
    }),
  } : null;

  return (
    <div className="h-screen w-full flex flex-col bg-[#0d0d15] relative">
      {/* Overlay Header */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between px-6 py-3 bg-gradient-to-b from-[#0d0d15] via-[#0d0d15]/80 to-transparent pointer-events-none">
        <div className="flex items-center gap-3 pointer-events-auto">
          <span className="text-2xl">🏢</span>
          <div>
            <h1 className="text-xl font-bold text-white">Virtual Office</h1>
            <p className="text-xs text-gray-400">
              {agentCount} agents · {onlineTeam} team online
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs pointer-events-auto">
          <div className="flex items-center gap-1.5 mr-2 opacity-60">
            <span className={`w-1.5 h-1.5 rounded-full ${connectionMode === 'ws' ? 'bg-green-400' : 'bg-yellow-400'}`}></span>
            <span className="text-gray-500">{connectionMode === 'ws' ? 'Live' : 'Polling'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-500"></span>
            <span className="text-gray-400">Working</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-yellow-500"></span>
            <span className="text-gray-400">Idle</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-gray-500"></span>
            <span className="text-gray-400">Offline</span>
          </div>
        </div>
      </div>

      {/* Canvas (full viewport) */}
      <div className="flex-1">
        <OfficeCanvas />
      </div>

      {/* Detail Panel */}
      <DetailPanel
        character={selectedForPanel}
        onClose={() => selectCharacter(null)}
      />
    </div>
  );
}
