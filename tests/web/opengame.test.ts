import { describe, expect, it } from "vitest";
import {
  computeMatchScore,
  OPENGAME_MANIFEST,
  submitMatchResultScore,
} from "../../apps/web/src/platform/opengame.js";

describe("OpenGame platform adapter", () => {
  it("declares a valid leaderboard manifest and computes match scores deterministically", () => {
    expect(OPENGAME_MANIFEST.title).toBe("Elemental Clash");
    expect(OPENGAME_MANIFEST.leaderboards[0]?.key).toBe("match_score");

    const sweepScore = computeMatchScore({
      winnerSlot: "p1",
      winnerName: "Kael",
      winnerElement: "fire",
      p1Name: "Kael",
      p2Name: "Mira",
      score: { p1: 2, p2: 0 },
    });

    const closeScore = computeMatchScore({
      winnerSlot: "p2",
      winnerName: "Mira",
      winnerElement: "water",
      p1Name: "Kael",
      p2Name: "Mira",
      score: { p1: 1, p2: 2 },
    });

    expect(sweepScore).toBe(1500);
    expect(closeScore).toBe(1250);
    expect(sweepScore).toBeGreaterThan(closeScore);

    const hardSoloScore = computeMatchScore({
      winnerSlot: "p1",
      winnerName: "Kael",
      winnerElement: "fire",
      p1Name: "Kael",
      p2Name: "Mira",
      score: { p1: 2, p2: 0 },
      mode: "solo",
      cpuDifficulty: "hard",
    });
    expect(hardSoloScore).toBe(2400);
  });

  it("degrades safely in offline/headless environments without throwing", async () => {
    const result = await submitMatchResultScore({
      winnerSlot: "p1",
      winnerName: "Doran",
      winnerElement: "earth",
      p1Name: "Doran",
      p2Name: "Aeris",
      score: { p1: 2, p2: 1 },
    });

    expect(result.submitted).toBe(false);
    expect(result.score).toBe(1250);
  });
});
