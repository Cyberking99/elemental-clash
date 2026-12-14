import { og, type Environment, type Player, type ScoreEntry } from "@opengamehq/sdk";
import type { MatchSummaryPayload } from "@elemental-clash/shared";

export const OPENGAME_MANIFEST = {
  title: "Elemental Clash",
  genre: "fighting",
  kind: "game",
  leaderboards: [
    {
      key: "match_score",
      label: "Match Score",
      order: "desc",
      min: 0,
      max: 10000,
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
  const baseScore = winnerRounds * 500 + marginBonus;

  if (summary.mode === "solo") {
    const diffMult =
      summary.cpuDifficulty === "hard"
        ? 1.6
        : summary.cpuDifficulty === "normal"
          ? 1.25
          : 1.0;
    return Math.round(baseScore * diffMult);
  }

  return baseScore;
}

export function initOpenGamePlatform(callbacks: {
  onPlayerChange?: (player: PlatformPlayerInfo) => void;
  onHostMuteChange?: (muted: boolean) => void;
  onHostPauseChange?: (paused: boolean) => void;
  onInviteCode?: (code: string) => void;
  onStatusChange?: (status: PlatformRuntimeStatus) => void;
}): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let unsubPlayer: (() => void) | null = null;
  let unsubMute: (() => void) | null = null;
  let unsubPause: (() => void) | null = null;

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

    unsubPause = og.onPause((paused: boolean) => {
      callbacks.onHostPauseChange?.(paused);
    });

    void og
      .init({ manifest: OPENGAME_MANIFEST })
      .then((env) => {
        initializedEnv = env;
        if (og.invite?.code) {
          callbacks.onInviteCode?.(og.invite.code);
        }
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
    unsubPause?.();
  };
}

export function getOpenGameInviteCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return og.invite?.code ?? null;
  } catch {
    return null;
  }
}

export function getOpenGameInviteLink(roomCode: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return og.invite?.link(roomCode) ?? null;
  } catch {
    return null;
  }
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
  // In Solo mode, only submit player victory scores (not CPU victories)
  if (summary.mode === "solo" && summary.winnerSlot !== "p1") {
    return { submitted: false, score: 0 };
  }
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

    const modeTag =
      summary.mode === "online"
        ? "online-versus"
        : summary.mode === "solo"
          ? `solo-${summary.cpuDifficulty ?? "normal"}`
          : "local-versus";

    const receipt = await og.leaderboard("match_score").submit(score, {
      mode: modeTag,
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
    const result = await og.leaderboard("match_score").top({ limit });
    return result.ok ? result.value.entries : [];
  } catch {
    return [];
  }
}
