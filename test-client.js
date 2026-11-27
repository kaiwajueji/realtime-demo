/**
 * 测试客户端：模拟一个真实用户页面（原生 WebSocket）
 * 用法: node test-client.js [昵称] [ws地址]
 */
const WebSocket = require("ws");

const name = process.argv[2] || "测试用户";
const url = process.argv[3] || "ws://localhost:4000/ws";

const ws = new WebSocket(url);
const myId = "test-01";

ws.on("open", () => {
  console.log("✓ 已连接", url);
  ws.send(JSON.stringify({ type: "join", id: myId, role: "user", name }));
  setTimeout(() => {
    console.log("→ 模拟点击");
    ws.send(JSON.stringify({ type: "click", name }));
  }, 300);
});

ws.on("message", (raw) => {
  let msg;
  try {
    msg = JSON.parse(raw.toString());
  } catch {
    return;
  }
  if (msg.type !== "state") return;
  const me = msg.sessions.find((x) => x.id === myId && x.role === "user");
  if (me && me.clicks >= 1) {
    console.log(`✓ 收到广播: 总点击=${msg.totalClicks}  我的点击=${me.clicks}  在线=${msg.online}`);
    console.log("✓ 最近事件:", JSON.stringify(msg.events[0]));
    ws.close();
    process.exit(0);
  }
});

ws.on("error", (e) => {
  console.log("✗ 连接失败:", e.message);
  process.exit(1);
});

setTimeout(() => {
  console.log("✗ 超时: 没有收到预期广播");
  process.exit(1);
}, 8000);