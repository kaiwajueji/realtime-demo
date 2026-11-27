/**
 * 实时点击演示 —— 最小可运行版本
 *
 * 链路: 用户端点击 → WebSocket → 服务端记录 → 广播给管理端 → 管理端实时刷新
 */
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const express = require("express");
const { Server } = require("socket.io");

// 云平台（Render/Railway/Fly 等）会通过环境变量注入端口，本地默认 4000
const PORT = Number(process.env.PORT) || 4000;
const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// 让 /admin 也能访问（static 只会暴露 /admin.html）
app.get("/admin", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

const startedAt = Date.now();

/** 全部状态都存在内存里（重启即清零） */
const state = {
  totalClicks: 0,
  sessions: new Map(), // socket.id -> { id, name, role, clicks, ip, joinedAt }
  events: [], // 最近 50 条点击事件
};

const normIp = (ip) =>
  String(ip || "")
    .replace(/^::ffff:/, "")
    .replace(/^::1$/, "127.0.0.1");

function snapshot() {
  return {
    totalClicks: state.totalClicks,
    online: state.sessions.size,
    startedAt,
    events: state.events.slice(0, 20),
    sessions: [...state.sessions.entries()].map(([sid, s]) => ({
      sid,
      id: s.id,
      name: s.name,
      role: s.role,
      clicks: s.clicks,
      ip: s.ip,
      joinedAt: s.joinedAt,
    })),
  };
}

function recordClick({ name, ip, role, source }) {
  state.totalClicks += 1;
  state.events.unshift({
    seq: state.totalClicks,
    name: name || "匿名访客",
    ip: normIp(ip),
    role: role || "user",
    source: source || "socket",
    at: Date.now(),
  });
  if (state.events.length > 50) state.events.length = 50;
  io.emit("state", snapshot()); // ← 关键：把最新状态推给所有在线页面
  return state.totalClicks;
}

io.on("connection", (socket) => {
  const ip = normIp(socket.handshake.address);

  socket.on("join", (info = {}) => {
    state.sessions.set(socket.id, {
      id: info.id || socket.id.slice(0, 6),
      name: info.name || "",
      role: info.role === "admin" ? "admin" : "user",
      clicks: 0,
      ip,
      joinedAt: Date.now(),
    });
    io.emit("state", snapshot());
  });

  socket.on("click", (payload = {}) => {
    const s = state.sessions.get(socket.id);
    if (s) s.clicks += 1;
    recordClick({
      name: (s && s.name) || payload.name,
      ip,
      role: s ? s.role : "user",
      source: "socket",
    });
  });

  socket.on("disconnect", () => {
    state.sessions.delete(socket.id);
    io.emit("state", snapshot());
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
  console.log("  ✅ 实时演示已启动");
  console.log("");
  console.log("  用户端（手机/电脑都能开）:");
  console.log(`    本机   http://localhost:${PORT}/`);
  for (const ip of lan) console.log(`    局域网 http://${ip}:${PORT}/`);
  console.log("");
  console.log("  管理端（你自己看）:");
  console.log(`    本机   http://localhost:${PORT}/admin`);
  for (const ip of lan) console.log(`    局域网 http://${ip}:${PORT}/admin`);
  console.log("");
});