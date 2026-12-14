import { useEffect } from "react";
import { isValidRoomCode, normalizeRoomCode } from "@elemental-clash/shared";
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
  const setGameMode = useAppStore((state) => state.setGameMode);
  const setPendingRoomCode = useAppStore((state) => state.setPendingRoomCode);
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
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const inviteCode = params.get("room");
          if (inviteCode && isValidRoomCode(inviteCode)) {
            const clean = normalizeRoomCode(inviteCode);
            params.delete("room");
            const nextSearch = params.toString();
            const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
            window.history.replaceState(null, "", nextUrl);
            setPendingRoomCode(clean);
            setGameMode("online");
            gameBridge.emit("open-online-lobby", undefined);
          }
        }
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
    const offOnlineStart = gameBridge.on("start-online-match", () => {
      setMatchSummary(null);
    });

    return () => {
      offPlatform();
      offScene();
      offMatchEnded();
      offReset();
      offStart();
      offOnlineStart();
    };
  }, [
    setActiveScene,
    setMatchSummary,
    setPlatformPlayer,
    setGameMode,
    setPendingRoomCode,
    setAudioMuted,
  ]);
}
