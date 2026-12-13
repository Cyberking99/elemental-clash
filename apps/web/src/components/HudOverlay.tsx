import type { MouseEvent } from "react";
import { formatKeyCode } from "@elemental-clash/shared";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { CharacterSelectOverlay } from "./CharacterSelectOverlay.js";
import { ResultsOverlay } from "./ResultsOverlay.js";
import { SettingsModal } from "./SettingsModal.js";

function blurAfterClick(handler: () => void) {
  return (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    handler();
  };
}

export function HudOverlay() {
  const activeScene = useAppStore((state) => state.activeScene);
  const showControls = useAppStore((state) => state.showControls);
  const debugHitboxes = useAppStore((state) => state.debugHitboxes);
  const audioMuted = useAppStore((state) => state.audioMuted);
  const audioVolume = useAppStore((state) => state.audioVolume);
  const keyBindings = useAppStore((state) => state.keyBindings);
  const platformPlayer = useAppStore((state) => state.platformPlayer);
  const gameMode = useAppStore((state) => state.gameMode);
  const cpuDifficulty = useAppStore((state) => state.cpuDifficulty);
  const setGameMode = useAppStore((state) => state.setGameMode);
  const toggleControls = useAppStore((state) => state.toggleControls);
  const setSettingsOpen = useAppStore((state) => state.setSettingsOpen);
  const setDebugHitboxes = useAppStore((state) => state.setDebugHitboxes);
  const toggleMute = useAppStore((state) => state.toggleMute);

  const p1 = keyBindings.p1;
  const p2 = keyBindings.p2;

  return (
    <>
      {activeScene === "MenuScene" && (
        <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-between px-6 py-10">
          <div className="flex flex-col items-center text-center gap-3 mt-4">
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-amber-300">
                OpenGame Jam · Local 1v1 Arena
              </span>
              {platformPlayer?.signedIn && platformPlayer.handle && (
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                  @{platformPlayer.handle}
                </span>
              )}
            </div>
            <h1 className="text-5xl sm:text-7xl font-black tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]">
              ELEMENTAL CLASH
            </h1>
            <p className="max-w-lg text-sm sm:text-base text-slate-300">
              Four elements. Four warriors. One arena. Only one victor.
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={blurAfterClick(() => {
                  setGameMode("solo");
                  gameBridge.emit("open-character-select", undefined);
                })}
                className="cursor-pointer rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-sky-500 px-8 py-4 text-base sm:text-lg font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(249,115,22,0.4)] transition hover:scale-[1.03] hover:brightness-110 active:scale-[0.98]"
              >
                Solo vs. CPU
              </button>
              <button
                type="button"
                onClick={blurAfterClick(() => {
                  setGameMode("local");
                  gameBridge.emit("open-character-select", undefined);
                })}
                className="cursor-pointer rounded-xl border border-sky-400/50 bg-slate-900/85 px-7 py-4 text-base sm:text-lg font-extrabold uppercase tracking-wider text-sky-200 shadow-[0_0_24px_rgba(56,189,248,0.2)] transition hover:scale-[1.03] hover:bg-slate-800 active:scale-[0.98]"
              >
                Local Versus · 2P
              </button>
            </div>
            <button
              type="button"
              onClick={blurAfterClick(() => setSettingsOpen(true))}
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-2 text-xs font-bold uppercase tracking-wider text-slate-200 transition hover:bg-slate-800"
            >
              Settings & Keybindings
            </button>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
              Press{" "}
              <kbd className="rounded border border-slate-600 bg-slate-800/80 px-1.5 py-0.5 text-slate-200">
                Enter
              </kbd>{" "}
              to begin · Best of 3 Rounds
            </p>
          </div>

          <div className="grid w-full max-w-3xl grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-slate-700/70 bg-slate-900/80 p-4 backdrop-blur-md">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-400">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                Player 1 Controls
              </div>
              <div className="text-xs text-slate-300 leading-relaxed">
                Move:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.left)}/{formatKeyCode(p1.right)}
                </kbd>{" "}
                · Jump:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.jump)}
                </kbd>{" "}
                · Crouch:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.crouch)}
                </kbd>
                <br />
                Light:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.lightAttack)}
                </kbd>{" "}
                · Heavy:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.heavyAttack)}
                </kbd>{" "}
                · Special:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.special)}
                </kbd>{" "}
                · Block:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.block)}
                </kbd>{" "}
                · Ult:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p1.ultimate)}
                </kbd>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                Player 2 Controls
              </div>
              <div className="text-xs text-slate-300 leading-relaxed">
                Move:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.left)}/{formatKeyCode(p2.right)}
                </kbd>{" "}
                · Jump:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.jump)}
                </kbd>{" "}
                · Crouch:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.crouch)}
                </kbd>
                <br />
                Light:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.lightAttack)}
                </kbd>{" "}
                · Heavy:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.heavyAttack)}
                </kbd>{" "}
                · Special:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.special)}
                </kbd>{" "}
                · Block:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.block)}
                </kbd>{" "}
                · Ult:{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  {formatKeyCode(p2.ultimate)}
                </kbd>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeScene === "CharacterSelectScene" && <CharacterSelectOverlay />}
      {activeScene === "ResultsScene" && <ResultsOverlay />}

      {activeScene === "ArenaScene" && (
        <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-3">
          <div className="flex justify-center">
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/80 px-3 py-1 backdrop-blur-sm">
              <button
                type="button"
                onClick={blurAfterClick(() => gameBridge.emit("reset-arena", undefined))}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={blurAfterClick(() => gameBridge.emit("open-character-select", undefined))}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                Fighters
              </button>
              <button
                type="button"
                onClick={blurAfterClick(() => setSettingsOpen(true))}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={blurAfterClick(() => {
                  const next = !debugHitboxes;
                  setDebugHitboxes(next);
                  gameBridge.emit("toggle-debug-hitboxes", { enabled: next });
                })}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  debugHitboxes
                    ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                    : "border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
                }`}
              >
                Hitboxes {debugHitboxes ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={blurAfterClick(() => {
                  const nextMuted = !audioMuted;
                  toggleMute();
                  gameBridge.emit("audio-settings-changed", {
                    muted: nextMuted,
                    volume: audioVolume,
                  });
                })}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  audioMuted
                    ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                    : "border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700"
                }`}
              >
                {audioMuted ? "Muted" : "SFX"}
              </button>
              <button
                type="button"
                onClick={blurAfterClick(toggleControls)}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                {showControls ? "Hide Bar" : "Controls"}
              </button>
              <button
                type="button"
                onClick={blurAfterClick(() => gameBridge.emit("return-to-menu", undefined))}
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                Menu
              </button>
            </div>
          </div>

          {showControls && (
            <div className="mx-auto flex flex-wrap items-center justify-center gap-x-5 gap-y-1 rounded-xl border border-slate-700/60 bg-slate-950/80 px-4 py-1.5 text-[11px] text-slate-300 backdrop-blur-sm">
              <span>
                <strong className="text-orange-300">P1:</strong> {formatKeyCode(p1.left)}/
                {formatKeyCode(p1.right)}/{formatKeyCode(p1.jump)}/{formatKeyCode(p1.crouch)} ·{" "}
                {formatKeyCode(p1.lightAttack)} Light · {formatKeyCode(p1.heavyAttack)} Heavy ·{" "}
                {formatKeyCode(p1.special)} Spec · {formatKeyCode(p1.block)} Block ·{" "}
                {formatKeyCode(p1.ultimate)} Ult
              </span>
              <span className="text-slate-600">|</span>
              {gameMode === "solo" ? (
                <span>
                  <strong className="text-sky-300">CPU Opponent:</strong>{" "}
                  {cpuDifficulty.toUpperCase()}
                </span>
              ) : (
                <span>
                  <strong className="text-sky-300">P2:</strong> {formatKeyCode(p2.left)}/
                  {formatKeyCode(p2.right)}/{formatKeyCode(p2.jump)}/{formatKeyCode(p2.crouch)} ·{" "}
                  {formatKeyCode(p2.lightAttack)} Light · {formatKeyCode(p2.heavyAttack)} Heavy ·{" "}
                  {formatKeyCode(p2.special)} Spec · {formatKeyCode(p2.block)} Block ·{" "}
                  {formatKeyCode(p2.ultimate)} Ult
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <SettingsModal />
    </>
  );
}
