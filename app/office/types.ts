export type CharacterStatus = 'working' | 'idle' | 'offline';

export type CharacterZone = 'codevierHQ' | 'threeStackLabs';

export interface Position {
  x: number;
  y: number;
}

export interface Character {
  id: string;
  name: string;
  emoji: string;
  role: string;
  zone: CharacterZone;
  status: CharacterStatus;
  position: Position;
  currentTask?: string;
  lastActivity?: string;
  wakeSchedule?: string;
  recentStandup?: string;
  isAgent: boolean;
}

export interface TeamMember {
  id: string;
  name: string;
  emoji: string;
  role: string;
  present: boolean;
  position: Position;
  status: CharacterStatus;
  lastActivity?: string;
  lastPlatform?: string;
  lastAction?: string;
}

export interface OfficeStatus {
  agents: Character[];
  teamMembers: TeamMember[];
  timestamp: string;
}
