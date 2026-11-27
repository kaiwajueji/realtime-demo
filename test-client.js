/**
 * 测试客户端：模拟一个真实用户页面
 * 用法: node test-client.js [昵称]
 */
const { io } = require("socket.io-client");

const name = process.argv[2] || "测试用户";
const socket = io("http://localhost:4000");

socket.on("connect", () => {
  console.log("✓ 已连接, socket id =", socket.id);
  socket.emit("join", { id: "test-01", role: "user", name });
  setTimeout(() => {
    console.log("→ 模拟点击");
    socket.emit("click", { name });
  }, 300);
});

let first = true;
socket.on("state", (s) => {
  const me = s.sessions.find((x) => x.sid === socket.id);
  if (first && me) {
    console.log("✓ join 生效, 会话:", JSON.stringify(me));
    first = false;
  }
  if (me && me.clicks >= 1) {
    console.log(`✓ 收到广播: 总点击=${s.totalClicks}  我的点击=${me.clicks}  在线=${s.online}`);
    console.log("✓ 最近事件:", JSON.stringify(s.events[0]));
    socket.close();
    process.exit(0);
  }
});

socket.on("disconnect", () => console.log("已断开"));

setTimeout(() => {
  console.log("✗ 超时: 没有收到预期广播");
  process.exit(1);
}, 6000);