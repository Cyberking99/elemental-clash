import { useEffect } from "react";
import { isValidRoomCode, normalizeRoomCode } from "@elemental-clash/shared";
import { gameBridge } from "../game/bridge.js";
import { useAppStore } from "../app/store.js";
import {
  getOpenGameInviteCode,
  initOpenGamePlatform,
  signalOpenGameReady,
  submitMatchResultScore,
} from "../platform/opengame.js";
import {
  isFullscreenActive,
  isTouchMobileDevice,
  requestMobileFullscreenLandscape,
} from "../platform/mobileDisplay.js";

export function useGameBridge(): void {
  const setActiveScene = useAppStore((state) => state.setActiveScene);
  const setMatchSummary = useAppStore((state) => state.setMatchSummary);
  const setPlatformPlayer = useAppStore((state) => state.setPlatformPlayer);
  const setGameMode = useAppStore((state) => state.setGameMode);
  const setPendingRoomCode = useAppStore((state) => state.setPendingRoomCode);
  const setPaused = useAppStore((state) => state.setPaused);
  const setAudioMuted = useAppStore((state) => state.setAudioMuted);

  useEffect(() => {
    let inviteConsumed = false;
    let pendingAutoMobileFullscreen = isTouchMobileDevice();

    const onFirstMobileGesture = () => {
      if (!pendingAutoMobileFullscreen) return;
      if (isFullscreenActive()) {
        pendingAutoMobileFullscreen = false;
        return;
      }
      pendingAutoMobileFullscreen = false;
      void requestMobileFullscreenLandscape();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("touchend", onFirstMobileGesture, { capture: true, passive: true });
      window.addEventListener("click", onFirstMobileGesture, { capture: true });
    }

    const routeToInvite = (rawCode: string) => {
      if (inviteConsumed || !isValidRoomCode(rawCode)) return;
      inviteConsumed = true;
      const clean = normalizeRoomCode(rawCode);
      setPendingRoomCode(clean);
      setGameMode("online");
      if (useAppStore.getState().activeScene === "MenuScene") {
        gameBridge.emit("open-online-lobby", undefined);
      }
    };

    const offPlatform = initOpenGamePlatform({
      onPlayerChange: (player) => setPlatformPlayer(player),
      onHostMuteChange: (muted) => {
        setAudioMuted(muted);
        gameBridge.emit("audio-settings-changed", {
          muted,
          volume: useAppStore.getState().audioVolume,
        });
      },
      onHostPauseChange: (paused) => {
        const { activeScene } = useAppStore.getState();
        if (activeScene === "ArenaScene") {
          setPaused(paused);
          gameBridge.emit("set-paused", { paused });
        }
      },
      onInviteCode: (code) => {
        routeToInvite(code);
      },
    });

    const offScene = gameBridge.on("scene-changed", ({ scene }) => {
      setActiveScene(scene);
      if (scene === "ArenaScene" && isTouchMobileDevice() && !isFullscreenActive()) {
        pendingAutoMobileFullscreen = true;
      }
      if (scene === "MenuScene") {
        signalOpenGameReady();
        const ogCode = getOpenGameInviteCode();
        if (ogCode && isValidRoomCode(ogCode) && !inviteConsumed) {
          routeToInvite(ogCode);
          return;
        }
        const alreadyPending = useAppStore.getState().pendingRoomCode;
        if (alreadyPending && isValidRoomCode(alreadyPending)) {
          setGameMode("online");
          gameBridge.emit("open-online-lobby", undefined);
          return;
        }
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const inviteCode = params.get("join") ?? params.get("room");
          if (inviteCode && isValidRoomCode(inviteCode)) {
            params.delete("join");
            params.delete("room");
            const nextSearch = params.toString();
            const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
            window.history.replaceState(null, "", nextUrl);
            routeToInvite(inviteCode);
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
      if (typeof window !== "undefined") {
        window.removeEventListener("touchend", onFirstMobileGesture, { capture: true });
        window.removeEventListener("click", onFirstMobileGesture, { capture: true });
      }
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
    setPaused,
    setAudioMuted,
  ]);
}
