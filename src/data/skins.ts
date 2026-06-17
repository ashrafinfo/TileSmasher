import { GameSkin, LeaderboardEntry } from "../types";

export const gameSkins: GameSkin[] = [
  {
    id: "default",
    name: "Cozy Bobble",
    rarity: "common",
    costType: "coins",
    cost: 0,
    unlocked: true,
    color: "#4ba3e3", // Soft Ice Berry Blue
    trailColor: "rgba(75, 163, 227, 0.4)",
    description: "The classic soft ice berry sphere. Sweet, friendly, and fast!",
  },
  {
    id: "solar_ember",
    name: "Mango Gummy",
    rarity: "rare",
    costType: "coins",
    cost: 250,
    unlocked: false,
    color: "#ffa62b", // Rich Apricot Mango Orange
    trailColor: "rgba(255, 166, 43, 0.4)",
    description: "A delightful mango jelly sphere that drops smooth peach trail ripples.",
  },
  {
    id: "emerald_glitch",
    name: "Matcha Mint",
    rarity: "rare",
    costType: "coins",
    cost: 500,
    unlocked: false,
    color: "#5cdb95", // Fresh Soothing Pistachio Green
    trailColor: "rgba(92, 219, 149, 0.4)",
    description: "A cool pistachio-matcha cream bubble leaving fresh organic paths behind.",
  },
  {
    id: "cosmic_nebula",
    name: "Taro Swirl",
    rarity: "epic",
    costType: "coins",
    cost: 1000,
    unlocked: false,
    color: "#b39ddb", // Fluffy Taro Purple
    trailColor: "rgba(179, 157, 219, 0.4)",
    description: "Dreamy whipped taro cream sphere carrying beautiful violet star dust.",
    auraStyle: "radial"
  },
  {
    id: "omega_plasma",
    name: "Berry Bounce",
    rarity: "epic",
    costType: "gems",
    cost: 25,
    unlocked: false,
    color: "#ff758f", // Sweet Strawberry Pink
    trailColor: "rgba(255, 117, 143, 0.4)",
    description: "Rich wild berry pudding bouncing with yummy sprinkles in its trail.",
  },
  {
    id: "void_shadow",
    name: "Vanilla Mallow",
    rarity: "mythic",
    costType: "gems",
    cost: 50,
    unlocked: false,
    color: "#fefaf0", // Pure Fluffy Vanilla Mallow White
    trailColor: "rgba(254, 250, 240, 0.5)",
    description: "Fluffy top-tier gourmet vanilla marshmallow. A legendary vintage flavor.",
    auraStyle: "flame"
  }
];

export const mockLeaderboard: LeaderboardEntry[] = [
  { rank: 1, name: "CandyQueen_88", score: 4830, skinId: "void_shadow" },
  { rank: 2, name: "BerryBliss", score: 3950, skinId: "cosmic_nebula" },
  { rank: 3, name: "MacaronMaster", score: 3200, skinId: "omega_plasma" },
  { rank: 4, name: "MangoTwist", score: 2850, skinId: "solar_ember" },
  { rank: 5, name: "MintyRacer", score: 2120, skinId: "emerald_glitch" },
  { rank: 6, name: "SweetTooth", score: 1780, skinId: "default" },
  { rank: 7, name: "ChocoCheeks", score: 1450, skinId: "solar_ember" }
];
