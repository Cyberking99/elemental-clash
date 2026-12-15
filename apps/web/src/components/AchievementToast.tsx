import { useEffect, useState } from "react";
import { onAchievementUnlocked, type AchievementDefinition } from "../platform/opengame.js";

export function AchievementToast() {
  const [queue, setQueue] = useState<readonly AchievementDefinition[]>([]);

  useEffect(() => {
    return onAchievementUnlocked((achievement) => {
      setQueue((prev) => [...prev, achievement]);
    });
  }, []);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => {
      setQueue((prev) => prev.slice(1));
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [current]);

  if (!current) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4"
    >
      <div className="flex items-center gap-3 border border-amber-400/70 bg-zinc-950/95 px-4 py-2.5 shadow-[0_0_32px_rgba(245,158,11,0.3)] backdrop-blur-md">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-amber-400 text-sm font-black text-zinc-950">
          ★
        </div>
        <div>
          <div className="text-[10px] font-black uppercase tracking-[0.26em] text-amber-300">
            Achievement Unlocked
          </div>
          <div className="text-sm font-black uppercase tracking-wider text-white">
            {current.title}
          </div>
          <div className="text-[11px] text-zinc-400">{current.description}</div>
        </div>
      </div>
    </div>
  );
}
