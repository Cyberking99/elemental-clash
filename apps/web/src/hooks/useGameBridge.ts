import { useEffect } from "react";
import { gameBridge } from "../game/bridge.js";
import { useAppStore } from "../app/store.js";

export function useGameBridge(): void {
  const setActiveScene = useAppStore((state) => state.setActiveScene);
  const setMatchWinner = useAppStore((state) => state.setMatchWinner);

  useEffect(() => {
    const offScene = gameBridge.on("scene-changed", ({ scene }) => {
      setActiveScene(scene);
    });
    const offMatchEnded = gameBridge.on("match-ended", ({ winnerSlot, winnerName }) => {
      setMatchWinner({ slot: winnerSlot, name: winnerName });
    });
    const offReset = gameBridge.on("reset-arena", () => {
      setMatchWinner(null);
    });

    return () => {
      offScene();
      offMatchEnded();
      offReset();
    };
  }, [setActiveScene, setMatchWinner]);
}
