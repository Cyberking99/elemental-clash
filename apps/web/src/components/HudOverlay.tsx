import type { MouseEvent } from "react";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { CharacterSelectOverlay } from "./CharacterSelectOverlay.js";
import { ResultsOverlay } from "./ResultsOverlay.js";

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
  const toggleControls = useAppStore((state) => state.toggleControls);
  const setDebugHitboxes = useAppStore((state) => state.setDebugHitboxes);
  const toggleMute = useAppStore((state) => state.toggleMute);

  if (activeScene === "MenuScene") {
    return (
      <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-between px-6 py-10">
        <div className="flex flex-col items-center text-center gap-3 mt-4">
          <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-amber-300">
            OpenGame Jam · Local 1v1 Arena
          </span>
          <h1 className="text-5xl sm:text-7xl font-black tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]">
            ELEMENTAL CLASH
          </h1>
          <p className="max-w-lg text-sm sm:text-base text-slate-300">
            Four elements. Four warriors. One arena. Only one victor.
          </p>
        </div>

        <div className="pointer-events-auto flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={blurAfterClick(() => gameBridge.emit("open-character-select", undefined))}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-sky-500 px-8 py-4 text-base sm:text-lg font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(249,115,22,0.4)] transition hover:scale-[1.03] hover:brightness-110 active:scale-[0.98]"
          >
            Local Versus · Select Fighters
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
              Move: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">A/D</kbd> · Jump:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">W</kbd> · Crouch:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">S</kbd>
              <br />
              Light: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">J</kbd> · Heavy:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">K</kbd> · Special:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">L</kbd> · Block:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">LShift</kbd> · Ult:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">Space</kbd>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
              Player 2 Controls
            </div>
            <div className="text-xs text-slate-300 leading-relaxed">
              Move: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">←/→</kbd> · Jump:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">↑</kbd> · Crouch:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">↓</kbd>
              <br />
              Light: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">N</kbd> · Heavy:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">M</kbd> · Special:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">,</kbd> · Block:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">RShift</kbd> · Ult:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">RCtrl</kbd>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeScene === "CharacterSelectScene") {
    return <CharacterSelectOverlay />;
  }

  if (activeScene === "ResultsScene") {
    return <ResultsOverlay />;
  }

  if (activeScene === "ArenaScene") {
    return (
      <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-3">
        <div className="flex justify-center">
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/80 px-3 py-1 backdrop-blur-sm">
            <button
              type="button"
              onClick={blurAfterClick(() => gameBridge.emit("reset-arena", undefined))}
              className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              Restart Match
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
              {audioMuted ? "SFX Muted" : "SFX On"}
            </button>
            <button
              type="button"
              onClick={blurAfterClick(toggleControls)}
              className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              {showControls ? "Hide Controls" : "Controls"}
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
              <strong className="text-orange-300">P1:</strong> A/D/W/S · J Light · K Heavy · L Special · LShift Block · Space Ult
            </span>
            <span className="text-slate-600">|</span>
            <span>
              <strong className="text-sky-300">P2:</strong> Arrows · N Light · M Heavy · , Special · RShift Block · RCtrl Ult
            </span>
            <span className="text-slate-600">|</span>
            <span>
              <strong className="text-slate-200">F1:</strong> Hitboxes · <strong className="text-slate-200">Esc:</strong> Menu
            </span>
          </div>
        )}
      </div>
    );
  }

  return null;
}
