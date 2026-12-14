import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { CHARACTER_LIST } from "@elemental-clash/game-core";
import {
  isValidRoomCode,
  MAX_PLAYER_DISPLAY_NAME_LENGTH,
  normalizeRoomCode,
  sanitizeDisplayName,
  type CharacterId,
  type StageId,
} from "@elemental-clash/shared";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getFighterPortraitUrl } from "../game/rendering/fighterSprites.js";
import { ARENA_STAGE_LIST, getArenaStage } from "../game/rendering/stages.js";
import { onlineClient, type OnlineLobbySnapshot } from "../net/onlineClient.js";
import { getOpenGameInviteLink } from "../platform/opengame.js";

function subscribeLobby(cb: () => void): () => void {
  return onlineClient.subscribeLobby(() => cb());
}

function getLobbySnapshot(): OnlineLobbySnapshot {
  return onlineClient.getSnapshot();
}

export function OnlineLobbyOverlay() {
  const snap = useSyncExternalStore(subscribeLobby, getLobbySnapshot, getLobbySnapshot);
  const selectedCharacters = useAppStore((state) => state.selectedCharacters);
  const selectedStage = useAppStore((state) => state.selectedStage);
  const platformPlayer = useAppStore((state) => state.platformPlayer);
  const pendingRoomCode = useAppStore((state) => state.pendingRoomCode);
  const customDisplayName = useAppStore((state) => state.customDisplayName);
  const selectCharacter = useAppStore((state) => state.selectCharacter);
  const setSelectedStage = useAppStore((state) => state.setSelectedStage);
  const setGameMode = useAppStore((state) => state.setGameMode);
  const setPendingRoomCode = useAppStore((state) => state.setPendingRoomCode);
  const setCustomDisplayName = useAppStore((state) => state.setCustomDisplayName);

  const [joinCode, setJoinCode] = useState(pendingRoomCode ?? "");
  const [nameDraft, setNameDraft] = useState(customDisplayName);
  const [serverDraft, setServerDraft] = useState(snap.serverUrl);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);

  const localCharId: CharacterId =
    snap.mySlot === "p2" ? selectedCharacters.p2 : selectedCharacters.p1;
  const openGameHandle =
    platformPlayer?.signedIn && platformPlayer.handle ? `@${platformPlayer.handle}` : null;
  const effectivePlayerName = openGameHandle ?? (sanitizeDisplayName(nameDraft) || undefined);

  useEffect(() => {
    setServerDraft(snap.serverUrl);
  }, [snap.serverUrl]);

  useEffect(() => {
    setNameDraft(customDisplayName);
  }, [customDisplayName]);

  const commitDisplayName = (raw: string) => {
    const clean = sanitizeDisplayName(raw);
    setNameDraft(clean);
    setCustomDisplayName(clean);
    if (clean && snap.roomCode && snap.connectionStatus === "connected" && !openGameHandle) {
      onlineClient.updateSelection({ playerName: clean });
    }
  };

  useEffect(() => {
    if (!pendingRoomCode) return;
    const code = pendingRoomCode;
    setJoinCode(code);
    setPendingRoomCode(null);
    if (onlineClient.getSnapshot().serverUrl) {
      onlineClient.joinRoom(code, selectedCharacters.p1, selectedStage, effectivePlayerName);
    }
  }, [pendingRoomCode, setPendingRoomCode, selectedCharacters.p1, selectedStage, effectivePlayerName]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        const activeTag = (event.target as HTMLElement | null)?.tagName;
        if (activeTag === "INPUT") {
          (event.target as HTMLInputElement).blur();
          return;
        }
        event.preventDefault();
        onlineClient.disconnect();
        gameBridge.emit("return-to-menu", undefined);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const flashCopyBanner = (label: string) => {
    setCopiedBanner(label);
    window.setTimeout(() => {
      setCopiedBanner((prev) => (prev === label ? null : prev));
    }, 2200);
  };

  const copyRoomCode = async () => {
    if (!snap.roomCode) return;
    try {
      await navigator.clipboard.writeText(snap.roomCode);
      flashCopyBanner("Code copied");
    } catch {
      flashCopyBanner(snap.roomCode);
    }
  };

  const copyInviteUrl = async () => {
    if (!snap.roomCode || typeof window === "undefined") return;
    const url =
      getOpenGameInviteLink(snap.roomCode) ??
      `${window.location.origin}${window.location.pathname}?room=${snap.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      flashCopyBanner("Invite link copied");
    } catch {
      flashCopyBanner(url);
    }
  };

  const handleJoinSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!openGameHandle) {
      setCustomDisplayName(nameDraft);
    }
    onlineClient.joinRoom(joinCode, localCharId, selectedStage, effectivePlayerName);
  };

  const handlePickCharacter = (charId: CharacterId) => {
    const slot = snap.mySlot ?? "p1";
    selectCharacter(slot, charId);
    if (snap.roomCode && snap.connectionStatus === "connected") {
      onlineClient.updateSelection({ characterId: charId });
    }
  };

  const handlePickStage = (stageId: StageId) => {
    setSelectedStage(stageId);
    if (snap.roomCode && snap.mySlot === "p1" && snap.connectionStatus === "connected") {
      onlineClient.updateSelection({ stageId });
    }
  };

  const myPlayerInfo = snap.mySlot ? snap.players[snap.mySlot] : undefined;
  const p1Info = snap.players.p1;
  const p2Info = snap.players.p2;
  const inRoom = Boolean(snap.roomCode) && snap.connectionStatus === "connected";
  const stageDef = getArenaStage(inRoom ? snap.stageId : selectedStage);

  const p1Char =
    CHARACTER_LIST.find((c) => c.id === (p1Info?.characterId ?? selectedCharacters.p1)) ??
    CHARACTER_LIST[0]!;
  const p2Char =
    CHARACTER_LIST.find((c) => c.id === (p2Info?.characterId ?? selectedCharacters.p2)) ??
    CHARACTER_LIST[1]!;
  const p1Portrait = getFighterPortraitUrl(p1Char.id);
  const p2Portrait = getFighterPortraitUrl(p2Char.id);
  const myChar = snap.mySlot === "p2" ? p2Char : p1Char;

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-y-auto bg-gradient-to-b from-black/85 via-slate-950/65 to-black/90 px-5 py-5 text-white sm:px-10 sm:py-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-400/25 pb-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">
            Online Versus · Cloudflare Edge Arena
          </p>
          <h2 className="text-xl font-black uppercase tracking-wider text-white sm:text-2xl">
            {inRoom ? `Room ${snap.roomCode}` : "Find Challenger"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {openGameHandle ? (
            <span className="rounded border border-emerald-400/40 bg-emerald-950/70 px-2.5 py-1 text-xs font-bold text-emerald-300">
              {openGameHandle}
            </span>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitDisplayName(nameDraft);
              }}
              className="flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900/90 px-2.5 py-1 focus-within:border-emerald-400/70"
            >
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                Name
              </span>
              <input
                type="text"
                aria-label="Display Name"
                maxLength={MAX_PLAYER_DISPLAY_NAME_LENGTH}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => commitDisplayName(nameDraft)}
                placeholder="Player"
                className="w-28 bg-transparent text-xs font-bold text-white placeholder:text-zinc-500 focus:outline-none sm:w-36"
              />
            </form>
          )}
          {snap.rttMs !== null && (
            <span className="rounded border border-emerald-400/40 bg-emerald-950/70 px-2.5 py-1 text-xs font-bold text-emerald-300">
              {snap.rttMs} ms
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowServerConfig((prev) => !prev)}
            className="rounded border border-zinc-700 bg-zinc-900/90 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300 transition hover:border-amber-400/60 hover:text-white"
          >
            {showServerConfig ? "Hide Server" : "Server URL"}
          </button>
          <button
            type="button"
            onClick={() => {
              onlineClient.disconnect();
              gameBridge.emit("return-to-menu", undefined);
            }}
            className="rounded border border-zinc-700 bg-zinc-900/90 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200 transition hover:border-rose-400/60 hover:text-white"
          >
            ← Menu (ESC)
          </button>
        </div>
      </div>

      {/* Optional Server Endpoint Config */}
      {showServerConfig && (
        <div className="mx-auto mt-2 flex w-full max-w-2xl flex-wrap items-center gap-2 rounded-lg border border-amber-400/35 bg-zinc-950/90 px-4 py-2.5 text-xs">
          <span className="font-bold uppercase tracking-wider text-amber-300">Worker URL</span>
          <input
            type="url"
            value={serverDraft}
            onChange={(e) => setServerDraft(e.target.value)}
            placeholder="http://127.0.0.1:8787 or https://...workers.dev"
            className="min-w-[220px] flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onlineClient.setServerUrl(serverDraft);
              setShowServerConfig(false);
            }}
            className="rounded bg-emerald-500 px-3 py-1.5 font-bold uppercase tracking-wider text-zinc-950 transition hover:bg-emerald-400"
          >
            Save
          </button>
        </div>
      )}

      {/* Error / Status Banner */}
      {snap.errorMessage && (
        <div className="mx-auto mt-3 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-400/50 bg-rose-950/75 px-4 py-2.5 text-xs text-rose-100">
          <span>{snap.errorMessage}</span>
          <button
            type="button"
            onClick={() => {
              onlineClient.disconnect();
              setGameMode("solo");
              gameBridge.emit("open-character-select", undefined);
            }}
            className="rounded border border-amber-400/60 bg-amber-500/20 px-3 py-1 font-bold uppercase tracking-wider text-amber-200 hover:bg-amber-500/30"
          >
            Play Solo vs CPU
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="my-auto flex w-full flex-col items-center gap-5 py-3">
        {!inRoom ? (
          <div className="grid w-full max-w-4xl grid-cols-1 gap-4 md:grid-cols-2">
            {/* Matchmaking Card */}
            <div className="flex flex-col justify-between rounded-xl border border-emerald-400/35 bg-zinc-950/85 p-5 shadow-2xl backdrop-blur-md">
              <div>
                <div className="text-xs font-black uppercase tracking-[0.22em] text-emerald-300">
                  Instant Matchmaking
                </div>
                <h3 className="mt-1 text-xl font-black uppercase text-white">Quick Match</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                  Pairs you immediately with any challenger waiting in the global queue, or opens a
                  fresh edge arena while you warm up.
                </p>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={snap.connectionStatus === "connecting"}
                  onClick={() => {
                    if (!openGameHandle) setCustomDisplayName(nameDraft);
                    void onlineClient.quickMatch(localCharId, selectedStage, effectivePlayerName);
                  }}
                  className="w-full rounded-lg border border-emerald-300/60 bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-3 text-sm font-black uppercase tracking-[0.2em] text-zinc-950 shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  {snap.connectionStatus === "connecting" ? "Connecting..." : "Find Quick Match"}
                </button>
                <button
                  type="button"
                  disabled={snap.connectionStatus === "connecting"}
                  onClick={() => {
                    if (!openGameHandle) setCustomDisplayName(nameDraft);
                    void onlineClient.createRoom(localCharId, selectedStage, effectivePlayerName);
                  }}
                  className="w-full rounded-lg border border-amber-400/45 bg-amber-500/15 px-5 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                >
                  Create Private Room Code
                </button>
              </div>
            </div>

            {/* Join Room Card */}
            <div className="flex flex-col justify-between rounded-xl border border-sky-400/30 bg-zinc-950/85 p-5 shadow-2xl backdrop-blur-md">
              <div>
                <div className="text-xs font-black uppercase tracking-[0.22em] text-sky-300">
                  Challenge a Friend
                </div>
                <h3 className="mt-1 text-xl font-black uppercase text-white">Join Room Code</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                  Enter a 4-character invite code shared by your opponent to enter their private
                  arena.
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="mt-5 flex flex-col gap-2.5">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                  placeholder="ROOM CODE (E.G. K7M2)"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-center font-mono text-lg font-black uppercase tracking-[0.35em] text-white placeholder:text-xs placeholder:tracking-widest placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={snap.connectionStatus === "connecting" || !isValidRoomCode(joinCode)}
                  className="w-full rounded-lg border border-sky-400/50 bg-sky-500/25 px-5 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-sky-100 transition hover:bg-sky-500/35 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Join Arena
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Active Room Face-Off */
          <div className="flex w-full max-w-5xl flex-col gap-4">
            {/* Invite Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-zinc-950/85 px-5 py-3 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold uppercase tracking-[0.22em] text-zinc-400">
                  Room Code
                </span>
                <span className="rounded border border-amber-400/50 bg-amber-500/15 px-3 py-1 font-mono text-xl font-black tracking-[0.28em] text-amber-300">
                  {snap.roomCode}
                </span>
                {copiedBanner && (
                  <span className="text-xs font-bold text-emerald-300">{copiedBanner}</span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void copyRoomCode()}
                  className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:border-amber-400/50"
                >
                  Copy Code
                </button>
                <button
                  type="button"
                  onClick={() => void copyInviteUrl()}
                  className="rounded border border-emerald-400/45 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-emerald-200 hover:bg-emerald-500/30"
                >
                  Copy Invite Link
                </button>
              </div>
            </div>

            {/* P1 vs P2 Face-Off */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* P1 Card */}
              <div className="flex items-center gap-3 rounded-xl border border-amber-400/40 bg-zinc-950/85 p-4 backdrop-blur-md">
                {p1Portrait && (
                  <img
                    src={p1Portrait}
                    alt={p1Char.name}
                    className="h-20 w-20 rounded-lg border border-amber-400/40 object-cover object-top"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                      P1 {snap.mySlot === "p1" ? "(YOU)" : ""}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        p1Info?.ready
                          ? "bg-emerald-500/25 text-emerald-300"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {p1Info?.ready ? "READY" : "PICKING"}
                    </span>
                  </div>
                  <div className="truncate text-lg font-black uppercase text-white">
                    {p1Char.name}
                  </div>
                  <div className="truncate text-xs text-zinc-400">
                    {p1Info?.name ?? "Host"} · {p1Char.element}
                  </div>
                  <div className="mt-1 truncate text-[10px] font-semibold text-amber-300/90">
                    {p1Char.perkSummary}
                  </div>
                </div>
              </div>

              {/* Center Stage & Ready Controls */}
              <div className="flex flex-col items-center justify-between rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-4 text-center backdrop-blur-md">
                <div className="w-full">
                  <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-zinc-400">
                    Arena Stage {snap.mySlot !== "p1" ? "(Host picks)" : ""}
                  </div>
                  <div className="mt-1 text-sm font-black uppercase text-amber-200">
                    {stageDef.name}
                  </div>
                  <div className="mt-2 flex justify-center gap-1.5">
                    {ARENA_STAGE_LIST.map((stage) => {
                      const active = stage.id === snap.stageId;
                      return (
                        <button
                          key={stage.id}
                          type="button"
                          disabled={snap.mySlot !== "p1"}
                          onClick={() => handlePickStage(stage.id)}
                          className={`rounded border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                            active
                              ? "border-amber-400 bg-amber-500/25 text-amber-200"
                              : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-white"
                          } disabled:cursor-default disabled:opacity-75`}
                        >
                          {stage.name.split(" ")[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onlineClient.updateSelection({ ready: !myPlayerInfo?.ready })}
                  className={`mt-3 w-full rounded-lg border px-4 py-2.5 text-xs font-black uppercase tracking-[0.2em] transition ${
                    myPlayerInfo?.ready
                      ? "border-emerald-300 bg-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.45)]"
                      : "border-amber-400 bg-amber-500/25 text-amber-200 hover:bg-amber-500/40"
                  }`}
                >
                  {myPlayerInfo?.ready
                    ? p1Info?.ready && p2Info?.ready
                      ? "Launching..."
                      : "Ready! (Waiting)"
                    : "Lock In & Ready"}
                </button>
              </div>

              {/* P2 Card */}
              <div className="flex items-center gap-3 rounded-xl border border-sky-400/40 bg-zinc-950/85 p-4 backdrop-blur-md">
                {p2Info ? (
                  <>
                    {p2Portrait && (
                      <img
                        src={p2Portrait}
                        alt={p2Char.name}
                        className="h-20 w-20 rounded-lg border border-sky-400/40 object-cover object-top"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-black uppercase tracking-widest text-sky-300">
                          P2 {snap.mySlot === "p2" ? "(YOU)" : ""}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            p2Info.ready
                              ? "bg-emerald-500/25 text-emerald-300"
                              : "bg-zinc-800 text-zinc-400"
                          }`}
                        >
                          {p2Info.ready ? "READY" : "PICKING"}
                        </span>
                      </div>
                      <div className="truncate text-lg font-black uppercase text-white">
                        {p2Char.name}
                      </div>
                      <div className="truncate text-xs text-zinc-400">
                        {p2Info.name ?? "Challenger"} · {p2Char.element}
                      </div>
                      <div className="mt-1 truncate text-[10px] font-semibold text-sky-300/90">
                        {p2Char.perkSummary}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex w-full flex-col items-center justify-center py-3 text-center">
                    <span className="animate-pulse text-xs font-black uppercase tracking-[0.2em] text-sky-300">
                      Waiting for Challenger...
                    </span>
                    <span className="mt-1 text-[11px] text-zinc-400">
                      Share code <strong className="text-amber-300">{snap.roomCode}</strong>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Active Fighter Move List & Elemental Perk Preview */}
            <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-zinc-700/70 bg-zinc-950/85 px-4 py-3 text-xs backdrop-blur-md md:grid-cols-3">
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.22em] text-zinc-400">
                  Your Warrior · Elemental Perk
                </div>
                <div className="mt-0.5 font-black uppercase text-white">
                  {myChar.name}{" "}
                  <span className="text-amber-300">· {myChar.title}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-300">{myChar.perkSummary}</div>
              </div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-300">
                  Special · {myChar.specialEnergyCost} EN
                </div>
                <div className="mt-0.5 font-black text-white">{myChar.specialName}</div>
                <div className="mt-0.5 text-[11px] text-zinc-400">{myChar.specialDescription}</div>
              </div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-400">
                  Ultimate · {myChar.ultimateEnergyCost} EN
                </div>
                <div className="mt-0.5 font-black text-amber-200">{myChar.ultimateName}</div>
                <div className="mt-0.5 text-[11px] text-zinc-400">{myChar.ultimateDescription}</div>
              </div>
            </div>

            {/* Fighter Selection Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {CHARACTER_LIST.map((char) => {
                const isMine = (myPlayerInfo?.characterId ?? localCharId) === char.id;
                const portrait = getFighterPortraitUrl(char.id);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => handlePickCharacter(char.id)}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition ${
                      isMine
                        ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_16px_rgba(16,185,129,0.25)]"
                        : "border-zinc-700/70 bg-zinc-950/80 hover:border-zinc-500"
                    }`}
                  >
                    {portrait && (
                      <img
                        src={portrait}
                        alt={char.name}
                        className="h-11 w-11 rounded object-cover object-top"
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
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-400/20 pt-3 text-[11px] uppercase tracking-[0.2em] text-zinc-400">
        <span>In Online Matches: Use WASD + J / K / L / U / I (P1 Keys)</span>
        <span>Best of 3 · Authoritative 60Hz Edge Room</span>
      </div>
    </div>
  );
}
