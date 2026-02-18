'use client';

import { Character, TeamMember } from './types';
import { X } from 'lucide-react';

interface DetailPanelProps {
  character: Character | TeamMember | null;
  onClose: () => void;
}

function isAgent(char: Character | TeamMember): char is Character {
  return 'isAgent' in char && char.isAgent;
}

export default function DetailPanel({ character, onClose }: DetailPanelProps) {
  if (!character) return null;

  const statusEmoji = character.status === 'working' ? '🟢' : character.status === 'idle' ? '🟡' : '⚫';
  const statusText = character.status.charAt(0).toUpperCase() + character.status.slice(1);

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/20 z-40 animate-in fade-in duration-200"
        onClick={onClose}
      />
      
      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-[500px] bg-gray-800 border-l border-gray-700 z-50 animate-in slide-in-from-right duration-300 overflow-y-auto">
        <div className="p-6">
          {/* Header */}
          <div className="flex items-start justify-between mb-6">
            <div className="flex items-center gap-3">
              <span className="text-5xl">{character.emoji}</span>
              <div>
                <h2 className="text-2xl font-bold text-white">{character.name}</h2>
                <p className="text-gray-400">{character.role}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-700 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </div>

          {/* Status */}
          <div className="bg-gray-900 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xl">{statusEmoji}</span>
              <span className="text-white font-semibold">Status: {statusText}</span>
            </div>
            
            {isAgent(character) && character.currentTask && (
              <div className="mt-2">
                <p className="text-sm text-gray-400">Current Task:</p>
                <p className="text-white">{character.currentTask}</p>
              </div>
            )}
            
            {!isAgent(character) && 'lastAction' in character && character.lastAction && (
              <div className="mt-2">
                <p className="text-sm text-gray-400">Last Action:</p>
                <p className="text-white">{character.lastAction}</p>
              </div>
            )}
          </div>

          {/* Last Activity */}
          {character.lastActivity && (
            <div className="bg-gray-900 rounded-lg p-4 mb-4">
              <p className="text-sm text-gray-400 mb-1">Last Activity:</p>
              <p className="text-white">
                {new Date(character.lastActivity).toLocaleString()}
              </p>
            </div>
          )}

          {/* Agent-specific info */}
          {isAgent(character) && (
            <>
              {character.wakeSchedule && (
                <div className="bg-gray-900 rounded-lg p-4 mb-4">
                  <p className="text-sm text-gray-400 mb-1">Wake Schedule:</p>
                  <p className="text-white">{character.wakeSchedule}</p>
                </div>
              )}

              {character.recentStandup && (
                <div className="bg-gray-900 rounded-lg p-4 mb-4">
                  <p className="text-sm text-gray-400 mb-1">Recent Standup:</p>
                  <p className="text-white italic">"{character.recentStandup}"</p>
                </div>
              )}
            </>
          )}

          {/* Team member specific info */}
          {!isAgent(character) && 'lastPlatform' in character && character.lastPlatform && (
            <div className="bg-gray-900 rounded-lg p-4 mb-4">
              <p className="text-sm text-gray-400 mb-1">Last Platform:</p>
              <p className="text-white capitalize">{character.lastPlatform}</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="space-y-3 mt-6">
            {isAgent(character) && (
              <button className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors">
                Wake Agent
              </button>
            )}
            <button className="w-full px-4 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-lg font-medium transition-colors">
              View Tasks
            </button>
            <button className="w-full px-4 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-lg font-medium transition-colors">
              Open Chat
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
