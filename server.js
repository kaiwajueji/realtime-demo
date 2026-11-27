/**
 * 实时点击演示 —— 原生 WebSocket 版本（本地 & Cloudflare 通用协议）
 *
 * 链路: 用户端点击 → WebSocket → 服务端记录 → 广播给所有页面 → 管理端实时刷新
 *
 * 协议（纯 JSON 文本帧）:
 *   客户端 → 服务端: {type:"join", id, name, role} | {type:"click", name}
 *   服务端 → 客户端: {type:"state", totalClicks, online, startedAt, events:[], sessions:[]}
 */
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const express = require("express");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.PORT) || 4000;

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// 让 /admin 也能访问（static 只会暴露 /admin.html）
app.get("/admin", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

const startedAt = Date.now();
const state = {
  totalClicks: 0,
  events: [], // 最近 50 条
};
const sessions = new Map(); // ws -> { id, name, role, clicks, ip, joinedAt }

const normIp = (ip) =>
  String(ip || "")
    .replace(/^::ffff:/, "")
    .replace(/^::1$/, "127.0.0.1");

function snapshot() {
  return {
    totalClicks: state.totalClicks,
    online: sessions.size,
    startedAt,
    events: state.events.slice(0, 20),
    sessions: [...sessions.entries()].map(([ws, s]) => ({
      sid: s.sid,
      id: s.id,
      name: s.name,
      role: s.role,
      clicks: s.clicks,
      ip: s.ip,
      joinedAt: s.joinedAt,
    })),
  };
}

function broadcast() {
  const payload = JSON.stringify({ type: "state", ...snapshot() });
  for (const ws of wss.clients) {
    if (ws.readyState === ws.OPEN) ws.send(payload);
  }
}

function recordClick({ name, ip, role, source }) {
  state.totalClicks += 1;
  state.events.unshift({
    seq: state.totalClicks,
    name: name || "匿名访客",
    ip: normIp(ip),
    role: role || "user",
    source: source || "ws",
    at: Date.now(),
  });
  if (state.events.length > 50) state.events.length = 50;
  broadcast();
  return state.totalClicks;
}

wss.on("connection", (ws, req) => {
  const ip = normIp(req.socket.remoteAddress);
  sessions.set(ws, {
    sid: Math.random().toString(36).slice(2, 9),
    id: "",
    name: "",
    role: "user",
    clicks: 0,
    ip,
    joinedAt: Date.now(),
  });

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    const s = sessions.get(ws);
    if (!s) return;

    if (msg.type === "join") {
      s.id = msg.id || s.sid;
      s.name = msg.name || "";
      s.role = msg.role === "admin" ? "admin" : "user";
      broadcast();
    } else if (msg.type === "click") {
      s.clicks += 1;
      recordClick({ name: s.name || msg.name, ip, role: s.role, source: "ws" });
    }
  });

  ws.on("close", () => {
    sessions.delete(ws);
    broadcast();
  });

  ws.on("error", () => {
    sessions.delete(ws);
  });
});

// 供命令行/脚本测试用
app.get("/api/state", (_req, res) => res.json(snapshot()));

app.post("/api/click", (req, res) => {
  const total = recordClick({
    name: (req.body && req.body.name) || "curl 模拟",
    ip: req.ip,
    source: "http",
  });
  res.json({ ok: true, totalClicks: total });
});

server.listen(PORT, "0.0.0.0", () => {
  const lan = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === "IPv4" && !ni.internal) lan.push(ni.address);
    }
  }
  console.log("");
  console.log("  ✅ 实时演示已启动（原生 WebSocket）");
  console.log("");
  console.log("  用户端:");
  console.log(`    本机   http://localhost:${PORT}/`);
  for (const ip of lan) console.log(`    局域网 http://${ip}:${PORT}/`);
  console.log("");
  console.log("  管理端:");
  console.log(`    本机   http://localhost:${PORT}/admin`);
  for (const ip of lan) console.log(`    局域网 http://${ip}:${PORT}/admin`);
  console.log("");
});