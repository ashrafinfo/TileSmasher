import React, { useState, useEffect } from "react";
import {
  Coins,
  Gem,
  Award,
  Sparkles,
  ShoppingBag,
  Volume2,
  VolumeX,
  Play,
  Calendar,
  HelpCircle,
  X,
  ChevronRight,
  TrendingUp,
  Shield,
  Clock,
} from "lucide-react";
import { GameSkin, PlayerStats, LeaderboardEntry } from "./types";
import { gameSkins, mockLeaderboard } from "./data/skins";
import { toggleSound, isSoundEnabled, playTapSound, playPowerupSound } from "./utils/audio";
import TileSmasherGame from "./components/TileSmasherGame";

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTab, setActiveTab] = useState<"menu" | "shop" | "leaderboard" | "daily" | "tutorial">("menu");

  // Player Stat engine (Persistent locally)
  const [stats, setStats] = useState<PlayerStats>({
    coins: 150, // default starter
    gems: 5,
    highScore: 120,
    unlockedSkins: ["default"],
    activeSkin: "default",
    lastDailyClaim: null,
    missionTier: 1,
  });

  // Sound enable state
  const [soundOn, setSoundOn] = useState(true);

  // Active game outcomes
  const [currentRunScore, setCurrentRunScore] = useState(0);
  const [reviveKey, setReviveKey] = useState(0);
  const [runSummary, setRunSummary] = useState<{
    score: number;
    coinsEarned: number;
    gemsEarned: number;
  } | null>(null);

  // Continue Run State
  const [showContinueCountdown, setShowContinueCountdown] = useState(false);
  const [countdownTimer, setCountdownTimer] = useState(9);
  const [preOverData, setPreOverData] = useState<{ score: number; coins: number; gems: number; finalTier: number } | null>(null);

  // Daily calendar state
  const [dailyClaimedToday, setDailyClaimedToday] = useState(false);
  const [showClaimAnimation, setShowClaimAnimation] = useState(false);

  // Load from local storage
  useEffect(() => {
    const saved = localStorage.getItem("tile_smasher_stats");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setStats({
          ...parsed,
          missionTier: parsed.missionTier || 1,
        });
      } catch (e) {
        console.error("Failed to parse saved game stats.", e);
      }
    }
    setSoundOn(isSoundEnabled());
  }, []);

  // Save stats helper
  const saveStats = (newStats: PlayerStats) => {
    setStats(newStats);
    localStorage.setItem("tile_smasher_stats", JSON.stringify(newStats));
  };

  // Check daily check-in
  useEffect(() => {
    if (stats.lastDailyClaim) {
      const today = new Date().toDateString();
      if (stats.lastDailyClaim === today) {
        setDailyClaimedToday(true);
      }
    }
  }, [stats.lastDailyClaim]);

  // Sfx toggler
  const handleToggleSound = () => {
    const result = toggleSound();
    setSoundOn(result);
  };

  const handleStartGame = () => {
    playTapSound();
    setRunSummary(null);
    setCurrentRunScore(0);
    setReviveKey(0); // Reset continue reference trackers
    setIsPlaying(true);
  };

  // Called when player crashes
  const handleGameOver = (finalScore: number, earnedCoins: number, earnedGems: number, finalTier: number) => {
    // If player has premium gems, allow them to consume 2 Gems to revive once!
    if (stats.gems >= 2 && !showContinueCountdown) {
      setPreOverData({ score: finalScore, coins: earnedCoins, gems: earnedGems, finalTier });
      setCountdownTimer(9);
      setShowContinueCountdown(true);
    } else {
      finalizeRun(finalScore, earnedCoins, earnedGems, finalTier);
    }
  };

  // Finalize run stats & scores
  const finalizeRun = (finalScore: number, earnedCoins: number, earnedGems: number, finalTier: number) => {
    setShowContinueCountdown(false);
    setIsPlaying(false);

    const checkHighScore = Math.max(stats.highScore, finalScore);
    const updatedStats: PlayerStats = {
      ...stats,
      coins: stats.coins + earnedCoins,
      gems: stats.gems + earnedGems,
      highScore: checkHighScore,
      missionTier: Math.max(stats.missionTier || 1, finalTier),
    };
    saveStats(updatedStats);

    setRunSummary({
      score: finalScore,
      coinsEarned: earnedCoins,
      gemsEarned: earnedGems,
    });
    setActiveTab("menu");
  };

  // Spend gems to continue run
  const handleContinueWithGems = () => {
    if (stats.gems >= 2 && preOverData) {
      playPowerupSound();
      const updated: PlayerStats = {
        ...stats,
        gems: stats.gems - 2,
      };
      saveStats(updated);
      setShowContinueCountdown(false);
      // Increment the reviveKey to notify the mounted game loop to resume with invincibility!
      setReviveKey((prev) => prev + 1);
    }
  };

  // Trigger countdown ticks
  useEffect(() => {
    if (!showContinueCountdown) return;
    const interval = setInterval(() => {
      setCountdownTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (preOverData) {
            finalizeRun(preOverData.score, preOverData.coins, preOverData.gems, preOverData.finalTier);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [showContinueCountdown, preOverData]);

  // Claim Daily Login Reward
  const claimDailyReward = () => {
    if (dailyClaimedToday) return;
    playPowerupSound();
    setShowClaimAnimation(true);

    const today = new Date().toDateString();
    const updatedStats: PlayerStats = {
      ...stats,
      coins: stats.coins + 150,
      gems: stats.gems + 5,
      lastDailyClaim: today,
    };
    saveStats(updatedStats);
    setDailyClaimedToday(true);

    setTimeout(() => {
      setShowClaimAnimation(false);
    }, 2500);
  };

  // Skin transactional purchase handler
  const buySkin = (skin: GameSkin) => {
    if (skin.costType === "coins") {
      if (stats.coins >= skin.cost) {
        playPowerupSound();
        const updatedLocked = [...stats.unlockedSkins, skin.id];
        const updatedStats: PlayerStats = {
          ...stats,
          coins: stats.coins - skin.cost,
          unlockedSkins: updatedLocked,
          activeSkin: skin.id, // Auto select upon purchase
        };
        saveStats(updatedStats);
      } else {
        alert("Not enough Neon Coins! Keep playing or claim daily packages.");
      }
    } else {
      if (stats.gems >= skin.cost) {
        playPowerupSound();
        const updatedLocked = [...stats.unlockedSkins, skin.id];
        const updatedStats: PlayerStats = {
          ...stats,
          gems: stats.gems - skin.cost,
          unlockedSkins: updatedLocked,
          activeSkin: skin.id,
        };
        saveStats(updatedStats);
      } else {
        alert("Not enough Mythic Gems! Grab some in game corridors or calendar checks.");
      }
    }
  };

  const selectSkin = (skinId: string) => {
    playTapSound();
    const updatedStats: PlayerStats = {
      ...stats,
      activeSkin: skinId,
    };
    saveStats(updatedStats);
  };

  // Locate current skin colors
  const activeSkinObj = gameSkins.find((s) => s.id === stats.activeSkin) || gameSkins[0];

  // Organize Dynamic leaderboard list containing active players + user
  const currentLeaderboard: LeaderboardEntry[] = [
    ...mockLeaderboard,
    { rank: 0, name: "YOU (Guest Smasher)", score: stats.highScore, skinId: stats.activeSkin, isPlayer: true },
  ]
    .sort((a, b) => b.score - a.score)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  return (
    <div className="h-screen bg-[#140a24] text-gray-100 flex flex-col font-sans selection:bg-[#ff758f] selection:text-white overflow-hidden">
      {/* Visual background atmospheric elements - warm orange and rose blush */}
      <div className="absolute top-0 inset-x-0 h-96 bg-gradient-to-b from-[#ff758f]/10 via-[#140a24]/0 to-transparent pointer-events-none" />

      {/* Main Container / Mobile Game frame constraint for extreme visual neatness */}
      <div className="w-full max-w-md mx-auto h-full flex flex-col relative z-10 border-x border-[#b39ddb]/20 shadow-2xl shadow-black/80 bg-[#1e1333]/95 overflow-hidden">
        
        {/* Core Top bar (Only show outside active gameplay) */}
        {!isPlaying && (
          <header className="p-4 flex items-center justify-between border-b border-[#b39ddb]/20 bg-[#2b1747]/40 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="text-xl font-black italic tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-[#ff758f] via-[#ffa62b] to-[#ffd54f]">
                TILE SMASHER
              </span>
              <span className="text-[10px] bg-[#ffa62b]/15 text-[#ffa62b] px-2.5 py-0.5 rounded-full border border-[#ffa62b]/30 font-bold uppercase tracking-wider animate-pulse">
                SWEETS
              </span>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={handleToggleSound}
                className="p-1 px-1.5 rounded-lg border border-[#b39ddb]/20 bg-[#2b1747]/40 hover:bg-[#2b1747]/75 text-[#b39ddb] transition-colors"
                title={soundOn ? "Mute sfx" : "Unmute sfx"}
                id="sound_toggle_btn"
              >
                {soundOn ? <Volume2 className="w-4 h-4 text-[#ffd54f]" /> : <VolumeX className="w-4 h-4 text-red-400" />}
              </button>
            </div>
          </header>
        )}

        {/* ACTIVE gameplay mounting slot */}
        {isPlaying ? (
          <div className="flex-grow flex flex-col relative h-full">
            <TileSmasherGame
              activeSkinColor={activeSkinObj.color}
              onScoreUpdate={(s) => setCurrentRunScore(s)}
              onGameOver={handleGameOver}
              onCloseGame={() => setIsPlaying(false)}
              reviveKey={reviveKey}
              initialMissionTier={stats.missionTier || 1}
            />
          </div>
        ) : (
          <main className="flex-grow p-4 flex flex-col relative overflow-y-auto">
            
            {/* Quick Top bar summary panel */}
            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="bg-[#24153a]/60 border border-[#b39ddb]/20 p-2 rounded-xl flex flex-col items-center justify-center relative overflow-hidden group shadow-md shadow-black/10">
                <Coins className="w-4 h-4 text-[#ffd54f] mb-0.5 group-hover:scale-115 transition-transform" />
                <span className="text-[10px] text-gray-400">Coins</span>
                <span className="font-mono text-sm font-black text-[#ffd54f]">{stats.coins}</span>
              </div>
              <div className="bg-[#24153a]/60 border border-[#b39ddb]/20 p-2 rounded-xl flex flex-col items-center justify-center relative overflow-hidden group shadow-md shadow-black/10">
                <Gem className="w-4 h-4 text-[#81c784] mb-0.5 group-hover:scale-115 transition-transform" />
                <span className="text-[10px] text-gray-400">Gems</span>
                <span className="font-mono text-sm font-black text-[#81c784]">{stats.gems}</span>
              </div>
              <div className="bg-[#24153a]/60 border border-[#b39ddb]/20 p-2 rounded-xl flex flex-col items-center justify-center relative overflow-hidden group shadow-md shadow-black/10">
                <Award className="w-4 h-4 text-[#4ba3e3] mb-0.5 group-hover:scale-115 transition-transform" />
                <span className="text-[10px] text-gray-400">Best Run</span>
                <span className="font-mono text-sm font-black text-[#4ba3e3]">{stats.highScore}</span>
              </div>
            </div>

            {/* Run summary results removed to favor centered absolute overlay */}

            {/* Render sub views cleanly inside index.html */}
            {activeTab === "menu" && (
              <div className="flex-grow flex flex-col justify-between py-6">
                
                {/* Visual Central Sphere Animation */}
                <div className="flex flex-col items-center my-6 relative">
                  <div className="absolute w-44 h-44 bg-[#ff758f]/10 rounded-full blur-3xl animate-pulse" />
                  
                  {/* Outer spinning ring segment */}
                  <div className="w-32 h-32 rounded-full border-2 border-dashed border-[#ffa62b]/30 flex items-center justify-center animate-spin" style={{ animationDuration: "12s" }}>
                    <div className="w-24 h-24 rounded-full border border-[#ff758f]/15 flex items-center justify-center" />
                  </div>

                  {/* Neon pulsing sphere */}
                  <div
                    className="absolute w-16 h-16 rounded-full flex items-center justify-center shadow-2xl cursor-pointer group"
                    style={{
                      background: `radial-gradient(circle at 35% 35%, ${activeSkinObj.color}, #20133a)`,
                      boxShadow: `0 0 25px ${activeSkinObj.color}80`,
                    }}
                    onClick={handleStartGame}
                  >
                    <Play className="w-7 h-7 text-white fill-white ml-1 group-hover:scale-115 transition-transform" />
                  </div>

                  <div className="text-center mt-6">
                    <span className="text-xs text-gray-400 uppercase tracking-widest block font-bold mb-1">
                      Selected Candy
                    </span>
                    <h2 className="text-lg font-bold text-white flex items-center gap-1.5 justify-center">
                      <span className="w-3 h-3 rounded-full animate-ping" style={{ backgroundColor: activeSkinObj.color }} />
                      {activeSkinObj.name}
                    </h2>
                  </div>
                </div>

                {/* Main Menu Action trigger list */}
                <div className="flex flex-col gap-3">
                  <button
                    onClick={handleStartGame}
                    className="w-full py-4 rounded-2xl font-black tracking-widest text-lg uppercase bg-gradient-to-r from-[#ff758f] via-[#ffa62b] to-[#ffd54f] [text-shadow:0_1px_2px_rgba(0,0,0,0.5)] text-[#1a0f28] hover:brightness-110 active:scale-98 transition-all flex items-center justify-center gap-2 shadow-xl shadow-[#ff758f]/10"
                    id="play_game_main_btn"
                  >
                    <Play className="w-5 h-5 fill-[#1a0f28] text-[#1a0f28]" />
                    START CANDY RUN
                  </button>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setActiveTab("shop")}
                      className="py-3 px-4 rounded-xl border border-[#b39ddb]/20 bg-[#2b1747]/40 hover:bg-[#2b1747]/75 text-sm font-semibold flex items-center gap-2 justify-center transition-all active:scale-95 text-white"
                      id="shop_nav_btn"
                    >
                      <ShoppingBag className="w-4 h-4 text-[#ff758f]" />
                      Candy Shop
                    </button>
                    <button
                      onClick={() => setActiveTab("leaderboard")}
                      className="py-3 px-4 rounded-xl border border-[#b39ddb]/20 bg-[#2b1747]/40 hover:bg-[#2b1747]/75 text-sm font-semibold flex items-center gap-2 justify-center transition-all active:scale-95 text-white"
                      id="leader_nav_btn"
                    >
                      <Award className="w-4 h-4 text-[#4ba3e3]" />
                      Leaderboard
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setActiveTab("daily")}
                      className="py-3 px-4 rounded-xl border border-[#b39ddb]/20 bg-[#2b1747]/40 hover:bg-[#2b1747]/75 text-sm font-semibold flex items-center gap-2 justify-center transition-all active:scale-95 text-white"
                      id="daily_nav_btn"
                    >
                      <Calendar className="w-4 h-4 text-[#ffd54f]" />
                      Daily Calendar
                    </button>
                    <button
                      onClick={() => setActiveTab("tutorial")}
                      className="py-3 px-4 rounded-xl border border-[#b39ddb]/20 bg-[#2b1747]/40 hover:bg-[#2b1747]/75 text-sm font-semibold flex items-center gap-2 justify-center transition-all active:scale-95 text-white"
                      id="tutorial_nav_btn"
                    >
                      <HelpCircle className="w-4 h-4 text-[#b39ddb]" />
                      How to Play
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SHOP */}
            {activeTab === "shop" && (
              <div className="flex-grow flex flex-col">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#b39ddb]/20">
                  <h3 className="text-md font-extrabold tracking-widest text-[#b39ddb] uppercase">Candy Shop</h3>
                  <button
                    onClick={() => setActiveTab("menu")}
                    className="p-1 text-gray-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-grow grid grid-cols-1 gap-3 overflow-y-auto pr-1">
                  {gameSkins.map((skin) => {
                    const isUnlocked = stats.unlockedSkins.includes(skin.id);
                    const isActive = stats.activeSkin === skin.id;

                    return (
                      <div
                        key={skin.id}
                        onClick={() => isUnlocked && selectSkin(skin.id)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer relative overflow-hidden flex items-center justify-between ${
                          isActive
                            ? "bg-[#291745]/70 border-[#ff758f] shadow-md shadow-[#ff758f]/5"
                            : "bg-[#24153a]/40 border-[#b39ddb]/15 hover:border-[#b39ddb]/30"
                        }`}
                      >
                        {/* Selected overlay strawberry mark */}
                        {isActive && (
                          <div className="absolute top-0 bottom-0 left-0 w-1 bg-[#ff758f]" />
                        )}

                        <div className="flex items-center gap-3">
                          <div
                            className="w-10 h-10 rounded-full flex-shrink-0"
                            style={{
                              background: `radial-gradient(circle at 35% 35%, ${skin.color}, #20133a)`,
                              boxShadow: `0 0 12px ${skin.color}60`,
                            }}
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-white">{skin.name}</span>
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                skin.rarity === "common"
                                  ? "bg-gray-500/10 border-gray-500/20 text-gray-400"
                                  : skin.rarity === "rare"
                                  ? "bg-amber-500/10 border-amber-500/20 text-[#ffa62b]"
                                  : skin.rarity === "epic"
                                  ? "bg-purple-500/10 border-purple-500/20 text-purple-400"
                                  : "bg-red-500/10 border-red-500/20 text-red-400 animate-pulse"
                              }`}>
                                {skin.rarity}
                              </span>
                            </div>
                            <p className="text-[10px] text-gray-400 mt-0.5 line-clamp-1">{skin.description}</p>
                          </div>
                        </div>

                        <div>
                          {isUnlocked ? (
                            isActive ? (
                              <span className="text-[10px] text-[#ffa62b] font-bold border border-[#ffa62b]/30 bg-[#ffa62b]/10 px-2 py-1 rounded-lg">
                                EQUIPPED
                              </span>
                            ) : (
                              <span className="text-[10px] text-gray-400 font-medium">
                                TAP TO SELECT
                              </span>
                            )
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                buySkin(skin);
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-black bg-[#ff758f] hover:brightness-110 active:scale-95 text-white flex items-center gap-1 transition-all"
                            >
                              {skin.costType === "coins" ? "🟡" : "💎"}
                              <span>{skin.cost}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB: LEADERBOARD */}
            {activeTab === "leaderboard" && (
              <div className="flex-grow flex flex-col">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#b39ddb]/20">
                  <h3 className="text-md font-extrabold tracking-widest text-[#b39ddb] uppercase flex items-center gap-1">
                    <Award className="w-4 h-4 text-[#ffa62b]" /> Global Leaderboard
                  </h3>
                  <button
                    onClick={() => setActiveTab("menu")}
                    className="p-1 text-gray-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-grow overflow-y-auto space-y-2 pr-1">
                  {currentLeaderboard.map((item) => {
                    const skinObj = gameSkins.find((s) => s.id === item.skinId) || gameSkins[0];

                    return (
                      <div
                        key={item.name + item.rank}
                        className={`p-3 rounded-xl border flex items-center justify-between ${
                          item.isPlayer
                            ? "bg-[#ff758f]/10 border-[#ff758f]/40"
                            : "bg-[#24153a]/40 border-[#b39ddb]/15"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-6 h-6 rounded-lg font-mono text-xs font-bold flex items-center justify-center ${
                            item.rank === 1
                              ? "bg-amber-500/20 text-[#ffa62b] border border-amber-500/30"
                              : item.rank === 2
                              ? "bg-gray-400/20 text-gray-300 border border-gray-400/30"
                              : item.rank === 3
                              ? "bg-[#b45309]/20 text-[#f59e0b] border border-[#b45309]/30"
                              : "text-gray-500"
                          }`}>
                            #{item.rank}
                          </div>

                          <div className="flex items-center gap-2">
                            <div
                              className="w-3.5 h-3.5 rounded-full"
                              style={{ backgroundColor: skinObj.color }}
                            />
                            <span className={`text-xs ${item.isPlayer ? "text-[#ff758f] font-extrabold" : "text-white font-medium"}`}>
                              {item.name}
                            </span>
                          </div>
                        </div>

                        <span className="font-mono text-xs text-[#b39ddb] font-bold">
                          {item.score} pts
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 p-3 rounded-xl bg-[#24153a]/20 border border-[#b39ddb]/20 text-center">
                  <p className="text-[11px] text-gray-400">
                    Leaderboard rankings refresh dynamically as your high score improves. Sweet run!
                  </p>
                </div>
              </div>
            )}

            {/* TAB: DAILY REWARDS */}
            {activeTab === "daily" && (
              <div className="flex-grow flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#b39ddb]/20">
                    <h3 className="text-md font-extrabold tracking-widest text-[#b39ddb] uppercase">Daily Calendar</h3>
                    <button
                      onClick={() => setActiveTab("menu")}
                      className="p-1 text-gray-400 hover:text-white"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="bg-[#24153a]/40 border border-[#b39ddb]/15 p-4 rounded-xl text-center mb-4">
                    <p className="text-xs text-gray-300 leading-relaxed">
                      Return every 24 hours to secure sweet candy upgrades, coin boosts, and gourmet vanilla marshmallows!
                    </p>
                  </div>

                  {/* Calendar Matrix layout */}
                  <div className="grid grid-cols-3 gap-2">
                    {[1, 2, 3, 4, 5, 6].map((day) => (
                      <div
                        key={day}
                        className={`p-3 rounded-xl border flex flex-col items-center justify-center text-center ${
                          dailyClaimedToday && day === 1
                            ? "bg-[#24153a]/20 border-[#b39ddb]/10 opacity-70"
                            : "bg-[#24153a]/50 border-[#b39ddb]/15"
                        }`}
                      >
                        <span className="text-[10px] text-gray-400 uppercase block mb-1">Day {day}</span>
                        <span className="text-lg">🟡</span>
                        <span className="font-mono text-xs font-bold text-[#ffd54f]">+150</span>
                      </div>
                    ))}

                    <div className="p-3 rounded-xl border bg-gradient-to-br from-[#24153a]/70 to-[#ff758f]/20 border-[#ff758f]/25 text-center flex flex-col items-center justify-center col-span-3 mt-1">
                      <span className="text-[11px] text-[#ff758f] font-extrabold uppercase tracking-wide">
                        Day 7 Peak Reward
                      </span>
                      <div className="flex gap-4 mt-1">
                        <span className="font-mono text-xs text-[#ffd54f]">🟡 +500</span>
                        <span className="font-mono text-xs text-[#81c784] font-black">💎 +15</span>
                      </div>
                    </div>
                  </div>
                </div>

                {showClaimAnimation && (
                  <div className="my-2 text-center text-xs font-bold text-yellow-300 animate-pulse uppercase tracking-widest font-mono">
                    🎉 WALLET CREATED SUCCESS! CLAIMED +150 COINS & +5 GEMS!
                  </div>
                )}

                <button
                  onClick={claimDailyReward}
                  disabled={dailyClaimedToday}
                  className={`w-full py-3.5 rounded-xl text-xs uppercase tracking-widest font-black transition-all ${
                    dailyClaimedToday
                      ? "bg-[#24153a]/40 text-gray-500 border border-[#b39ddb]/15 cursor-not-allowed"
                      : "bg-[#ffa62b] hover:brightness-110 text-[#140a24]"
                  }`}
                >
                  {dailyClaimedToday ? "CLAIMED TODAY" : "CLAIM REWARD (+150 Coins & +5 Gems)"}
                </button>
              </div>
            )}

            {/* TAB: TUTORIAL */}
            {activeTab === "tutorial" && (
              <div className="flex-grow flex flex-col">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-[#b39ddb]/20">
                  <h3 className="text-md font-extrabold tracking-widest text-[#b39ddb] uppercase">How To Play</h3>
                  <button
                    onClick={() => setActiveTab("menu")}
                    className="p-1 text-gray-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-grow overflow-y-auto space-y-4 pr-1 text-xs text-gray-300 leading-relaxed">
                  <div className="p-3.5 rounded-xl bg-[#24153a]/40 border border-[#b39ddb]/25">
                    <h4 className="font-extrabold text-[#ffa62b] mb-1 flex items-center gap-1">
                      <ChevronRight className="w-3.5 h-3.5 text-[#ffa62b]" />
                      1. MATCH CANDY COLORS
                    </h4>
                    <p>
                      Your sliding candy sugarball has a colored frosting color. Align the ball to smash segments of that exact color to win high-score multipliers!
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#ff758f]/5 border border-[#ff758f]/20">
                    <h4 className="font-extrabold text-[#ff758f] mb-1 flex items-center gap-1">
                      <ChevronRight className="w-3.5 h-3.5 text-[#ff758f]" />
                      2. EXPLOSION HAZARDS
                    </h4>
                    <p>
                      Crashing into contrasting colored tiles or sour dark indigo cocoa blocks ends your yummy streak instantly unless protected by a shield!
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-violet-950/25 border border-violet-500/20">
                    <h4 className="font-extrabold text-[#b39ddb] mb-1 flex items-center gap-1">
                      <ChevronRight className="w-3.5 h-3.5 text-[#b39ddb]" />
                      3. COMPASS POWER-UPS
                    </h4>
                    <p>
                      Collect heavy lollipop magnets to extract gold coins automatically, vanilla shields to pass spikes safely, and clocks to slow speed limits down.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#ffa62b]/5 border border-[#ffa62b]/20">
                    <h4 className="font-extrabold text-[#ffd54f] mb-1 flex items-center gap-1">
                      <ChevronRight className="w-3.5 h-3.5 text-[#ffd54f]" />
                      4. VELOCITY MULTIPLIERS
                    </h4>
                    <p>
                      Shatter sweet tiles in perfect sequences without missing to build sweet multipliers and climb above the best global dessert pastry scores!
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleStartGame}
                  className="w-full mt-4 py-3 bg-gradient-to-r from-[#ff758f] via-[#ffa62b] to-[#ffd54f] text-[#140a24] font-bold rounded-xl text-center"
                >
                  GO PLAY SWEETS RUN
                </button>
              </div>
            )}
          </main>
        )}

        {/* Revive / Spend gems count-down overlay popup */}
        {showContinueCountdown && (
          <div className="absolute inset-0 bg-[#140a24]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 z-50 text-center select-none" id="countdown_overlay">
            <div className="relative mb-6">
              <div className="w-24 h-24 rounded-full border-4 border-dashed border-[#ff758f] flex items-center justify-center animate-spin" style={{ animationDuration: "10s" }} />
              <div className="absolute inset-0 flex items-center justify-center font-mono text-3xl font-black text-[#ff758f]">
                {countdownTimer}
              </div>
            </div>

            <h3 className="text-xl font-black text-white uppercase tracking-wider">RECOVERY OFFER</h3>
            <p className="text-xs text-gray-400 max-w-xs mt-2">
              Consume precious magical crystals to restore your sugarball shell! Resume the current sweet run?
            </p>

            <div className="flex flex-col gap-3 mt-6 w-full max-w-xs">
              <button
                onClick={handleContinueWithGems}
                className="w-full py-3.5 bg-gradient-to-r from-[#ff758f] to-[#ffa62b] text-white font-extrabold rounded-xl text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-[#ff758f]/20 active:scale-95 transition-all"
                id="revive_use_gems_btn"
              >
                <Clock className="w-4 h-4" />
                CONTINUE WITH 2 GEMS (Wallet: {stats.gems})
              </button>

              <button
                onClick={() => {
                  if (preOverData) finalizeRun(preOverData.score, preOverData.coins, preOverData.gems, preOverData.finalTier);
                }}
                className="w-full py-3 border border-[#b39ddb]/20 hover:bg-[#b39ddb]/10 text-gray-400 font-semibold rounded-xl text-sm transition-colors"
                id="skip_revive_btn"
              >
                Skip & Finalize Score
              </button>
            </div>
          </div>
        )}

        {/* Perfectly Centered Crash / Game Over UI Overlay */}
        {runSummary && (
          <div className="absolute inset-0 bg-[#0e071bd2] backdrop-blur-md flex flex-col items-center justify-center p-6 z-50 text-center select-none" id="crash_summary_overlay">
            <div className="bg-gradient-to-b from-[#ff357a]/20 to-[#4a154b]/40 border-2 border-[#ff758f]/40 p-6 rounded-3xl shadow-2xl relative overflow-hidden flex flex-col items-center w-full max-w-xs animate-scale-in">
              <div className="absolute -right-12 -bottom-12 w-28 h-28 bg-[#ff758f]/10 rounded-full blur-2xl" />
              <div className="absolute -left-12 -top-12 w-28 h-28 bg-[#ffa62b]/10 rounded-full blur-2xl" />
              
              <span className="text-4xl mb-3 select-none filter drop-shadow-md animate-bounce">💥</span>
              <span className="text-xs uppercase tracking-widest text-[#ff758f] font-black block border border-[#ff758f]/30 px-3 py-1 bg-[#ff758f]/10 mb-3 rounded-full">
                CRASH DETECTED
              </span>
              
              <div className="text-[10px] uppercase text-[#b39ddb] tracking-widest font-bold">FINAL SCORE</div>
              <h3 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-pink-100 to-[#ffd54f] font-mono tracking-widest my-1 drop-shadow-md">
                {runSummary.score}
              </h3>
              
              <p className="text-xs text-gray-400 mt-1 max-w-[210px] leading-snug">
                Your high-speed sweetness run completed successfully!
              </p>

              <div className="grid grid-cols-2 gap-3.5 mt-5 w-full">
                <div className="bg-black/40 p-3 rounded-2xl border border-yellow-500/20 shadow-md">
                  <span className="text-[10px] uppercase text-yellow-500 block font-bold">COINS</span>
                  <span className="text-[#ffd54f] font-mono font-black text-lg flex items-center justify-center gap-1.5">
                    🟡 +{runSummary.coinsEarned}
                  </span>
                </div>
                <div className="bg-black/40 p-3 rounded-2xl border border-emerald-500/20 shadow-md">
                  <span className="text-[10px] uppercase text-emerald-400 block font-bold">GEMS</span>
                  <span className="text-[#81c784] font-mono font-black text-lg flex items-center justify-center gap-1.5">
                    💎 +{runSummary.gemsEarned}
                  </span>
                </div>
              </div>

              {/* Reward info */}
              <p className="text-[9px] text-[#b39ddb]/85 mt-4 italic font-mono leading-tight max-w-[200px]">
                Rewards synced to your wallet. Level up your stats or unlock legendary skins from the storefront!
              </p>

              <button
                onClick={() => setRunSummary(null)}
                className="w-full mt-6 py-3 bg-gradient-to-r from-[#ff758f] via-[#ffa62b] to-[#ffd54f] text-[#140a24] font-black rounded-xl text-sm shadow-lg shadow-pink-500/10 active:scale-95 transition-all text-center font-bold"
                id="crash_summary_dismiss_btn"
              >
                CLAIM REWARDS & RESET
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
