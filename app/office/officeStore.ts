import { create } from 'zustand';
import { CharacterState, CHARACTER_COLORS, startMoveTo } from './characterState';
import { DESK_POSITIONS, POI, buildOfficeGrid, TileType } from './tilemap';
import { findPath } from './pathfinding';
import { OfficeStatus } from './types';

// Track task changes for chat bubbles
const previousTasks = new Map<string, string | null>();

// Build grid once for pathfinding
const officeGrid: TileType[][] = buildOfficeGrid();

interface PendingBubble {
  characterId: string;
  message: string;
}

interface OfficeStore {
  characters: Record<string, CharacterState>;
  selectedCharacterId: string | null;
  cameraX: number;
  cameraY: number;
  zoom: number;
  initialized: boolean;
  pendingBubbles: PendingBubble[];

  initCharacters: () => void;
  updateFromAPI: (data: OfficeStatus) => void;
  selectCharacter: (id: string | null) => void;
  panCamera: (dx: number, dy: number) => void;
  setZoom: (zoom: number) => void;
  consumeBubbles: () => PendingBubble[];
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
  pendingBubbles: [],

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
    const bubbles: PendingBubble[] = [];

    // Update agents
    for (const agent of data.agents) {
      const char = chars[agent.id];
      if (!char) continue;

      const prevStatus = char.apiStatus;
      char.apiStatus = agent.status;
      char.lastActivity = agent.lastActivity ?? null;
      char.visible = true;

      // Detect task change → emit chat bubble
      const prevTask = previousTasks.get(agent.id);
      const newTask = agent.currentTask ?? null;
      if (newTask && newTask !== prevTask) {
        bubbles.push({ characterId: agent.id, message: newTask });
      }
      previousTasks.set(agent.id, newTask);
      char.currentTask = newTask;

      // If status changed, trigger movement
      if (prevStatus !== agent.status) {
        if (agent.status === 'working') {
          // Walk to desk
          if (char.gridCol !== char.deskCol || char.gridRow !== char.deskRow) {
            const path = findPath(officeGrid, { col: char.gridCol, row: char.gridRow }, { col: char.deskCol, row: char.deskRow });
            if (path.length > 1) {
              startMoveTo(char, path);
            } else {
              char.gridCol = char.deskCol;
              char.gridRow = char.deskRow;
              char.animation = 'working';
            }
          } else {
            char.animation = 'working';
          }
        } else if (agent.status === 'idle') {
          // Occasionally walk to coffee or wander
          const rand = Math.random();
          if (rand < 0.3) {
            const target = POI.coffee;
            const path = findPath(officeGrid, { col: char.gridCol, row: char.gridRow }, target);
            if (path.length > 1) {
              startMoveTo(char, path);
            }
          } else {
            char.animation = 'idle';
          }
        } else {
          char.animation = 'idle';
        }
      }
    }

    // Update team members — handle enter/exit
    for (const member of data.teamMembers) {
      const char = chars[member.id];
      if (!char) continue;

      const wasVisible = char.visible;
      char.lastActivity = member.lastActivity ?? null;

      if (member.present && !wasVisible) {
        // Team member enters office — start at entrance, walk to desk
        char.visible = true;
        char.apiStatus = 'working';
        char.gridCol = POI.entrance.col;
        char.gridRow = POI.entrance.row;
        const path = findPath(officeGrid, POI.entrance, { col: char.deskCol, row: char.deskRow });
        if (path.length > 1) {
          startMoveTo(char, path);
        } else {
          char.gridCol = char.deskCol;
          char.gridRow = char.deskRow;
          char.animation = 'idle';
        }
      } else if (!member.present && wasVisible) {
        // Team member leaves — walk to entrance then hide
        const path = findPath(officeGrid, { col: char.gridCol, row: char.gridRow }, POI.entrance);
        if (path.length > 1) {
          startMoveTo(char, path);
          // They'll become invisible after reaching entrance (handled in characterState)
        }
        char.apiStatus = 'offline';
        // For now just hide immediately (exit animation = v3)
        char.visible = false;
      } else if (member.present) {
        char.apiStatus = 'working';
      }
    }

    set({ characters: chars, pendingBubbles: [...get().pendingBubbles, ...bubbles] });
  },

  selectCharacter: (id) => set({ selectedCharacterId: id }),
  panCamera: (dx, dy) => set((s) => ({ cameraX: s.cameraX + dx, cameraY: s.cameraY + dy })),
  setZoom: (zoom) => set({ zoom: Math.max(0.5, Math.min(2, zoom)) }),
  consumeBubbles: () => {
    const bubbles = get().pendingBubbles;
    set({ pendingBubbles: [] });
    return bubbles;
  },
}));
