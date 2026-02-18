'use client';

import { useState, useEffect, useCallback } from 'react';
import OfficeCanvas from './OfficeCanvas';
import DetailPanel from './DetailPanel';
import { Character, TeamMember, OfficeStatus } from './types';
import { mockOfficeStatus } from './mockData';

export default function OfficePage() {
  const [officeStatus, setOfficeStatus] = useState<OfficeStatus>(mockOfficeStatus);
  const [selectedCharacter, setSelectedCharacter] = useState<Character | TeamMember | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  // Fetch office status
  const fetchOfficeStatus = useCallback(async () => {
    try {
      // TODO: Replace with actual API call when backend is ready
      // const response = await fetch('/api/office/status');
      // const data = await response.json();
      // setOfficeStatus(data);
      
      // For now, use mock data with random status changes for demo
      const updatedStatus = {
        ...mockOfficeStatus,
        agents: mockOfficeStatus.agents.map(agent => ({
          ...agent,
          status: Math.random() > 0.7 ? 'idle' : agent.status,
        })),
        timestamp: new Date().toISOString(),
      };
      setOfficeStatus(updatedStatus);
      setLastUpdate(new Date());
    } catch (error) {
      console.error('Failed to fetch office status:', error);
    }
  }, []);

  // Poll every 15 seconds
  useEffect(() => {
    fetchOfficeStatus();
    const interval = setInterval(fetchOfficeStatus, 15000);
    return () => clearInterval(interval);
  }, [fetchOfficeStatus]);

  const handleCharacterClick = useCallback((character: Character | TeamMember) => {
    setSelectedCharacter(character);
  }, []);

  const handleClosePanel = useCallback(() => {
    setSelectedCharacter(null);
  }, []);

  return (
    <div className="h-screen w-full flex flex-col bg-gray-900">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 bg-gray-800 border-b border-gray-700">
        <div className="flex items-center gap-3">
          <span className="text-3xl">🏢</span>
          <div>
            <h1 className="text-2xl font-bold text-white">Virtual Office</h1>
            <p className="text-sm text-gray-400">
              {officeStatus.agents.length} agents · {officeStatus.teamMembers.filter(tm => tm.present).length} team members online
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-400">Last updated:</p>
          <p className="text-white font-mono">
            {lastUpdate.toLocaleTimeString()}
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="px-6 py-3 bg-gray-800/50 border-b border-gray-700">
        <div className="flex items-center gap-6 text-sm">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-green-500"></span>
            <span className="text-gray-300">Working</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-yellow-500"></span>
            <span className="text-gray-300">Idle</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-gray-500"></span>
            <span className="text-gray-300">Offline</span>
          </div>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative">
        <OfficeCanvas
          agents={officeStatus.agents}
          teamMembers={officeStatus.teamMembers}
          onCharacterClick={handleCharacterClick}
        />
      </div>

      {/* Detail Panel */}
      <DetailPanel
        character={selectedCharacter}
        onClose={handleClosePanel}
      />
    </div>
  );
}
