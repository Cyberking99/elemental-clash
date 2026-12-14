import { isValidRoomCode, normalizeRoomCode } from "@elemental-clash/shared";
import { MatchmakerDO } from "./MatchmakerDO.js";
import { MatchRoomDO } from "./MatchRoomDO.js";

export { MatchmakerDO, MatchRoomDO };

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === "GET" && path === "/health") {
        return withCors(
          Response.json({
            ok: true,
            service: "elemental-clash-server",
            timestamp: Date.now(),
          }),
        );
      }

      if (request.method === "POST" && path === "/api/rooms") {
        const stub = env.MATCHMAKER.getByName("global");
        const created = await stub.allocateRoom(false);
        console.log(JSON.stringify({ event: "room_created", roomCode: created.roomCode }));
        return withCors(Response.json(created, { status: 201 }));
      }

      if (request.method === "POST" && path === "/api/matchmake") {
        const stub = env.MATCHMAKER.getByName("global");
        const matched = await stub.quickMatch();
        console.log(
          JSON.stringify({
            event: "matchmake_assigned",
            roomCode: matched.roomCode,
            role: matched.role,
          }),
        );
        return withCors(Response.json(matched));
      }

      const wsMatch = path.match(/^\/api\/rooms\/([A-Za-z0-9]+)\/ws$/);
      if (request.method === "GET" && wsMatch) {
        const rawCode = wsMatch[1]!;
        if (!isValidRoomCode(rawCode)) {
          return withCors(Response.json({ error: "Invalid room code" }, { status: 400 }));
        }
        const roomCode = normalizeRoomCode(rawCode);
        const roomStub = env.MATCH_ROOMS.getByName(roomCode);
        const forwardUrl = new URL(request.url);
        forwardUrl.searchParams.set("code", roomCode);
        return roomStub.fetch(new Request(forwardUrl.toString(), request));
      }

      return withCors(Response.json({ error: "Not found" }, { status: 404 }));
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "worker_unhandled_error",
          path,
          message: err instanceof Error ? err.message : String(err),
        }),
      );
      return withCors(Response.json({ error: "Internal server error" }, { status: 500 }));
    }
  },
} satisfies ExportedHandler<Env>;
