/**
 * Cloudflare Workers 版本 —— Durable Object 负责保存状态 + 广播
 *
 * 与本地 server.js 使用完全相同的协议，前端代码零差异。
 *   /            → 静态资源（public/）
 *   /ws          → WebSocket（由 Durable Object 处理）
 *   /api/state   → 当前状态 JSON
 *   /api/click   → 模拟点击（命令行测试用）
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // /ws 和 /api/* 交给 Durable Object 处理（全局只有一个 Room 实例）
    if (url.pathname === "/ws" || url.pathname.startsWith("/api/")) {
      const id = env.ROOM.idFromName("main");
      return env.ROOM.get(id).fetch(request);
    }

    // 其余交给静态资源
    return env.ASSETS.fetch(request);
  },
};

export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.totalClicks = 0;
    this.events = [];
    this.startedAt = Date.now();

    // 从持久化存储恢复（Durable Object 休眠后内存会丢，storage 不会）
    this.state.blockConcurrencyWhile(async () => {
      this.totalClicks = (await this.state.storage.get("totalClicks")) || 0;
      this.events = (await this.state.storage.get("events")) || [];
      this.startedAt = (await this.state.storage.get("startedAt")) || Date.now();
    });
  }

  async fetch(request) {
    const url = new URL(request.url);

    // ---------- WebSocket 握手 ----------
    if (url.pathname === "/ws") {
      const upgrade = request.headers.get("Upgrade");
      if (!upgrade || upgrade.toLowerCase() !== "websocket") {
        return new Response("expected websocket", { status: 426 });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.state.acceptWebSocket(server);
      server.serializeAttachment({
        sid: crypto.randomUUID().slice(0, 7),
        id: "",
        name: "",
        role: "user",
        clicks: 0,
        ip: request.headers.get("CF-Connecting-IP") || "",
        joinedAt: Date.now(),
      });

      this.broadcast();
      return new Response(null, { status: 101, webSocket: client });
    }

    // ---------- 查询状态 ----------
    if (url.pathname === "/api/state") {
      return Response.json(this.snapshot());
    }

    // ---------- 模拟点击 ----------
    if (url.pathname === "/api/click" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      await this.record({
        name: body.name || "curl 模拟",
        ip: request.headers.get("CF-Connecting-IP") || "",
        role: "user",
        source: "http",
      });
      return Response.json({ ok: true, totalClicks: this.totalClicks });
    }

    return new Response("not found", { status: 404 });
  }

  // ---------- 休眠可恢复的 WebSocket 事件 ----------

  async webSocketMessage(ws, message) {
    let msg;
    try {
      const text = typeof message === "string" ? message : new TextDecoder().decode(message);
      msg = JSON.parse(text);
    } catch {
      return;
    }

    const a = ws.deserializeAttachment() || {};

    if (msg.type === "join") {
      ws.serializeAttachment({
        ...a,
        id: msg.id || a.sid || "",
        name: msg.name || "",
        role: msg.role === "admin" ? "admin" : "user",
      });
      this.broadcast();
    } else if (msg.type === "click") {
      ws.serializeAttachment({ ...a, clicks: (a.clicks || 0) + 1 });
      await this.record({
        name: a.name || msg.name || "匿名访客",
        ip: a.ip || "",
        role: a.role || "user",
        source: "ws",
      });
    }
  }

  async webSocketClose(_ws) {
    this.broadcast();
  }

  async webSocketError(_ws) {
    this.broadcast();
  }

  // ---------- 内部方法 ----------

  snapshot() {
    const sockets = this.state.getWebSockets();
    return {
      totalClicks: this.totalClicks,
      online: sockets.length,
      startedAt: this.startedAt,
      events: this.events.slice(0, 20),
      sessions: sockets.map((ws) => {
        const a = ws.deserializeAttachment() || {};
        return {
          sid: a.sid || "",
          id: a.id || "",
          name: a.name || "",
          role: a.role || "user",
          clicks: a.clicks || 0,
          ip: a.ip || "",
          joinedAt: a.joinedAt || 0,
        };
      }),
    };
  }

  broadcast() {
    const payload = JSON.stringify({ type: "state", ...this.snapshot() });
    for (const ws of this.state.getWebSockets()) {
      try {
        ws.send(payload);
      } catch {
        // 连接已断开，忽略
      }
    }
  }

  async record({ name, ip, role, source }) {
    this.totalClicks += 1;
    this.events.unshift({
      seq: this.totalClicks,
      name: name || "匿名访客",
      ip: ip || "",
      role: role || "user",
      source: source || "ws",
      at: Date.now(),
    });
    if (this.events.length > 50) this.events.length = 50;

    await this.state.storage.put("totalClicks", this.totalClicks);
    await this.state.storage.put("events", this.events);
    if (!(await this.state.storage.get("startedAt"))) {
      await this.state.storage.put("startedAt", this.startedAt);
    }

    this.broadcast();
  }
}