import { useSyncExternalStore } from "react";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getFighterPortraitUrl } from "../game/rendering/fighterSprites.js";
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
  const lobbySnap = useSyncExternalStore(subscribeLobby, getLobbySnapshot, getLobbySnapshot);
  const isSolo = summary?.mode === "solo";
  const isOnline = summary?.mode === "online";

  const winnerCharId = summary ? selectedCharacters[summary.winnerSlot] : null;
  const winnerPortrait = winnerCharId ? getFighterPortraitUrl(winnerCharId) : null;

  const myPlayer = lobbySnap.mySlot ? lobbySnap.players[lobbySnap.mySlot] : undefined;
  const opponentSlot = lobbySnap.mySlot === "p1" ? "p2" : "p1";
  const opponentPresent = Boolean(lobbySnap.players[opponentSlot]);
  const myRematchReady = Boolean(myPlayer?.ready);
  const bothPresentAndConnected =
    lobbySnap.connectionStatus === "connected" && Boolean(lobbySnap.roomCode) && opponentPresent;

  const headline = !summary ? "MATCH COMPLETE" : `${summary.winnerName} WINS`;

  const subTag = !summary
    ? "Best of 3 Complete"
    : isOnline
      ? lobbySnap.mySlot === summary.winnerSlot
        ? `VICTORY · ONLINE ROOM ${lobbySnap.roomCode ?? ""}`
        : `DEFEAT · ONLINE ROOM ${lobbySnap.roomCode ?? ""}`
      : isSolo
        ? summary.winnerSlot === "p1"
          ? `VICTORY · SOLO TOWER (${summary.cpuDifficulty?.toUpperCase() ?? "NORMAL"})`
          : `DEFEAT · SOLO TOWER (${summary.cpuDifficulty?.toUpperCase() ?? "NORMAL"})`
        : `${summary.winnerSlot.toUpperCase()} VICTORIOUS · LOCAL 2P`;

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-black/55 px-6 text-center backdrop-blur-xs">
      <div className="relative flex w-full max-w-xl flex-col items-center gap-5 overflow-hidden rounded-xl border border-amber-500/50 bg-zinc-950/92 px-8 py-8 shadow-[0_0_70px_rgba(0,0,0,0.9)] backdrop-blur-md">
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

        <span className="text-[11px] font-black uppercase tracking-[0.3em] text-amber-400">
          {subTag}
        </span>

        {winnerPortrait && (
          <div className="h-28 w-28 overflow-hidden rounded-lg border-2 border-amber-400/70 bg-zinc-900 shadow-[0_0_28px_rgba(251,191,36,0.35)]">
            <img
              src={winnerPortrait}
              alt={summary?.winnerName ?? "Winner"}
              className="h-full w-full object-cover object-top"
            />
          </div>
        )}

        <h2 className="bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-4xl sm:text-5xl font-black uppercase tracking-[0.08em] text-transparent">
          {headline}
        </h2>

        {summary && (
          <div className="flex items-center gap-6 rounded-lg border border-zinc-800 bg-zinc-900/90 px-6 py-3">
            <div className="text-right">
              <div className="text-[11px] font-black uppercase tracking-wider text-orange-400">
                {isOnline
                  ? lobbySnap.mySlot === "p1"
                    ? "YOU"
                    : "OPPONENT"
                  : isSolo
                    ? "YOU"
                    : "P1"}{" "}
                · {summary.p1Name}
              </div>
              <div className="text-3xl font-black text-white">{summary.score.p1}</div>
            </div>
            <div className="text-lg font-black text-zinc-600">—</div>
            <div className="text-left">
              <div className="text-[11px] font-black uppercase tracking-wider text-sky-400">
                {isOnline
                  ? lobbySnap.mySlot === "p2"
                    ? "YOU"
                    : "OPPONENT"
                  : isSolo
                    ? "CPU"
                    : "P2"}{" "}
                · {summary.p2Name}
              </div>
              <div className="text-3xl font-black text-white">{summary.score.p2}</div>
            </div>
          </div>
        )}

        {isOnline && !opponentPresent && (
          <div className="rounded-md border border-rose-400/40 bg-rose-950/60 px-4 py-2 text-xs text-rose-200">
            Opponent disconnected from the room. Return to Online Lobby for a new challenger.
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          {isOnline ? (
            <>
              <button
                type="button"
                disabled={!bothPresentAndConnected || myRematchReady}
                onClick={() => onlineClient.requestRematch()}
                className="min-h-11 cursor-pointer rounded-lg border-2 border-emerald-300 bg-gradient-to-r from-emerald-500 to-teal-400 px-7 py-2.5 text-sm font-black uppercase tracking-[0.18em] text-zinc-950 transition hover:scale-[1.03] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {myRematchReady ? "Waiting for Opponent..." : "Rematch (R)"}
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
