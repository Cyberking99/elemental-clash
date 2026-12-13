import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";

export function ResultsOverlay() {
  const summary = useAppStore((state) => state.matchSummary);
  const isSolo = summary?.mode === "solo";

  const headline = !summary
    ? "Match Finished"
    : isSolo
      ? summary.winnerSlot === "p1"
        ? `Victory · ${summary.winnerName} Wins!`
        : `Defeat · CPU ${summary.winnerName} Wins`
      : `${summary.winnerSlot.toUpperCase()} · ${summary.winnerName} Wins!`;

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center px-6 text-center">
      <div className="flex w-full max-w-xl flex-col items-center gap-5 rounded-3xl border border-amber-400/50 bg-slate-950/88 px-10 py-10 shadow-[0_0_60px_rgba(0,0,0,0.85)] backdrop-blur-md">
        <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.28em] text-amber-300">
          {isSolo && summary?.cpuDifficulty
            ? `Solo vs. CPU (${summary.cpuDifficulty.toUpperCase()})`
            : "Match Complete"}
        </span>

        <h2 className="text-4xl sm:text-5xl font-black uppercase tracking-tight text-white">
          {headline}
        </h2>

        {summary && (
          <div className="flex items-center gap-5 rounded-2xl border border-slate-800 bg-slate-900/90 px-6 py-3">
            <div className="text-right">
              <div className="text-xs font-bold uppercase text-orange-300">
                {isSolo ? "YOU" : "P1"} · {summary.p1Name}
              </div>
              <div className="text-3xl font-black text-white">{summary.score.p1}</div>
            </div>
            <div className="text-lg font-black text-slate-500">—</div>
            <div className="text-left">
              <div className="text-xs font-bold uppercase text-sky-300">
                {isSolo ? "CPU" : "P2"} · {summary.p2Name}
              </div>
              <div className="text-3xl font-black text-white">{summary.score.p2}</div>
            </div>
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => gameBridge.emit("start-local-match", undefined)}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-7 py-3 text-sm font-black uppercase tracking-wider text-slate-950 transition hover:scale-[1.03] hover:brightness-110"
          >
            Rematch (R)
          </button>
          <button
            type="button"
            onClick={() => gameBridge.emit("open-character-select", undefined)}
            className="cursor-pointer rounded-xl border border-sky-400/50 bg-sky-500/15 px-6 py-3 text-sm font-bold uppercase tracking-wider text-sky-200 transition hover:bg-sky-500/25"
          >
            Change Fighters
          </button>
          <button
            type="button"
            onClick={() => gameBridge.emit("return-to-menu", undefined)}
            className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-6 py-3 text-sm font-bold uppercase tracking-wider text-slate-200 transition hover:bg-slate-700"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
