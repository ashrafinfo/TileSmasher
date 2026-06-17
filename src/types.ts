export interface GameSkin {
  id: string;
  name: string;
  rarity: "common" | "rare" | "epic" | "mythic";
  costType: "coins" | "gems";
  cost: number;
  unlocked: boolean;
  color: string;
  trailColor: string;
  description: string;
  auraStyle?: string;
}

export interface PlayerStats {
  coins: number;
  gems: number;
  highScore: number;
  unlockedSkins: string[];
  activeSkin: string;
  lastDailyClaim: string | null;
  missionTier?: number; // starts at 1, represents the current multiplier tier
}

export interface Mission {
  id: string;
  description: string;
  type: "collect_coins" | "survive_time" | "collect_colors" | "fire_mode" | "use_ghost";
  target: number;
  progress: number;
  completed: boolean;
}

export interface LeaderboardEntry {
  name: string;
  score: number;
  rank: number;
  skinId: string;
  isPlayer?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  rotation?: number;
  rotationSpeed?: number;
}

export interface GamePowerUp {
  type: "magnet" | "shield" | "slow" | "ghost";
  duration: number; // in frames
  maxDuration: number;
  active: boolean;
}
