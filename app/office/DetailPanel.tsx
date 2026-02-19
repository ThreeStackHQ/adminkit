'use client';

import { useState } from 'react';
import { X, Zap, ListTodo, MessageSquare } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface CharacterData {
  id: string;
  name: string;
  emoji: string;
  role: string;
  status: 'working' | 'idle' | 'offline';
  position: { x: number; y: number };
  lastActivity?: string;
  isAgent?: boolean;
  zone?: string;
  currentTask?: string;
  wakeSchedule?: string;
  recentStandup?: string;
  present?: boolean;
  lastPlatform?: string;
  lastAction?: string;
}

interface DetailPanelProps {
  character: CharacterData | null;
  onClose: () => void;
}

export default function DetailPanel({ character, onClose }: DetailPanelProps) {
  const [wakeLoading, setWakeLoading] = useState(false);
  const [wakeResult, setWakeResult] = useState<string | null>(null);

  if (!character) return null;

  const statusEmoji = character.status === 'working' ? '🟢' : character.status === 'idle' ? '🟡' : '⚫';
  const statusText = character.status.charAt(0).toUpperCase() + character.status.slice(1);

  const handleWakeAgent = async () => {
    setWakeLoading(true);
    setWakeResult(null);
    try {
      await apiFetch(`/api/quint/agents/${character.id}/wake`, {
        method: 'POST',
        body: JSON.stringify({ message: 'Wake up! Check your tasks.' }),
      });
      setWakeResult('Agent gewekt ✅');
    } catch {
      setWakeResult('Kon agent niet wekken ❌');
    }
    setWakeLoading(false);
    setTimeout(() => setWakeResult(null), 3000);
  };

  const timeAgo = (dateStr?: string) => {
    if (!dateStr) return 'Unknown';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-40 animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="fixed right-0 top-0 h-full w-[420px] bg-[#1a1a2e] border-l border-white/10 z-50 animate-in slide-in-from-right duration-300 overflow-y-auto">
        <div className="p-6">
          {/* Header */}
          <div className="flex items-start justify-between mb-6">
            <div className="flex items-center gap-3">
              <div
                className="w-14 h-14 rounded-xl flex items-center justify-center text-3xl"
                style={{ backgroundColor: `${character.status === 'working' ? '#22c55e' : character.status === 'idle' ? '#eab308' : '#6b7280'}20` }}
              >
                {character.emoji}
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">{character.name}</h2>
                <p className="text-sm text-gray-400">{character.role}</p>
                {character.zone && (
                  <p className="text-xs text-gray-500 mt-0.5">
                    {character.zone === 'codevierHQ' ? '🏢 CodeVier HQ' : '🧪 ThreeStack Labs'}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </div>

          {/* Status Card */}
          <div className="bg-white/5 rounded-xl p-4 mb-4 border border-white/5">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-lg">{statusEmoji}</span>
              <span className="text-white font-semibold">{statusText}</span>
              <span className="text-xs text-gray-500 ml-auto">
                {timeAgo(character.lastActivity)}
              </span>
            </div>

            {character.currentTask && (
              <div className="bg-white/5 rounded-lg p-3 mt-2">
                <p className="text-xs text-gray-400 mb-1">Current Task</p>
                <p className="text-sm text-white">{character.currentTask}</p>
              </div>
            )}

            {character.lastAction && (
              <div className="bg-white/5 rounded-lg p-3 mt-2">
                <p className="text-xs text-gray-400 mb-1">Last Action</p>
                <p className="text-sm text-white">{character.lastAction}</p>
              </div>
            )}
          </div>

          {/* Agent-specific info */}
          {character.isAgent && (
            <>
              {character.wakeSchedule && (
                <div className="bg-white/5 rounded-xl p-4 mb-4 border border-white/5">
                  <p className="text-xs text-gray-400 mb-1">Wake Schedule</p>
                  <p className="text-white text-sm">{character.wakeSchedule}</p>
                </div>
              )}

              {character.recentStandup && (
                <div className="bg-white/5 rounded-xl p-4 mb-4 border border-white/5">
                  <p className="text-xs text-gray-400 mb-1">Recent Standup</p>
                  <p className="text-white text-sm italic">&ldquo;{character.recentStandup}&rdquo;</p>
                </div>
              )}
            </>
          )}

          {/* Team member info */}
          {!character.isAgent && character.lastPlatform && (
            <div className="bg-white/5 rounded-xl p-4 mb-4 border border-white/5">
              <p className="text-xs text-gray-400 mb-1">Last Platform</p>
              <p className="text-white text-sm capitalize">{character.lastPlatform}</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="space-y-2 mt-6">
            {character.isAgent && (
              <button
                onClick={handleWakeAgent}
                disabled={wakeLoading || character.status === 'working'}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white rounded-xl font-medium transition-colors"
              >
                <Zap className="w-4 h-4" />
                {wakeLoading ? 'Waking...' : wakeResult ?? (character.status === 'working' ? 'Already Working' : 'Wake Agent')}
              </button>
            )}
            <button className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-medium transition-colors border border-white/5">
              <ListTodo className="w-4 h-4" />
              View Tasks
            </button>
            <button className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-medium transition-colors border border-white/5">
              <MessageSquare className="w-4 h-4" />
              Open Chat
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
