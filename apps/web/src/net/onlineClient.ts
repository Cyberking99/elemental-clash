import {
  isValidRoomCode,
  normalizeRoomCode,
  type CharacterId,
  type ClientWireMessage,
  type CreateRoomResponse,
  type LobbyPlayerInfo,
  type MatchmakeResponse,
  type NetPlayerInput,
  type OnlineRoomStatus,
  type PlayerSlot,
  type ServerWireMessage,
  type StageId,
} from "@elemental-clash/shared";
import type { ArenaWorldState, CombatEvent } from "@elemental-clash/game-core";

export type OnlineConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "error"
  | "disconnected";

export interface OnlineLobbySnapshot {
  readonly connectionStatus: OnlineConnectionStatus;
  readonly serverUrl: string;
  readonly roomCode: string | null;
  readonly mySlot: PlayerSlot | null;
  readonly roomStatus: OnlineRoomStatus;
  readonly stageId: StageId;
  readonly players: {
    readonly p1?: LobbyPlayerInfo;
    readonly p2?: LobbyPlayerInfo;
  };
  readonly rttMs: number | null;
  readonly errorMessage: string | null;
}

export interface ServerStateSnapshot {
  readonly world: ArenaWorldState;
  readonly events: readonly CombatEvent[];
  readonly serverTime: number;
  readonly lastSeq?: Record<PlayerSlot, number>;
  readonly inputs?: Record<PlayerSlot, NetPlayerInput>;
}

export const DEFAULT_DEPLOYED_MULTIPLAYER_URL =
  "https://elemental-clash-server.recoil-worker.workers.dev";

export function resolveDefaultMultiplayerUrl(): string {
  const configured = (
    import.meta as unknown as { readonly env?: Record<string, string | undefined> }
  ).env?.VITE_MULTIPLAYER_URL;
  if (typeof configured === "string" && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, "");
  }
  return DEFAULT_DEPLOYED_MULTIPLAYER_URL;
}

function toWebSocketUrl(httpUrl: string, path: string): string {
  const clean = httpUrl.replace(/\/+$/, "");
  if (clean.startsWith("https://")) {
    return `wss://${clean.slice("https://".length)}${path}`;
  }
  if (clean.startsWith("http://")) {
    return `ws://${clean.slice("http://".length)}${path}`;
  }
  return `wss://${clean}${path}`;
}

function inputsEqual(a: NetPlayerInput | null, b: NetPlayerInput): boolean {
  if (!a) return false;
  return (
    a.left === b.left &&
    a.right === b.right &&
    a.jump === b.jump &&
    a.crouch === b.crouch &&
    a.lightAttack === b.lightAttack &&
    a.heavyAttack === b.heavyAttack &&
    a.block === b.block &&
    a.special === b.special &&
    a.ultimate === b.ultimate
  );
}

export class OnlineMatchClient {
  private snapshot: OnlineLobbySnapshot = {
    connectionStatus: "idle",
    serverUrl: resolveDefaultMultiplayerUrl(),
    roomCode: null,
    mySlot: null,
    roomStatus: "LOBBY",
    stageId: "sanctuary",
    players: {},
    rttMs: null,
    errorMessage: null,
  };

  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastSentInput: NetPlayerInput | null = null;
  private lastInputSentAt = 0;
  private inputSeq = 0;

  private activeWorld: ArenaWorldState | null = null;
  private activeStageId: StageId = "sanctuary";

  private readonly lobbyListeners = new Set<(snap: OnlineLobbySnapshot) => void>();
  private readonly matchStartListeners = new Set<
    (payload: { world: ArenaWorldState; stageId: StageId; roomCode: string }) => void
  >();
  private readonly stateListeners = new Set<(payload: ServerStateSnapshot) => void>();
  private readonly opponentLeftListeners = new Set<(reason: string) => void>();

  getSnapshot(): OnlineLobbySnapshot {
    return this.snapshot;
  }

  getActiveWorld(): ArenaWorldState | null {
    return this.activeWorld;
  }

  getActiveStageId(): StageId {
    return this.activeStageId;
  }

  setServerUrl(url: string): void {
    this.updateSnapshot({ serverUrl: url.trim().replace(/\/+$/, ""), errorMessage: null });
  }

  subscribeLobby(listener: (snap: OnlineLobbySnapshot) => void): () => void {
    this.lobbyListeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.lobbyListeners.delete(listener);
    };
  }

  onMatchStart(
    listener: (payload: { world: ArenaWorldState; stageId: StageId; roomCode: string }) => void,
  ): () => void {
    this.matchStartListeners.add(listener);
    return () => {
      this.matchStartListeners.delete(listener);
    };
  }

  onServerState(listener: (payload: ServerStateSnapshot) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  onOpponentLeft(listener: (reason: string) => void): () => void {
    this.opponentLeftListeners.add(listener);
    return () => {
      this.opponentLeftListeners.delete(listener);
    };
  }

  async quickMatch(
    characterId: CharacterId,
    stageId: StageId,
    playerName?: string,
  ): Promise<void> {
    const base = this.requireServerUrl();
    if (!base) return;

    this.disconnect(false);
    this.updateSnapshot({
      connectionStatus: "connecting",
      errorMessage: null,
      roomCode: null,
      mySlot: null,
      players: {},
    });

    try {
      const res = await this.fetchWithTimeout(`${base}/api/matchmake`, { method: "POST" });
      if (!res.ok) {
        throw new Error(`Matchmaker returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as MatchmakeResponse;
      this.openRoomSocket(base, data.roomCode, characterId, stageId, playerName);
    } catch (err) {
      this.handleConnectionError(err);
    }
  }

  async createRoom(
    characterId: CharacterId,
    stageId: StageId,
    playerName?: string,
  ): Promise<void> {
    const base = this.requireServerUrl();
    if (!base) return;

    this.disconnect(false);
    this.updateSnapshot({
      connectionStatus: "connecting",
      errorMessage: null,
      roomCode: null,
      mySlot: null,
      players: {},
    });

    try {
      const res = await this.fetchWithTimeout(`${base}/api/rooms`, { method: "POST" });
      if (!res.ok) {
        throw new Error(`Room allocation returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as CreateRoomResponse;
      this.openRoomSocket(base, data.roomCode, characterId, stageId, playerName);
    } catch (err) {
      this.handleConnectionError(err);
    }
  }

  joinRoom(
    rawCode: string,
    characterId: CharacterId,
    stageId: StageId,
    playerName?: string,
  ): void {
    const base = this.requireServerUrl();
    if (!base) return;

    if (!isValidRoomCode(rawCode)) {
      this.updateSnapshot({
        connectionStatus: "error",
        errorMessage: "Enter a valid 4–8 character room code (e.g. K7M2).",
      });
      return;
    }

    const code = normalizeRoomCode(rawCode);
    this.disconnect(false);
    this.updateSnapshot({
      connectionStatus: "connecting",
      errorMessage: null,
      roomCode: code,
      mySlot: null,
      players: {},
    });
    this.openRoomSocket(base, code, characterId, stageId, playerName);
  }

  updateSelection(update: {
    characterId?: CharacterId;
    stageId?: StageId;
    ready?: boolean;
    playerName?: string;
  }): void {
    this.sendMessage({
      type: "select",
      ...update,
    });
  }

  sendInput(input: NetPlayerInput): number {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return this.inputSeq;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    // Send immediately when any input changes, or keepalive every 90ms so server ACK stays fresh
    if (inputsEqual(this.lastSentInput, input) && now - this.lastInputSentAt < 90) {
      return this.inputSeq;
    }
    this.lastSentInput = { ...input };
    this.lastInputSentAt = now;
    this.inputSeq += 1;
    this.sendMessage({
      type: "input",
      seq: this.inputSeq,
      input,
    });
    return this.inputSeq;
  }

  requestRematch(): void {
    this.sendMessage({ type: "rematch" });
  }

  disconnect(resetToIdle = true): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      sock.onopen = null;
      sock.onmessage = null;
      sock.onerror = null;
      sock.onclose = null;
      try {
        sock.close(1000, "Client left");
      } catch {
        // Ignore
      }
    }
    this.lastSentInput = null;
    this.activeWorld = null;
    if (resetToIdle) {
      this.updateSnapshot({
        connectionStatus: "idle",
        roomCode: null,
        mySlot: null,
        roomStatus: "LOBBY",
        players: {},
        rttMs: null,
        errorMessage: null,
      });
    }
  }

  private requireServerUrl(): string | null {
    if (!this.snapshot.serverUrl) {
      this.updateSnapshot({
        connectionStatus: "error",
        errorMessage:
          "Online server URL is not configured. Set the server URL or start local Wrangler dev (http://127.0.0.1:8787).",
      });
      return null;
    }
    return this.snapshot.serverUrl;
  }

  private openRoomSocket(
    baseUrl: string,
    roomCode: string,
    characterId: CharacterId,
    stageId: StageId,
    playerName?: string,
  ): void {
    const wsUrl = toWebSocketUrl(
      baseUrl,
      `/api/rooms/${encodeURIComponent(roomCode)}/ws?stage=${encodeURIComponent(stageId)}`,
    );

    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.sendMessage({
        type: "join",
        characterId,
        stageId,
        playerName,
      });
      this.sendMessage({ type: "ping", t: Date.now() });
      if (this.pingTimer !== null) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        this.sendMessage({ type: "ping", t: Date.now() });
      }, 3500);
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws || typeof event.data !== "string") return;
      let msg: ServerWireMessage<ArenaWorldState, CombatEvent>;
      try {
        msg = JSON.parse(event.data) as ServerWireMessage<ArenaWorldState, CombatEvent>;
      } catch {
        return;
      }

      switch (msg.type) {
        case "welcome":
          this.updateSnapshot({
            connectionStatus: "connected",
            roomCode: msg.roomCode,
            mySlot: msg.slot,
            roomStatus: msg.status,
            errorMessage: null,
          });
          break;
        case "lobby":
          this.activeStageId = msg.stageId;
          this.updateSnapshot({
            connectionStatus: "connected",
            roomCode: msg.roomCode,
            roomStatus: msg.status,
            stageId: msg.stageId,
            players: msg.players,
          });
          break;
        case "match-start":
          this.activeWorld = msg.world;
          this.activeStageId = msg.stageId;
          this.lastSentInput = null;
          this.updateSnapshot({
            roomStatus: "PLAYING",
            stageId: msg.stageId,
            errorMessage: null,
            players: {
              p1: this.snapshot.players.p1
                ? { ...this.snapshot.players.p1, ready: false }
                : undefined,
              p2: this.snapshot.players.p2
                ? { ...this.snapshot.players.p2, ready: false }
                : undefined,
            },
          });
          for (const listener of this.matchStartListeners) {
            listener({ world: msg.world, stageId: msg.stageId, roomCode: msg.roomCode });
          }
          break;
        case "state":
          this.activeWorld = msg.world;
          if (msg.world.roundPhase === "MATCH_OVER") {
            this.updateSnapshot({ roomStatus: "MATCH_OVER" });
          }
          for (const listener of this.stateListeners) {
            listener({
              world: msg.world,
              events: msg.events,
              serverTime: msg.serverTime,
              lastSeq: msg.lastSeq,
              inputs: msg.inputs,
            });
          }
          break;
        case "opponent-left":
          this.activeWorld = null;
          this.updateSnapshot({
            roomStatus: "LOBBY",
            errorMessage: msg.reason,
          });
          for (const listener of this.opponentLeftListeners) {
            listener(msg.reason);
          }
          break;
        case "error":
          this.updateSnapshot({
            connectionStatus: "error",
            errorMessage: msg.message,
          });
          break;
        case "pong":
          this.updateSnapshot({
            rttMs: Math.max(1, Date.now() - msg.t),
          });
          break;
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.updateSnapshot({
        connectionStatus: "error",
        errorMessage: "Unable to connect to the Elemental Clash server.",
      });
    };

    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      if (this.pingTimer !== null) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.ws = null;
      if (this.snapshot.connectionStatus !== "error") {
        this.updateSnapshot({
          connectionStatus: ev.code === 1000 ? "idle" : "disconnected",
          errorMessage:
            ev.code === 1000 ? null : ev.reason || "Disconnected from online server.",
        });
      }
    };
  }

  private sendMessage(msg: ClientWireMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // Ignore send error on closing socket
    }
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  private handleConnectionError(err: unknown): void {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "Server timed out. Check that the Cloudflare Worker is online."
        : err instanceof Error
          ? err.message
          : "Unable to reach online multiplayer server.";
    this.updateSnapshot({
      connectionStatus: "error",
      errorMessage: message,
    });
  }

  private updateSnapshot(partial: Partial<OnlineLobbySnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    for (const listener of this.lobbyListeners) {
      listener(this.snapshot);
    }
  }
}

export const onlineClient = new OnlineMatchClient();
