export const GAME_DESIGN_WIDTH = 1920;
export const GAME_DESIGN_HEIGHT = 1080;

export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;
export const MAX_FRAME_DELTA_SECONDS = 0.1;

export type PlayerSlot = "p1" | "p2";
export type ElementType = "fire" | "water" | "earth" | "air";
export type CharacterId = "kael" | "mira" | "doran" | "aeris";
export type StageId = "sanctuary" | "sky-spire" | "volcanic-forge";
export type GameMode = "solo" | "local" | "online" | "training";
export type CpuDifficulty = "easy" | "normal" | "hard";

export interface ArenaBoundsConfig {
  readonly width: number;
  readonly height: number;
  readonly leftBound: number;
  readonly rightBound: number;
  readonly groundY: number;
  readonly minLaneY: number;
  readonly maxLaneY: number;
  readonly p1SpawnX: number;
  readonly p2SpawnX: number;
}

export interface FighterPhysicsConfig {
  readonly moveSpeed: number;
  readonly airControlFactor: number;
  readonly jumpVelocity: number;
  readonly gravity: number;
  readonly standingWidth: number;
  readonly standingHeight: number;
  readonly crouchingHeight: number;
}

export const DEFAULT_ARENA_CONFIG: ArenaBoundsConfig = {
  width: GAME_DESIGN_WIDTH,
  height: GAME_DESIGN_HEIGHT,
  leftBound: 140,
  rightBound: GAME_DESIGN_WIDTH - 140,
  groundY: 865,
  minLaneY: -48,
  maxLaneY: 48,
  p1SpawnX: 600,
  p2SpawnX: GAME_DESIGN_WIDTH - 600,
};

export const DEFAULT_FIGHTER_PHYSICS: FighterPhysicsConfig = {
  moveSpeed: 540,
  airControlFactor: 0.78,
  jumpVelocity: 1320,
  gravity: 2900,
  standingWidth: 108,
  standingHeight: 224,
  crouchingHeight: 148,
};
