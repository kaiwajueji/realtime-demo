# 实时点击演示（Realtime Demo）

用户点一下按钮，管理端页面**立刻**看到数字变化、来客 IP、点击时间。

## 本地运行

```bash
npm install
npm start
```

- 用户端：http://localhost:4000/
- 管理端：http://localhost:4000/admin
- 手机访问：`http://<你电脑的局域网IP>:4000/`（需连同一 WiFi）

验证 WebSocket 链路：

```bash
npm run test:ws
```

## 技术栈

| 层 | 选择 |
|---|---|
| 服务器 | Node.js + Express |
| 实时通信 | Socket.IO（WebSocket，自动降级长轮询） |
| 前端 | 原生 HTML/CSS/JS，无构建步骤 |
| 数据 | **内存**，重启即清零（演示用） |

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/state` | 查看当前完整状态（JSON） |
| POST | `/api/click` | 模拟一次点击（命令行测试用） |
| WS | `join` / `click` | 页面实际使用的实时事件 |

## 部署到 Render（免费）

1. 把本项目推到 GitHub（见下方命令）
2. 打开 https://render.com 用 GitHub 账号登录
3. 点 **New +** → **Web Service** → 选择这个仓库
4. 填写：
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Plan**: `Free`
5. 点 **Create Web Service**，等 1~2 分钟
6. 拿到网址 `https://xxx.onrender.com`，`/admin` 就是管理端

> ⚠️ 免费套餐的实例**闲置 15 分钟后会休眠**，下次有人访问要等约 50 秒冷启动。
> WebSocket 在休眠恢复后会自动重连，页面不用手动刷新。

也可以直接用仓库里的 `render.yaml`：Render 支持 **Blueprint** 一键按文件创建。

## 部署到 Railway

1. https://railway.app 用 GitHub 登录
2. **New Project** → **Deploy from GitHub repo** → 选仓库
3. 自动识别 Node 项目，直接部署
4. **Settings → Networking → Generate Domain** 生成公网域名

## 推到 GitHub

```bash
cd D:\code\realtime-demo
git init
git add .
git commit -m "feat: 实时点击演示"
# 先在 GitHub 网页上新建一个空仓库，然后：
git remote add origin https://github.com/<你的用户名>/realtime-demo.git
git branch -M main
git push -u origin main
```

## 临时公网地址（不注册账号）

```bash
npx cloudflared tunnel --url http://localhost:4000
```

会输出一个 `https://xxx.trycloudflare.com` 地址，全世界都能访问。
**缺点**：你电脑关机就断，只适合临时演示。

## 想改成「真数据」需要做什么

1. 把内存状态换成 SQLite / PostgreSQL 持久化
2. 加用户认证（JWT / Session）
3. 加限流，防止被刷
4. 免费平台的休眠问题 → 换付费套餐或换平台