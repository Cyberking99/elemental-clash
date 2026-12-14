import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { CHARACTER_LIST, type CharacterDefinition } from "@elemental-clash/game-core";
import {
  detectControlPreset,
  formatKeyCode,
  isValidRoomCode,
  MAX_PLAYER_DISPLAY_NAME_LENGTH,
  normalizeRoomCode,
  sanitizeDisplayName,
  type CharacterId,
  type ControlPreset,
  type ElementType,
  type StageId,
} from "@elemental-clash/shared";
import { useAppStore } from "../app/store.js";
import { gameBridge } from "../game/bridge.js";
import { getFighterPortraitUrl } from "../game/rendering/fighterSprites.js";
import { ARENA_STAGE_LIST, getArenaStage } from "../game/rendering/stages.js";
import { getSharedAudio } from "../game/systems/AudioSystem.js";
import { onlineClient, type OnlineLobbySnapshot } from "../net/onlineClient.js";
import { getOpenGameInviteLink } from "../platform/opengame.js";

const ELEMENT_ACCENT_BORDER: Record<ElementType, string> = {
  fire: "border-orange-500/60 from-orange-600/20 via-zinc-950/75 to-zinc-950/90",
  water: "border-sky-400/60 from-sky-500/20 via-zinc-950/75 to-zinc-950/90",
  earth: "border-lime-400/60 from-lime-500/20 via-zinc-950/75 to-zinc-950/90",
  air: "border-violet-300/60 from-violet-400/20 via-zinc-950/75 to-zinc-950/90",
};

const ELEMENT_LABEL: Record<ElementType, string> = {
  fire: "text-orange-300",
  water: "text-sky-300",
  earth: "text-lime-300",
  air: "text-violet-200",
};

function subscribeLobby(cb: () => void): () => void {
  return onlineClient.subscribeLobby(() => cb());
}

function getLobbySnapshot(): OnlineLobbySnapshot {
  return onlineClient.getSnapshot();
}

function StatBars({
  label,
  value,
  alignRight,
}: {
  label: string;
  value: number;
  alignRight?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2 text-[10px] ${alignRight ? "flex-row-reverse" : ""}`}>
      <span className="w-7 font-bold uppercase tracking-wider text-zinc-400">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((pip) => (
          <span
            key={pip}
            className={`h-1.5 w-3.5 ${pip <= value ? "bg-amber-400" : "bg-zinc-800"}`}
          />
        ))}
      </div>
    </div>
  );
}

function OnlineFighterCard({
  character,
  playerName,
  slotTag,
  isReady,
  alignRight,
}: {
  character: CharacterDefinition;
  playerName: string;
  slotTag: string;
  isReady: boolean;
  alignRight?: boolean;
}) {
  const portrait = getFighterPortraitUrl(character.id);
  return (
    <div
      className={`relative flex items-stretch gap-3.5 border bg-gradient-to-b p-3.5 shadow-2xl ${ELEMENT_ACCENT_BORDER[character.element]} ${
        alignRight ? "flex-row-reverse text-right" : "text-left"
      }`}
    >
      {/* Top forged gold accent hairline */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />

      {/* Heroic tightly-cropped bust portrait */}
      <div className="relative shrink-0">
        <div className="h-32 w-24 overflow-hidden border border-amber-500/35 bg-zinc-950 sm:h-40 sm:w-32">
          {portrait && (
            <img
              src={portrait}
              alt={character.name}
              className={`h-full w-full scale-[1.32] object-cover object-[50%_14%] transition duration-200 ${
                alignRight ? "-scale-x-[1.32]" : ""
              }`}
            />
          )}
        </div>
        <div
          className={`absolute -top-2 ${
            alignRight ? "-right-2" : "-left-2"
          } bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.16em] text-zinc-950 shadow`}
        >
          {slotTag}
        </div>
        <div
          className={`absolute bottom-1.5 ${
            alignRight ? "left-1.5" : "right-1.5"
          } border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.18em] ${
            isReady
              ? "border-amber-300 bg-amber-400 text-zinc-950"
              : "border-zinc-700 bg-zinc-950/90 text-zinc-400"
          }`}
        >
          {isReady ? "READY" : "PICKING"}
        </div>
      </div>

      {/* Warrior Identity, Stats & Moves */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
        <div>
          <div
            className={`text-[10px] font-black uppercase tracking-[0.22em] ${ELEMENT_LABEL[character.element]}`}
          >
            {playerName} · {character.element}
          </div>
          <h3 className="mt-0.5 text-2xl font-black uppercase leading-none tracking-wider text-stone-100 sm:text-3xl">
            {character.name}
          </h3>
          <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">
            {character.title}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <StatBars label="PWR" value={character.ratings.power} alignRight={alignRight} />
          <StatBars label="SPD" value={character.ratings.speed} alignRight={alignRight} />
          <StatBars label="DEF" value={character.ratings.defense} alignRight={alignRight} />
        </div>

        <div className="border-t border-zinc-800/90 pt-1.5 text-[10px] leading-snug">
          <div className="font-semibold text-zinc-300">
            <span className={`uppercase tracking-wider ${ELEMENT_LABEL[character.element]}`}>
              Perk:
            </span>{" "}
            {character.perkSummary}
          </div>
          <div className="mt-0.5 text-zinc-400">
            <strong className="text-stone-200">{character.specialName}</strong>{" "}
            <span>({character.specialEnergyCost} EN)</span> ·{" "}
            <strong className="text-amber-300">{character.ultimateName}</strong>{" "}
            <span>({character.ultimateEnergyCost} EN)</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OnlineLobbyOverlay() {
  const snap = useSyncExternalStore(subscribeLobby, getLobbySnapshot, getLobbySnapshot);
  const selectedCharacters = useAppStore((state) => state.selectedCharacters);
  const selectedStage = useAppStore((state) => state.selectedStage);
  const platformPlayer = useAppStore((state) => state.platformPlayer);
  const pendingRoomCode = useAppStore((state) => state.pendingRoomCode);
  const customDisplayName = useAppStore((state) => state.customDisplayName);
  const keyBindings = useAppStore((state) => state.keyBindings);
  const selectCharacter = useAppStore((state) => state.selectCharacter);
  const setSelectedStage = useAppStore((state) => state.setSelectedStage);
  const setGameMode = useAppStore((state) => state.setGameMode);
  const setPendingRoomCode = useAppStore((state) => state.setPendingRoomCode);
  const setCustomDisplayName = useAppStore((state) => state.setCustomDisplayName);
  const applyControlPreset = useAppStore((state) => state.applyControlPreset);
  const activePreset = detectControlPreset(keyBindings);
  const p1Keys = keyBindings.p1;

  const switchPreset = (preset: ControlPreset) => {
    getSharedAudio().playUiSelect();
    const updated = applyControlPreset(preset);
    gameBridge.emit("keybindings-updated", { bindings: updated });
  };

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
  }, [
    pendingRoomCode,
    setPendingRoomCode,
    selectedCharacters.p1,
    selectedStage,
    effectivePlayerName,
  ]);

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
    getSharedAudio().playUiSelect();
    try {
      await navigator.clipboard.writeText(snap.roomCode);
      flashCopyBanner("Code copied");
    } catch {
      flashCopyBanner(snap.roomCode);
    }
  };

  const copyInviteUrl = async () => {
    if (!snap.roomCode || typeof window === "undefined") return;
    getSharedAudio().playUiSelect();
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
    getSharedAudio().playUiSelect();
    if (!openGameHandle) {
      setCustomDisplayName(nameDraft);
    }
    onlineClient.joinRoom(joinCode, localCharId, selectedStage, effectivePlayerName);
  };

  const handlePickCharacter = (charId: CharacterId) => {
    getSharedAudio().playUiSelect();
    const slot = snap.mySlot ?? "p1";
    selectCharacter(slot, charId);
    if (snap.roomCode && snap.connectionStatus === "connected") {
      onlineClient.updateSelection({ characterId: charId });
    }
  };

  const handlePickStage = (stageId: StageId) => {
    getSharedAudio().playUiSelect();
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
  const myChar = snap.mySlot === "p2" ? p2Char : p1Char;

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-y-auto overscroll-contain px-4 py-3 text-stone-100 touch-pan-y sm:px-10 sm:py-6">
      {/* Top Arcade Header — mirrors Character Select */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/25 pb-3">
        <button
          type="button"
          onClick={() => {
            getSharedAudio().playUiSelect();
            onlineClient.disconnect();
            gameBridge.emit("return-to-menu", undefined);
          }}
          className="cursor-pointer border border-zinc-700/80 bg-zinc-950/80 px-3.5 py-1.5 text-xs font-black uppercase tracking-[0.18em] text-zinc-200 transition hover:border-amber-400 hover:text-amber-200"
        >
          ← Menu
        </button>

        <div className="text-center">
          <div className="flex items-center justify-center gap-2.5 text-[10px] font-bold uppercase tracking-[0.28em] text-amber-300/85">
            <span>Online Versus · Best of 3</span>
            {snap.rttMs !== null && (
              <span className="border-l border-zinc-700 pl-2.5 font-mono text-zinc-300">
                {snap.rttMs} ms
              </span>
            )}
          </div>
          <h2 className="mt-0.5 text-2xl font-black uppercase tracking-[0.16em] text-amber-200 sm:text-3xl">
            {inRoom ? `ARENA ${snap.roomCode}` : "ONLINE ARENA"}
          </h2>
        </div>

        {/* Display Name (OpenGame handle or custom player name) */}
        <div className="flex items-center gap-2">
          {openGameHandle ? (
            <span className="border border-amber-500/40 bg-zinc-950/85 px-3 py-1.5 text-xs font-black tracking-wider text-amber-200">
              {openGameHandle}
            </span>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitDisplayName(nameDraft);
              }}
              className="flex items-center gap-2 border border-zinc-700/80 bg-zinc-950/85 px-3 py-1.5 focus-within:border-amber-400"
            >
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">
                Name
              </span>
              <input
                type="text"
                aria-label="Display Name"
                maxLength={MAX_PLAYER_DISPLAY_NAME_LENGTH}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => commitDisplayName(nameDraft)}
                placeholder="Warrior"
                className="w-24 bg-transparent text-xs font-bold uppercase tracking-wider text-stone-100 placeholder:text-zinc-600 focus:outline-none sm:w-32"
              />
            </form>
          )}
        </div>
      </div>

      {/* Error Banner with Solo fallback & quiet custom server config */}
      {snap.errorMessage && (
        <div className="mx-auto mt-3 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 border-l-4 border-rose-500 bg-zinc-950/92 px-4 py-2.5 text-xs text-rose-100 shadow-xl">
          <span>{snap.errorMessage}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowServerConfig((prev) => !prev)}
              className="cursor-pointer border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-300 hover:border-amber-400"
            >
              Custom Server
            </button>
            <button
              type="button"
              onClick={() => {
                onlineClient.disconnect();
                setGameMode("solo");
                gameBridge.emit("open-character-select", undefined);
              }}
              className="cursor-pointer border border-amber-400/60 bg-amber-500/20 px-3 py-1 font-black uppercase tracking-wider text-amber-200 hover:bg-amber-500/35"
            >
              Play Solo vs CPU
            </button>
          </div>
        </div>
      )}

      {showServerConfig && (
        <div className="mx-auto mt-2 flex w-full max-w-2xl flex-wrap items-center gap-2 border border-amber-500/35 bg-zinc-950/95 px-4 py-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-amber-300">Server</span>
          <input
            type="url"
            value={serverDraft}
            onChange={(e) => setServerDraft(e.target.value)}
            placeholder="https://elemental-clash-server.recoil-worker.workers.dev"
            className="min-w-[200px] flex-1 border border-zinc-700 bg-zinc-900 px-3 py-1 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onlineClient.setServerUrl(serverDraft);
              setShowServerConfig(false);
            }}
            className="cursor-pointer bg-amber-400 px-3 py-1 font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-300"
          >
            Save
          </button>
        </div>
      )}

      {/* Center Content */}
      <div className="my-auto flex w-full flex-col items-center justify-center py-3">
        {!inRoom ? (
          <div className="grid w-full max-w-3xl grid-cols-1 gap-5 md:grid-cols-2">
            {/* Matchmaking Column */}
            <div className="relative flex flex-col justify-between border border-amber-500/35 bg-zinc-950/82 p-6 shadow-2xl">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-400 via-orange-500 to-transparent" />
              <div>
                <h3 className="text-xl font-black uppercase tracking-[0.14em] text-stone-100">
                  Enter the Clash
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                  Match instantly against a waiting opponent, or forge a private room to duel a
                  friend by code or invite link.
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={snap.connectionStatus === "connecting"}
                  onClick={() => {
                    getSharedAudio().playUiSelect();
                    if (!openGameHandle) setCustomDisplayName(nameDraft);
                    void onlineClient.quickMatch(localCharId, selectedStage, effectivePlayerName);
                  }}
                  className="w-full cursor-pointer border-2 border-amber-300 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-500 px-5 py-3 text-sm font-black uppercase tracking-[0.2em] text-zinc-950 transition hover:brightness-110 disabled:opacity-50"
                >
                  {snap.connectionStatus === "connecting" ? "Connecting..." : "Quick Match"}
                </button>
                <button
                  type="button"
                  disabled={snap.connectionStatus === "connecting"}
                  onClick={() => {
                    getSharedAudio().playUiSelect();
                    if (!openGameHandle) setCustomDisplayName(nameDraft);
                    void onlineClient.createRoom(localCharId, selectedStage, effectivePlayerName);
                  }}
                  className="w-full cursor-pointer border border-amber-500/45 bg-zinc-900/90 px-5 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-amber-200 transition hover:border-amber-400 hover:bg-zinc-800 disabled:opacity-50"
                >
                  Create Private Room
                </button>
              </div>
            </div>

            {/* Join Room Column */}
            <div className="relative flex flex-col justify-between border border-zinc-700/80 bg-zinc-950/82 p-6 shadow-2xl">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-zinc-500 to-transparent" />
              <div>
                <h3 className="text-xl font-black uppercase tracking-[0.14em] text-stone-100">
                  Join by Code
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                  Have a 4-letter invite code from a rival? Enter it below to step straight into
                  their arena.
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="mt-6 flex flex-col gap-2.5">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                  placeholder="E.G. K7M2"
                  className="w-full border border-zinc-700 bg-zinc-900/95 px-4 py-3 text-center font-mono text-xl font-black uppercase tracking-[0.38em] text-amber-200 placeholder:text-xs placeholder:tracking-[0.28em] placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={snap.connectionStatus === "connecting" || !isValidRoomCode(joinCode)}
                  className="w-full cursor-pointer border border-amber-500/50 bg-amber-500/15 px-5 py-2.5 text-xs font-black uppercase tracking-[0.18em] text-amber-200 transition hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Enter Room
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Active Room MK Face-Off */
          <div className="flex w-full max-w-6xl flex-col gap-4">
            {/* Fighter Face-Off Row */}
            <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_auto_1fr]">
              {/* P1 Panel */}
              <OnlineFighterCard
                character={p1Char}
                playerName={p1Info?.name ?? "Host"}
                slotTag={snap.mySlot === "p1" ? "YOU · P1" : "P1"}
                isReady={Boolean(p1Info?.ready)}
              />

              {/* Center VS Crest + Invite & Ready Controls */}
              <div className="flex flex-col items-center gap-3 px-2 text-center">
                <div className="flex h-12 w-12 rotate-45 items-center justify-center border-2 border-amber-400/80 bg-zinc-950/90 shadow-lg">
                  <span className="-rotate-45 text-base font-black tracking-wider text-amber-300">
                    VS
                  </span>
                </div>

                {/* Room Code & Invite Strip */}
                <div className="flex flex-col items-center gap-1.5 border border-amber-500/35 bg-zinc-950/88 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400">
                      Code
                    </span>
                    <span className="font-mono text-lg font-black tracking-[0.28em] text-amber-300">
                      {snap.roomCode}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyRoomCode()}
                      className="cursor-pointer border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-200 hover:border-amber-400 hover:text-amber-200"
                    >
                      Copy Code
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyInviteUrl()}
                      className="cursor-pointer border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-200 hover:bg-amber-500/30"
                    >
                      Invite Link
                    </button>
                  </div>
                  {copiedBanner && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      {copiedBanner}
                    </span>
                  )}
                </div>

                {/* Ready CTA */}
                <button
                  type="button"
                  onClick={() => {
                    getSharedAudio().playUiSelect();
                    onlineClient.updateSelection({ ready: !myPlayerInfo?.ready });
                  }}
                  className={`min-w-[196px] cursor-pointer border-2 px-5 py-2.5 text-xs font-black uppercase tracking-[0.2em] transition ${
                    myPlayerInfo?.ready
                      ? "border-amber-200 bg-zinc-950/95 text-amber-300"
                      : "border-amber-300 bg-gradient-to-r from-orange-600 via-amber-400 to-orange-500 text-zinc-950 hover:brightness-110"
                  }`}
                >
                  {myPlayerInfo?.ready
                    ? p1Info?.ready && p2Info?.ready
                      ? "Starting Match..."
                      : "Locked In · Cancel"
                    : "Lock In & Fight"}
                </button>
              </div>

              {/* P2 Panel */}
              {p2Info ? (
                <OnlineFighterCard
                  character={p2Char}
                  playerName={p2Info.name ?? "Challenger"}
                  slotTag={snap.mySlot === "p2" ? "YOU · P2" : "P2"}
                  isReady={Boolean(p2Info.ready)}
                  alignRight
                />
              ) : (
                <div className="relative flex min-h-[172px] flex-col items-center justify-center border border-dashed border-amber-500/35 bg-zinc-950/75 p-5 text-center">
                  <div className="text-xs font-black uppercase tracking-[0.26em] text-amber-300/90">
                    Awaiting Challenger
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-400">
                    Share code <strong className="font-mono text-amber-200">{snap.roomCode}</strong>{" "}
                    or send the Invite Link
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Roster & Stage Dock — mirrors Character Select */}
            <div className="flex flex-col gap-2.5 border-t border-amber-500/20 pt-3">
              {/* Fighter Picker */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CHARACTER_LIST.map((char) => {
                  const isMine = (myPlayerInfo?.characterId ?? localCharId) === char.id;
                  const portrait = getFighterPortraitUrl(char.id);
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => handlePickCharacter(char.id)}
                      className={`flex cursor-pointer items-center gap-3 border px-3 py-2 text-left transition ${
                        isMine
                          ? "border-amber-400 bg-zinc-900/95"
                          : "border-zinc-800 bg-zinc-950/82 hover:border-zinc-600"
                      }`}
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden border border-zinc-700 bg-zinc-950">
                        {portrait && (
                          <img
                            src={portrait}
                            alt={char.name}
                            className="h-full w-full scale-[1.35] object-cover object-[50%_14%]"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-black uppercase tracking-wider text-stone-100">
                          {char.name}
                        </div>
                        <div
                          className={`text-[10px] font-bold uppercase tracking-[0.18em] ${ELEMENT_LABEL[char.element]}`}
                        >
                          {char.element} · {char.specialName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Arena Selector & Your Active Move Detail Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border border-zinc-800/90 bg-zinc-950/85 px-4 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-[0.22em] text-zinc-400">
                    Arena {snap.mySlot !== "p1" ? "(Host)" : ""}
                  </span>
                  {ARENA_STAGE_LIST.map((stage) => {
                    const active = stage.id === snap.stageId;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        disabled={snap.mySlot !== "p1"}
                        onClick={() => handlePickStage(stage.id)}
                        className={`flex cursor-pointer items-center gap-2 border px-2 py-1 text-[10px] font-black uppercase tracking-wider transition ${
                          active
                            ? "border-amber-400 bg-amber-500/20 text-amber-200"
                            : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                        } disabled:cursor-default disabled:opacity-80`}
                      >
                        <img
                          src={stage.bgAssetPath}
                          alt={stage.name}
                          className="h-5 w-9 object-cover"
                        />
                        <span>{stage.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="hidden text-[11px] text-zinc-400 xl:block">
                  <strong className="text-stone-200">{myChar.specialName}:</strong>{" "}
                  {myChar.specialDescription}{" "}
                  <span className="mx-1.5 text-zinc-600">|</span>
                  <strong className="text-amber-300">{myChar.ultimateName}:</strong>{" "}
                  {myChar.ultimateDescription}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom Prompt with PC Control Preset Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/20 pt-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
        <div className="flex flex-wrap items-center gap-2">
          <span>Controls:</span>
          <button
            type="button"
            onClick={() => switchPreset("wasd")}
            className={`cursor-pointer border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider transition ${
              activePreset === "wasd"
                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            WASD
          </button>
          <button
            type="button"
            onClick={() => switchPreset("dpad")}
            className={`cursor-pointer border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider transition ${
              activePreset === "dpad"
                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            D-Pad (Arrows)
          </button>
          <span className="hidden text-zinc-500 sm:inline">
            · {formatKeyCode(p1Keys.left)}/{formatKeyCode(p1Keys.right)}/
            {formatKeyCode(p1Keys.jump)}/{formatKeyCode(p1Keys.crouch)} +{" "}
            {formatKeyCode(p1Keys.lightAttack)}/{formatKeyCode(p1Keys.heavyAttack)}/
            {formatKeyCode(p1Keys.special)}/{formatKeyCode(p1Keys.block)}/
            {formatKeyCode(p1Keys.ultimate)}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>Stage: {stageDef.name}</span>
          <button
            type="button"
            onClick={() => setShowServerConfig((prev) => !prev)}
            className="cursor-pointer text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
          >
            Server
          </button>
        </div>
      </div>
    </div>
  );
}
