import { create } from 'zustand';
import { CharacterState, CHARACTER_COLORS } from './characterState';
import { DESK_POSITIONS } from './tilemap';
import { OfficeStatus, Character, TeamMember } from './types';

interface OfficeStore {
  characters: Record<string, CharacterState>;
  selectedCharacterId: string | null;
  cameraX: number;
  cameraY: number;
  zoom: number;
  initialized: boolean;

  initCharacters: () => void;
  updateFromAPI: (data: OfficeStatus) => void;
  selectCharacter: (id: string | null) => void;
  panCamera: (dx: number, dy: number) => void;
  setZoom: (zoom: number) => void;
}

function makeCharacterState(
  id: string,
  name: string,
  emoji: string,
  role: string,
  isAgent: boolean,
): CharacterState {
  const desk = DESK_POSITIONS[id] ?? { col: 10, row: 10 };
  return {
    id,
    name,
    emoji,
    role,
    color: CHARACTER_COLORS[id] ?? 0x808080,
    apiStatus: 'offline',
    animation: 'idle',
    gridCol: desk.col,
    gridRow: desk.row,
    screenX: 0,
    screenY: 0,
    path: [],
    pathIndex: 0,
    moveProgress: 0,
    deskCol: desk.col,
    deskRow: desk.row,
    wanderCooldown: Math.random() * 10000,
    animFrame: 0,
    animTimer: Math.random() * 5000,
    bounceOffset: 0,
    visible: isAgent, // Agents always visible, team members only when present
    isAgent,
    currentTask: null,
    lastActivity: null,
  };
}

export const useOfficeStore = create<OfficeStore>((set, get) => ({
  characters: {},
  selectedCharacterId: null,
  cameraX: 0,
  cameraY: 0,
  zoom: 1,
  initialized: false,

  initCharacters: () => {
    if (get().initialized) return;

    const chars: Record<string, CharacterState> = {
      quint: makeCharacterState('quint', 'Quint', '🔥', 'AI Assistant', true),
      corey: makeCharacterState('corey', 'Corey', '🧠', 'Backend Dev', true),
      pixie: makeCharacterState('pixie', 'Pixie', '🎨', 'Frontend Dev', true),
      wally: makeCharacterState('wally', 'Wally', '🛡️', 'DevOps', true),
      sage: makeCharacterState('sage', 'Sage', '🧠', 'Architect', true),
      bolt: makeCharacterState('bolt', 'Bolt', '⚡', 'Backend', true),
      wren: makeCharacterState('wren', 'Wren', '🕊️', 'Frontend', true),
      ruud: makeCharacterState('ruud', 'Ruud', '👨‍💻', 'Co-founder', false),
      roland: makeCharacterState('roland', 'Roland', '👨‍💼', 'Co-founder', false),
      marijn: makeCharacterState('marijn', 'Marijn', '👨‍🔧', 'Co-founder', false),
      bas: makeCharacterState('bas', 'Bas', '👨‍🎨', 'Team Member', false),
    };

    set({ characters: chars, initialized: true });
  },

  updateFromAPI: (data: OfficeStatus) => {
    const chars = { ...get().characters };

    // Update agents
    for (const agent of data.agents) {
      const char = chars[agent.id];
      if (!char) continue;

      const prevStatus = char.apiStatus;
      char.apiStatus = agent.status;
      char.currentTask = agent.currentTask ?? null;
      char.lastActivity = agent.lastActivity ?? null;
      char.visible = true;

      // If status changed, update animation
      if (prevStatus !== agent.status) {
        if (agent.status === 'working') {
          char.animation = 'working';
          // Move to desk if not there
          if (char.gridCol !== char.deskCol || char.gridRow !== char.deskRow) {
            char.gridCol = char.deskCol;
            char.gridRow = char.deskRow;
          }
        } else if (agent.status === 'idle') {
          char.animation = 'idle';
        } else {
          char.animation = 'idle';
        }
      }
    }

    // Update team members
    for (const member of data.teamMembers) {
      const char = chars[member.id];
      if (!char) continue;

      char.visible = member.present;
      char.apiStatus = member.present ? 'working' : 'offline';
      char.lastActivity = member.lastActivity ?? null;
      if (member.present) {
        char.animation = 'idle';
      }
    }

    set({ characters: chars });
  },

  selectCharacter: (id) => set({ selectedCharacterId: id }),
  panCamera: (dx, dy) => set((s) => ({ cameraX: s.cameraX + dx, cameraY: s.cameraY + dy })),
  setZoom: (zoom) => set({ zoom: Math.max(0.5, Math.min(2, zoom)) }),
}));
