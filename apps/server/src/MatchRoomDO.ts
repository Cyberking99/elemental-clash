import { DurableObject } from "cloudflare:workers";
import {
  FIXED_DT,
  sanitizeDisplayName,
  type CharacterId,
  type ClientWireMessage,
  type LobbyPlayerInfo,
  type NetPlayerInput,
  type OnlineRoomStatus,
  type PlayerSlot,
  type ServerWireMessage,
  type StageId,
} from "@elemental-clash/shared";
import {
  CHARACTER_LIST,
  createInitialArenaWorld,
  EMPTY_PLAYER_INPUT,
  stepArenaWorld,
  type ArenaInputs,
  type ArenaWorldState,
  type CombatEvent,
  type RoundPhase,
} from "@elemental-clash/game-core";

interface SocketAttachment {
  slot: PlayerSlot;
  name: string;
  characterId: CharacterId;
  ready: boolean;
}

const VALID_CHARACTERS = new Set<string>(CHARACTER_LIST.map((c) => c.id));
const VALID_STAGES = new Set<string>(["sanctuary", "sky-spire", "volcanic-forge"]);

function sanitizeCharacter(id: unknown, fallback: CharacterId): CharacterId {
  return typeof id === "string" && VALID_CHARACTERS.has(id) ? (id as CharacterId) : fallback;
}

function sanitizeStage(id: unknown, fallback: StageId): StageId {
  return typeof id === "string" && VALID_STAGES.has(id) ? (id as StageId) : fallback;
}

function sanitizeInput(raw: NetPlayerInput): NetPlayerInput {
  return {
    left: Boolean(raw.left),
    right: Boolean(raw.right),
    jump: Boolean(raw.jump),
    crouch: Boolean(raw.crouch),
    lightAttack: Boolean(raw.lightAttack),
    heavyAttack: Boolean(raw.heavyAttack),
    block: Boolean(raw.block),
    special: Boolean(raw.special),
    ultimate: Boolean(raw.ultimate),
  };
}

export class MatchRoomDO extends DurableObject<Env> {
  private world: ArenaWorldState | null = null;
  private latestInputs: ArenaInputs = {
    p1: EMPTY_PLAYER_INPUT,
    p2: EMPTY_PLAYER_INPUT,
  };
  private lastSeq: Record<PlayerSlot, number> = { p1: 0, p2: 0 };
  private pendingEvents: CombatEvent[] = [];
  private lastBroadcastPhase: RoundPhase | null = null;
  private lastBroadcastTick = -1;
  private lastStepTimeMs = 0;
  private simAccumulatorMs = 0;
  private simTimer: ReturnType<typeof setInterval> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          room_code TEXT NOT NULL,
          stage_id TEXT NOT NULL,
          status TEXT NOT NULL
        )
      `);
    });
  }

  override async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get("Upgrade");
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== "websocket") {
      return Response.json({ error: "Expected WebSocket upgrade" }, { status: 426 });
    }

    const url = new URL(request.url);
    const roomCode = (url.searchParams.get("code") ?? "ROOM").toUpperCase();
    const initialStage = sanitizeStage(url.searchParams.get("stage"), "sanctuary");
    const meta = this.ensureMeta(roomCode, initialStage);

    const existing = this.getSlotMap();
    let assignedSlot: PlayerSlot | null = null;
    if (!existing.has("p1")) {
      assignedSlot = "p1";
    } else if (!existing.has("p2")) {
      assignedSlot = "p2";
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];

    if (!assignedSlot) {
      this.ctx.acceptWebSocket(server, ["rejected"]);
      this.sendTo(server, { type: "error", message: "Room is already full (2/2 players)." });
      server.close(1008, "Room full");
      return new Response(null, { status: 101, webSocket: client });
    }

    const attachment: SocketAttachment = {
      slot: assignedSlot,
      name: assignedSlot === "p1" ? "Player 1" : "Player 2",
      characterId: assignedSlot === "p1" ? "kael" : "mira",
      ready: false,
    };
    server.serializeAttachment(attachment);
    this.ctx.acceptWebSocket(server, [assignedSlot]);

    this.sendTo(server, {
      type: "welcome",
      roomCode: meta.roomCode,
      slot: assignedSlot,
      status: meta.status,
    });

    if (this.getSlotMap().size >= 2) {
      this.ctx.waitUntil(
        this.env.MATCHMAKER.getByName("global")
          .releaseRoom(meta.roomCode)
          .catch(() => {}),
      );
    }

    this.broadcastLobby(meta);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") return;

    let parsed: ClientWireMessage;
    try {
      parsed = JSON.parse(message) as ClientWireMessage;
    } catch {
      this.sendTo(ws, { type: "error", message: "Invalid JSON message" });
      return;
    }

    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment) return;

    if (parsed.type === "ping") {
      this.sendTo(ws, { type: "pong", t: parsed.t, serverTime: Date.now() });
      return;
    }

    const meta = this.getMeta();
    if (!meta) return;

    if (parsed.type === "join") {
      const cleanName =
        typeof parsed.playerName === "string" ? sanitizeDisplayName(parsed.playerName) : "";
      const updated: SocketAttachment = {
        ...attachment,
        name: cleanName || attachment.name,
        characterId: sanitizeCharacter(parsed.characterId, attachment.characterId),
      };
      ws.serializeAttachment(updated);
      if (attachment.slot === "p1" && parsed.stageId && meta.status === "LOBBY") {
        this.updateMetaStage(sanitizeStage(parsed.stageId, meta.stageId));
      }
      this.broadcastLobby(this.getMeta() ?? meta);
      return;
    }

    if (parsed.type === "select") {
      if (meta.status !== "LOBBY" && meta.status !== "MATCH_OVER") return;
      const cleanName =
        typeof parsed.playerName === "string" ? sanitizeDisplayName(parsed.playerName) : "";
      const nextChar = parsed.characterId
        ? sanitizeCharacter(parsed.characterId, attachment.characterId)
        : attachment.characterId;
      const changedCharacter = nextChar !== attachment.characterId;
      const nextReady =
        typeof parsed.ready === "boolean"
          ? parsed.ready
          : changedCharacter
            ? false
            : attachment.ready;
      const updated: SocketAttachment = {
        ...attachment,
        name: cleanName || attachment.name,
        characterId: nextChar,
        ready: nextReady,
      };
      ws.serializeAttachment(updated);
      if (attachment.slot === "p1" && parsed.stageId) {
        this.updateMetaStage(sanitizeStage(parsed.stageId, meta.stageId));
      }

      const freshMeta = this.getMeta() ?? meta;
      const slots = this.getSlotMap();
      const p1Att = slots.get("p1")?.attachment;
      const p2Att = slots.get("p2")?.attachment;
      if (p1Att?.ready && p2Att?.ready) {
        this.startMatch(freshMeta, p1Att, p2Att);
      } else {
        this.broadcastLobby(freshMeta);
      }
      return;
    }

    if (parsed.type === "input") {
      if (meta.status !== "PLAYING" || !this.world) return;
      this.latestInputs = {
        ...this.latestInputs,
        [attachment.slot]: sanitizeInput(parsed.input),
      };
      if (typeof parsed.seq === "number" && Number.isFinite(parsed.seq)) {
        this.lastSeq[attachment.slot] = Math.max(this.lastSeq[attachment.slot], parsed.seq);
      }
      return;
    }

    if (parsed.type === "rematch") {
      if (meta.status !== "MATCH_OVER") return;
      const updated: SocketAttachment = { ...attachment, ready: true };
      ws.serializeAttachment(updated);

      const slots = this.getSlotMap();
      const p1Att = slots.get("p1")?.attachment;
      const p2Att = slots.get("p2")?.attachment;
      if (p1Att?.ready && p2Att?.ready) {
        this.startMatch(meta, p1Att, p2Att);
      } else {
        this.broadcastLobby(meta);
      }
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws, "Opponent left the match");
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.handleDisconnect(ws, "Opponent connection lost");
  }

  private handleDisconnect(ws: WebSocket, reason: string): void {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment) return;

    this.stopSimulationLoop();
    this.world = null;

    const meta = this.getMeta();
    if (!meta) return;

    const remaining: Array<{ ws: WebSocket; attachment: SocketAttachment }> = [];
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === ws) continue;
      const att = sock.deserializeAttachment() as SocketAttachment | null;
      if (!att) continue;
      const resetAtt: SocketAttachment = { ...att, ready: false };
      sock.serializeAttachment(resetAtt);
      remaining.push({ ws: sock, attachment: resetAtt });
    }

    this.updateMetaStatus("LOBBY");

    if (remaining.length === 0) {
      this.ctx.waitUntil(
        this.env.MATCHMAKER.getByName("global")
          .releaseRoom(meta.roomCode)
          .catch(() => {}),
      );
      return;
    }

    for (const entry of remaining) {
      this.sendTo(entry.ws, {
        type: "opponent-left",
        slot: attachment.slot,
        reason,
      });
    }
    this.broadcastLobby({ ...meta, status: "LOBBY" });
  }

  private startMatch(
    meta: { roomCode: string; stageId: StageId; status: OnlineRoomStatus },
    p1: SocketAttachment,
    p2: SocketAttachment,
  ): void {
    this.stopSimulationLoop();

    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as SocketAttachment | null;
      if (att) {
        sock.serializeAttachment({ ...att, ready: false });
      }
    }

    this.updateMetaStatus("PLAYING");
    this.latestInputs = { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT };
    this.lastSeq = { p1: 0, p2: 0 };
    this.pendingEvents = [];
    this.world = createInitialArenaWorld({
      p1CharacterId: p1.characterId,
      p2CharacterId: p2.characterId,
      roundsToWin: 2,
      startInCountdown: true,
    });
    this.lastBroadcastPhase = this.world.roundPhase;
    this.lastBroadcastTick = this.world.tick;
    this.lastStepTimeMs = Date.now();
    this.simAccumulatorMs = 0;

    console.log(
      JSON.stringify({
        event: "online_match_started",
        roomCode: meta.roomCode,
        stageId: meta.stageId,
        p1: p1.characterId,
        p2: p2.characterId,
      }),
    );

    this.broadcast({
      type: "match-start",
      roomCode: meta.roomCode,
      stageId: meta.stageId,
      world: this.world,
    });

    this.simTimer = setInterval(() => {
      this.stepSimulation(meta.roomCode);
    }, 16);
  }

  private stepSimulation(roomCode: string): void {
    if (!this.world) {
      this.stopSimulationLoop();
      return;
    }

    const now = Date.now();
    const elapsedMs = Math.min(Math.max(0, now - this.lastStepTimeMs), 80);
    this.lastStepTimeMs = now;
    this.simAccumulatorMs += elapsedMs;

    const fixedStepMs = FIXED_DT * 1000;
    let stepped = 0;
    while (
      this.simAccumulatorMs >= fixedStepMs &&
      stepped < 4 &&
      this.world.roundPhase !== "MATCH_OVER"
    ) {
      this.world = stepArenaWorld(this.world, this.latestInputs, FIXED_DT);
      if (this.world.events.length > 0) {
        this.pendingEvents.push(...this.world.events);
      }
      this.simAccumulatorMs -= fixedStepMs;
      stepped += 1;
    }

    if (stepped === 0) {
      return;
    }

    const phaseChanged = this.world.roundPhase !== this.lastBroadcastPhase;
    const isMatchOver = this.world.roundPhase === "MATCH_OVER";
    // Broadcast at 30 Hz (every 2 ticks) plus immediately on combat events or round phase changes
    const shouldBroadcast =
      isMatchOver ||
      phaseChanged ||
      this.pendingEvents.length > 0 ||
      this.world.tick - this.lastBroadcastTick >= 2;

    if (shouldBroadcast) {
      this.lastBroadcastPhase = this.world.roundPhase;
      this.lastBroadcastTick = this.world.tick;
      this.broadcast({
        type: "state",
        world: this.world,
        events: this.pendingEvents,
        serverTime: now,
        lastSeq: { ...this.lastSeq },
        inputs: {
          p1: this.latestInputs.p1,
          p2: this.latestInputs.p2,
        },
      });
      this.pendingEvents = [];
    }

    if (isMatchOver) {
      this.updateMetaStatus("MATCH_OVER");
      this.stopSimulationLoop();
      const freshMeta = this.getMeta();
      if (freshMeta) {
        this.broadcastLobby(freshMeta);
      }
      console.log(
        JSON.stringify({
          event: "online_match_finished",
          roomCode,
          winnerSlot: this.world.winnerSlot,
          score: this.world.roundsWon,
        }),
      );
    }
  }

  private stopSimulationLoop(): void {
    if (this.simTimer !== null) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
  }

  private getSlotMap(): Map<PlayerSlot, { ws: WebSocket; attachment: SocketAttachment }> {
    const map = new Map<PlayerSlot, { ws: WebSocket; attachment: SocketAttachment }>();
    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as SocketAttachment | null;
      if (att && (att.slot === "p1" || att.slot === "p2")) {
        map.set(att.slot, { ws: sock, attachment: att });
      }
    }
    return map;
  }

  private broadcastLobby(meta: { roomCode: string; stageId: StageId; status: OnlineRoomStatus }): void {
    const slots = this.getSlotMap();
    const toInfo = (entry?: { attachment: SocketAttachment }): LobbyPlayerInfo | undefined =>
      entry
        ? {
            slot: entry.attachment.slot,
            name: entry.attachment.name,
            characterId: entry.attachment.characterId,
            ready: entry.attachment.ready,
            connected: true,
          }
        : undefined;

    this.broadcast({
      type: "lobby",
      roomCode: meta.roomCode,
      status: meta.status,
      stageId: meta.stageId,
      players: {
        p1: toInfo(slots.get("p1")),
        p2: toInfo(slots.get("p2")),
      },
    });
  }

  private broadcast(msg: ServerWireMessage<ArenaWorldState, CombatEvent>): void {
    const encoded = JSON.stringify(msg);
    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as SocketAttachment | null;
      if (!att) continue;
      try {
        sock.send(encoded);
      } catch {
        // Ignore broken sockets; close handler cleans up
      }
    }
  }

  private sendTo(ws: WebSocket, msg: ServerWireMessage<ArenaWorldState, CombatEvent>): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket
    }
  }

  private ensureMeta(
    roomCode: string,
    stageId: StageId,
  ): { roomCode: string; stageId: StageId; status: OnlineRoomStatus } {
    const existing = this.getMeta();
    if (existing) return existing;
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO room_meta (id, room_code, stage_id, status) VALUES (1, ?, ?, ?)",
      roomCode,
      stageId,
      "LOBBY",
    );
    return { roomCode, stageId, status: "LOBBY" };
  }

  private getMeta(): { roomCode: string; stageId: StageId; status: OnlineRoomStatus } | null {
    const row = this.ctx.storage.sql
      .exec<{ room_code: string; stage_id: string; status: string }>(
        "SELECT room_code, stage_id, status FROM room_meta WHERE id = 1",
      )
      .toArray()[0];
    if (!row) return null;
    return {
      roomCode: row.room_code,
      stageId: sanitizeStage(row.stage_id, "sanctuary"),
      status: row.status as OnlineRoomStatus,
    };
  }

  private updateMetaStage(stageId: StageId): void {
    this.ctx.storage.sql.exec("UPDATE room_meta SET stage_id = ? WHERE id = 1", stageId);
  }

  private updateMetaStatus(status: OnlineRoomStatus): void {
    this.ctx.storage.sql.exec("UPDATE room_meta SET status = ? WHERE id = 1", status);
  }
}
