import { useSyncExternalStore } from "react";
import { CHARACTER_LIST } from "@elemental-clash/game-core";
import type { CharacterId, StageId } from "@elemental-clash/shared";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getFighterPortraitUrl } from "../game/rendering/fighterSprites.js";
import { ARENA_STAGE_LIST } from "../game/rendering/stages.js";
import { getSharedAudio } from "../game/systems/AudioSystem.js";
import { onlineClient, type OnlineLobbySnapshot } from "../net/onlineClient.js";

function subscribeLobby(cb: () => void): () => void {
  return onlineClient.subscribeLobby(() => cb());
}

function getLobbySnapshot(): OnlineLobbySnapshot {
  return onlineClient.getSnapshot();
}

export function ResultsOverlay() {
  const summary = useAppStore((state) => state.matchSummary);
  const selectedCharacters = useAppStore((state) => state.selectedCharacters);
  const selectCharacter = useAppStore((state) => state.selectCharacter);
  const setSelectedStage = useAppStore((state) => state.setSelectedStage);
  const lobbySnap = useSyncExternalStore(subscribeLobby, getLobbySnapshot, getLobbySnapshot);
  const isSolo = summary?.mode === "solo";
  const isOnline = summary?.mode === "online";

  const winnerCharId = summary ? selectedCharacters[summary.winnerSlot] : null;
  const winnerPortrait = winnerCharId ? getFighterPortraitUrl(winnerCharId) : null;

  const mySlot = lobbySnap.mySlot;
  const myPlayer = mySlot ? lobbySnap.players[mySlot] : undefined;
  const opponentSlot = mySlot === "p1" ? "p2" : "p1";
  const opponentPlayer = lobbySnap.players[opponentSlot];
  const opponentPresent = Boolean(opponentPlayer);
  const myRematchReady = Boolean(myPlayer?.ready);
  const opponentRematchReady = Boolean(opponentPlayer?.ready);
  const bothPresentAndConnected =
    lobbySnap.connectionStatus === "connected" && Boolean(lobbySnap.roomCode) && opponentPresent;

  const p1DisplayTag = isOnline
    ? lobbySnap.players.p1?.name ?? (mySlot === "p1" ? "YOU" : "P1")
    : isSolo
      ? "YOU"
      : "P1";
  const p2DisplayTag = isOnline
    ? lobbySnap.players.p2?.name ?? (mySlot === "p2" ? "YOU" : "P2")
    : isSolo
      ? "CPU"
      : "P2";

  const myNextCharId: CharacterId =
    myPlayer?.characterId ?? (mySlot ? selectedCharacters[mySlot] : selectedCharacters.p1);
  const opponentNextChar = CHARACTER_LIST.find((c) => c.id === opponentPlayer?.characterId);

  const handleRematchFighterPick = (charId: CharacterId) => {
    if (!mySlot || !bothPresentAndConnected) return;
    getSharedAudio().playUiSelect();
    selectCharacter(mySlot, charId);
    onlineClient.updateSelection({ characterId: charId, ready: false });
  };

  const handleRematchStagePick = (stageId: StageId) => {
    if (mySlot !== "p1" || !bothPresentAndConnected) return;
    getSharedAudio().playUiSelect();
    setSelectedStage(stageId);
    onlineClient.updateSelection({ stageId });
  };

  const headline = !summary ? "MATCH COMPLETE" : `${summary.winnerName} WINS`;

  const subTag = !summary
    ? "Best of 3 Complete"
    : isOnline
      ? mySlot === summary.winnerSlot
        ? `VICTORY · ROOM ${lobbySnap.roomCode ?? ""}`
        : `DEFEAT · ROOM ${lobbySnap.roomCode ?? ""}`
      : isSolo
        ? summary.winnerSlot === "p1"
          ? `VICTORY · SOLO TOWER (${summary.cpuDifficulty?.toUpperCase() ?? "NORMAL"})`
          : `DEFEAT · SOLO TOWER (${summary.cpuDifficulty?.toUpperCase() ?? "NORMAL"})`
        : `${summary.winnerSlot.toUpperCase()} VICTORIOUS · LOCAL 2P`;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex flex-col items-center overflow-y-auto overscroll-contain bg-black/60 px-3 py-3 touch-pan-y sm:px-6 sm:py-5"
      style={{
        paddingLeft: "max(12px, env(safe-area-inset-left))",
        paddingRight: "max(12px, env(safe-area-inset-right))",
        paddingBottom: "max(16px, env(safe-area-inset-bottom))",
      }}
    >
      <div className="relative my-auto flex w-full max-w-2xl shrink-0 flex-col gap-3 border border-amber-500/50 bg-zinc-950/94 px-4 py-4 shadow-[0_0_70px_rgba(0,0,0,0.9)] sm:gap-4 sm:px-7 sm:py-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

        {/* Compact Winner + Score Header (fits comfortably on short landscape mobile screens) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-left">
            {winnerPortrait && (
              <div className="h-16 w-16 shrink-0 overflow-hidden border-2 border-amber-400/70 bg-zinc-900 shadow-lg sm:h-20 sm:w-20">
                <img
                  src={winnerPortrait}
                  alt={summary?.winnerName ?? "Winner"}
                  className="h-full w-full scale-[1.32] object-cover object-[50%_14%]"
                />
              </div>
            )}
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.26em] text-amber-400">
                {subTag}
              </div>
              <h2 className="bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-2xl font-black uppercase leading-tight tracking-[0.06em] text-transparent sm:text-4xl">
                {headline}
              </h2>
            </div>
          </div>

          {summary && (
            <div className="flex items-center gap-4 border border-zinc-800 bg-zinc-900/90 px-4 py-2">
              <div className="text-right">
                <div className="text-[10px] font-black uppercase tracking-wider text-orange-400">
                  {p1DisplayTag} · {summary.p1Name}
                </div>
                <div className="text-2xl font-black leading-none text-white">
                  {summary.score.p1}
                </div>
              </div>
              <div className="text-base font-black text-zinc-600">—</div>
              <div className="text-left">
                <div className="text-[10px] font-black uppercase tracking-wider text-sky-400">
                  {p2DisplayTag} · {summary.p2Name}
                </div>
                <div className="text-2xl font-black leading-none text-white">
                  {summary.score.p2}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Online Rematch Fighter & Stage Switcher */}
        {isOnline && bothPresentAndConnected && (
          <div className="w-full border border-amber-500/30 bg-zinc-900/85 p-3 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <span className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
                Swap Fighter for Rematch
              </span>
              <span className="text-[11px] font-bold text-zinc-300">
                {opponentPlayer?.name ?? "Opponent"}:{" "}
                <strong className="text-stone-100">{opponentNextChar?.name ?? "Picking"}</strong>
                {opponentRematchReady ? (
                  <span className="ml-1.5 bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-zinc-950">
                    Ready
                  </span>
                ) : null}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
              {CHARACTER_LIST.map((char) => {
                const selected = myNextCharId === char.id;
                const portrait = getFighterPortraitUrl(char.id);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => handleRematchFighterPick(char.id)}
                    className={`flex cursor-pointer items-center gap-2 border px-2 py-1.5 text-left transition ${
                      selected
                        ? "border-amber-400 bg-zinc-800/95"
                        : "border-zinc-700/80 bg-zinc-950/80 hover:border-zinc-500"
                    }`}
                  >
                    <div className="h-8 w-8 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-950">
                      {portrait && (
                        <img
                          src={portrait}
                          alt={char.name}
                          className="h-full w-full scale-[1.35] object-cover object-[50%_14%]"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black uppercase text-white">
                        {char.name}
                      </div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                        {char.element}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {mySlot === "p1" && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                  Rematch Stage (Host)
                </span>
                <div className="flex gap-1.5">
                  {ARENA_STAGE_LIST.map((stage) => {
                    const active = stage.id === lobbySnap.stageId;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => handleRematchStagePick(stage.id)}
                        className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${
                          active
                            ? "border-amber-400 bg-amber-500/25 text-amber-200"
                            : "border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-white"
                        }`}
                      >
                        {stage.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {isOnline && !opponentPresent && (
          <div className="border-l-4 border-rose-500 bg-rose-950/60 px-4 py-2 text-left text-xs text-rose-200">
            Opponent disconnected from the room. Return to Online Lobby for a new challenger.
          </div>
        )}

        {/* Action Buttons — always immediately visible & reachable on phones */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {isOnline ? (
            <>
              <button
                type="button"
                disabled={!bothPresentAndConnected || myRematchReady}
                onClick={() => {
                  getSharedAudio().playUiSelect();
                  onlineClient.requestRematch();
                }}
                className="min-h-10 cursor-pointer border-2 border-amber-300 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-500 px-6 py-2 text-xs font-black uppercase tracking-[0.18em] text-zinc-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-11 sm:text-sm"
              >
                {myRematchReady
                  ? "Waiting for Opponent..."
                  : opponentRematchReady
                    ? "Accept Rematch (R)"
                    : "Rematch (R)"}
              </button>
              <button
                type="button"
                onClick={() => gameBridge.emit("open-online-lobby", undefined)}
                className="min-h-10 cursor-pointer border border-amber-500/40 bg-zinc-900 px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] text-amber-200 transition hover:border-amber-400 hover:bg-zinc-800 sm:min-h-11 sm:text-sm"
              >
                Online Lobby
              </button>
              <button
                type="button"
                onClick={() => {
                  onlineClient.disconnect();
                  gameBridge.emit("return-to-menu", undefined);
                }}
                className="min-h-10 cursor-pointer border border-zinc-700 bg-zinc-900 px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] text-zinc-300 transition hover:border-zinc-500 hover:text-white sm:min-h-11 sm:text-sm"
              >
                Main Menu
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => gameBridge.emit("start-local-match", undefined)}
                className="min-h-10 cursor-pointer border-2 border-amber-300 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-500 px-6 py-2 text-xs font-black uppercase tracking-[0.18em] text-zinc-950 transition hover:brightness-110 sm:min-h-11 sm:text-sm"
              >
                Rematch (R)
              </button>
              <button
                type="button"
                onClick={() => gameBridge.emit("open-character-select", undefined)}
                className="min-h-10 cursor-pointer border border-amber-500/40 bg-zinc-900 px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] text-amber-200 transition hover:border-amber-400 hover:bg-zinc-800 sm:min-h-11 sm:text-sm"
              >
                Fighters & Arena
              </button>
              <button
                type="button"
                onClick={() => gameBridge.emit("return-to-menu", undefined)}
                className="min-h-10 cursor-pointer border border-zinc-700 bg-zinc-900 px-5 py-2 text-xs font-bold uppercase tracking-[0.14em] text-zinc-300 transition hover:border-zinc-500 hover:text-white sm:min-h-11 sm:text-sm"
              >
                Main Menu
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
