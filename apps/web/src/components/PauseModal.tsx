import { detectControlPreset, formatKeyCode } from "@elemental-clash/shared";
import { getCharacterDefinition } from "@elemental-clash/game-core";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getArenaStage } from "../game/rendering/stages.js";
import { onlineClient } from "../net/onlineClient.js";

export function PauseModal() {
  const activeScene = useAppStore((state) => state.activeScene);
  const paused = useAppStore((state) => state.paused);
  const settingsOpen = useAppStore((state) => state.settingsOpen);
  const debugHitboxes = useAppStore((state) => state.debugHitboxes);
  const audioMuted = useAppStore((state) => state.audioMuted);
  const audioVolume = useAppStore((state) => state.audioVolume);
  const touchControlsMode = useAppStore((state) => state.touchControlsMode);
  const gameMode = useAppStore((state) => state.gameMode);
  const cpuDifficulty = useAppStore((state) => state.cpuDifficulty);
  const selectedCharacters = useAppStore((state) => state.selectedCharacters);
  const selectedStage = useAppStore((state) => state.selectedStage);
  const keyBindings = useAppStore((state) => state.keyBindings);

  const setPaused = useAppStore((state) => state.setPaused);
  const setSettingsOpen = useAppStore((state) => state.setSettingsOpen);
  const setDebugHitboxes = useAppStore((state) => state.setDebugHitboxes);
  const setTouchControlsMode = useAppStore((state) => state.setTouchControlsMode);
  const applyControlPreset = useAppStore((state) => state.applyControlPreset);
  const toggleMute = useAppStore((state) => state.toggleMute);
  const activePreset = detectControlPreset(keyBindings);

  if (activeScene !== "ArenaScene" || !paused || settingsOpen) {
    return null;
  }

  const p1Char = getCharacterDefinition(selectedCharacters.p1);
  const p2Char = getCharacterDefinition(selectedCharacters.p2);
  const stage = getArenaStage(selectedStage);
  const p1 = keyBindings.p1;
  const p2 = keyBindings.p2;
  const isOnline = gameMode === "online";

  const resume = () => {
    setPaused(false);
    gameBridge.emit("set-paused", { paused: false });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Match Paused"
      className="pointer-events-auto fixed inset-0 z-40 flex flex-col items-center overflow-y-auto overscroll-contain bg-black/82 p-3 touch-pan-y sm:p-4"
    >
      <div className="relative my-auto w-full max-w-4xl shrink-0 overflow-hidden border border-amber-500/40 bg-zinc-950/96 shadow-[0_0_60px_rgba(0,0,0,0.9)]">
        {/* Top burnished gold accent bar */}
        <div className="h-1 w-full bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left MK Command Stack */}
          <div className="flex flex-col justify-between border-b border-amber-500/20 p-6 md:col-span-5 md:border-b-0 md:border-r">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.3em] text-amber-400/90">
                {stage.name} ·{" "}
                {isOnline
                  ? "Online 1v1"
                  : gameMode === "solo"
                    ? `CPU ${cpuDifficulty}`
                    : "Local 2P"}
              </div>
              <h2 className="mt-1 text-3xl font-black uppercase tracking-[0.12em] text-white">
                {isOnline ? "OPTIONS" : "PAUSED"}
              </h2>
              {isOnline && (
                <p className="mt-1 text-[11px] text-emerald-300/90">
                  Match stays live in the background while menus are open.
                </p>
              )}
              <div className="mt-2 h-px w-24 bg-gradient-to-r from-amber-400 to-transparent" />

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={resume}
                  className="group flex min-h-11 w-full cursor-pointer items-center justify-between border-l-4 border-amber-400 bg-gradient-to-r from-amber-500/25 via-amber-500/10 to-transparent px-4 py-2.5 text-left text-sm font-black uppercase tracking-[0.16em] text-amber-100 transition hover:from-amber-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <span>Resume Match</span>
                  <kbd className="rounded border border-amber-400/40 bg-black/50 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                    ESC
                  </kbd>
                </button>

                {!isOnline && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPaused(false);
                        gameBridge.emit("set-paused", { paused: false });
                        gameBridge.emit("reset-arena", undefined);
                      }}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-between border-l-4 border-zinc-700 bg-zinc-900/70 px-4 py-2.5 text-left text-sm font-bold uppercase tracking-[0.14em] text-zinc-200 transition hover:border-amber-400 hover:bg-zinc-800/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <span>Restart Match</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPaused(false);
                        gameBridge.emit("set-paused", { paused: false });
                        gameBridge.emit("open-character-select", undefined);
                      }}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-between border-l-4 border-zinc-700 bg-zinc-900/70 px-4 py-2.5 text-left text-sm font-bold uppercase tracking-[0.14em] text-zinc-200 transition hover:border-amber-400 hover:bg-zinc-800/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <span>Fighters & Arena</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between border-l-4 border-zinc-700 bg-zinc-900/70 px-4 py-2.5 text-left text-sm font-bold uppercase tracking-[0.14em] text-zinc-200 transition hover:border-amber-400 hover:bg-zinc-800/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <span>Settings & Keybindings</span>
                </button>

                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !audioMuted;
                      toggleMute();
                      gameBridge.emit("audio-settings-changed", {
                        muted: nextMuted,
                        volume: audioVolume,
                      });
                    }}
                    className={`min-h-10 cursor-pointer rounded border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      audioMuted
                        ? "border-rose-500/50 bg-rose-950/50 text-rose-200"
                        : "border-zinc-700 bg-zinc-900/90 text-zinc-200 hover:border-zinc-500"
                    }`}
                  >
                    Audio: {audioMuted ? "Muted" : "On"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !debugHitboxes;
                      setDebugHitboxes(next);
                      gameBridge.emit("toggle-debug-hitboxes", { enabled: next });
                    }}
                    className={`min-h-10 cursor-pointer rounded border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      debugHitboxes
                        ? "border-emerald-400/60 bg-emerald-950/50 text-emerald-200"
                        : "border-zinc-700 bg-zinc-900/90 text-zinc-200 hover:border-zinc-500"
                    }`}
                  >
                    Hitboxes: {debugHitboxes ? "On" : "Off"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextPreset = activePreset === "dpad" ? "wasd" : "dpad";
                      const updated = applyControlPreset(nextPreset);
                      gameBridge.emit("keybindings-updated", { bindings: updated });
                    }}
                    className="min-h-10 cursor-pointer rounded border border-amber-500/40 bg-zinc-900/90 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-200 transition hover:border-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    Keys: {activePreset === "dpad" ? "D-Pad" : activePreset === "wasd" ? "WASD" : "Custom"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const order = ["auto", "on", "off"] as const;
                      const next = order[(order.indexOf(touchControlsMode) + 1) % order.length]!;
                      setTouchControlsMode(next);
                    }}
                    className={`min-h-10 cursor-pointer rounded border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      touchControlsMode === "on"
                        ? "border-amber-400/60 bg-amber-950/50 text-amber-200"
                        : "border-zinc-700 bg-zinc-900/90 text-zinc-200 hover:border-zinc-500"
                    }`}
                  >
                    Touch: {touchControlsMode.toUpperCase()}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isOnline) {
                      onlineClient.disconnect();
                    }
                    setPaused(false);
                    gameBridge.emit("set-paused", { paused: false });
                    gameBridge.emit("return-to-menu", undefined);
                  }}
                  className="mt-2 flex min-h-10 w-full cursor-pointer items-center justify-between border-l-4 border-rose-500/50 bg-rose-950/25 px-4 py-2 text-left text-xs font-bold uppercase tracking-[0.16em] text-rose-200 transition hover:border-rose-400 hover:bg-rose-950/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  <span>{isOnline ? "Leave Online Match" : "Exit to Main Menu"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Move List & Controls Reference */}
          <div className="flex flex-col gap-4 bg-zinc-900/40 p-6 md:col-span-7">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
              <h3 className="text-xs font-black uppercase tracking-[0.26em] text-amber-300">
                Move List & Controls
              </h3>
              <span className="text-[11px] text-zinc-400">
                {p1Char.name} vs {p2Char.name}
              </span>
            </div>

            {/* Active Fighters' Signature Moves */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: gameMode === "solo" ? "You (P1)" : "Player 1", char: p1Char, accent: "text-orange-400" },
                { label: gameMode === "solo" ? `CPU (${cpuDifficulty})` : "Player 2", char: p2Char, accent: "text-sky-400" },
              ].map((entry) => (
                <div
                  key={entry.label}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3"
                >
                  <div className={`text-[10px] font-black uppercase tracking-[0.2em] ${entry.accent}`}>
                    {entry.label} · {entry.char.name}
                  </div>
                  <div className="mt-2 flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Special (20E)</span>
                      <span className="font-bold text-zinc-100">{entry.char.specialName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Ultimate (100E)</span>
                      <span className="font-bold text-amber-300">{entry.char.ultimateName}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Keybindings Reference */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3">
                <div className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-orange-400">
                  Player 1 Keys
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
                  <span className="text-zinc-400">Move</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p1.left)} / {formatKeyCode(p1.right)}
                  </span>
                  <span className="text-zinc-400">Jump / Crouch</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p1.jump)} / {formatKeyCode(p1.crouch)}
                  </span>
                  <span className="text-zinc-400">Light / Heavy</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p1.lightAttack)} / {formatKeyCode(p1.heavyAttack)}
                  </span>
                  <span className="text-zinc-400">Special / Ult</span>
                  <span className="text-right font-mono text-amber-200">
                    {formatKeyCode(p1.special)} / {formatKeyCode(p1.ultimate)}
                  </span>
                  <span className="text-zinc-400">Block</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p1.block)}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3">
                <div className="mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-sky-400">
                  {gameMode === "solo" ? "Player 2 (Local 2P Keys)" : "Player 2 Keys"}
                </div>
                <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
                  <span className="text-zinc-400">Move</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p2.left)} / {formatKeyCode(p2.right)}
                  </span>
                  <span className="text-zinc-400">Jump / Crouch</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p2.jump)} / {formatKeyCode(p2.crouch)}
                  </span>
                  <span className="text-zinc-400">Light / Heavy</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p2.lightAttack)} / {formatKeyCode(p2.heavyAttack)}
                  </span>
                  <span className="text-zinc-400">Special / Ult</span>
                  <span className="text-right font-mono text-amber-200">
                    {formatKeyCode(p2.special)} / {formatKeyCode(p2.ultimate)}
                  </span>
                  <span className="text-zinc-400">Block</span>
                  <span className="text-right font-mono text-zinc-100">
                    {formatKeyCode(p2.block)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
