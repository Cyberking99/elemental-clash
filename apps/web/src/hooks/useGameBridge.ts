import { useEffect } from "react";
import { gameBridge } from "../game/bridge.js";
import { useAppStore } from "../app/store.js";

export function useGameBridge(): void {
  const setActiveScene = useAppStore((state) => state.setActiveScene);
  const setMatchSummary = useAppStore((state) => state.setMatchSummary);

  useEffect(() => {
    const offScene = gameBridge.on("scene-changed", ({ scene }) => {
      setActiveScene(scene);
    });
    const offMatchEnded = gameBridge.on("match-ended", (summary) => {
      setMatchSummary(summary);
    });
    const offReset = gameBridge.on("reset-arena", () => {
      setMatchSummary(null);
    });
    const offStart = gameBridge.on("start-local-match", () => {
      setMatchSummary(null);
    });

    return () => {
      offScene();
      offMatchEnded();
      offReset();
      offStart();
    };
  }, [setActiveScene, setMatchSummary]);
}
