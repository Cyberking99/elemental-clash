import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FIXED_DT,
  isValidRoomCode,
  normalizeRoomCode,
  sanitizeDisplayName,
  type ServerWireMessage,
} from "@elemental-clash/shared";
import {
  createInitialArenaWorld,
  createPlayerInput,
  EMPTY_PLAYER_INPUT,
  stepArenaWorld,
  type ArenaWorldState,
  type CombatEvent,
} from "@elemental-clash/game-core";
import { SimulationLoop } from "../../apps/web/src/game/systems/SimulationLoop.js";
import { OnlineMatchClient } from "../../apps/web/src/net/onlineClient.js";
import { OnlineReconciler } from "../../apps/web/src/net/onlineReconciler.js";

class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: FakeWebSocket[] = [];

  readonly url: string;
  readyState = FakeWebSocket.OPEN;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((event: { code: number; reason: string }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(payload: string): void {
    this.sent.push(payload);
  }

  close(code = 1000, reason = ""): void {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.({ code, reason });
  }

  emitOpen(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  emitServerMessage(msg: ServerWireMessage<ArenaWorldState, CombatEvent>): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

describe("Shared room code utilities", () => {
  it("normalizes and validates invite room codes cleanly", () => {
    expect(normalizeRoomCode(" k7m2 ")).toBe("K7M2");
    expect(isValidRoomCode("k7m2")).toBe(true);
    expect(isValidRoomCode("AB12CD")).toBe(true);
    expect(isValidRoomCode("ab")).toBe(false);
    expect(isValidRoomCode("K7M2!")).toBe(false);
    expect(isValidRoomCode("")).toBe(false);
  });

  it("sanitizes custom player display names cleanly", () => {
    expect(sanitizeDisplayName("  Kefas \n King  ")).toBe("Kefas King");
    expect(sanitizeDisplayName("ABCDEFGHIJKLMNOPQRSTUVWXYZ")).toHaveLength(20);
    expect(sanitizeDisplayName("   ")).toBe("");
  });
});

describe("OnlineMatchClient lifecycle & throttling", () => {
  afterEach(() => {
    FakeWebSocket.instances = [];
    vi.unstubAllGlobals();
  });

  it("reports an actionable error when no multiplayer server URL is configured", async () => {
    const client = new OnlineMatchClient();
    client.setServerUrl("");
    await client.quickMatch("kael", "sanctuary", "Alice");
    const snap = client.getSnapshot();
    expect(snap.connectionStatus).toBe("error");
    expect(snap.errorMessage).toContain("Online server URL");
  });

  it("connects via quickMatch, tracks lobby + match-start, and throttles identical inputs", async () => {
    vi.stubGlobal("WebSocket", FakeWebSocket as unknown as typeof WebSocket);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ roomCode: "K7M2", role: "join" }),
      }),
    );

    const client = new OnlineMatchClient();
    client.setServerUrl("https://elemental-clash.example.workers.dev");

    const startedRooms: string[] = [];
    const stateTicks: number[] = [];
    client.onMatchStart(({ roomCode }) => startedRooms.push(roomCode));
    client.onServerState(({ world }) => stateTicks.push(world.tick));

    await client.quickMatch("mira", "sky-spire", "Kefas");
    expect(FakeWebSocket.instances).toHaveLength(1);
    const sock = FakeWebSocket.instances[0]!;
    expect(sock.url).toBe(
      "wss://elemental-clash.example.workers.dev/api/rooms/K7M2/ws?stage=sky-spire",
    );

    sock.emitOpen();
    expect(sock.sent).toHaveLength(2);
    expect(JSON.parse(sock.sent[0]!)).toEqual({
      type: "join",
      characterId: "mira",
      stageId: "sky-spire",
      playerName: "Kefas",
    });

    sock.emitServerMessage({
      type: "welcome",
      roomCode: "K7M2",
      slot: "p2",
      status: "LOBBY",
    });
    expect(client.getSnapshot().mySlot).toBe("p2");
    expect(client.getSnapshot().connectionStatus).toBe("connected");

    const initialWorld = createInitialArenaWorld({
      p1CharacterId: "kael",
      p2CharacterId: "mira",
      startInCountdown: false,
    });
    sock.emitServerMessage({
      type: "lobby",
      roomCode: "K7M2",
      status: "LOBBY",
      stageId: "sky-spire",
      players: {
        p1: { slot: "p1", name: "Host", characterId: "kael", ready: true, connected: true },
        p2: { slot: "p2", name: "Kefas", characterId: "mira", ready: true, connected: true },
      },
    });
    sock.emitServerMessage({
      type: "match-start",
      roomCode: "K7M2",
      stageId: "sky-spire",
      world: initialWorld,
    });
    expect(startedRooms).toEqual(["K7M2"]);
    expect(client.getActiveWorld()?.tick).toBe(0);
    // Match start clears cached ready flags so post-match rematch starts fresh
    expect(client.getSnapshot().players.p1?.ready).toBe(false);
    expect(client.getSnapshot().players.p2?.ready).toBe(false);

    // Updating display name & fighter selection sends a valid select message
    client.updateSelection({ characterId: "doran", playerName: "CyberKing", ready: false });
    expect(JSON.parse(sock.sent[sock.sent.length - 1]!)).toEqual({
      type: "select",
      characterId: "doran",
      playerName: "CyberKing",
      ready: false,
    });

    // Input change triggers immediate send; identical input right afterward is deduplicated
    const beforeCount = sock.sent.length;
    client.sendInput(createPlayerInput({ right: true }));
    client.sendInput(createPlayerInput({ right: true }));
    expect(sock.sent.length - beforeCount).toBe(1);

    // Different input triggers immediate send
    client.sendInput(createPlayerInput({ right: true, lightAttack: true }));
    expect(sock.sent.length - beforeCount).toBe(2);

    sock.emitServerMessage({
      type: "state",
      world: { ...initialWorld, tick: 12 },
      events: [],
      serverTime: Date.now(),
    });
    expect(stateTicks).toEqual([12]);

    client.disconnect();
    expect(client.getSnapshot().connectionStatus).toBe("idle");
  });
});

describe("SimulationLoop online snapshot reconciliation", () => {
  it("replaces world state cleanly and resets sub-tick accumulator", () => {
    const loop = new SimulationLoop();
    loop.step((FIXED_DT * 1000) / 2, {
      p1: createPlayerInput({ right: true }),
      p2: EMPTY_PLAYER_INPUT,
    });

    const serverWorld = createInitialArenaWorld({ startInCountdown: false });
    const shifted = { ...serverWorld, tick: 42 };
    loop.replaceWorld(shifted);

    expect(loop.getWorld().tick).toBe(42);
    const afterHalf = loop.step((FIXED_DT * 1000) / 2, {
      p1: EMPTY_PLAYER_INPUT,
      p2: EMPTY_PLAYER_INPUT,
    });
    // Accumulator was reset on replaceWorld, so half-dt does not step yet
    expect(afterHalf.world.tick).toBe(42);

    // Preserving sub-tick accumulator lets the next half-dt complete a tick smoothly
    loop.replaceWorld(shifted, true);
    const afterSecondHalf = loop.step((FIXED_DT * 1000) / 2, {
      p1: EMPTY_PLAYER_INPUT,
      p2: EMPTY_PLAYER_INPUT,
    });
    expect(afterSecondHalf.ticksStepped).toBe(1);
    expect(afterSecondHalf.world.tick).toBe(43);
  });
});

describe("OnlineReconciler netcode smoothing & input replay", () => {
  it("replays unacknowledged local inputs over behind server snapshots without rubberbanding", () => {
    const reconciler = new OnlineReconciler();
    const baseWorld = createInitialArenaWorld({ startInCountdown: false });
    const moveRight = createPlayerInput({ right: true });

    // Simulate 6 local frames holding Right (seq 1 sent on frame 1, deduped on frames 2-4, seq 2 sent on frame 5-6)
    let clientWorld = baseWorld;
    for (let i = 0; i < 6; i += 1) {
      const seq = i < 4 ? 1 : 2;
      clientWorld = stepArenaWorld(clientWorld, { p1: moveRight, p2: EMPTY_PLAYER_INPUT }, FIXED_DT);
      reconciler.recordPredictedTicks(seq, moveRight, 1);
    }

    // Server snapshot only processed 1 tick with seq 1 (5 ticks behind client)
    const serverWorld = stepArenaWorld(
      baseWorld,
      { p1: moveRight, p2: EMPTY_PLAYER_INPUT },
      FIXED_DT,
    );

    const reconciled = reconciler.reconcile(
      {
        world: serverWorld,
        events: [],
        serverTime: Date.now(),
        lastSeq: { p1: 1, p2: 0 },
        inputs: { p1: moveRight, p2: EMPTY_PLAYER_INPUT },
      },
      "p1",
      clientWorld,
    );

    // Replayed the 5 unacked ticks (3 deduped after seq 1 + 2 for seq 2), landing cleanly at client's x
    expect(reconciled.fighters[0].transform.x).toBeCloseTo(clientWorld.fighters[0].transform.x, 3);
    expect(reconciled.fighters[0].transform.x).toBeGreaterThan(serverWorld.fighters[0].transform.x);
  });

  it("extrapolates opponent locomotion while stripping attack triggers", () => {
    const reconciler = new OnlineReconciler();
    const world = createInitialArenaWorld({ startInCountdown: false });

    reconciler.reconcile(
      {
        world,
        events: [],
        serverTime: Date.now(),
        lastSeq: { p1: 0, p2: 4 },
        inputs: {
          p1: EMPTY_PLAYER_INPUT,
          p2: createPlayerInput({
            left: true,
            jump: true,
            lightAttack: true,
            special: true,
            ultimate: true,
          }),
        },
      },
      "p1",
      world,
    );

    const predictedOpp = reconciler.getOpponentPredictedInput("p1");
    expect(predictedOpp.left).toBe(true);
    expect(predictedOpp.jump).toBe(true);
    expect(predictedOpp.lightAttack).toBe(false);
    expect(predictedOpp.heavyAttack).toBe(false);
    expect(predictedOpp.special).toBe(false);
    expect(predictedOpp.ultimate).toBe(false);
  });

  it("absorbs residual deltas smoothly via visual offsets and snaps on round transitions", () => {
    const reconciler = new OnlineReconciler();
    const baseWorld = createInitialArenaWorld({ startInCountdown: false });

    // Server corrects P2 position by 40px relative to client's last displayed position
    const serverShifted: ArenaWorldState = {
      ...baseWorld,
      fighters: [
        baseWorld.fighters[0],
        {
          ...baseWorld.fighters[1],
          transform: {
            ...baseWorld.fighters[1].transform,
            x: baseWorld.fighters[1].transform.x - 40,
          },
        },
      ],
    };

    const reconciled = reconciler.reconcile(
      {
        world: serverShifted,
        events: [],
        serverTime: Date.now(),
        lastSeq: { p1: 0, p2: 0 },
      },
      "p1",
      baseWorld,
    );

    // Visual smoothing holds P2 near the prior displayed position immediately after correction
    const displayedInitial = reconciler.applyVisualSmoothing(reconciled);
    expect(displayedInitial.fighters[1].transform.x).toBeCloseTo(baseWorld.fighters[1].transform.x, 3);

    // After ~52ms decay, visual offset shrinks significantly toward server truth
    reconciler.decayVisualOffsets(52);
    const displayedAfterDecay = reconciler.applyVisualSmoothing(reconciled);
    expect(displayedAfterDecay.fighters[1].transform.x).toBeLessThan(
      baseWorld.fighters[1].transform.x - 20,
    );
    expect(displayedAfterDecay.fighters[1].transform.x).toBeGreaterThan(
      serverShifted.fighters[1].transform.x,
    );

    // On a new round, offsets snap immediately with zero residual drift
    const nextRoundWorld: ArenaWorldState = {
      ...baseWorld,
      roundNumber: 2,
      roundPhase: "COUNTDOWN",
    };
    const nextRoundReconciled = reconciler.reconcile(
      { world: nextRoundWorld, events: [], serverTime: Date.now() },
      "p1",
      reconciled,
    );
    const displayedNextRound = reconciler.applyVisualSmoothing(nextRoundReconciled);
    expect(displayedNextRound.fighters[1].transform.x).toBe(nextRoundWorld.fighters[1].transform.x);
  });
});
