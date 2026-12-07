// deploy/remote-landing/share.js
// Browser screen sharing ("Destek al"): view-only, WebRTC peer-to-peer.
// The Worker never sees screen content: it only relays WebRTC signaling between
// the sharer (host) and viewers that the host approved one by one.
//
// KVKK / privacy by design:
// - No recording. Video flows P2P (or via TURN, encrypted DTLS-SRTP), never stored.
// - Session state lives in one Durable Object per code and is deleted when the host
//   ends the session, the host disconnects, or after SESSION_TTL_MS at the latest.
// - PIN and host token are stored as SHA-256 hashes only; never logged.
// - Consent proof (ConsentLog) stores: text version, purposes, role, timestamp and a
//   random session reference. No IP, no name, no code/PIN. Deleted after CONSENT_RETENTION_DAYS.
// - Viewer display names exist only in memory of the live session.

export const SHARE_TEXT_VERSION = "2026-12-07.1";
export const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours hard limit
export const CONSENT_RETENTION_DAYS = 730; // proof of consent (KVKK md. 5/2-e), review with counsel
const MAX_VIEWERS = 3;
const MAX_PIN_FAILURES = 5;
const AUTH_TIMEOUT_MS = 15000;
const MAX_MESSAGE_BYTES = 64 * 1024;

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

// ---------------------------------------------------------------- helpers

function randomDigits(n) {
  const out = [];
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  for (let i = 0; i < n; i++) out.push(buf[i] % 10);
  // Codes never start with 0 so they read naturally ("482 913").
  if (out[0] === 0) out[0] = 1 + (buf[0] % 9);
  return out.join("");
}

function randomHex(bytes) {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function cleanName(raw) {
  return String(raw || "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .trim()
    .slice(0, 40);
}

function sameOrigin(request, url) {
  const origin = request.headers.get("Origin");
  return !origin || origin === url.origin;
}

// ---------------------------------------------------------------- ICE servers

async function iceServers(env) {
  const servers = [{ urls: ["stun:stun.cloudflare.com:3478"] }];
  // Optional Cloudflare Realtime TURN (for strict NATs). Set both env values to enable.
  if (env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN) {
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 3 * 60 * 60 }),
      });
      if (r.ok) {
        const data = await r.json();
        if (data.iceServers) servers.push(data.iceServers);
      }
    } catch (_) {
      /* STUN-only fallback */
    }
  }
  return servers;
}

// ---------------------------------------------------------------- HTTP API

// POST /api/share/create   body: { consent: { version, notice: true, transfer: true } }
// GET  /api/share/ws?code=123456   (WebSocket; auth happens in the first message, never in the URL)
// GET  /api/share/ice
export async function handleShareApi(request, env, url) {
  if (!env.SHARE_ROOM || !env.CONSENT_LOG) return json({ error: "unavailable" }, 503);

  if (url.pathname === "/api/share/ice" && request.method === "GET") {
    return json({ iceServers: await iceServers(env) });
  }

  if (url.pathname === "/api/share/create" && request.method === "POST") {
    if (!sameOrigin(request, url)) return json({ error: "forbidden" }, 403);
    let body;
    try {
      body = await request.json();
    } catch (_) {
      return json({ error: "bad_request" }, 400);
    }
    const c = body && body.consent;
    // Both boxes must be ticked by the user; the client never pre-ticks them.
    if (!c || c.version !== SHARE_TEXT_VERSION || c.notice !== true || c.transfer !== true) {
      return json({ error: "consent_required" }, 400);
    }
    const pin = randomDigits(4);
    const hostToken = randomHex(32);
    const sessionRef = randomHex(8);
    const [pinHash, hostTokenHash] = await Promise.all([sha256Hex(pin), sha256Hex(hostToken)]);
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = randomDigits(6);
      const stub = env.SHARE_ROOM.get(env.SHARE_ROOM.idFromName(code));
      const r = await stub.fetch("https://share/init", {
        method: "POST",
        body: JSON.stringify({ code, pinHash, hostTokenHash, sessionRef }),
      });
      if (r.status === 409) continue; // code in use, try another
      if (!r.ok) return json({ error: "unavailable" }, 503);
      const { expiresAt } = await r.json();
      await logConsent(env, { sessionRef, role: "host", purposes: ["notice_ack", "screen_transfer"] });
      return json({ code, pin, hostToken, expiresAt, textVersion: SHARE_TEXT_VERSION });
    }
    return json({ error: "busy" }, 503);
  }

  if (url.pathname === "/api/share/ws") {
    if (request.headers.get("Upgrade") !== "websocket") return json({ error: "upgrade_required" }, 426);
    if (!sameOrigin(request, url)) return json({ error: "forbidden" }, 403);
    const code = url.searchParams.get("code") || "";
    if (!/^\d{6}$/.test(code)) return json({ error: "bad_code" }, 400);
    const stub = env.SHARE_ROOM.get(env.SHARE_ROOM.idFromName(code));
    return stub.fetch(request);
  }

  return json({ error: "not_found" }, 404);
}

async function logConsent(env, entry) {
  try {
    const stub = env.CONSENT_LOG.get(env.CONSENT_LOG.idFromName("global"));
    await stub.fetch("https://consent/log", {
      method: "POST",
      body: JSON.stringify({ ...entry, textVersion: SHARE_TEXT_VERSION }),
    });
  } catch (_) {
    /* consent proof is best-effort; session creation already required explicit consent */
  }
}

// ---------------------------------------------------------------- Durable Object: one live session

export class ShareRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/init" && request.method === "POST") {
      const meta = await this.ctx.storage.get("meta");
      if (meta && !meta.closed && meta.expiresAt > Date.now()) return new Response("in use", { status: 409 });
      const body = await request.json();
      const now = Date.now();
      const fresh = {
        code: body.code,
        pinHash: body.pinHash,
        hostTokenHash: body.hostTokenHash,
        sessionRef: body.sessionRef,
        createdAt: now,
        expiresAt: now + SESSION_TTL_MS,
        pinFailures: 0,
        closed: false,
      };
      await this.ctx.storage.deleteAll();
      await this.ctx.storage.put("meta", fresh);
      await this.ctx.storage.setAlarm(fresh.expiresAt);
      return Response.json({ expiresAt: fresh.expiresAt });
    }

    if (request.headers.get("Upgrade") === "websocket") {
      const meta = await this.ctx.storage.get("meta");
      if (!meta || meta.closed || meta.expiresAt <= Date.now()) {
        return new Response("no session", { status: 404 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ role: null, id: randomHex(6), state: "unauth", openedAt: Date.now() });
      // Unauthenticated sockets are dropped by the alarm sweep / timeout check below.
      this.ctx.waitUntil(this.dropIfUnauthed(server));
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response("not found", { status: 404 });
  }

  async dropIfUnauthed(ws) {
    await new Promise((r) => setTimeout(r, AUTH_TIMEOUT_MS));
    try {
      const a = ws.deserializeAttachment();
      if (a && a.state === "unauth") ws.close(4401, "auth timeout");
    } catch (_) {}
  }

  sockets(filter) {
    return this.ctx.getWebSockets().filter((ws) => {
      const a = ws.deserializeAttachment();
      return a && filter(a);
    });
  }

  host() {
    return this.sockets((a) => a.role === "host" && a.state === "ok")[0] || null;
  }

  viewerById(id) {
    return this.sockets((a) => a.role === "viewer" && a.id === id)[0] || null;
  }

  send(ws, msg) {
    try {
      ws.send(JSON.stringify(msg));
    } catch (_) {}
  }

  viewerList() {
    return this.sockets((a) => a.role === "viewer" && (a.state === "pending" || a.state === "approved")).map((ws) => {
      const a = ws.deserializeAttachment();
      return { id: a.id, name: a.name, state: a.state };
    });
  }

  pushViewers() {
    const h = this.host();
    if (h) this.send(h, { type: "viewers", viewers: this.viewerList() });
  }

  async endSession(reason) {
    const meta = await this.ctx.storage.get("meta");
    for (const ws of this.ctx.getWebSockets()) {
      this.send(ws, { type: "ended", reason });
      try {
        ws.close(4000, "ended");
      } catch (_) {}
    }
    // Data minimisation: wipe everything about this session.
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    if (meta) await this.ctx.storage.put("meta", { closed: true, expiresAt: 0 });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_MESSAGE_BYTES) {
      ws.close(1009, "too big");
      return;
    }
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return;
    }
    const a = ws.deserializeAttachment();
    const meta = await this.ctx.storage.get("meta");
    if (!meta || meta.closed || meta.expiresAt <= Date.now()) {
      this.send(ws, { type: "ended", reason: "expired" });
      ws.close(4000, "ended");
      return;
    }

    // ---- authentication (first message)
    if (a.state === "unauth") {
      if (msg.type === "host-auth") {
        const ok = timingSafeEqualHex(await sha256Hex(String(msg.token || "")), meta.hostTokenHash);
        if (!ok) {
          ws.close(4401, "unauthorized");
          return;
        }
        // Only one host socket: replace a stale one.
        for (const old of this.sockets((x) => x.role === "host")) if (old !== ws) old.close(4000, "replaced");
        ws.serializeAttachment({ ...a, role: "host", state: "ok" });
        this.send(ws, { type: "ready", expiresAt: meta.expiresAt });
        this.pushViewers();
        return;
      }
      if (msg.type === "viewer-join") {
        if (meta.pinFailures >= MAX_PIN_FAILURES) {
          this.send(ws, { type: "error", error: "locked" });
          ws.close(4429, "locked");
          return;
        }
        if (msg.notice !== true || msg.textVersion !== SHARE_TEXT_VERSION) {
          this.send(ws, { type: "error", error: "notice_required" });
          ws.close(4400, "notice");
          return;
        }
        const ok = timingSafeEqualHex(await sha256Hex(String(msg.pin || "")), meta.pinHash);
        if (!ok) {
          meta.pinFailures += 1;
          await this.ctx.storage.put("meta", meta);
          this.send(ws, { type: "error", error: meta.pinFailures >= MAX_PIN_FAILURES ? "locked" : "bad_pin" });
          ws.close(4401, "bad pin");
          if (meta.pinFailures >= MAX_PIN_FAILURES) {
            const h = this.host();
            if (h) this.send(h, { type: "notice", notice: "pin_locked" });
          }
          return;
        }
        const active = this.sockets((x) => x.role === "viewer" && (x.state === "pending" || x.state === "approved")).length;
        if (active >= MAX_VIEWERS) {
          this.send(ws, { type: "error", error: "full" });
          ws.close(4403, "full");
          return;
        }
        const name = cleanName(msg.name) || "İsimsiz izleyici";
        ws.serializeAttachment({ ...a, role: "viewer", state: "pending", name });
        await logConsent(this.env, { sessionRef: meta.sessionRef, role: "viewer", purposes: ["notice_ack", "no_recording_pledge"] });
        const h = this.host();
        this.send(ws, { type: "pending", hostOnline: !!h });
        if (h) this.send(h, { type: "join-request", id: a.id, name });
        this.pushViewers();
        return;
      }
      ws.close(4400, "auth required");
      return;
    }

    // ---- host commands
    if (a.role === "host") {
      if (msg.type === "approve" || msg.type === "deny" || msg.type === "kick") {
        const v = this.viewerById(String(msg.id || ""));
        if (!v) return;
        const va = v.deserializeAttachment();
        if (msg.type === "approve" && va.state === "pending") {
          v.serializeAttachment({ ...va, state: "approved" });
          this.send(v, { type: "approved" });
          this.send(ws, { type: "start-peer", id: va.id });
        } else {
          v.serializeAttachment({ ...va, state: "removed" });
          this.send(v, { type: msg.type === "deny" ? "denied" : "kicked" });
          v.close(4003, msg.type);
        }
        this.pushViewers();
        return;
      }
      if (msg.type === "signal") {
        const v = this.viewerById(String(msg.to || ""));
        if (v && v.deserializeAttachment().state === "approved") this.send(v, { type: "signal", data: msg.data });
        return;
      }
      if (msg.type === "end") {
        await this.endSession("host_ended");
        return;
      }
      return;
    }

    // ---- viewer messages
    if (a.role === "viewer") {
      if (msg.type === "signal" && a.state === "approved") {
        const h = this.host();
        if (h) this.send(h, { type: "signal", from: a.id, data: msg.data });
        return;
      }
      if (msg.type === "leave") {
        ws.close(1000, "leave");
        return;
      }
    }
  }

  async webSocketClose(ws) {
    const a = ws.deserializeAttachment();
    if (!a) return;
    if (a.role === "host" && a.state === "ok") {
      // Privacy first: if the sharer leaves, the session ends for everyone.
      const otherHost = this.sockets((x) => x.role === "host" && x.state === "ok").some((s) => s !== ws);
      if (!otherHost) await this.endSession("host_left");
      return;
    }
    if (a.role === "viewer") {
      ws.serializeAttachment({ ...a, state: "left" });
      const h = this.host();
      if (h) this.send(h, { type: "viewer-left", id: a.id });
      this.pushViewers();
    }
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    await this.endSession("expired");
  }
}

// ---------------------------------------------------------------- Durable Object: consent proof

export class ConsentLog {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_ref TEXT NOT NULL,
      role TEXT NOT NULL,
      text_version TEXT NOT NULL,
      purposes TEXT NOT NULL,
      granted_at INTEGER NOT NULL
    )`);
    this.sql.exec("CREATE INDEX IF NOT EXISTS consents_granted_at ON consents(granted_at)");
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/log" && request.method === "POST") {
      const e = await request.json();
      const role = e.role === "host" ? "host" : "viewer";
      const purposes = Array.isArray(e.purposes) ? e.purposes.filter((p) => /^[a-z_]{1,32}$/.test(p)).join(",") : "";
      this.sql.exec(
        "INSERT INTO consents (session_ref, role, text_version, purposes, granted_at) VALUES (?, ?, ?, ?, ?)",
        String(e.sessionRef || "").slice(0, 32),
        role,
        String(e.textVersion || "").slice(0, 32),
        purposes,
        Date.now()
      );
      if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
      return new Response(null, { status: 204 });
    }
    return new Response("not found", { status: 404 });
  }

  // Daily retention sweep (KVKK periodic destruction).
  async alarm() {
    const cutoff = Date.now() - CONSENT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    this.sql.exec("DELETE FROM consents WHERE granted_at < ?", cutoff);
    await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
  }
}
