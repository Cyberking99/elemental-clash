import { useEffect } from "react";
import { gameBridge } from "../game/bridge.js";
import { useAppStore } from "../app/store.js";
import {
  initOpenGamePlatform,
  signalOpenGameReady,
  submitMatchResultScore,
} from "../platform/opengame.js";

export function useGameBridge(): void {
  const setActiveScene = useAppStore((state) => state.setActiveScene);
  const setMatchSummary = useAppStore((state) => state.setMatchSummary);
  const setPlatformPlayer = useAppStore((state) => state.setPlatformPlayer);
  const setAudioMuted = useAppStore((state) => state.setAudioMuted);

  useEffect(() => {
    const offPlatform = initOpenGamePlatform({
      onPlayerChange: (player) => setPlatformPlayer(player),
      onHostMuteChange: (muted) => {
        setAudioMuted(muted);
        gameBridge.emit("audio-settings-changed", {
          muted,
          volume: useAppStore.getState().audioVolume,
        });
      },
    });

    const offScene = gameBridge.on("scene-changed", ({ scene }) => {
      setActiveScene(scene);
      if (scene === "MenuScene") {
        signalOpenGameReady();
      }
    });
    const offMatchEnded = gameBridge.on("match-ended", (summary) => {
      setMatchSummary(summary);
      void submitMatchResultScore(summary);
    });
    const offReset = gameBridge.on("reset-arena", () => {
      setMatchSummary(null);
    });
    const offStart = gameBridge.on("start-local-match", () => {
      setMatchSummary(null);
    });

    return () => {
      offPlatform();
      offScene();
      offMatchEnded();
      offReset();
      offStart();
    };
  }, [setActiveScene, setMatchSummary, setPlatformPlayer, setAudioMuted]);
}
