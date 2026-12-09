import { getDb } from "@/db";
import { actions } from "@/lib/model";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
async function hash(token: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
function validState(v: Record<string, unknown>) {
  return {
    playing: v.playing === true,
    position: number(v.position, 0, 50000),
    total: number(v.total, 0, 50000),
    speed: number(v.speed, 30, 300),
    mode: v.mode === "auto" ? "auto" : "voice",
    mirror: v.mirror === true,
    fontSize: number(v.fontSize, 24, 96),
    countdown: number(v.countdown, 0, 10),
    status: typeof v.status === "string" ? v.status.slice(0, 100) : "Ready",
  };
}
function number(v: unknown, min: number, max: number) {
  return typeof v === "number" && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : min;
}
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      return json({ error: "Origin not allowed" }, 403);
    if (!request.headers.get("content-type")?.includes("application/json"))
      return json({ error: "JSON required" }, 415);
    const raw = await request.text();
    if (raw.length > 8192) return json({ error: "Request too large" }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (!body || typeof body !== "object")
      return json({ error: "Invalid request" }, 400);
    const db = getDb(),
      now = Date.now();
    if (body.type === "create") {
      const creator = await hash(
        request.headers.get("cf-connecting-ip") || "local",
      );
      const recent = await db
        .prepare(
          "SELECT count(*) AS count FROM remote_sessions WHERE creator = ? AND expires > ?",
        )
        .bind(creator, now + 39600000)
        .first<{ count: number }>();
      if ((recent?.count || 0) >= 20)
        return json(
          {
            error:
              "Too many new sessions. Please reuse an existing remote or try again later.",
          },
          429,
        );
      const active = await db
        .prepare(
          "SELECT count(*) AS count FROM remote_sessions WHERE expires > ?",
        )
        .bind(now)
        .first<{ count: number }>();
      if ((active?.count || 0) >= 1000)
        return json({ error: "Remote service is busy. Try again later." }, 429);
      const id = crypto.randomUUID(),
        host = crypto.randomUUID() + crypto.randomUUID(),
        remote = crypto.randomUUID() + crypto.randomUUID();
      await db.batch([
        db
          .prepare("DELETE FROM remote_commands WHERE created < ?")
          .bind(now - 43200000),
        db.prepare("DELETE FROM remote_sessions WHERE expires < ?").bind(now),
        db
          .prepare(
            "INSERT INTO remote_sessions (id,host_hash,remote_hash,state,expires,heartbeat,creator) VALUES (?,?,?,?,?,?,?)",
          )
          .bind(
            id,
            await hash(host),
            await hash(remote),
            JSON.stringify(validState(body.state || {})),
            now + 43200000,
            now,
            creator,
          ),
      ]);
      return json({ id, host, remote, expires: now + 43200000 });
    }
    if (
      typeof body.id !== "string" ||
      typeof body.token !== "string" ||
      body.token.length > 150
    )
      return json({ error: "Invalid session" }, 400);
    const session = await db
      .prepare("SELECT * FROM remote_sessions WHERE id = ? AND expires > ?")
      .bind(body.id, now)
      .first<{
        host_hash: string;
        remote_hash: string;
        state: string;
        heartbeat: number;
        remote_seen: number;
      }>();
    if (!session)
      return json(
        {
          error:
            "This remote session has ended. Create a new session on the desktop.",
        },
        410,
      );
    const secret = await hash(body.token),
      isHost = secret === session.host_hash;
    if (!isHost && secret !== session.remote_hash)
      return json({ error: "Invalid remote link" }, 403);
    if (body.type === "close" && isHost) {
      await db.batch([
        db
          .prepare("DELETE FROM remote_commands WHERE session = ?")
          .bind(body.id),
        db.prepare("DELETE FROM remote_sessions WHERE id = ?").bind(body.id),
      ]);
      return json({ ok: true });
    }
    if (body.type === "host" && isHost) {
      const ack = Math.max(
        number(body.ack, 0, Number.MAX_SAFE_INTEGER),
        number(JSON.parse(session.state).ack, 0, Number.MAX_SAFE_INTEGER),
      );
      await db.batch([
        db
          .prepare(
            "UPDATE remote_sessions SET state = ?, heartbeat = ? WHERE id = ?",
          )
          .bind(
            JSON.stringify({ ...validState(body.state || {}), ack }),
            now,
            body.id,
          ),
        db
          .prepare(
            "DELETE FROM remote_commands WHERE session = ? AND created < ?",
          )
          .bind(body.id, now - 60000),
      ]);
      const result = await db
        .prepare(
          "SELECT sequence,action,value FROM remote_commands WHERE session = ? AND sequence > ? AND created > ? ORDER BY sequence LIMIT 100",
        )
        .bind(body.id, ack, now - 15000)
        .all();
      return json({
        commands: result.results,
        connected: now - session.remote_seen < 5000,
        ack,
      });
    }
    if (body.type === "poll") {
      if (!isHost)
        await db
          .prepare("UPDATE remote_sessions SET remote_seen = ? WHERE id = ?")
          .bind(now, body.id)
          .run();
      return json({
        state: validState(JSON.parse(session.state)),
        ack: number(JSON.parse(session.state).ack, 0, Number.MAX_SAFE_INTEGER),
        online: now - session.heartbeat < 5000,
      });
    }
    if (body.type === "command" && !isHost) {
      if (now - session.heartbeat > 5000)
        return json(
          { error: "Desktop is offline. Reconnect before sending controls." },
          409,
        );
      if (
        !actions.includes(body.action) ||
        typeof body.commandId !== "string" ||
        body.commandId.length > 80
      )
        return json({ error: "Invalid control" }, 400);
      if (
        ["speed", "fontSize"].includes(body.action) &&
        (typeof body.value !== "number" ||
          !Number.isFinite(body.value) ||
          body.value < (body.action === "speed" ? 30 : 24) ||
          body.value > (body.action === "speed" ? 300 : 96))
      )
        return json({ error: "Invalid control value" }, 400);
      if (body.action === "mode" && !["auto", "voice"].includes(body.value))
        return json({ error: "Invalid mode" }, 400);
      const count = await db
        .prepare(
          "SELECT count(*) AS count FROM remote_commands WHERE session = ? AND created > ?",
        )
        .bind(body.id, now - 1000)
        .first<{ count: number }>();
      if ((count?.count || 0) >= 15)
        return json({ error: "Too many controls. Wait a moment." }, 429);
      await db
        .prepare(
          "INSERT OR IGNORE INTO remote_commands (session,id,action,value,created) VALUES (?,?,?,?,?)",
        )
        .bind(
          body.id,
          body.commandId,
          body.action,
          JSON.stringify(body.value ?? null),
          now,
        )
        .run();
      const command = await db
        .prepare(
          "SELECT sequence FROM remote_commands WHERE session = ? AND id = ?",
        )
        .bind(body.id, body.commandId)
        .first<{ sequence: number }>();
      return json({ ok: true, sequence: command!.sequence });
    }
    return json({ error: "Not allowed" }, 403);
  } catch (error) {
    console.error("Remote request failed", error);
    return json(
      {
        error:
          "Remote service is unavailable. Your local teleprompter still works.",
      },
      503,
    );
  }
}
