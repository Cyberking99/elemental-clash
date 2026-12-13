import { useEffect } from "react";
import { gameBridge } from "../game/bridge.js";
import { useAppStore } from "../app/store.js";

export function useGameBridge(): void {
  const setActiveScene = useAppStore((state) => state.setActiveScene);

  useEffect(() => {
    return gameBridge.on("scene-changed", ({ scene }) => {
      setActiveScene(scene);
    });
  }, [setActiveScene]);
}
