import { og, type Environment, type Player, type ScoreEntry } from "@opengamehq/sdk";
import type { MatchSummaryPayload } from "@elemental-clash/shared";

export const OPENGAME_MANIFEST = {
  name: "Elemental Clash",
  leaderboards: [
    {
      key: "match-score",
      label: "Match Score",
      order: "desc",
    },
  ],
} as const;

export interface PlatformPlayerInfo {
  readonly id: string | null;
  readonly handle: string | null;
  readonly signedIn: boolean;
}

export interface PlatformRuntimeStatus {
  readonly initialized: boolean;
  readonly embedded: boolean;
  readonly connected: boolean;
  readonly hasLeaderboards: boolean;
}

let readySignaled = false;
let initializedEnv: Environment | null = null;

export function computeMatchScore(summary: MatchSummaryPayload): number {
  const winnerRounds =
    summary.winnerSlot === "p1" ? summary.score.p1 : summary.score.p2;
  const loserRounds =
    summary.winnerSlot === "p1" ? summary.score.p2 : summary.score.p1;
  const marginBonus = Math.max(0, winnerRounds - loserRounds) * 250;
  return winnerRounds * 500 + marginBonus;
}

export function initOpenGamePlatform(callbacks: {
  onPlayerChange?: (player: PlatformPlayerInfo) => void;
  onHostMuteChange?: (muted: boolean) => void;
  onStatusChange?: (status: PlatformRuntimeStatus) => void;
}): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let unsubPlayer: (() => void) | null = null;
  let unsubMute: (() => void) | null = null;

  try {
    unsubPlayer = og.player.onChange((player: Player) => {
      callbacks.onPlayerChange?.({
        id: player.id,
        handle: player.handle,
        signedIn: player.signedIn,
      });
    });

    unsubMute = og.audio.onHostMute((muted: boolean) => {
      callbacks.onHostMuteChange?.(muted);
    });

    void og
      .init({ manifest: OPENGAME_MANIFEST })
      .then((env) => {
        initializedEnv = env;
        callbacks.onStatusChange?.({
          initialized: true,
          embedded: env.embedded,
          connected: env.connected,
          hasLeaderboards: env.capabilities.includes("leaderboards"),
        });
      })
      .catch(() => {
        // Offline / non-OpenGame host fallback: game stays 100% playable locally
        callbacks.onStatusChange?.({
          initialized: true,
          embedded: false,
          connected: false,
          hasLeaderboards: false,
        });
      });
  } catch {
    callbacks.onStatusChange?.({
      initialized: true,
      embedded: false,
      connected: false,
      hasLeaderboards: false,
    });
  }

  return () => {
    unsubPlayer?.();
    unsubMute?.();
  };
}

export function signalOpenGameReady(): void {
  if (readySignaled || typeof window === "undefined") return;
  readySignaled = true;
  try {
    og.ready();
  } catch {
    // Safe offline fallback
  }
}

export async function submitMatchResultScore(
  summary: MatchSummaryPayload,
): Promise<{ submitted: boolean; score: number }> {
  const score = computeMatchScore(summary);
  if (typeof window === "undefined") {
    return { submitted: false, score };
  }

  try {
    const canSubmit =
      initializedEnv?.capabilities.includes("leaderboards") ??
      og.capabilities.includes("leaderboards");
    if (!canSubmit) {
      return { submitted: false, score };
    }

    const receipt = await og.leaderboard("match-score").submit(score, {
      mode: "local-versus",
      character: summary.winnerName,
      label: `${summary.winnerElement}:${summary.score.p1}-${summary.score.p2}`,
    });
    return { submitted: receipt.ok, score };
  } catch {
    return { submitted: false, score };
  }
}

export async function fetchLeaderboardTop(limit = 5): Promise<readonly ScoreEntry[]> {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const canRead =
      initializedEnv?.capabilities.includes("leaderboards") ??
      og.capabilities.includes("leaderboards");
    if (!canRead) return [];
    const result = await og.leaderboard("match-score").top({ limit });
    return result.ok ? result.value.entries : [];
  } catch {
    return [];
  }
}
