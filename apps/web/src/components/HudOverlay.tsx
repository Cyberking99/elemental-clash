import type { MouseEvent } from "react";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";

function blurAfterClick(handler: () => void) {
  return (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    handler();
  };
}

export function HudOverlay() {
  const activeScene = useAppStore((state) => state.activeScene);
  const showControls = useAppStore((state) => state.showControls);
  const toggleControls = useAppStore((state) => state.toggleControls);

  if (activeScene === "MenuScene") {
    return (
      <div className="pointer-events-none fixed inset-0 flex flex-col items-center justify-between px-6 py-10">
        <div className="flex flex-col items-center text-center gap-3 mt-6">
          <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-amber-300">
            Milestone 1 · Movement Prototype
          </span>
          <h1 className="text-5xl sm:text-7xl font-black tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]">
            ELEMENTAL CLASH
          </h1>
          <p className="max-w-lg text-sm sm:text-base text-slate-300">
            Four elements. Four warriors. One arena. Only one victor.
          </p>
        </div>

        <div className="pointer-events-auto flex flex-col items-center gap-5">
          <button
            type="button"
            onClick={blurAfterClick(() => gameBridge.emit("start-local-match", undefined))}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-sky-500 px-8 py-4 text-base sm:text-lg font-extrabold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(249,115,22,0.4)] transition hover:scale-[1.03] hover:brightness-110 active:scale-[0.98]"
          >
            Enter Arena · Local 2P
          </button>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
            Press <kbd className="rounded border border-slate-600 bg-slate-800/80 px-1.5 py-0.5 text-slate-200">Enter</kbd> to start
          </p>
        </div>

        <div className="grid w-full max-w-2xl grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl border border-slate-700/70 bg-slate-900/75 p-4 backdrop-blur-md">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-400">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
              Player 1 · Kael (Fire)
            </div>
            <div className="text-xs text-slate-300">
              Move: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">A</kbd> /{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">D</kbd> · Jump:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">W</kbd> · Crouch:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">S</kbd>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-400">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
              Player 2 · Mira (Water)
            </div>
            <div className="text-xs text-slate-300">
              Move: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">←</kbd> /{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">→</kbd> · Jump:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">↑</kbd> · Crouch:{" "}
              <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">↓</kbd>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeScene === "ArenaScene") {
    return (
      <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 rounded-xl border border-orange-500/40 bg-slate-950/75 px-3.5 py-2 backdrop-blur-sm">
            <span className="h-3 w-3 rounded-full bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.8)]" />
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-orange-300">
                P1 · Kael
              </div>
              <div className="text-[11px] text-slate-400">Fire Placeholder</div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/75 px-3 py-1.5 backdrop-blur-sm">
            <button
              type="button"
              onClick={blurAfterClick(() => gameBridge.emit("reset-arena", undefined))}
              className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              Reset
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

          <div className="flex items-center gap-3 rounded-xl border border-sky-400/40 bg-slate-950/75 px-3.5 py-2 backdrop-blur-sm">
            <div className="text-right">
              <div className="text-xs font-extrabold uppercase tracking-wider text-sky-300">
                P2 · Mira
              </div>
              <div className="text-[11px] text-slate-400">Water Placeholder</div>
            </div>
            <span className="h-3 w-3 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.8)]" />
          </div>
        </div>

        {showControls && (
          <div className="mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-1 rounded-xl border border-slate-700/60 bg-slate-950/75 px-4 py-2 text-xs text-slate-300 backdrop-blur-sm">
            <span>
              <strong className="text-orange-300">P1:</strong> A/D Move · W Jump · S Crouch
            </span>
            <span className="text-slate-600">|</span>
            <span>
              <strong className="text-sky-300">P2:</strong> ←/→ Move · ↑ Jump · ↓ Crouch
            </span>
            <span className="text-slate-600">|</span>
            <span>
              <strong className="text-slate-200">Esc:</strong> Menu
            </span>
          </div>
        )}
      </div>
    );
  }

  return null;
}
