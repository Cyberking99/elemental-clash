import { DurableObject } from "cloudflare:workers";
import type { MatchmakeResponse } from "@elemental-clash/shared";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const WAITING_TTL_MS = 180_000;

export class MatchmakerDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS waiting_rooms (
          code TEXT PRIMARY KEY,
          created_at INTEGER NOT NULL
        )
      `);
    });
  }

  async allocateRoom(isPublic: boolean): Promise<{ roomCode: string }> {
    this.pruneExpired();
    const roomCode = this.generateUniqueCode();
    if (isPublic) {
      this.ctx.storage.sql.exec(
        "INSERT OR REPLACE INTO waiting_rooms (code, created_at) VALUES (?, ?)",
        roomCode,
        Date.now(),
      );
    }
    return { roomCode };
  }

  async quickMatch(): Promise<MatchmakeResponse> {
    this.pruneExpired();
    const row = this.ctx.storage.sql
      .exec<{ code: string }>("SELECT code FROM waiting_rooms ORDER BY created_at ASC LIMIT 1")
      .toArray()[0];

    if (row) {
      this.ctx.storage.sql.exec("DELETE FROM waiting_rooms WHERE code = ?", row.code);
      return { roomCode: row.code, role: "join" };
    }

    const roomCode = this.generateUniqueCode();
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO waiting_rooms (code, created_at) VALUES (?, ?)",
      roomCode,
      Date.now(),
    );
    return { roomCode, role: "host" };
  }

  async releaseRoom(code: string): Promise<void> {
    this.ctx.storage.sql.exec("DELETE FROM waiting_rooms WHERE code = ?", code);
  }

  private pruneExpired(): void {
    this.ctx.storage.sql.exec(
      "DELETE FROM waiting_rooms WHERE created_at < ?",
      Date.now() - WAITING_TTL_MS,
    );
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const bytes = new Uint8Array(4);
      crypto.getRandomValues(bytes);
      let code = "";
      for (const byte of bytes) {
        code += ROOM_ALPHABET[byte % ROOM_ALPHABET.length]!;
      }
      const existing = this.ctx.storage.sql
        .exec<{ code: string }>("SELECT code FROM waiting_rooms WHERE code = ?", code)
        .toArray();
      if (existing.length === 0) {
        return code;
      }
    }
    return crypto.randomUUID().slice(0, 6).toUpperCase();
  }
}
