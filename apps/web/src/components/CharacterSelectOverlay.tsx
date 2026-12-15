import { useEffect } from "react";
import type { CpuDifficulty, ElementType, PlayerSlot } from "@elemental-clash/shared";
import {
  CHARACTER_LIST,
  getCharacterDefinition,
  type CharacterDefinition,
  type CharacterId,
} from "@elemental-clash/game-core";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getFighterPortraitUrl } from "../game/rendering/fighterSprites.js";
import { ARENA_STAGE_LIST, getArenaStage } from "../game/rendering/stages.js";
import { getSharedAudio } from "../game/systems/AudioSystem.js";

const ELEMENT_AURA: Record<ElementType, string> = {
  fire: "from-orange-500/35 via-amber-500/10 to-transparent border-orange-500/50",
  water: "from-sky-400/35 via-cyan-500/10 to-transparent border-sky-400/50",
  earth: "from-lime-400/35 via-emerald-600/10 to-transparent border-lime-400/50",
  air: "from-violet-300/35 via-slate-300/10 to-transparent border-violet-300/50",
};

const ELEMENT_TEXT: Record<ElementType, string> = {
  fire: "text-orange-300",
  water: "text-sky-300",
  earth: "text-lime-300",
  air: "text-violet-200",
};

const DIFFICULTIES: readonly { id: CpuDifficulty; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "normal", label: "Normal" },
  { id: "hard", label: "Hard" },
];

function StatPips({ label, value, alignRight }: { label: string; value: number; alignRight?: boolean }) {
  return (
    <div className={`flex items-center gap-2 text-[10px] ${alignRight ? "flex-row-reverse" : ""}`}>
      <span className="w-8 font-bold uppercase tracking-wider text-zinc-400">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((pip) => (
          <span
            key={pip}
            className={`h-1.5 w-4 rounded-xs ${pip <= value ? "bg-amber-400" : "bg-zinc-800"}`}
          />
        ))}
      </div>
    </div>
  );
}

function FighterFaceOffPanel({
  slotLabel,
  isP1,
  character,
}: {
  slotLabel: string;
  isP1: boolean;
  character: CharacterDefinition;
}) {
  const portraitUrl = getFighterPortraitUrl(character.id);
  const alignRight = !isP1;

  return (
    <div
      className={`relative flex items-center gap-3.5 overflow-hidden border bg-gradient-to-b bg-zinc-950/78 p-3.5 shadow-2xl ${ELEMENT_AURA[character.element]} ${
        alignRight ? "flex-row-reverse text-right" : "text-left"
      }`}
    >
      {/* Towering Face-Off Portrait (tightly cropped heroic bust, mirrored for P2) */}
      <div className="relative shrink-0">
        <div
          className="h-32 w-28 sm:h-40 sm:w-36 overflow-hidden border border-amber-500/35 bg-gradient-to-t from-black/90 via-zinc-900/75 to-zinc-950/75 shadow-2xl"
        >
          {portraitUrl && (
            <img
              src={portraitUrl}
              alt={character.name}
              className={`h-full w-full scale-[1.32] object-cover object-[50%_14%] transition duration-200 ${
                alignRight ? "-scale-x-[1.32]" : ""
              }`}
            />
          )}
        </div>
        <div
          className={`absolute -top-2 ${
            isP1 ? "-left-2 bg-orange-500" : "-right-2 bg-sky-400"
          } rounded px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-zinc-950 shadow`}
        >
          {slotLabel}
        </div>
      </div>

      {/* Fighter Identity, Stats & Signature Moves */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div>
          <div
            className={`text-[10px] font-black uppercase tracking-[0.26em] ${ELEMENT_TEXT[character.element]}`}
          >
            {character.element} · {character.archetype}
          </div>
          <h3 className="mt-0.5 text-2xl sm:text-3xl font-black uppercase tracking-wider text-white leading-none">
            {character.name}
          </h3>
          <div className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-amber-300/90">
            {character.title}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <StatPips label="PWR" value={character.ratings.power} alignRight={alignRight} />
          <StatPips label="SPD" value={character.ratings.speed} alignRight={alignRight} />
          <StatPips label="DEF" value={character.ratings.defense} alignRight={alignRight} />
        </div>

        {/* Elemental Perk Badge */}
        <div
          className={`inline-flex items-center gap-1.5 rounded border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[10px] font-bold text-zinc-200 ${
            alignRight ? "self-end" : "self-start"
          }`}
        >
          <span className={`uppercase tracking-wider ${ELEMENT_TEXT[character.element]}`}>
            Perk
          </span>
          <span className="text-zinc-300">{character.perkSummary}</span>
        </div>

        {/* Special & Ultimate Move List */}
        <div className="mt-0.5 flex flex-col gap-1 border-t border-zinc-800/90 pt-1.5 text-[11px] leading-snug">
          <div>
            <span className="font-black uppercase tracking-wider text-emerald-300">
              SP · {character.specialEnergyCost} EN
            </span>{" "}
            <strong className="text-zinc-100">{character.specialName}</strong>
            <p className="text-[10px] text-zinc-400">{character.specialDescription}</p>
          </div>
          <div>
            <span className="font-black uppercase tracking-wider text-amber-400">
              ULT · {character.ultimateEnergyCost} EN
            </span>{" "}
            <strong className="text-amber-200">{character.ultimateName}</strong>
            <p className="text-[10px] text-zinc-400">{character.ultimateDescription}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CharacterSelectOverlay() {
  const selected = useAppStore((state) => state.selectedCharacters);
  const gameMode = useAppStore((state) => state.gameMode);
  const cpuDifficulty = useAppStore((state) => state.cpuDifficulty);
  const selectedStage = useAppStore((state) => state.selectedStage);
  const selectCharacter = useAppStore((state) => state.selectCharacter);
  const setGameMode = useAppStore((state) => state.setGameMode);
  const setCpuDifficulty = useAppStore((state) => state.setCpuDifficulty);
  const setSelectedStage = useAppStore((state) => state.setSelectedStage);

  const isSolo = gameMode === "solo";
  const isTraining = gameMode === "training";
  const p1Char = getCharacterDefinition(selected.p1);
  const p2Char = getCharacterDefinition(selected.p2);
  const activeStage = getArenaStage(selectedStage);

  useEffect(() => {
    const ids: CharacterId[] = CHARACTER_LIST.map((c) => c.id);
    const cycle = (slot: PlayerSlot, delta: number) => {
      const current = useAppStore.getState().selectedCharacters[slot];
      const idx = ids.indexOf(current);
      const next = ids[(idx + delta + ids.length) % ids.length]!;
      getSharedAudio().playUiSelect();
      selectCharacter(slot, next);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === "KeyA") {
        event.preventDefault();
        cycle("p1", -1);
      } else if (event.code === "KeyD") {
        event.preventDefault();
        cycle("p1", 1);
      } else if (event.code === "ArrowLeft") {
        event.preventDefault();
        cycle("p2", -1);
      } else if (event.code === "ArrowRight") {
        event.preventDefault();
        cycle("p2", 1);
      } else if (event.code === "Tab") {
        event.preventDefault();
        const currentStage = useAppStore.getState().selectedStage;
        const stageIds = ARENA_STAGE_LIST.map((s) => s.id);
        const nextStage = stageIds[(stageIds.indexOf(currentStage) + 1) % stageIds.length]!;
        setSelectedStage(nextStage);
      } else if (event.code === "Enter") {
        event.preventDefault();
        gameBridge.emit("start-local-match", undefined);
      } else if (event.code === "Escape") {
        event.preventDefault();
        gameBridge.emit("return-to-menu", undefined);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectCharacter, setSelectedStage]);

  return (
    <div className="fixed inset-0 flex flex-col justify-between overflow-y-auto overscroll-contain bg-gradient-to-b from-black/55 via-transparent to-black/75 px-4 py-3 touch-pan-y sm:px-9 sm:py-4">
      {/* Top Burnished Gold MK Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 pb-3">
        <button
          type="button"
          onClick={() => gameBridge.emit("return-to-menu", undefined)}
          className="min-h-10 cursor-pointer rounded border border-zinc-700 bg-zinc-950/85 px-4 py-1.5 text-xs font-black uppercase tracking-[0.18em] text-zinc-300 transition hover:border-amber-400 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          ← Menu
        </button>

        <div className="text-center">
          <div className="text-[10px] font-black uppercase tracking-[0.32em] text-amber-400">
            {isTraining
              ? "Training Dojo · Free Practice"
              : isSolo
                ? `Solo Tower · ${cpuDifficulty} · Best of 3`
                : "Local Versus · 2 Players · Best of 3"}
          </div>
          <h2 className="bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-2xl sm:text-4xl font-black uppercase tracking-[0.1em] text-transparent">
            SELECT YOUR FIGHTER
          </h2>
        </div>

        {/* Mode & CPU Difficulty Switch */}
        <div className="flex items-center gap-2">
          <div className="flex rounded border border-zinc-700 bg-zinc-950/90 p-0.5 text-[11px] font-black">
            <button
              type="button"
              onClick={() => setGameMode("solo")}
              className={`min-h-8 cursor-pointer rounded-xs px-3 py-1 uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isSolo ? "bg-amber-400 text-zinc-950" : "text-zinc-300 hover:text-white"
              }`}
            >
              Solo
            </button>
            <button
              type="button"
              onClick={() => setGameMode("local")}
              className={`min-h-8 cursor-pointer rounded-xs px-3 py-1 uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                gameMode === "local" ? "bg-sky-400 text-zinc-950" : "text-zinc-300 hover:text-white"
              }`}
            >
              2P
            </button>
            <button
              type="button"
              onClick={() => setGameMode("training")}
              className={`min-h-8 cursor-pointer rounded-xs px-3 py-1 uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isTraining ? "bg-emerald-400 text-zinc-950" : "text-zinc-300 hover:text-white"
              }`}
            >
              Train
            </button>
          </div>

          {isSolo && (
            <div className="flex rounded border border-zinc-700 bg-zinc-950/90 p-0.5 text-[11px] font-black">
              {DIFFICULTIES.map((diff) => (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => setCpuDifficulty(diff.id)}
                  className={`min-h-8 cursor-pointer rounded-xs px-2.5 py-1 uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    cpuDifficulty === diff.id
                      ? "bg-orange-500 text-zinc-950"
                      : "text-zinc-300 hover:text-white"
                  }`}
                >
                  {diff.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center MK Face-Off Stage: P1  [VS + Chosen Arena]  P2 */}
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <FighterFaceOffPanel
            slotLabel={isSolo ? "YOU · P1" : "P1"}
            isP1
            character={p1Char}
          />
        </div>

        {/* Center Forged VS Medallion + Live Chosen Arena Tag */}
        <div className="hidden lg:flex lg:col-span-2 flex-col items-center justify-center gap-2.5">
          <div className="flex h-16 w-16 rotate-45 items-center justify-center border-2 border-amber-400 bg-zinc-950/90 shadow-[0_0_28px_rgba(251,191,36,0.5)]">
            <span className="-rotate-45 bg-gradient-to-b from-amber-100 to-orange-500 bg-clip-text text-2xl font-black tracking-tighter text-transparent">
              VS
            </span>
          </div>
          <div className="mt-1 border border-amber-400/40 bg-zinc-950/85 px-3 py-1 text-center">
            <div className="text-[9px] font-bold uppercase tracking-[0.26em] text-amber-400/90">
              Arena
            </div>
            <div className="text-[11px] font-black uppercase tracking-[0.14em] text-white">
              {activeStage.name}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <FighterFaceOffPanel
            slotLabel={isTraining ? "DUMMY · P2" : isSolo ? `CPU · ${cpuDifficulty.toUpperCase()}` : "P2"}
            isP1={false}
            character={p2Char}
          />
        </div>
      </div>

      {/* Bottom Classic MK Portrait Roster Grid + Arena Selector + FIGHT CTA */}
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3">
        {/* 4-Warrior MK Portrait Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {CHARACTER_LIST.map((char) => {
            const isP1 = selected.p1 === char.id;
            const isP2 = selected.p2 === char.id;
            const portraitUrl = getFighterPortraitUrl(char.id);
            const activeRing =
              isP1 && isP2
                ? "border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.4)]"
                : isP1
                  ? "border-orange-500 shadow-[0_0_22px_rgba(249,115,22,0.38)]"
                  : isP2
                    ? "border-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.38)]"
                    : "border-zinc-700/80 hover:border-zinc-500";

            return (
              <div
                key={char.id}
                className={`relative overflow-hidden border-2 bg-zinc-950/90 transition ${activeRing}`}
              >
                <div className="relative flex items-center gap-3 p-2.5">
                  <div className="h-16 w-16 shrink-0 overflow-hidden border border-zinc-800 bg-zinc-900">
                    {portraitUrl && (
                      <img
                        src={portraitUrl}
                        alt={char.name}
                        className="h-full w-full scale-[1.34] object-cover object-[50%_14%]"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-black uppercase tracking-wider text-white">
                      {char.name}
                    </div>
                    <div
                      className={`text-[10px] font-bold uppercase tracking-[0.18em] ${ELEMENT_TEXT[char.element]}`}
                    >
                      {char.element}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          getSharedAudio().playUiSelect();
                          selectCharacter("p1", char.id);
                        }}
                        className={`min-h-7 flex-1 cursor-pointer rounded-xs px-1.5 text-[10px] font-black uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                          isP1
                            ? "bg-orange-500 text-zinc-950"
                            : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                        }`}
                      >
                        {isP1 ? "P1 ✓" : "P1"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          getSharedAudio().playUiSelect();
                          selectCharacter("p2", char.id);
                        }}
                        className={`min-h-7 flex-1 cursor-pointer rounded-xs px-1.5 text-[10px] font-black uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                          isP2
                            ? "bg-sky-400 text-zinc-950"
                            : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                        }`}
                      >
                        {isP2 ? (isSolo ? "CPU ✓" : "P2 ✓") : isSolo ? "CPU" : "P2"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Arena Selection Strip & Forged FIGHT! CTA */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-zinc-950/90 px-4 py-2.5 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[10px] font-black uppercase tracking-[0.26em] text-amber-400">
              Select Arena
            </span>
            <div className="flex gap-2">
              {ARENA_STAGE_LIST.map((stage) => {
                const active = selectedStage === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setSelectedStage(stage.id)}
                    className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg border-2 px-2.5 py-1 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      active
                        ? "border-amber-400 bg-amber-400/15 shadow-[0_0_18px_rgba(251,191,36,0.3)]"
                        : "border-zinc-800 bg-zinc-900/80 hover:border-zinc-600"
                    }`}
                  >
                    <img
                      src={stage.bgAssetPath}
                      alt={stage.name}
                      className="h-9 w-16 rounded border border-zinc-700 object-cover"
                    />
                    <div className="pr-1">
                      <div className="text-xs font-black uppercase tracking-wider text-white leading-tight">
                        {stage.name}
                      </div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">
                        {stage.elementsTag}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col items-center sm:items-end gap-1">
            <button
              type="button"
              onClick={() => gameBridge.emit("start-local-match", undefined)}
              className="min-h-12 cursor-pointer rounded-lg border-2 border-amber-300 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-500 px-10 py-2.5 text-base font-black uppercase tracking-[0.22em] text-zinc-950 shadow-[0_0_32px_rgba(245,158,11,0.45)] transition hover:scale-[1.03] hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              FIGHT! · ENTER
            </button>
            <p className="text-[10px] uppercase tracking-wider text-zinc-400">
              P1: <kbd className="rounded bg-zinc-800 px-1 text-zinc-200">A/D</kbd> ·{" "}
              {isSolo ? "CPU" : "P2"}:{" "}
              <kbd className="rounded bg-zinc-800 px-1 text-zinc-200">←/→</kbd> · Arena:{" "}
              <kbd className="rounded bg-zinc-800 px-1 text-zinc-200">Tab</kbd>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
