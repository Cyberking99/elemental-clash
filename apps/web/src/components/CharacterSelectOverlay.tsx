import { useEffect } from "react";
import type { ElementType, PlayerSlot } from "@elemental-clash/shared";
import {
  CHARACTER_LIST,
  getCharacterDefinition,
  type CharacterDefinition,
  type CharacterId,
} from "@elemental-clash/game-core";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";

const ELEMENT_BADGE_CLASSES: Record<ElementType, string> = {
  fire: "border-orange-500/60 bg-orange-500/15 text-orange-300",
  water: "border-sky-400/60 bg-sky-500/15 text-sky-300",
  earth: "border-lime-400/60 bg-lime-500/15 text-lime-300",
  air: "border-slate-300/60 bg-slate-400/15 text-slate-100",
};

const ELEMENT_RING_CLASSES: Record<ElementType, string> = {
  fire: "border-orange-500 shadow-[0_0_24px_rgba(249,115,22,0.3)]",
  water: "border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.3)]",
  earth: "border-lime-400 shadow-[0_0_24px_rgba(163,230,53,0.3)]",
  air: "border-slate-200 shadow-[0_0_24px_rgba(226,232,240,0.28)]",
};

function RatingBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="w-14 text-slate-400 uppercase tracking-wider">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((pip) => (
          <span
            key={pip}
            className={`h-2 w-5 rounded-sm ${pip <= value ? "bg-amber-400" : "bg-slate-800"}`}
          />
        ))}
      </div>
    </div>
  );
}

function FighterSummaryCard({
  slot,
  character,
}: {
  slot: PlayerSlot;
  character: CharacterDefinition;
}) {
  const isP1 = slot === "p1";
  return (
    <div
      className={`rounded-2xl border bg-slate-900/85 p-4 backdrop-blur-md ${ELEMENT_RING_CLASSES[character.element]}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-black uppercase tracking-[0.22em] ${isP1 ? "text-orange-400" : "text-sky-400"}`}
        >
          {isP1 ? "Player 1" : "Player 2"}
        </span>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${ELEMENT_BADGE_CLASSES[character.element]}`}
        >
          {character.element}
        </span>
      </div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <h3 className="text-2xl font-black text-white">{character.name}</h3>
        <span className="text-xs font-semibold text-slate-400">{character.title}</span>
      </div>
      <p className="mt-1 text-xs text-slate-300 leading-relaxed">{character.description}</p>
      <div className="mt-3 flex flex-col gap-1">
        <RatingBar label="Power" value={character.ratings.power} />
        <RatingBar label="Speed" value={character.ratings.speed} />
        <RatingBar label="Defense" value={character.ratings.defense} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800 pt-2.5 text-[11px]">
        <div>
          <div className="text-slate-500 uppercase tracking-wider">Special (20E)</div>
          <div className="font-bold text-slate-200">{character.specialName}</div>
        </div>
        <div>
          <div className="text-slate-500 uppercase tracking-wider">Ultimate (100E)</div>
          <div className="font-bold text-amber-300">{character.ultimateName}</div>
        </div>
      </div>
    </div>
  );
}

export function CharacterSelectOverlay() {
  const selected = useAppStore((state) => state.selectedCharacters);
  const selectCharacter = useAppStore((state) => state.selectCharacter);

  const p1Char = getCharacterDefinition(selected.p1);
  const p2Char = getCharacterDefinition(selected.p2);

  // Two-player keyboard cycling (A/D for P1, Left/Right for P2, Enter to Fight, Esc to Menu)
  useEffect(() => {
    const ids: CharacterId[] = CHARACTER_LIST.map((c) => c.id);
    const cycle = (slot: PlayerSlot, delta: number) => {
      const current = useAppStore.getState().selectedCharacters[slot];
      const idx = ids.indexOf(current);
      const next = ids[(idx + delta + ids.length) % ids.length]!;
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
  }, [selectCharacter]);

  return (
    <div className="fixed inset-0 flex flex-col justify-between px-6 py-6 sm:px-10">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => gameBridge.emit("return-to-menu", undefined)}
          className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-slate-300 transition hover:bg-slate-800"
        >
          ← Back
        </button>
        <div className="text-center">
          <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-amber-300">
            Local Versus · Best of 3 Rounds
          </div>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            CHOOSE YOUR WARRIORS
          </h2>
        </div>
        <div className="w-20" />
      </div>

      {/* P1 & P2 Selected Previews */}
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 md:grid-cols-2 gap-4">
        <FighterSummaryCard slot="p1" character={p1Char} />
        <FighterSummaryCard slot="p2" character={p2Char} />
      </div>

      {/* 4-Warrior Roster Grid */}
      <div className="mx-auto w-full max-w-5xl">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {CHARACTER_LIST.map((char) => {
            const isP1 = selected.p1 === char.id;
            const isP2 = selected.p2 === char.id;
            return (
              <div
                key={char.id}
                className={`rounded-xl border bg-slate-900/85 p-3 transition ${
                  isP1 || isP2 ? ELEMENT_RING_CLASSES[char.element] : "border-slate-700/80"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-white">{char.name}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${ELEMENT_BADGE_CLASSES[char.element]}`}
                  >
                    {char.element}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">{char.archetype}</div>
                <div className="mt-2.5 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => selectCharacter("p1", char.id)}
                    className={`flex-1 cursor-pointer rounded-md py-1 text-[11px] font-extrabold uppercase tracking-wider transition ${
                      isP1
                        ? "bg-orange-500 text-slate-950"
                        : "border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {isP1 ? "P1 ✓" : "Pick P1"}
                  </button>
                  <button
                    type="button"
                    onClick={() => selectCharacter("p2", char.id)}
                    className={`flex-1 cursor-pointer rounded-md py-1 text-[11px] font-extrabold uppercase tracking-wider transition ${
                      isP2
                        ? "bg-sky-400 text-slate-950"
                        : "border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {isP2 ? "P2 ✓" : "Pick P2"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => gameBridge.emit("start-local-match", undefined)}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-orange-500 via-amber-400 to-sky-400 px-10 py-3.5 text-base font-black uppercase tracking-widest text-slate-950 shadow-[0_0_32px_rgba(245,158,11,0.38)] transition hover:scale-[1.03] hover:brightness-110 active:scale-[0.98]"
          >
            Start Battle · Enter
          </button>
          <p className="text-[11px] text-slate-400">
            P1 cycle: <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">A/D</kbd> · P2 cycle:{" "}
            <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">←/→</kbd> · Or click cards directly
          </p>
        </div>
      </div>
    </div>
  );
}
