import { useEffect, useState, type MouseEvent } from "react";
import { CHARACTER_LIST } from "@elemental-clash/game-core";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getFighterPortraitUrl } from "../game/rendering/fighterSprites.js";
import { getSharedAudio } from "../game/systems/AudioSystem.js";
import { toggleMobileFullscreenLandscape } from "../platform/mobileDisplay.js";
import { AchievementToast } from "./AchievementToast.js";
import { CharacterSelectOverlay } from "./CharacterSelectOverlay.js";
import { OnlineLobbyOverlay } from "./OnlineLobbyOverlay.js";
import { PauseModal } from "./PauseModal.js";
import { ResultsOverlay } from "./ResultsOverlay.js";
import { SettingsModal } from "./SettingsModal.js";
import { TouchControlsOverlay } from "./TouchControlsOverlay.js";

function blurAfterClick(handler: () => void) {
  return (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    handler();
  };
}

interface MenuCommand {
  readonly id: "solo" | "online" | "local" | "settings";
  readonly title: string;
  readonly subtitle: string;
  readonly accentClass: string;
}

const MENU_COMMANDS: readonly MenuCommand[] = [
  {
    id: "solo",
    title: "Solo Tower · vs CPU",
    subtitle: "Challenge adaptive AI across Easy, Normal & Hard tiers",
    accentClass: "border-amber-400 from-amber-500/30 via-orange-500/15",
  },
  {
    id: "online",
    title: "Online Versus · Live 1v1",
    subtitle: "Quick Match or invite a rival with a room code",
    accentClass: "border-amber-300 from-amber-500/25 via-orange-600/10",
  },
  {
    id: "local",
    title: "Local Versus · 2P",
    subtitle: "Head-to-head shared keyboard clash · Best of 3 rounds",
    accentClass: "border-sky-400 from-sky-500/25 via-cyan-500/10",
  },
  {
    id: "settings",
    title: "Controls & Audio",
    subtitle: "Remap P1/P2 keys and tune soundtrack volume",
    accentClass: "border-zinc-400 from-zinc-600/25 via-zinc-800/15",
  },
];

function MainMenuOverlay() {
  const platformPlayer = useAppStore((state) => state.platformPlayer);
  const settingsOpen = useAppStore((state) => state.settingsOpen);
  const setGameMode = useAppStore((state) => state.setGameMode);
  const setSettingsOpen = useAppStore((state) => state.setSettingsOpen);

  const [focusedIdx, setFocusedIdx] = useState(0);

  const triggerCommand = (id: MenuCommand["id"]) => {
    if (id === "solo") {
      setGameMode("solo");
      gameBridge.emit("open-character-select", undefined);
    } else if (id === "online") {
      setGameMode("online");
      gameBridge.emit("open-online-lobby", undefined);
    } else if (id === "local") {
      setGameMode("local");
      gameBridge.emit("open-character-select", undefined);
    } else {
      setSettingsOpen(true);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (settingsOpen) return;
      if (event.code === "ArrowDown" || event.code === "KeyS") {
        event.preventDefault();
        setFocusedIdx((prev) => (prev + 1) % MENU_COMMANDS.length);
      } else if (event.code === "ArrowUp" || event.code === "KeyW") {
        event.preventDefault();
        setFocusedIdx((prev) => (prev - 1 + MENU_COMMANDS.length) % MENU_COMMANDS.length);
      } else if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const cmd = MENU_COMMANDS[focusedIdx];
        if (cmd) triggerCommand(cmd.id);
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [focusedIdx, settingsOpen]);

  return (
    <div
      className="pointer-events-auto fixed inset-0 h-dvh overflow-y-auto overscroll-contain bg-gradient-to-r from-black/80 via-black/40 to-black/60 touch-pan-y"
      style={{
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <div className="flex min-h-full flex-col justify-between gap-4 px-5 py-5 sm:px-10 sm:py-8 lg:px-14 lg:py-10 short-landscape:justify-center short-landscape:gap-2.5 short-landscape:px-6 short-landscape:py-3">
        {/* Top Crest Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="h-2 w-2 rotate-45 bg-amber-400 sm:h-2.5 sm:w-2.5" />
            <span className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-300/90 sm:text-[11px] sm:tracking-[0.32em]">
              2.5D Elemental Arena Fighter
            </span>
          </div>
          {platformPlayer?.signedIn && platformPlayer.handle && (
            <span className="border border-amber-400/40 bg-zinc-950/80 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-amber-200 sm:px-3 sm:py-1 sm:text-xs">
              @{platformPlayer.handle}
            </span>
          )}
        </div>

        {/* Center Asymmetric Mortal Kombat Layout (side-by-side on short landscape phones) */}
        <div className="my-auto grid w-full grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10 short-landscape:grid-cols-12 short-landscape:gap-5">
          {/* Left Title & Forged Command Stack */}
          <div className="flex flex-col gap-5 lg:col-span-6 lg:gap-6 short-landscape:col-span-12 short-landscape:grid short-landscape:grid-cols-12 short-landscape:items-center short-landscape:gap-5">
            <div className="short-landscape:col-span-5">
              <h1 className="bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-4xl font-black uppercase leading-[0.95] tracking-[0.06em] text-transparent drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)] sm:text-6xl lg:text-7xl short-landscape:text-4xl short-landscape:leading-[0.92]">
                ELEMENTAL
                <br />
                CLASH
              </h1>
              <div className="mt-2.5 h-0.5 w-48 bg-gradient-to-r from-amber-400 via-orange-500/70 to-transparent sm:mt-3 sm:w-64 short-landscape:mt-2 short-landscape:w-40" />
              <p className="mt-2.5 max-w-md text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-300 sm:mt-3 sm:text-sm sm:tracking-[0.22em] short-landscape:mt-2 short-landscape:text-[11px] short-landscape:leading-snug">
                Four elements. Four masters. Claim the sanctuary.
              </p>
            </div>

            <nav
              aria-label="Main Menu"
              className="flex w-full max-w-md flex-col gap-2.5 lg:mt-2 short-landscape:col-span-7 short-landscape:mt-0 short-landscape:max-w-none short-landscape:gap-1.5"
            >
              {MENU_COMMANDS.map((cmd, idx) => {
                const isFocused = idx === focusedIdx;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseEnter={() => setFocusedIdx(idx)}
                    onFocus={() => setFocusedIdx(idx)}
                    onClick={blurAfterClick(() => triggerCommand(cmd.id))}
                    className={`group flex min-h-13 cursor-pointer items-center justify-between border-l-4 bg-gradient-to-r to-black/40 px-4 py-2.5 text-left backdrop-blur-sm transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 sm:min-h-14 sm:px-5 sm:py-3 short-landscape:min-h-11 short-landscape:px-3.5 short-landscape:py-1.5 ${
                      isFocused
                        ? `${cmd.accentClass} translate-x-1 shadow-[0_0_28px_rgba(245,158,11,0.18)] sm:translate-x-1.5`
                        : "border-zinc-700/80 from-zinc-950/75 via-zinc-900/50 hover:border-amber-400/70"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div
                        className={`text-sm font-black uppercase tracking-[0.15em] transition sm:text-lg sm:tracking-[0.16em] short-landscape:text-sm short-landscape:leading-tight ${
                          isFocused ? "text-white" : "text-zinc-300 group-hover:text-white"
                        }`}
                      >
                        {cmd.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400 short-landscape:text-[10px] short-landscape:leading-tight">
                        {cmd.subtitle}
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`shrink-0 text-base font-black transition sm:text-lg ${
                        isFocused ? "translate-x-0.5 text-amber-300" : "text-zinc-600"
                      }`}
                    >
                      ▸
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Elemental Masters Showcase Strip (tall desktop viewports only) */}
          <div className="hidden lg:col-span-6 lg:flex lg:justify-end short-landscape:hidden">
            <div className="grid max-w-md grid-cols-2 gap-3.5">
              {CHARACTER_LIST.map((char) => {
                const portrait = getFighterPortraitUrl(char.id);
                const borderGlow =
                  char.element === "fire"
                    ? "border-orange-500/50 shadow-[0_0_24px_rgba(249,115,22,0.2)]"
                    : char.element === "water"
                      ? "border-sky-400/50 shadow-[0_0_24px_rgba(56,189,248,0.2)]"
                      : char.element === "earth"
                        ? "border-lime-400/50 shadow-[0_0_24px_rgba(132,204,22,0.2)]"
                        : "border-violet-300/50 shadow-[0_0_24px_rgba(196,181,253,0.2)]";
                return (
                  <div
                    key={char.id}
                    className={`relative overflow-hidden border bg-zinc-950/85 ${borderGlow}`}
                  >
                    {portrait && (
                      <img
                        src={portrait}
                        alt={char.name}
                        className="h-44 w-44 scale-[1.32] object-cover object-[50%_14%]"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-3 py-2">
                      <div className="text-sm font-black uppercase tracking-wider text-white">
                        {char.name}
                      </div>
                      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300/90">
                        {char.element} · {char.title}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Minimal Arcade Prompt (hidden on short mobile landscape to keep all 4 menu options visible) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/20 pt-3 text-[11px] uppercase tracking-[0.22em] text-zinc-400 short-landscape:hidden">
          <span>
            Navigate:{" "}
            <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-200">
              ↑/↓
            </kbd>{" "}
            · Confirm:{" "}
            <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-200">
              Enter
            </kbd>
          </span>
          <span>Best of 3 Rounds · Press ESC in match for Pause & Controls</span>
        </div>
      </div>
    </div>
  );
}

export function HudOverlay() {
  const activeScene = useAppStore((state) => state.activeScene);
  const paused = useAppStore((state) => state.paused);
  const gameMode = useAppStore((state) => state.gameMode);
  const debugHitboxes = useAppStore((state) => state.debugHitboxes);
  const trainingDummyMode = useAppStore((state) => state.trainingDummyMode);
  const setPaused = useAppStore((state) => state.setPaused);
  const setDebugHitboxes = useAppStore((state) => state.setDebugHitboxes);
  const setTrainingDummyMode = useAppStore((state) => state.setTrainingDummyMode);

  return (
    <>
      {activeScene === "MenuScene" && <MainMenuOverlay />}
      {activeScene === "OnlineLobbyScene" && <OnlineLobbyOverlay />}
      {activeScene === "CharacterSelectScene" && <CharacterSelectOverlay />}
      {activeScene === "ResultsScene" && <ResultsOverlay />}

      {/* Clean uncluttered combat viewport: compact Fullscreen + Pause triggers in top-right */}
      {activeScene === "ArenaScene" && !paused && (
        <div
          className="pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-end gap-1.5 p-2 sm:p-3"
          style={{ paddingRight: "max(8px, env(safe-area-inset-right))" }}
        >
          <button
            type="button"
            aria-label="Toggle Fullscreen & Landscape"
            title="Fullscreen & Landscape"
            onClick={blurAfterClick(() => {
              void toggleMobileFullscreenLandscape();
            })}
            className="pointer-events-auto flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border border-amber-500/30 bg-zinc-950/70 px-2 py-1 text-xs font-black text-zinc-300 opacity-65 transition hover:border-amber-400 hover:text-amber-200 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <span aria-hidden="true">⛶</span>
          </button>
          <button
            type="button"
            aria-label="Pause Match"
            onClick={blurAfterClick(() => {
              getSharedAudio().playUiSelect();
              setPaused(true);
              gameBridge.emit("set-paused", { paused: true });
            })}
            className="pointer-events-auto flex min-h-9 min-w-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-500/30 bg-zinc-950/70 px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.18em] text-zinc-300 opacity-65 transition hover:border-amber-400 hover:text-amber-200 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <span aria-hidden="true">❚❚</span>
            <span className="hidden lg:inline">ESC</span>
          </button>
        </div>
      )}

      {/* Training Dojo quick-control strip (only in Training Mode) */}
      {activeScene === "ArenaScene" && !paused && gameMode === "training" && (
        <div
          className="pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-start gap-1.5 p-2 sm:p-3"
          style={{ paddingLeft: "max(8px, env(safe-area-inset-left))" }}
        >
          <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-lg border border-emerald-400/40 bg-zinc-950/80 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-zinc-200 backdrop-blur-sm">
            <span className="px-1 text-emerald-300">DOJO</span>
            {(["stand", "guard", "cpu"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={blurAfterClick(() => setTrainingDummyMode(mode))}
                className={`cursor-pointer rounded px-2 py-0.5 transition ${
                  trainingDummyMode === mode
                    ? "bg-emerald-400 text-zinc-950"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {mode === "cpu" ? "Spar" : mode}
              </button>
            ))}
            <button
              type="button"
              onClick={blurAfterClick(() => {
                const next = !debugHitboxes;
                setDebugHitboxes(next);
                gameBridge.emit("toggle-debug-hitboxes", { enabled: next });
              })}
              className={`ml-1 cursor-pointer rounded border px-2 py-0.5 transition ${
                debugHitboxes
                  ? "border-amber-400 bg-amber-400/20 text-amber-200"
                  : "border-zinc-700 text-zinc-400 hover:text-white"
              }`}
            >
              Hitboxes {debugHitboxes ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={blurAfterClick(() => gameBridge.emit("reset-arena", undefined))}
              className="cursor-pointer rounded border border-zinc-700 px-2 py-0.5 text-zinc-300 transition hover:border-amber-400 hover:text-amber-200"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      <TouchControlsOverlay />
      <AchievementToast />
      <PauseModal />
      <SettingsModal />
    </>
  );
}
