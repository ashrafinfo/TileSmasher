import React, { useRef, useEffect, useState } from "react";
import { Particle, GamePowerUp, Mission } from "../types";
import {
  playSmashSound,
  playCoinSound,
  playPowerupSound,
  playMishapSound,
  playTapSound,
} from "../utils/audio";
import { Sparkles, Shield, Compass, Zap, RotateCcw, Flame, Ghost, Pause, Play } from "lucide-react";

interface GameProps {
  activeSkinColor: string;
  onGameOver: (finalScore: number, earnedCoins: number, earnedGems: number, finalTier: number) => void;
  onScoreUpdate: (currentScore: number) => void;
  onCloseGame: () => void;
  reviveKey?: number;
  initialMissionTier: number;
}

// Tile types
type TileType = "match" | "mismatch" | "obstacle" | "color_switcher";

interface Tile {
  type: TileType;
  color: string;
}

interface Floor {
  id: string;
  y: number; // world y coordinate
  tiles: (Tile | null)[]; // 4 slots
  passed: boolean;
}

interface Collectible {
  id: string;
  lane: number;
  y: number; // world y coordinate
  type: "coin" | "gem" | "magnet" | "shield" | "slow" | "ghost";
  collected: boolean;
}

// Cozy Dessert & Candy color scheme - universally appealing, warm, and highly engaging for all ages
const COLORS = {
  cyan: "#4ba3e3",     // Soft Ice Berry Blue
  pink: "#ff758f",     // Sweet Strawberry Pink
  orange: "#ffa62b",   // Dreamy Apricot Orange
  green: "#5cdb95",    // Fresh Pistachio Green
  purple: "#b39ddb",   // Creamy Taro Purple
  black: "#2d1645",    // Dark Cocoa Plum Hazard Backing
  gold: "#ffd54f",     // Butter Toffee Coins
  emerald: "#81c784",  // Mint Matcha Gems
};

const COLOR_LIST = [COLORS.cyan, COLORS.pink, COLORS.orange, COLORS.green];

function hexToRgb(hex: string) {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  const fullHex = hex.replace(shorthandRegex, (m, r, g, b) => r + r + g + g + b + b);
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(fullHex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 75, g: 163, b: 227 }; // default cyan
}

function lerpColor(c1: string, c2: string, ratio: number): string {
  const rgb1 = hexToRgb(c1);
  const rgb2 = hexToRgb(c2);
  const r = Math.round(rgb1.r + (rgb2.r - rgb1.r) * ratio);
  const g = Math.round(rgb1.g + (rgb2.g - rgb1.g) * ratio);
  const b = Math.round(rgb1.b + (rgb2.b - rgb1.b) * ratio);
  return `rgb(${r}, ${g}, ${b})`;
}

export function generateMissionsForTier(tier: number): Mission[] {
  const missions: Mission[] = [];
  
  // Mission 1: Coin collect (Single run target scales with tier)
  missions.push({
    id: `m_coin_${tier}_${Math.random()}`,
    description: `Collect ${10 + tier * 5} coins in a run`,
    type: "collect_coins",
    target: 10 + tier * 5,
    progress: 0,
    completed: false,
  });

  // Mission 2: Survive time (scales with tier)
  missions.push({
    id: `m_survive_${tier}_${Math.random()}`,
    description: `Survive ${15 + tier * 5}s without crashing`,
    type: "survive_time",
    target: 15 + tier * 5,
    progress: 0,
    completed: false,
  });

  // Mission 3: Rotates based on tier
  const m3Type = tier % 3;
  if (m3Type === 0) {
    missions.push({
      id: `m_match_${tier}_${Math.random()}`,
      description: `Smash ${10 + tier * 2} matching sweets`,
      type: "collect_colors",
      target: 10 + tier * 2,
      progress: 0,
      completed: false,
    });
  } else if (m3Type === 1) {
    missions.push({
      id: `m_fire_${tier}_${Math.random()}`,
      description: `Activate Fire Mode 1 time`,
      type: "fire_mode",
      target: 1,
      progress: 0,
      completed: false,
    });
  } else {
    missions.push({
      id: `m_ghost_${tier}_${Math.random()}`,
      description: `Grab Ghost power-up 1 time`,
      type: "use_ghost",
      target: 1,
      progress: 0,
      completed: false,
    });
  }

  return missions;
}

export default function TileSmasherGame({
  activeSkinColor,
  onGameOver,
  onScoreUpdate,
  onCloseGame,
  reviveKey = 0,
  initialMissionTier = 1,
}: GameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const updateRef = useRef<(() => void) | null>(null);

  // Score states for UI overlay
  const [score, setScore] = useState(0);
  const [coinsCollected, setCoinsCollected] = useState(0);
  const [gemsCollected, setGemsCollected] = useState(0);

  // Power Up States
  const [magnetActive, setMagnetActive] = useState(false);
  const [shieldActive, setShieldActive] = useState(false);
  const [slowActive, setSlowActive] = useState(false);
  const [ghostActive, setGhostActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);
  const [fireCharge, setFireCharge] = useState(0);
  const [health, setHealth] = useState(100);

  // Missions & Idle State
  const [missions, setMissions] = useState<Mission[]>(() => generateMissionsForTier(initialMissionTier));
  const [missionTier, setMissionTier] = useState(initialMissionTier);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isStarted, setIsStarted] = useState(false);
  const [comboMultiplier, setComboMultiplier] = useState(1);
  const [isPaused, setIsPaused] = useState(false);

  const handlePauseToggle = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    const nextPaused = !stateRef.current.isPaused;
    setIsPaused(nextPaused);
    stateRef.current.isPaused = nextPaused;
    playTapSound();
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((c) => (c === msg ? null : c));
    }, 2800);
  };

  const updateMissionProgress = (type: Mission["type"], amount: number) => {
    const list = stateRef.current.missions;
    let anyChange = false;
    let tierCompleted = false;

    const updated = list.map((m) => {
      if (m.type === type && !m.completed) {
        m.progress = Math.min(m.target, m.progress + amount);
        anyChange = true;
        if (m.progress >= m.target) {
          m.completed = true;
          showToast(`🏆 MISSION COMPLETED: ${m.description}`);
        }
      }
      return m;
    });

    if (anyChange) {
      stateRef.current.missions = updated;
      setMissions([...updated]);

      // Check tier completed
      const allDone = updated.every((m) => m.completed);
      if (allDone) {
        tierCompleted = true;
      }
    }

    if (tierCompleted) {
      const nextTier = stateRef.current.missionTier + 1;
      stateRef.current.missionTier = nextTier;
      setMissionTier(nextTier);

      const freshMissions = generateMissionsForTier(nextTier);
      stateRef.current.missions = freshMissions;
      setMissions(freshMissions);

      showToast(`🔥 TIER COMPLETED! Multiplier is now x${nextTier}!`);
    }
  };

  // Refs for animation loop & input variables
  const stateRef = useRef({
    score: 0,
    coins: 0,
    gems: 0,
    health: 100,
    isPlaying: true,
    isStarted: false,
    worldY: 0, // camera tracking distance

    // Player state
    playerLane: 1, // 0, 1, 2, 3
    playerVisualLane: 1, // smooth lerp
    playerColor: COLORS.cyan,
    playerRenderColor: COLORS.cyan,

    // Speed details
    baseSpeed: 5.5,
    speedMultiplier: 0.85, // Friendly start speed
    slowTimer: 0,

    // Powerup durations
    magnetTimer: 0,
    shieldTimer: 0,
    ghostTimer: 0,
    fireModeTimer: 0,
    fireCharge: 0,

    // Double-Smash combos
    comboCount: 0,
    comboMultiplier: 1,
    comboTimer: 0,

    // Stats for missions
    frameCounter: 0,
    secondsElapsed: 0,
    coinsCollectedInRun: 0,
    colorsSmashedInRun: 0,
    fireModesActivatedInRun: 0,
    ghostPowersCollectedInRun: 0,
    missions: [] as Mission[],
    missionTier: initialMissionTier,

    // Lists
    floors: [] as Floor[],
    collectibles: [] as Collectible[],
    particles: [] as Particle[],

    // Controls
    leftPressed: false,
    rightPressed: false,
    isPaused: false,
    shake: 0,
    flashAlpha: 0,
    flashColor: "#ffffff",
  });

  // Handle Lane Movement Input
  const moveLeft = () => {
    if (!stateRef.current.isPlaying) return;
    if (!stateRef.current.isStarted) {
      stateRef.current.isStarted = true;
      setIsStarted(true);
      playTapSound();
    }
    const current = stateRef.current.playerLane;
    if (current > 0) {
      stateRef.current.playerLane = current - 1;
      playTapSound();
    }
  };

  const moveRight = () => {
    if (!stateRef.current.isPlaying) return;
    if (!stateRef.current.isStarted) {
      stateRef.current.isStarted = true;
      setIsStarted(true);
      playTapSound();
    }
    const current = stateRef.current.playerLane;
    if (current < 3) {
      stateRef.current.playerLane = current + 1;
      playTapSound();
    }
  };

  // Touch & Swipe gestures mapping directly to the 4 lane vertical columns (Expert Gamer UX)
  const handleInteraction = (clientX: number) => {
    if (!stateRef.current.isPlaying) return;
    if (!stateRef.current.isStarted) {
      stateRef.current.isStarted = true;
      setIsStarted(true);
      playTapSound();
    }
    const parent = containerRef.current;
    if (!parent) return;

    const rect = parent.getBoundingClientRect();
    const touchX = clientX - rect.left;
    const tappedLane = Math.floor((touchX / rect.width) * 4);

    if (tappedLane >= 0 && tappedLane <= 3) {
      if (stateRef.current.playerLane !== tappedLane) {
        stateRef.current.playerLane = tappedLane;
        playTapSound();
      }
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches && e.touches[0]) {
      handleInteraction(e.touches[0].clientX);
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches && e.touches[0]) {
      handleInteraction(e.touches[0].clientX);
    }
  };

  const onMouseDown = (e: React.MouseEvent) => {
    handleInteraction(e.clientX);
  };

  useEffect(() => {
    // Keyboard controller
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return; // Prevent key repeat exploit and multiple-tap sound wave spam
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        moveLeft();
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        moveRight();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Synchronized Revive state response (Expert Gamer & QA flow)
  useEffect(() => {
    if (reviveKey && reviveKey > 0) {
      const state = stateRef.current;
      const wasPlaying = state.isPlaying;
      state.isPlaying = true;
      state.isStarted = true;
      setIsStarted(true);
      state.speedMultiplier = 1.0;
      state.shieldTimer = 300; // Give them full bubble shield invincibility immediately on revive!
      setShieldActive(true);
      
      // Sweep-clean near-distance hazards ahead to avoid instant re-death!
      state.floors.forEach((f) => {
        const dist = f.y - state.worldY;
        if (dist > 0 && dist < 900) {
          f.tiles = f.tiles.map((t) => {
            if (t && (t.type === "obstacle" || t.type === "mismatch")) {
              return null; // Change to safe empty slot
            }
            return t;
          });
        }
      });

      // Restart stopped animation frame loop safely
      if (!wasPlaying && updateRef.current) {
        updateRef.current();
      }
    }
  }, [reviveKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;

    // Set canvas dimensions dynamically
    const handleResize = () => {
      const parent = containerRef.current;
      if (parent) {
        canvas.width = parent.clientWidth;
        canvas.height = parent.clientHeight;
        ctx.imageSmoothingEnabled = true;
      }
    };
    handleResize();

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    // Initialize Game state
    const state = stateRef.current;
    state.score = 0;
    state.coins = 0;
    state.gems = 0;
    state.health = 100;
    state.isPlaying = true;
    state.isStarted = false;
    state.worldY = 150; // offset placement
    state.playerLane = 1;
    state.playerVisualLane = 1;
    state.playerColor = activeSkinColor || COLORS.cyan;
    state.baseSpeed = 5.5;
    state.speedMultiplier = 0.85; // friendly starting speed
    state.slowTimer = 0;
    state.magnetTimer = 0;
    state.shieldTimer = 0;
    state.ghostTimer = 0;
    state.fireModeTimer = 0;
    state.fireCharge = 0;
    state.comboTimer = 0;
    state.comboMultiplier = 1;
    state.comboCount = 0;
    state.frameCounter = 0;
    state.secondsElapsed = 0;
    state.coinsCollectedInRun = 0;
    state.colorsSmashedInRun = 0;
    state.fireModesActivatedInRun = 0;
    state.ghostPowersCollectedInRun = 0;
    state.missions = generateMissionsForTier(initialMissionTier);
    state.missionTier = initialMissionTier;
    state.floors = [];
    state.collectibles = [];
    state.particles = [];

    // Sync React UI states
    setScore(0);
    setCoinsCollected(0);
    setGemsCollected(0);
    setHealth(100);
    setMagnetActive(false);
    setShieldActive(false);
    setSlowActive(false);
    setGhostActive(false);
    setFireActive(false);
    setFireCharge(0);
    setIsStarted(false);
    setMissions(state.missions);
    setMissionTier(initialMissionTier);

    // Helper functions for content generation
    const generateInitialGameObjects = () => {
      // Create starting floors
      let startWorldY = 300;
      for (let i = 0; i < 7; i++) {
        spawnFloor(startWorldY);
        startWorldY += 320;
      }
    };

    const getRandomColor = (exclude?: string) => {
      let filtered = COLOR_LIST;
      if (exclude) {
        filtered = COLOR_LIST.filter((c) => c !== exclude);
      }
      return filtered[Math.floor(Math.random() * filtered.length)];
    };

    const getSpawnProbabilities = (currentScore: number) => {
      if (currentScore < 50) {
        // Super simple early stage: No pure obstacle blocks, and few mismatches
        return { obstacleProb: 0.0, mismatchProb: 0.12 };
      } else if (currentScore < 120) {
        // Very easy early stage: 5% obstacles
        return { obstacleProb: 0.05, mismatchProb: 0.22 };
      } else if (currentScore < 300) {
        // Mid stage: moderate 12% obstacles density, 35% mismatches
        return { obstacleProb: 0.12, mismatchProb: 0.35 };
      } else {
        // Late stage sustained scaling: high obstacle density
        return { obstacleProb: 0.22, mismatchProb: 0.45 };
      }
    };

    const spawnFloor = (worldY: number) => {
      const id = "floor_" + Math.random().toString(36).substring(2, 9);
      const tiles: (Tile | null)[] = [null, null, null, null];

      const layoutSeed = Math.random();
      const matchingColor = state.playerColor;

      if (layoutSeed < 0.15) {
        // Color switcher floor: switch active color
        const targetNewColor = getRandomColor(state.playerColor);
        const switchLane = Math.floor(Math.random() * 4);
        tiles[switchLane] = { type: "color_switcher", color: targetNewColor };
      } else {
        const gapLane = Math.floor(Math.random() * 4);
        const matchLane = (gapLane + 1) % 4;

        tiles[matchLane] = { type: "match", color: matchingColor };

        const { obstacleProb, mismatchProb } = getSpawnProbabilities(state.score);

        // Randomly scatter mismatch or obstacle tiles based on level difficulty metrics
        for (let l = 0; l < 4; l++) {
          if (l === gapLane) continue;
          if (l === matchLane) continue;

          const fillSeed = Math.random();
          if (fillSeed < mismatchProb) {
            tiles[l] = { type: "mismatch", color: getRandomColor(matchingColor) };
          } else if (fillSeed < mismatchProb + obstacleProb) {
            tiles[l] = { type: "obstacle", color: COLORS.black }; // Pure chocolate warning spike danger!
          }
        }
      }

      state.floors.push({ id, y: worldY, tiles, passed: false });

      // Spawn Subway Surfers style continuous streams of coins!
      // Filter safe lanes: ONLY select lanes that are completely empty (null) or contain a matching sweet block!
      // This ensures players do not get baited by a coin line directly into a wrong-color mismatch tile or spike!
      const safeLanes: number[] = [];
      for (let l = 0; l < 4; l++) {
        const tile = tiles[l];
        if (!tile || tile.type === "match" || tile.type === "color_switcher") {
          safeLanes.push(l);
        }
      }

      if (safeLanes.length > 0) {
        const primaryLane = safeLanes[Math.floor(Math.random() * safeLanes.length)];
        // Extremely high stream probability (85% frequency)
        if (Math.random() < 0.85) {
          const coinCount = 5;
          const coinSpacing = 60; // 60px distance creates perfect flowing lines
          for (let i = 0; i < coinCount; i++) {
            const coinY = (worldY - 150) + (i * coinSpacing);
            state.collectibles.push({
              id: "coin_stream_" + Math.random().toString(36).substring(2, 9),
              lane: primaryLane,
              y: coinY,
              type: "coin",
              collected: false,
            });
          }
        }

        // Spawn occasional luxury powerups or gems on other safe lanes!
        if (Math.random() < 0.45) {
          const alternativeLanes = safeLanes.filter((l) => l !== primaryLane);
          const powerLane = alternativeLanes.length > 0 ? alternativeLanes[Math.floor(Math.random() * alternativeLanes.length)] : primaryLane;
          const powerY = worldY - 80;
          const powerSeed = Math.random();

          let type: Collectible["type"] = "gem"; // Matcha Mint Gems!
          if (powerSeed < 0.15) {
            type = "shield";
          } else if (powerSeed < 0.3) {
            type = "magnet";
          } else if (powerSeed < 0.45) {
            type = "slow";
          } else if (powerSeed < 0.6) {
            type = "ghost";
          }

          state.collectibles.push({
            id: "power_item_" + Math.random().toString(36).substring(2, 9),
            lane: powerLane,
            y: powerY,
            type,
            collected: false,
          });
        }
      }
    };

    const triggerBurst = (x: number, y: number, color: string, count: number = 18) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 6;
        state.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (Math.random() * 2), // upward bias
          size: 3 + Math.random() * 6,
          color,
          alpha: 1.0,
          decay: 0.015 + Math.random() * 0.02,
        });
      }
    };

    const triggerConfetti = (x: number, y: number) => {
      const particleColors = [COLORS.cyan, COLORS.pink, COLORS.orange, COLORS.purple, COLORS.gold];
      for (let i = 0; i < 35; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 8;
        state.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          size: 4 + Math.random() * 7,
          color: particleColors[Math.floor(Math.random() * particleColors.length)],
          alpha: 1.0,
          decay: 0.01 + Math.random() * 0.015,
        });
      }
    };

    // Build early setup
    generateInitialGameObjects();

    // Loop
    const updateGame = () => {
      if (!canvas || !ctx) return;

      // Stop loop immediately if game is not active (Game Over countdown or Menu states)
      // This saves valuable battery life, CPU cycles, and prevents background memory leaks!
      if (!state.isPlaying) {
        return;
      }

      // Record update reference to allow safe resuming on revive
      updateRef.current = updateGame;

      const laneWidth = canvas.width / 4;
      const ballRadius = Math.min(22, laneWidth * 0.22);

      const isPaused = state.isPaused;

      // Update Shake & Flash VFX even when paused
      if (state.shake > 0.1) {
        state.shake *= 0.86;
      } else {
        state.shake = 0;
      }

      if (state.flashAlpha > 0) {
        state.flashAlpha -= 0.022;
      } else {
        state.flashAlpha = 0;
      }

      // Compute proportional layout and coordinates for extreme responsive mobile adaptation
      const playerHeightFromBottom = Math.max(140, Math.min(240, canvas.height * 0.28));
      const floatOffset = state.isStarted ? 0 : Math.sin(Date.now() / 150) * 8;
      const playerY = (canvas.height - playerHeightFromBottom) + floatOffset;
      const playerX = state.playerVisualLane * laneWidth + laneWidth / 2;

      if (!isPaused) {
        // Lerp player visual lane
        state.playerVisualLane += (state.playerLane - state.playerVisualLane) * 0.28;

        // Smoothly lerp skin color
        if (!state.playerRenderColor) {
          state.playerRenderColor = state.playerColor;
        } else {
          state.playerRenderColor = lerpColor(state.playerRenderColor, state.playerColor, 0.08);
        }

        if (state.slowTimer > 0) {
          state.slowTimer--;
          if (state.slowTimer <= 0) setSlowActive(false);
        }
      if (state.magnetTimer > 0) {
        state.magnetTimer--;
        if (state.magnetTimer <= 0) setMagnetActive(false);
      }
      if (state.shieldTimer > 0) {
        state.shieldTimer--;
        if (state.shieldTimer <= 0) setShieldActive(false);
      }
      if (state.ghostTimer > 0) {
        state.ghostTimer--;
        if (state.ghostTimer <= 0) setGhostActive(false);
      }
      if (state.fireModeTimer > 0) {
        state.fireModeTimer--;
        if (state.fireModeTimer <= 0) setFireActive(false);
      }

      // Combo Decay
      if (state.comboTimer > 0) {
        state.comboTimer -= 1;
        if (state.comboTimer <= 0) {
          state.comboCount = 0;
          state.comboMultiplier = 1;
          setComboMultiplier(1);
        }
      }

      // Incremental frame and survival tracking for rotating tasks
      if (state.isStarted && state.isPlaying) {
        state.frameCounter++;
        if (state.frameCounter % 60 === 0) {
          state.secondsElapsed++;
          updateMissionProgress("survive_time", 1);
        }
      }

      // Proportional layout and coordinates already pre-computed above
      
      // Calculate falling speed (Idle state speed is zero)
      const effectiveSlow = state.slowTimer > 0 ? 0.5 : 1.0;
      const currentSpeed = state.isStarted ? (state.baseSpeed * state.speedMultiplier * effectiveSlow) : 0;

      // Increment distance
      if (state.isPlaying && state.isStarted) {
        state.worldY += currentSpeed;
      }

      // Clean/Spawn Floors
      state.floors = state.floors.filter((f) => {
        // Floor is visual if it hasn't scrolled too far past the bottom view boundary
        const screenY = playerY - (f.y - state.worldY);
        // Exclude floors that are too far behind the player (scrolled off bottom)
        return screenY < canvas.height + 100;
      });

      // Maintain active Floors density (at least 8 items ahead)
      while (state.floors.length < 8) {
        const lastFloor = state.floors[state.floors.length - 1];
        const nextWorldY = lastFloor ? lastFloor.y + 320 : state.worldY + 400;
        spawnFloor(nextWorldY);
      }

      // Filter collectibles
      state.collectibles = state.collectibles.filter((c) => {
        const screenY = playerY - (c.y - state.worldY);
        // Exclude collectibles that are too far behind the player (scrolled off bottom)
        return screenY < canvas.height + 100 && !c.collected;
      });

      // Update Particles
      state.particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;
        // Gravity effect
        p.vy += 0.15;
      });
      state.particles = state.particles.filter((p) => p.alpha > 0);

      // Player coordinates already pre-computed above
      
      // Collision Check: Collectibles
      state.collectibles.forEach((c) => {
        if (c.collected) return;

        const screenCX = c.lane * laneWidth + laneWidth / 2;
        const screenCY = playerY - (c.y - state.worldY);

        // Distance check
        let dist = Math.hypot(playerX - screenCX, playerY - screenCY);

        // Magnet attraction simulation in screen-space
        if (state.magnetTimer > 0 && dist < 210) {
          const dx = playerX - screenCX;
          const dy = playerY - screenCY;
          const pullSpeed = 16; // constant pull speed targeting the ball Center
          const angle = Math.atan2(dy, dx);
          
          const moveDistance = Math.min(dist, pullSpeed);
          const nextScreenCX = screenCX + Math.cos(angle) * moveDistance;
          const nextScreenCY = screenCY + Math.sin(angle) * moveDistance;
          
          // back convert to lane and world coordinates
          c.lane = (nextScreenCX - laneWidth / 2) / laneWidth;
          c.y = state.worldY + (playerY - nextScreenCY);
          
          if (c.lane < 0) c.lane = 0;
          if (c.lane > 3) c.lane = 3;
        }

        if (dist < ballRadius + 18) {
          c.collected = true;
          if (c.type === "coin") {
            state.coins += 1;
            setCoinsCollected(state.coins);
            
            state.coinsCollectedInRun = (state.coinsCollectedInRun || 0) + 1;
            updateMissionProgress("collect_coins", 1);

            playCoinSound();
            triggerBurst(screenCX, screenCY, COLORS.gold, 8);
          } else if (c.type === "gem") {
            state.gems += 1;
            setGemsCollected(state.gems);
            playCoinSound();
            triggerBurst(screenCX, screenCY, COLORS.emerald, 12);
          } else if (c.type === "shield") {
            state.shieldTimer = 350; // frames
            setShieldActive(true);
            playPowerupSound();
            triggerBurst(screenCX, screenCY, COLORS.cyan, 20);

            // Screen Shake & Flash
            state.shake = 10;
            state.flashAlpha = 0.45;
            state.flashColor = COLORS.cyan;
          } else if (c.type === "magnet") {
            state.magnetTimer = 450; // frames
            setMagnetActive(true);
            playPowerupSound();
            triggerBurst(screenCX, screenCY, COLORS.pink, 20);

            // Screen Shake & Flash
            state.shake = 10;
            state.flashAlpha = 0.45;
            state.flashColor = COLORS.pink;
          } else if (c.type === "slow") {
            state.slowTimer = 300; // frames
            setSlowActive(true);
            playPowerupSound();
            triggerBurst(screenCX, screenCY, COLORS.green, 20);

            // Screen Shake & Flash
            state.shake = 10;
            state.flashAlpha = 0.45;
            state.flashColor = COLORS.purple;
          } else if (c.type === "ghost") {
            state.ghostTimer = 350; // frames
            setGhostActive(true);
            playPowerupSound();
            triggerBurst(screenCX, screenCY, "#c084fc", 25);

            state.ghostPowersCollectedInRun = (state.ghostPowersCollectedInRun || 0) + 1;
            updateMissionProgress("use_ghost", 1);
            showToast("👻 GHOST MODE: PASSTHROUGH!");

            // Screen Shake & Flash
            state.shake = 12;
            state.flashAlpha = 0.45;
            state.flashColor = "#a855f7";
          }
        }
      });

      // Collision Check: Floors (Checking when player crosses floor boundary)
      state.floors.forEach((f) => {
        if (f.passed) return;

        // Player passes floor if f.y crosses state.worldY (zero-skip, lag-proof triggers)
        if (f.y <= state.worldY) {
          f.passed = true;

          // Determine lane floor is intersecting
          const lane = state.playerLane;
          const activeTile = f.tiles[lane];

          if (activeTile) {
            const isFireActive = state.fireModeTimer > 0;
            const isGhostActive = state.ghostTimer > 0;

            if (activeTile.type === "color_switcher") {
              // Paint switch
              state.playerColor = activeTile.color;
              triggerConfetti(playerX, playerY);
              playPowerupSound();
            } else {
              // Determine same color matchup
              const isSameColor = activeTile.color === state.playerColor;
              const isGhostIntangible = isGhostActive && !isSameColor;

              if (isGhostIntangible) {
                // Ghost passes safely through mismatched/obstacles without damage
              } else if (isSameColor || isFireActive) {
                // Smashed match! (Same color OR empowered by Fire Mode)
                state.comboCount += 1;
                state.comboTimer = 110; // active frames
                if (state.comboCount % 3 === 0 && state.comboMultiplier < 5) {
                  state.comboMultiplier += 1;
                  setComboMultiplier(state.comboMultiplier);
                }

                // Fill fire charge if not already active
                if (!isFireActive) {
                  state.fireCharge = Math.min(100, state.fireCharge + 15);
                  setFireCharge(state.fireCharge);

                  if (state.fireCharge >= 100) {
                    state.fireModeTimer = 360; // 6 seconds of comet energy!
                    state.fireCharge = 0;
                    setFireCharge(0);
                    setFireActive(true);
                    playPowerupSound();

                    state.fireModesActivatedInRun = (state.fireModesActivatedInRun || 0) + 1;
                    updateMissionProgress("fire_mode", 1);
                    showToast("🔥 UNLEASHED FIRE MODE! 2x SCORE MULTIPLIER!");

                    // Epic activation feedback!
                    state.shake = 22;
                    state.flashAlpha = 0.6;
                    state.flashColor = "rgba(255, 166, 43, 0.75)";
                  }
                }

                // Health Recovery: restore health by collecting/passing matching colors
                state.health = Math.min(100, state.health + 8);
                setHealth(state.health);

                state.colorsSmashedInRun = (state.colorsSmashedInRun || 0) + 1;
                updateMissionProgress("collect_colors", 1);

                const basePoints = 12;
                const fireBoost = isFireActive ? 2 : 1; 

                const valueGained = basePoints * state.comboMultiplier * state.missionTier * fireBoost;
                state.score += valueGained;
                setScore(state.score);
                onScoreUpdate(state.score);

                // Sound & Particle VFX
                playSmashSound();
                triggerBurst(playerX, playerY, isFireActive ? "#ff5722" : state.playerColor, 25);

                // Shockwave pulse speed surge
                state.speedMultiplier = Math.min(2.0, state.speedMultiplier + 0.025);

                // Destroy obstacle
                f.tiles[lane] = null;
              } else {
                // WRONG COLOR COLLISION (Mismatched color or spike obstacle)
                if (state.shieldTimer > 0) {
                  // Shield saves! Burst shield bubble instead of losing health
                  state.shieldTimer = 0;
                  setShieldActive(false);
                  playMishapSound();
                  triggerBurst(playerX, playerY, COLORS.cyan, 35);
                  // Destroy mismatch tile out of mercy
                  f.tiles[lane] = null;
                } else {
                  // Reduce health on wrong color collision
                  state.health = Math.max(0, state.health - 25);
                  setHealth(state.health);

                  // Impact visuals and sounds
                  state.shake = 16;
                  state.flashAlpha = 0.45;
                  state.flashColor = "#ef4444"; // Damage flash
                  playMishapSound();
                  triggerBurst(playerX, playerY, "#ef4444", 25);

                  // Clear tile to let player pass through
                  f.tiles[lane] = null;

                  if (state.health <= 0) {
                    // Game Over! Crashing hard
                    state.isPlaying = false;
                    setTimeout(() => {
                      onGameOver(state.score, state.coins, state.gems, state.missionTier);
                    }, 1000);
                  } else {
                    showToast("💥 WRONG COLOR! HEALTH DECREASED!");
                  }
                }
              }
            }
          } else {
            // Passed empty gap safely: award +2 survival score
            state.score += 2;
            setScore(state.score);
            onScoreUpdate(state.score);
          }
        }
      });

      } // end block if (!isPaused)

      // Gradually increase difficulty speed multiplier with smooth limits
      if (state.isPlaying && state.isStarted && !isPaused) {
        if (state.score < 120) {
          state.speedMultiplier = 0.85 + (state.score / 600);
        } else if (state.score < 300) {
          state.speedMultiplier = 1.05 + ((state.score - 120) / 450);
        } else {
          state.speedMultiplier = Math.min(2.2, 1.45 + ((state.score - 300) / 300));
        }
      }

      // RENDERING SECTION
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      // Apply screen shake translate
      if (state.shake > 0) {
        const shakeX = (Math.random() - 0.5) * state.shake;
        const shakeY = (Math.random() - 0.5) * state.shake;
        ctx.translate(shakeX, shakeY);
      }

      // 1. Paint alternating cozy candy-lane background columns for pristine visual rhythm
      const alternateColors = ["#1f1432", "#271b3d"]; 
      for (let l = 0; l < 4; l++) {
        ctx.fillStyle = alternateColors[l % 2];
        ctx.fillRect(l * laneWidth, 0, laneWidth, canvas.height);
      }

      // Draw horizontal scrolling sweet sugar dot indicators for velocity feedback
      ctx.fillStyle = "rgba(255, 117, 143, 0.12)";
      const scrollOffset = state.worldY % 60;
      for (let y = scrollOffset - 60; y < canvas.height; y += 60) {
        ctx.beginPath();
        // Place beautiful dotted horizontal lines representing sweet sugar crystals
        for (let x = 12; x < canvas.width; x += 18) {
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        }
        ctx.fill();
      }

      // Draw beautiful biscuit biscuit boundary dividers
      ctx.strokeStyle = "rgba(255, 213, 79, 0.14)";
      ctx.lineWidth = 2.5;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(i * laneWidth, 0);
        ctx.lineTo(i * laneWidth, canvas.height);
        ctx.stroke();
      }

      // 2. Render Floors
      state.floors.forEach((f) => {
        const screenY = playerY - (f.y - state.worldY);

        // Don't draw if offscreen
        if (screenY < -40 || screenY > canvas.height + 40) return;

        for (let l = 0; l < 4; l++) {
          const tile = f.tiles[l];
          if (!tile) continue;

          const startX = l * laneWidth + 8;
          const rectWidth = laneWidth - 16;
          const rectHeight = 24;

          ctx.shadowBlur = 12;
          ctx.shadowColor = tile.color;

          if (tile.type === "color_switcher") {
            // Paint segment node
            ctx.shadowBlur = 22;
            ctx.fillStyle = tile.color;
            ctx.beginPath();
            ctx.roundRect(startX, screenY, rectWidth, rectHeight, 12);
            ctx.fill();

            // Draw spiral pattern in center
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 10px monospace";
            ctx.textAlign = "center";
            ctx.fillText("COLOR SWITCH", startX + rectWidth / 2, screenY + 16);
          } else if (tile.type === "match") {
            // Valid matches
            ctx.fillStyle = tile.color;
            ctx.beginPath();
            ctx.roundRect(startX, screenY, rectWidth, rectHeight, 6);
            ctx.fill();

            // Draw minor neon white highlight inside
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(startX + 4, screenY + 4, rectWidth - 8, rectHeight - 8, 4);
            ctx.stroke();
          } else if (tile.type === "obstacle") {
            // Deadly Sour Dark Cocoa Hazard Block
            ctx.fillStyle = "#1b0f28";
            ctx.shadowColor = "#ff4d6d";
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.roundRect(startX, screenY, rectWidth, rectHeight, 6);
            ctx.fill();

            // Draw coral warning stripes with nice thickness
            ctx.strokeStyle = "#ff4d6d";
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            for (let s = startX + 12; s < startX + rectWidth - 10; s += 20) {
              ctx.moveTo(s, screenY + 18);
              ctx.lineTo(s + 6, screenY + 6);
            }
            ctx.stroke();

            // Additional hazardous white outlines
            ctx.strokeStyle = "rgba(255,255,255,0.4)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(startX + 1, screenY + 1, rectWidth - 2, rectHeight - 2, 5);
            ctx.stroke();
          } else {
            // Mismatch block - different colors
            ctx.fillStyle = tile.color;
            ctx.beginPath();
            ctx.roundRect(startX, screenY, rectWidth, rectHeight, 6);
            ctx.fill();

            // Minor core detail
            ctx.fillStyle = "rgba(0,0,0,0.2)";
            ctx.fillRect(startX, screenY + 16, rectWidth, 8);
          }
        }
      });

      // Clear shadows for general elements
      ctx.shadowBlur = 0;

      // 3. Render Collectibles
      state.collectibles.forEach((c) => {
        if (c.collected) return;

        const screenX = c.lane * laneWidth + laneWidth / 2;
        const screenY = playerY - (c.y - state.worldY);

        if (screenY < -20 || screenY > canvas.height + 20) return;

        ctx.shadowBlur = 10;

        if (c.type === "coin") {
          ctx.fillStyle = COLORS.gold;
          ctx.shadowColor = COLORS.gold;
          ctx.beginPath();
          ctx.arc(screenX, screenY, 11, 0, Math.PI * 2);
          ctx.fill();

          // Internal dollar mark label
          ctx.fillStyle = "#1e1b4b";
          ctx.font = "bold 10px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("C", screenX, screenY);
        } else if (c.type === "gem") {
          ctx.fillStyle = COLORS.emerald;
          ctx.shadowColor = COLORS.emerald;
          ctx.beginPath();
          ctx.moveTo(screenX, screenY - 14);
          ctx.lineTo(screenX + 10, screenY);
          ctx.lineTo(screenX, screenY + 14);
          ctx.lineTo(screenX - 10, screenY);
          ctx.closePath();
          ctx.fill();

          // Sparkle dot
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(screenX, screenY - 2, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Special powerups
          let col = COLORS.cyan;
          let symbol = "🛡️";

          if (c.type === "magnet") {
            col = COLORS.pink;
            symbol = "🧲";
          } else if (c.type === "slow") {
            col = COLORS.purple;
            symbol = "⏱️";
          } else if (c.type === "ghost") {
            col = "#a855f7";
            symbol = "👻";
          }

          ctx.fillStyle = col;
          ctx.shadowColor = col;
          ctx.beginPath();
          ctx.arc(screenX, screenY, 16, 0, Math.PI * 2);
          ctx.fill();

          // white core ring
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(screenX, screenY, 13, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = "#ffffff";
          ctx.font = "12px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(symbol, screenX, screenY);
        }
      });

      ctx.shadowBlur = 0;

      // 4. Render Particles
      state.particles.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1.0; // reset

      // 5. Render Active Ball
      if (state.isPlaying) {
        ctx.save();
        const isFire = state.fireModeTimer > 0;
        const isGhost = state.ghostTimer > 0;

        if (isGhost) {
          ctx.globalAlpha = 0.55; // Semi-transparent passthrough ghost look
        }

        // Fire Mode high-efficiency particle trail
        if (isFire) {
          const sparkColor = Math.random() < 0.5 ? "#ffa62b" : "#ff4d6d";
          state.particles.push({
            x: playerX + (Math.random() - 0.5) * ballRadius,
            y: playerY + ballRadius * 0.4,
            vx: (Math.random() - 0.5) * 3,
            vy: 2 + Math.random() * 4,
            size: 2 + Math.random() * 4,
            color: sparkColor,
            alpha: 1.0,
            decay: 0.03,
          });
        }

        if (isFire) {
          // --- FULLY ACTIVE DESIGN: REALISTIC BURNING FIRE SIMULATION ---
          const time = Date.now() * 0.04;
          const flameLayers = 3; // 3 core layers of fire (Outer Red, Mid Orange/Yellow, Inner White/Yellow)
          
          ctx.save();
          for (let layer = 0; layer < flameLayers; layer++) {
            const isOuter = layer === 0;
            const isMid = layer === 1;
            
            let fireColorStart = "rgba(255, 45, 0, 0.7)";
            let fireColorEnd = "rgba(255, 120, 0, 0)";
            let baseSizeMult = 1.6;
            let speedMult = 1.0;
            
            if (isMid) {
              fireColorStart = "rgba(255, 135, 0, 0.85)";
              fireColorEnd = "rgba(255, 230, 0, 0)";
              baseSizeMult = 1.25;
              speedMult = 1.3;
            } else if (layer === 2) {
              fireColorStart = "rgba(255, 255, 220, 0.95)";
              fireColorEnd = "rgba(255, 180, 0, 0.1)";
              baseSizeMult = 0.8;
              speedMult = 1.6;
            }
            
            // Render 8 realistic dancing flame whips
            const tongueCount = 8;
            for (let i = 0; i < tongueCount; i++) {
              const baseAngle = (i * Math.PI * 2) / tongueCount;
              // Organic waving/flickering using trigonometric noise
              const wave = Math.sin(time * speedMult + i * 2.1) * 0.25;
              const angle = baseAngle + wave;
              
              // Pulsing flame tongues stretching upwards based on relative wind speed
              const pulse = 1.1 + Math.sin(time * 0.7 + i * 3.7) * 0.45;
              const height = ballRadius * baseSizeMult * pulse;
              
              // Top apex of flame
              const fx = playerX + Math.cos(angle) * height;
              const fy = playerY + Math.sin(angle) * height - (height * 0.5); // upward bias for burning realistic look
              
              const leftAngle = angle - 0.3;
              const rightAngle = angle + 0.3;
              const lx = playerX + Math.cos(leftAngle) * ballRadius;
              const ly = playerY + Math.sin(leftAngle) * ballRadius;
              const rx = playerX + Math.cos(rightAngle) * ballRadius;
              const ry = playerY + Math.sin(rightAngle) * ballRadius;
              
              const grad = ctx.createLinearGradient(playerX, playerY, fx, fy);
              grad.addColorStop(0, fireColorStart);
              grad.addColorStop(0.4, fireColorStart);
              grad.addColorStop(1, fireColorEnd);
              
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.moveTo(lx, ly);
              ctx.quadraticCurveTo(
                playerX + Math.cos(angle) * (height * 0.55),
                playerY + Math.sin(angle) * (height * 0.55) - (height * 0.25),
                fx,
                fy
              );
              ctx.quadraticCurveTo(
                playerX + Math.cos(angle) * (height * 0.55),
                playerY + Math.sin(angle) * (height * 0.55) - (height * 0.25),
                rx,
                ry
              );
              ctx.closePath();
              ctx.fill();
            }
          }
          ctx.restore();

          // Blazing central ball body
          const bodyGrad = ctx.createRadialGradient(
            playerX - ballRadius * 0.2, 
            playerY - ballRadius * 0.2, 
            0, 
            playerX, 
            playerY, 
            ballRadius
          );
          bodyGrad.addColorStop(0, "#ffffff");
          bodyGrad.addColorStop(0.3, "#fff6aa");
          bodyGrad.addColorStop(0.7, "#ff8000");
          bodyGrad.addColorStop(1, "#c00000"); 
          ctx.fillStyle = bodyGrad;
          ctx.beginPath();
          ctx.arc(playerX, playerY, ballRadius, 0, Math.PI * 2);
          ctx.fill();

          // Shockwave flame border ring (looks incredibly hot)
          ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(playerX, playerY, ballRadius + 2, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          // --- ACCUMULATING SPEC: INTENSIFY FIRE BASED ON CHARGE LEVEL ---
          if (state.fireCharge > 0) {
            const chargeIntensity = state.fireCharge / 100;
            const time = Date.now() * 0.04;
            
            ctx.save();
            // Subtle, flickering, realistic flames wrapping standard ball (scales directly with charge level)
            const chargeTongues = 6;
            for (let i = 0; i < chargeTongues; i++) {
              const baseAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4; // Fire rises upwards mostly
              const wave = Math.sin(time + i * 1.8) * 0.2;
              const angle = baseAngle + wave;
              
              const pulse = 0.8 + Math.sin(time * 0.8 + i * 2.5) * 0.3;
              const height = ballRadius * 1.1 * chargeIntensity * pulse;
              
              const fx = playerX + Math.cos(angle) * (ballRadius + height);
              const fy = playerY + Math.sin(angle) * (ballRadius + height) - (height * 0.3);
              
              const leftAngle = angle - 0.25;
              const rightAngle = angle + 0.25;
              const lx = playerX + Math.cos(leftAngle) * ballRadius;
              const ly = playerY + Math.sin(leftAngle) * ballRadius;
              const rx = playerX + Math.cos(rightAngle) * ballRadius;
              const ry = playerY + Math.sin(rightAngle) * ballRadius;
              
              const grad = ctx.createLinearGradient(playerX, playerY, fx, fy);
              grad.addColorStop(0, "rgba(255, 80, 0, 0.6)");
              grad.addColorStop(0.5, "rgba(255, 140, 0, 0.45)");
              grad.addColorStop(1, "rgba(255, 230, 0, 0)");
              
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.moveTo(lx, ly);
              ctx.quadraticCurveTo(
                playerX + Math.cos(angle) * (ballRadius + height * 0.5),
                playerY + Math.sin(angle) * (ballRadius + height * 0.5) - (height * 0.15),
                fx,
                fy
              );
              ctx.quadraticCurveTo(
                playerX + Math.cos(angle) * (ballRadius + height * 0.5),
                playerY + Math.sin(angle) * (ballRadius + height * 0.5) - (height * 0.15),
                rx,
                ry
              );
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }

          // Standard ball using color
          ctx.fillStyle = state.playerRenderColor || state.playerColor;
          ctx.beginPath();
          ctx.arc(playerX, playerY, ballRadius, 0, Math.PI * 2);
          ctx.fill();

          // --- FIRE PROGRESS VISUALIZATION: DISPLAYED INSIDE THE BALL ONLY ---
          if (state.fireCharge > 0) {
            const chargeRatio = state.fireCharge / 100;

            // Draw a beautiful circular fire tracking border strictly inside the ball
            ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(
              playerX,
              playerY,
              ballRadius - 4,
              -Math.PI / 2,
              -Math.PI / 2 + Math.PI * 2 * chargeRatio
            );
            ctx.stroke();

            // Inner glowing core of fire progress
            const coreSize = ballRadius * 0.65 * chargeRatio;
            const coreGrad = ctx.createRadialGradient(
              playerX,
              playerY,
              0,
              playerX,
              playerY,
              coreSize
            );
            coreGrad.addColorStop(0, "#ffffff");
            coreGrad.addColorStop(0.4, "#ffa62b");
            coreGrad.addColorStop(1, "#ff4d6d");
            
            ctx.fillStyle = coreGrad;
            ctx.beginPath();
            ctx.arc(playerX, playerY, coreSize, 0, Math.PI * 2);
            ctx.fill();
          }

          // Gloss accent
          ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
          ctx.beginPath();
          ctx.arc(playerX - ballRadius * 0.22, playerY - ballRadius * 0.22, ballRadius * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ghostly aura waves
        if (isGhost) {
          ctx.strokeStyle = "rgba(168, 85, 247, 0.75)";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(playerX, playerY, ballRadius + 6 + Math.sin(Date.now() / 100) * 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 6. Draw active bubble power shield surrounding ball
        if (state.shieldTimer > 0) {
          ctx.strokeStyle = "rgba(6, 182, 212, 0.85)";
          ctx.lineWidth = 4 + Math.sin(state.worldY * 0.15) * 2;
          ctx.shadowBlur = 15;
          ctx.shadowColor = COLORS.cyan;
          ctx.beginPath();
          ctx.arc(playerX, playerY, ballRadius + 14, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Draw magnetic field waves moving if active
        if (state.magnetTimer > 0) {
          ctx.strokeStyle = "rgba(236, 72, 153, 0.6)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(playerX, playerY, ballRadius + 10 + (state.worldY % 35), 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();
      }

      // Draw screen overlay flash
      if (state.flashAlpha > 0) {
        ctx.fillStyle = state.flashColor;
        ctx.globalAlpha = state.flashAlpha;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1.0;
      }

      // Beautiful low-health red pulsing vignette border feedback (Premium visual alert)
      if (state.isPlaying && state.isStarted && state.health <= 25) {
        const pulse = 0.35 + Math.sin(Date.now() / 150) * 0.15;
        ctx.save();
        const lowHealthVignette = ctx.createRadialGradient(
          canvas.width / 2,
          canvas.height / 2,
          canvas.height * 0.35,
          canvas.width / 2,
          canvas.height / 2,
          canvas.height * 0.8
        );
        lowHealthVignette.addColorStop(0, "rgba(239, 68, 68, 0)");
        lowHealthVignette.addColorStop(1, `rgba(239, 68, 68, ${pulse})`);
        
        ctx.fillStyle = lowHealthVignette;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
      }

      ctx.restore(); // Restores translated context (the shake offset)

      // Infinite loop trigger
      animationFrameId = requestAnimationFrame(updateGame);
    };

    animationFrameId = requestAnimationFrame(updateGame);

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
    };
  }, [activeSkinColor]);

  return (
    <div className="relative w-full h-full flex flex-col select-none overflow-hidden bg-[#1e1333] text-white">
      {/* Container Ref wraps canvas with direct touch column-tracking */}
      <div 
        ref={containerRef} 
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onMouseDown={onMouseDown}
        className="relative w-full flex-grow h-0 cursor-pointer"
      >
        <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" id="game_canvas" />

        {/* Floating Headers / Top-Bar stats */}
        <div className="absolute top-4 inset-x-4 flex justify-between items-start pointer-events-none z-10 bg-transparent">
          <div className="flex flex-col gap-2 pointer-events-auto">
            <div className="flex gap-2">
              <button
                onClick={handlePauseToggle}
                onTouchStart={(e) => { e.stopPropagation(); handlePauseToggle(); }}
                className="bg-[#2a1b40]/95 backdrop-blur-md border border-[#b39ddb]/35 p-2 rounded-xl text-yellow-400 hover:text-white shadow-lg flex items-center justify-center hover:bg-[#ff758f]/20 active:scale-90 transition-all cursor-pointer"
                title="Pause Sweet Run"
              >
                <Pause className="w-4 h-4 fill-current text-yellow-400" />
              </button>
              
              <div className="bg-[#2a1b40]/90 backdrop-blur-md border border-[#ffa62b]/20 px-3 py-1.5 rounded-xl flex items-center gap-1 shadow-lg">
                <span className="text-yellow-400 font-bold">🟡</span>
                <span className="font-mono text-sm font-bold text-[#ffd54f]">{coinsCollected}</span>
              </div>
              <div className="bg-[#2a1b40]/90 backdrop-blur-md border border-[#5cdb95]/20 px-3 py-1.5 rounded-xl flex items-center gap-1 shadow-lg">
                <span className="text-emerald-400 font-bold">💎</span>
                <span className="font-mono text-sm font-bold text-[#81c784]">{gemsCollected}</span>
              </div>
              <div className="bg-[#2a1b40]/90 backdrop-blur-md border border-red-500/35 px-3 py-1.5 rounded-xl flex items-center gap-2 shadow-lg">
                <span className="text-red-500 font-bold text-xs">❤️</span>
                <div className="w-14 h-2 bg-gray-950 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-red-600 to-pink-500 transition-all duration-300" style={{ width: `${health}%` }} />
                </div>
                <span className="font-mono text-xs font-bold text-red-400">{health}%</span>
              </div>
            </div>

            {/* Subway Surfers Multiplier Badge */}
            <div className="bg-gradient-to-r from-pink-600 to-amber-500 border border-amber-300/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-lg max-w-fit">
              <Compass className="w-4 h-4 text-white animate-spin-slow" />
              <span className="text-xs font-bold tracking-tight text-white uppercase">
                Multiplier: <span className="font-mono font-black text-white text-sm">x{missionTier}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end">
            <span className="text-[10px] uppercase text-[#b39ddb] font-bold tracking-widest">Score</span>
            <span className="font-mono text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-[#ff758f] via-[#ffa62b] to-[#ffd54f]">
              {score}
            </span>
          </div>
        </div>

        {/* Dynamic Combo & Active Power Ups Tray */}
        <div className="absolute top-26 inset-x-4 flex flex-col gap-2 pointer-events-none z-10">
          {/* Active Buffs */}
          <div className="flex flex-wrap gap-2 justify-center">
            {shieldActive && (
              <div className="px-3 py-1 rounded-full bg-blue-950/95 border border-blue-400/40 text-blue-100 text-[10px] font-bold flex items-center gap-1.5 animate-pulse shadow-md">
                <Shield className="w-3.5 h-3.5 text-blue-400" />
                <span>SHIELDED</span>
              </div>
            )}
            {magnetActive && (
              <div className="px-3 py-1 rounded-full bg-rose-950/95 border border-rose-400/40 text-rose-100 text-[10px] font-bold flex items-center gap-1.5 animate-pulse shadow-md">
                <span className="text-xs">🧲</span>
                <span>MAGNET</span>
              </div>
            )}
            {slowActive && (
              <div className="px-3 py-1 rounded-full bg-violet-950/95 border border-violet-400/40 text-violet-100 text-[10px] font-bold flex items-center gap-1.5 animate-pulse shadow-md">
                <span className="text-xs">⏱️</span>
                <span>SLOW-MO</span>
              </div>
            )}
            {ghostActive && (
              <div className="px-3 py-1 rounded-full bg-purple-950/95 border border-purple-400/40 text-purple-100 text-[10px] font-bold flex items-center gap-1.5 animate-pulse shadow-md">
                <Ghost className="w-3.5 h-3.5 text-purple-400" />
                <span>GHOST</span>
              </div>
            )}
            {fireActive && (
              <div className="px-3 py-1 rounded-full bg-amber-950/95 border border-amber-400/40 text-amber-100 text-[10px] font-bold flex items-center gap-1.5 animate-pulse shadow-md">
                <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span>COMET FIRE MODE (2x SCORE!)</span>
              </div>
            )}
          </div>

          {comboMultiplier > 1 && (
            <div className="self-center bg-amber-500/20 text-[#ffa62b] border border-[#ffa62b]/35 px-3 py-1 rounded-xl text-xs font-black animate-bounce flex items-center gap-1 shadow-lg shadow-amber-500/5">
              <Zap className="w-3.5 h-3.5 fill-[#ffa62b] text-[#ffa62b]" />
              <span>{comboMultiplier}X SWEET SPEED MATCH!</span>
            </div>
          )}
        </div>

        {/* Game Paused Overlay with Centered Missions ONLY visible here in gameplay */}
        {isPaused && (
          <div className="absolute inset-0 bg-[#0e071be0] backdrop-blur-md flex flex-col justify-center items-center z-40 px-6">
            <div className="bg-indigo-950/95 border-2 border-[#b39ddb]/40 p-6 rounded-3xl shadow-2xl flex flex-col items-center w-full max-w-xs animate-scale-in text-center">
              <span className="text-4xl mb-2 select-none">⏸️</span>
              <h2 className="text-xl font-black tracking-widest text-[#cf75ff] uppercase">
                GAME PAUSED
              </h2>
              <p className="text-gray-400 text-[11px] leading-snug mt-1 max-w-[210px]">
                Your sugarball is resting. Take a breath and review your active tasks!
              </p>

              {/* Active Missions Area */}
              <div className="w-full bg-slate-900/60 rounded-2xl border border-indigo-400/20 p-3.5 mt-4 flex flex-col gap-2.5 text-left">
                <span className="text-[10px] uppercase tracking-wider text-pink-400 font-bold block border-b border-indigo-400/10 pb-1">
                  Active Missions (Tier {missionTier})
                </span>
                <div className="flex flex-col gap-2">
                  {missions.map((m) => (
                    <div key={m.id} className="flex flex-col gap-0.5">
                      <div className="flex justify-between items-start gap-1">
                        <span className={`text-[10px] leading-tight ${m.completed ? "line-through text-gray-500 font-normal" : "text-gray-300 font-medium"}`}>
                          {m.description}
                        </span>
                        <span className="font-mono text-[9px] text-[#ffd54f] font-bold">
                          {m.progress}/{m.target}
                        </span>
                      </div>
                      <div className="w-full h-1 bg-gray-800 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-gradient-to-r from-indigo-400 to-pink-500 transition-all duration-300"
                          style={{ width: `${(m.progress / m.target) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Control Buttons */}
              <div className="flex flex-col gap-2 w-full mt-5">
                <button
                  onClick={() => handlePauseToggle()}
                  className="w-full py-2.5 bg-gradient-to-r from-[#ff758f] via-[#ffa62b] to-[#ffd54f] text-[#140a24] font-black rounded-xl text-sm transition-all hover:brightness-110 active:scale-95 shadow-md font-bold"
                >
                  RESUME PLAY
                </button>
                <button
                  onClick={() => {
                    playTapSound();
                    onCloseGame();
                  }}
                  className="w-full py-2 bg-slate-900 border border-red-500/30 hover:bg-red-500/10 text-red-400 font-bold rounded-xl text-xs transition-all active:scale-95"
                >
                  QUIT MENU
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Toast banner notifications */}
        {toastMessage && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[85%] max-w-[280px] bg-indigo-950 border-2 border-amber-400 text-center px-4 py-3 rounded-2xl shadow-2xl z-40 pointer-events-none animate-bounce">
            <span className="text-xs font-black tracking-tight text-white block leading-snug">
              {toastMessage}
            </span>
          </div>
        )}

        {/* Idle Start state overlay (gently floating tap screen detector) */}
        {!isStarted && (
          <div className="absolute inset-0 bg-[#0e071bc5] backdrop-blur-sm flex flex-col justify-center items-center z-30 transition-all px-6">
            <div className="animate-bounce mb-4 bg-indigo-950/90 border border-pink-400/30 p-4 rounded-3xl shadow-2xl flex flex-col items-center">
              <span className="text-5xl mb-2 select-none filter drop-shadow-lg">🍭</span>
              <h1 className="text-lg font-black tracking-widest text-[#ff758f] uppercase block text-center">
                Pistachio & Berry Fling
              </h1>
              <p className="text-gray-400 text-[11px] text-center max-w-[190px] mt-1 leading-snug">
                Ball is resting. Click or tap anywhere to start bounding!
              </p>
            </div>
            <div className="flex flex-col items-center gap-1 overflow-hidden pointer-events-none">
              <span className="text-xs uppercase text-amber-400 font-bold tracking-widest animate-pulse">
                👇 TAP TO FLING 👇
              </span>
              <div className="px-3 py-1 bg-gray-800 border border-gray-600 rounded-lg text-white font-mono text-[10px] uppercase shadow-lg shadow-black/80">
                Tap lanes directly to slide!
              </div>
            </div>
          </div>
        )}

        {/* Keyboard tutorial helpers for desktop */}
        <div className="hidden md:flex absolute bottom-4 inset-x-0 justify-center pointer-events-none z-10">
          <div className="bg-[#1f1430]/80 text-xs text-[#b39ddb] px-4 py-2 rounded-full border border-[#b39ddb]/20 backdrop-blur-sm">
            Press <kbd className="px-1.5 py-0.5 bg-gray-800 rounded text-white font-mono">A</kbd> or <kbd className="px-1.5 py-0.5 bg-gray-800 rounded text-white font-mono">D</kbd> to slide lanes smoothly
          </div>
        </div>
      </div>
    </div>
  );
}
