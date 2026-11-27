# 实时点击演示（Realtime Demo）

用户点一下按钮，管理端页面**立刻**看到数字变化、来客 IP、点击时间。

同一份前端代码，支持两种运行方式：

| 方式 | 适用场景 | 常驻 | 费用 |
|---|---|---|---|
| **本地 Node** | 开发调试、局域网演示 | 否 | 0 |
| **Cloudflare Workers** | 正式上线 | 是（不休眠） | 0（免费额度） |

## 本地运行

```bash
npm install
npm start
```

- 用户端：http://localhost:4000/
- 管理端：http://localhost:4000/admin
- 手机访问：`http://<局域网IP>:4000/`（需连同一 WiFi）

验证链路：

```bash
npm run test:ws
```

## 部署到 Cloudflare Workers（免费、无需信用卡）

```bash
# 1. 登录（浏览器里点 Allow）
npx wrangler login

# 2. 部署
npm run deploy
```

部署成功后会输出你的网址：

```
https://realtime-demo.<你的子域>.workers.dev/
https://realtime-demo.<你的子域>.workers.dev/admin
```

本地模拟线上环境（不用登录、不产生费用）：

```bash
npm run dev:worker     # http://127.0.0.1:8787
```

## 技术架构

```
用户端页面 ──WebSocket──┐
                        ├─→ Durable Object（唯一实例，持有全部连接 + 状态）
管理端页面 ──WebSocket──┘         │
                                  └─→ Storage（持久化，休眠后不丢）
```

| 层 | 本地 | Cloudflare |
|---|---|---|
| HTTP 服务器 | Express | Worker fetch |
| WebSocket | `ws` 库 | Durable Object `acceptWebSocket` |
| 状态存储 | 进程内存 | Durable Object Storage（SQLite） |

**为什么不能用 Socket.IO**：Workers 是无服务器环境，无法常驻 Node 进程，Socket.IO 依赖的 Engine.IO 长连接 + 服务端实例不成立。所以改用原生 WebSocket + Durable Objects——后者天然是「单个实例hold住所有连接」，正好是广播场景。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/state` | 当前完整状态（JSON） |
| POST | `/api/click` | 模拟一次点击（命令行测试用） |
| WS | `/ws` | 页面使用，JSON 文本帧 |

WebSocket 协议：

```
客户端 → 服务端: {"type":"join","id":"abc","name":"张三","role":"user"}
                 {"type":"click","name":"张三"}
服务端 → 客户端: {"type":"state","totalClicks":5,"online":2,"events":[...],"sessions":[...]}
```

## 文件结构

```
realtime-demo/
├── server.js          # 本地 Node 服务（Express + ws）
├── worker/index.js    # Cloudflare Worker + Durable Object
├── wrangler.toml      # Worker 配置
├── public/
│   ├── index.html     # 用户端
│   └── admin.html     # 管理端
└── test-client.js     # WebSocket 测试脚本
```

## 已知限制

- 数据存在 Durable Object 里，重新部署不会丢；但演示用途没做「重置」接口
- 免费额度：10 万请求/天、Durable Object 有独立的时长与存储配额
- 没有鉴权，`/admin` 任何人都能打开（演示够用，正式项目要加密码）