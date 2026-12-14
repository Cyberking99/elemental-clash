import type { CharacterId, PlayerSlot, StageId } from "../constants/arena.js";

export type OnlineRoomStatus = "LOBBY" | "PLAYING" | "MATCH_OVER";

export interface NetPlayerInput {
  readonly left: boolean;
  readonly right: boolean;
  readonly jump: boolean;
  readonly crouch: boolean;
  readonly lightAttack: boolean;
  readonly heavyAttack: boolean;
  readonly block: boolean;
  readonly special: boolean;
  readonly ultimate: boolean;
}

export interface LobbyPlayerInfo {
  readonly slot: PlayerSlot;
  readonly name: string;
  readonly characterId: CharacterId;
  readonly ready: boolean;
  readonly connected: boolean;
}

export type ClientWireMessage =
  | {
      readonly type: "join";
      readonly characterId: CharacterId;
      readonly stageId?: StageId;
      readonly playerName?: string;
    }
  | {
      readonly type: "select";
      readonly characterId?: CharacterId;
      readonly stageId?: StageId;
      readonly ready?: boolean;
      readonly playerName?: string;
    }
  | {
      readonly type: "input";
      readonly seq: number;
      readonly input: NetPlayerInput;
    }
  | {
      readonly type: "rematch";
    }
  | {
      readonly type: "ping";
      readonly t: number;
    };

export type ServerWireMessage<TWorld = unknown, TEvent = unknown> =
  | {
      readonly type: "welcome";
      readonly roomCode: string;
      readonly slot: PlayerSlot;
      readonly status: OnlineRoomStatus;
    }
  | {
      readonly type: "lobby";
      readonly roomCode: string;
      readonly status: OnlineRoomStatus;
      readonly stageId: StageId;
      readonly players: {
        readonly p1?: LobbyPlayerInfo;
        readonly p2?: LobbyPlayerInfo;
      };
    }
  | {
      readonly type: "match-start";
      readonly roomCode: string;
      readonly stageId: StageId;
      readonly world: TWorld;
    }
  | {
      readonly type: "state";
      readonly world: TWorld;
      readonly events: readonly TEvent[];
      readonly serverTime: number;
      readonly lastSeq?: Record<PlayerSlot, number>;
      readonly inputs?: Record<PlayerSlot, NetPlayerInput>;
    }
  | {
      readonly type: "opponent-left";
      readonly slot: PlayerSlot;
      readonly reason: string;
    }
  | {
      readonly type: "error";
      readonly message: string;
    }
  | {
      readonly type: "pong";
      readonly t: number;
      readonly serverTime: number;
    };

export interface CreateRoomResponse {
  readonly roomCode: string;
}

export interface MatchmakeResponse {
  readonly roomCode: string;
  readonly role: "host" | "join";
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{4,8}$/.test(code.trim().toUpperCase());
}

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

export const MAX_PLAYER_DISPLAY_NAME_LENGTH = 20;

export function sanitizeDisplayName(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_PLAYER_DISPLAY_NAME_LENGTH);
}
