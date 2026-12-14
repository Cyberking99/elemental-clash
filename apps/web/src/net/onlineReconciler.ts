import { FIXED_DT, type NetPlayerInput, type PlayerSlot } from "@elemental-clash/shared";
import {
  EMPTY_PLAYER_INPUT,
  stepArenaWorld,
  type ArenaWorldState,
  type FighterCoreState,
} from "@elemental-clash/game-core";
import type { ServerStateSnapshot } from "./onlineClient.js";

interface PendingInputTick {
  readonly seq: number;
  readonly input: NetPlayerInput;
}

interface VisualOffset {
  x: number;
  jump: number;
}

const MAX_PENDING_TICKS = 16; // Cap local replay window (~266ms) so high ping never over-predicts
const SNAP_DISTANCE_THRESHOLD = 260; // Snap immediately on round resets / big teleports
const SMOOTH_HALF_LIFE_MS = 52; // Crisp ~52ms exponential decay removes micro-pops without feeling floaty

/**
 * Strips attack/ability triggers from an opponent's last known input so
 * client-side motion extrapolation keeps them walking/jumping smoothly
 * without triggering phantom client-side attacks or specials.
 */
function locomotionOnlyInput(input: NetPlayerInput): NetPlayerInput {
  return {
    left: input.left,
    right: input.right,
    jump: input.jump,
    crouch: input.crouch,
    block: input.block,
    lightAttack: false,
    heavyAttack: false,
    special: false,
    ultimate: false,
  };
}

/**
 * Smooth authoritative netcode reconciler for 1v1 fighting matches:
 * - Replays unacknowledged local inputs over incoming server snapshots so your fighter never rubberbands back.
 * - Extrapolates opponent locomotion using their latest server input instead of freezing them between packets.
 * - Absorbs residual position corrections via fast exponential visual smoothing so fighters never visually teleport.
 */
export class OnlineReconciler {
  private pendingLocalTicks: PendingInputTick[] = [];
  private lastRecordedSeq = 0;
  private lastRemoteInputs: Record<PlayerSlot, NetPlayerInput> = {
    p1: EMPTY_PLAYER_INPUT,
    p2: EMPTY_PLAYER_INPUT,
  };
  private visualOffsets: [VisualOffset, VisualOffset] = [
    { x: 0, jump: 0 },
    { x: 0, jump: 0 },
  ];

  reset(): void {
    this.pendingLocalTicks = [];
    this.lastRecordedSeq = 0;
    this.lastRemoteInputs = { p1: EMPTY_PLAYER_INPUT, p2: EMPTY_PLAYER_INPUT };
    this.visualOffsets = [
      { x: 0, jump: 0 },
      { x: 0, jump: 0 },
    ];
  }

  getOpponentPredictedInput(mySlot: PlayerSlot): NetPlayerInput {
    const oppSlot: PlayerSlot = mySlot === "p1" ? "p2" : "p1";
    return locomotionOnlyInput(this.lastRemoteInputs[oppSlot]);
  }

  recordPredictedTicks(seq: number, input: NetPlayerInput, ticksStepped: number): void {
    if (ticksStepped <= 0) return;
    const copy: NetPlayerInput = { ...input };
    const isFreshPacket = seq > this.lastRecordedSeq;
    if (isFreshPacket) {
      this.lastRecordedSeq = seq;
    }
    for (let i = 0; i < ticksStepped; i += 1) {
      // Only the first tick of a newly transmitted packet belongs to `seq`.
      // Subsequent deduplicated ticks occurred after `seq` left the client and
      // are acknowledged once the next packet (`seq + 1`) reaches the server.
      const effectiveSeq = isFreshPacket && i === 0 ? seq : seq + 0.5;
      this.pendingLocalTicks.push({ seq: effectiveSeq, input: copy });
    }
    if (this.pendingLocalTicks.length > MAX_PENDING_TICKS) {
      this.pendingLocalTicks = this.pendingLocalTicks.slice(-MAX_PENDING_TICKS);
    }
  }

  reconcile(
    snapshot: ServerStateSnapshot,
    mySlot: PlayerSlot,
    previousWorld: ArenaWorldState,
  ): ArenaWorldState {
    // Capture current displayed positions before snapping simulation state
    const prevDisplay: [VisualOffset, VisualOffset] = [
      {
        x: previousWorld.fighters[0].transform.x + this.visualOffsets[0].x,
        jump: previousWorld.fighters[0].transform.jumpHeight + this.visualOffsets[0].jump,
      },
      {
        x: previousWorld.fighters[1].transform.x + this.visualOffsets[1].x,
        jump: previousWorld.fighters[1].transform.jumpHeight + this.visualOffsets[1].jump,
      },
    ];

    if (snapshot.inputs) {
      this.lastRemoteInputs = {
        p1: snapshot.inputs.p1,
        p2: snapshot.inputs.p2,
      };
    }

    const ackSeq = snapshot.lastSeq?.[mySlot] ?? 0;
    if (ackSeq > 0) {
      this.pendingLocalTicks = this.pendingLocalTicks.filter((entry) => entry.seq > ackSeq);
    }

    let reconciled = snapshot.world;
    const roundChanged = reconciled.roundNumber !== previousWorld.roundNumber;

    if (roundChanged || reconciled.roundPhase !== "FIGHTING") {
      // Clear pending buffer & visual error immediately on countdown / round transition / KO
      this.pendingLocalTicks = [];
      this.visualOffsets = [
        { x: 0, jump: 0 },
        { x: 0, jump: 0 },
      ];
      return reconciled;
    }

    // Replay unacknowledged local ticks on top of authoritative server snapshot
    const oppInput = this.getOpponentPredictedInput(mySlot);
    const replayCount = Math.min(this.pendingLocalTicks.length, 12);
    const startIdx = this.pendingLocalTicks.length - replayCount;
    for (let i = startIdx; i < this.pendingLocalTicks.length; i += 1) {
      const entry = this.pendingLocalTicks[i]!;
      reconciled = stepArenaWorld(
        reconciled,
        {
          p1: mySlot === "p1" ? entry.input : oppInput,
          p2: mySlot === "p2" ? entry.input : oppInput,
        },
        FIXED_DT,
      );
      if (reconciled.roundPhase !== "FIGHTING") {
        break;
      }
    }

    // Store any residual delta as a smooth visual offset instead of snapping in 1 frame
    for (let idx = 0 as 0 | 1; idx <= 1; idx = (idx + 1) as 0 | 1) {
      const nextFighter = reconciled.fighters[idx];
      const errX = prevDisplay[idx].x - nextFighter.transform.x;
      const errJump = prevDisplay[idx].jump - nextFighter.transform.jumpHeight;
      if (Math.hypot(errX, errJump) > SNAP_DISTANCE_THRESHOLD) {
        this.visualOffsets[idx] = { x: 0, jump: 0 };
      } else {
        this.visualOffsets[idx] = {
          x: Math.abs(errX) < 1 ? 0 : errX,
          jump: Math.abs(errJump) < 1 ? 0 : errJump,
        };
      }
    }

    return reconciled;
  }

  decayVisualOffsets(deltaMs: number): void {
    const factor = Math.exp(-Math.max(0, deltaMs) / SMOOTH_HALF_LIFE_MS);
    for (const offset of this.visualOffsets) {
      offset.x *= factor;
      offset.jump *= factor;
      if (Math.abs(offset.x) < 0.35) offset.x = 0;
      if (Math.abs(offset.jump) < 0.35) offset.jump = 0;
    }
  }

  applyVisualSmoothing(world: ArenaWorldState): ArenaWorldState {
    const o0 = this.visualOffsets[0];
    const o1 = this.visualOffsets[1];
    if (o0.x === 0 && o0.jump === 0 && o1.x === 0 && o1.jump === 0) {
      return world;
    }
    const smoothFighter = (f: FighterCoreState, o: VisualOffset): FighterCoreState =>
      o.x === 0 && o.jump === 0
        ? f
        : {
            ...f,
            transform: {
              ...f.transform,
              x: f.transform.x + o.x,
              jumpHeight: Math.max(0, f.transform.jumpHeight + o.jump),
            },
          };

    return {
      ...world,
      fighters: [smoothFighter(world.fighters[0], o0), smoothFighter(world.fighters[1], o1)],
    };
  }
}
