import { useSyncExternalStore } from "react";
import { CHARACTER_LIST } from "@elemental-clash/game-core";
import type { CharacterId, StageId } from "@elemental-clash/shared";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getFighterPortraitUrl } from "../game/rendering/fighterSprites.js";
import { ARENA_STAGE_LIST } from "../game/rendering/stages.js";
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
    selectCharacter(mySlot, charId);
    onlineClient.updateSelection({ characterId: charId, ready: false });
  };

  const handleRematchStagePick = (stageId: StageId) => {
    if (mySlot !== "p1" || !bothPresentAndConnected) return;
    setSelectedStage(stageId);
    onlineClient.updateSelection({ stageId });
  };

  const headline = !summary ? "MATCH COMPLETE" : `${summary.winnerName} WINS`;

  const subTag = !summary
    ? "Best of 3 Complete"
    : isOnline
      ? mySlot === summary.winnerSlot
        ? `VICTORY · ONLINE ROOM ${lobbySnap.roomCode ?? ""}`
        : `DEFEAT · ONLINE ROOM ${lobbySnap.roomCode ?? ""}`
      : isSolo
        ? summary.winnerSlot === "p1"
          ? `VICTORY · SOLO TOWER (${summary.cpuDifficulty?.toUpperCase() ?? "NORMAL"})`
          : `DEFEAT · SOLO TOWER (${summary.cpuDifficulty?.toUpperCase() ?? "NORMAL"})`
        : `${summary.winnerSlot.toUpperCase()} VICTORIOUS · LOCAL 2P`;

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center overflow-y-auto bg-black/55 px-4 py-4 text-center backdrop-blur-xs sm:px-6">
      <div className="relative flex w-full max-w-2xl flex-col items-center gap-4 overflow-hidden rounded-xl border border-amber-500/50 bg-zinc-950/92 px-6 py-6 shadow-[0_0_70px_rgba(0,0,0,0.9)] backdrop-blur-md sm:px-8 sm:py-7">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

        <span className="text-[11px] font-black uppercase tracking-[0.3em] text-amber-400">
          {subTag}
        </span>

        {winnerPortrait && (
          <div className="h-24 w-24 overflow-hidden rounded-lg border-2 border-amber-400/70 bg-zinc-900 shadow-[0_0_28px_rgba(251,191,36,0.35)] sm:h-28 sm:w-28">
            <img
              src={winnerPortrait}
              alt={summary?.winnerName ?? "Winner"}
              className="h-full w-full object-cover object-top"
            />
          </div>
        )}

        <h2 className="bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-3xl font-black uppercase tracking-[0.08em] text-transparent sm:text-5xl">
          {headline}
        </h2>

        {summary && (
          <div className="flex items-center gap-6 rounded-lg border border-zinc-800 bg-zinc-900/90 px-6 py-2.5">
            <div className="text-right">
              <div className="text-[11px] font-black uppercase tracking-wider text-orange-400">
                {p1DisplayTag} · {summary.p1Name}
              </div>
              <div className="text-3xl font-black text-white">{summary.score.p1}</div>
            </div>
            <div className="text-lg font-black text-zinc-600">—</div>
            <div className="text-left">
              <div className="text-[11px] font-black uppercase tracking-wider text-sky-400">
                {p2DisplayTag} · {summary.p2Name}
              </div>
              <div className="text-3xl font-black text-white">{summary.score.p2}</div>
            </div>
          </div>
        )}

        {/* Online Rematch Fighter & Stage Switcher */}
        {isOnline && bothPresentAndConnected && (
          <div className="w-full rounded-xl border border-emerald-400/30 bg-zinc-900/80 p-3.5 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
              <span className="text-[11px] font-black uppercase tracking-[0.22em] text-emerald-300">
                Swap Fighter for Rematch
              </span>
              <span className="text-[11px] font-bold text-zinc-300">
                {opponentPlayer?.name ?? "Opponent"}:{" "}
                <strong className="text-sky-300">{opponentNextChar?.name ?? "Picking"}</strong>
                {opponentRematchReady ? (
                  <span className="ml-1.5 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-black uppercase text-emerald-300">
                    Ready
                  </span>
                ) : null}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CHARACTER_LIST.map((char) => {
                const selected = myNextCharId === char.id;
                const portrait = getFighterPortraitUrl(char.id);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => handleRematchFighterPick(char.id)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                      selected
                        ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_12px_rgba(16,185,129,0.25)]"
                        : "border-zinc-700/80 bg-zinc-950/75 hover:border-zinc-500"
                    }`}
                  >
                    {portrait && (
                      <img
                        src={portrait}
                        alt={char.name}
                        className="h-9 w-9 rounded object-cover object-top"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black uppercase text-white">
                        {char.name}
                      </div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        {char.element}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {mySlot === "p1" && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-2">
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
                        className={`cursor-pointer rounded border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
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
          <div className="rounded-md border border-rose-400/40 bg-rose-950/60 px-4 py-2 text-xs text-rose-200">
            Opponent disconnected from the room. Return to Online Lobby for a new challenger.
          </div>
        )}

        <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
          {isOnline ? (
            <>
              <button
                type="button"
                disabled={!bothPresentAndConnected || myRematchReady}
                onClick={() => onlineClient.requestRematch()}
                className="min-h-11 cursor-pointer rounded-lg border-2 border-emerald-300 bg-gradient-to-r from-emerald-500 to-teal-400 px-7 py-2.5 text-sm font-black uppercase tracking-[0.18em] text-zinc-950 transition hover:scale-[1.03] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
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
                className="min-h-11 cursor-pointer rounded-lg border border-amber-500/40 bg-zinc-900 px-6 py-2.5 text-sm font-bold uppercase tracking-[0.14em] text-amber-200 transition hover:border-amber-400 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Online Lobby
              </button>
              <button
                type="button"
                onClick={() => {
                  onlineClient.disconnect();
                  gameBridge.emit("return-to-menu", undefined);
                }}
                className="min-h-11 cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-6 py-2.5 text-sm font-bold uppercase tracking-[0.14em] text-zinc-300 transition hover:border-zinc-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Main Menu
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => gameBridge.emit("start-local-match", undefined)}
                className="min-h-11 cursor-pointer rounded-lg border-2 border-amber-300 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-500 px-7 py-2.5 text-sm font-black uppercase tracking-[0.18em] text-zinc-950 transition hover:scale-[1.03] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Rematch (R)
              </button>
              <button
                type="button"
                onClick={() => gameBridge.emit("open-character-select", undefined)}
                className="min-h-11 cursor-pointer rounded-lg border border-amber-500/40 bg-zinc-900 px-6 py-2.5 text-sm font-bold uppercase tracking-[0.14em] text-amber-200 transition hover:border-amber-400 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Fighters & Arena
              </button>
              <button
                type="button"
                onClick={() => gameBridge.emit("return-to-menu", undefined)}
                className="min-h-11 cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-6 py-2.5 text-sm font-bold uppercase tracking-[0.14em] text-zinc-300 transition hover:border-zinc-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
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
