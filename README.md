# 乡音 · 方言收藏馆（Endangered Dialect Collection）

> 地方方言与濒危语言文化收藏、聆听、地理可视化及共建平台。

本项目采用前后端分离架构（基于 Next.js App Router + TypeScript），支持**全栈真实联调模式**与**前端独立演示模式**。

---

## 核心功能

* **水墨中国 3D 方言地图**：基于 Three.js 构建中国省级行政区伪 3D 水墨立体地图，支持省份下钻、方言谱系聚合统计与无障碍列表视图。
* **双语字幕音视频播放器**：支持音频/视频方言作品播放，配备时间轴双语字幕（方言原音转写 + 普通话对照）与关联推荐。
* **投稿与审核工作流**：完整的 `pending → published / needs_changes → withdrawn` 状态机，支持私有区签名直传、退回修改重提、撤回后公开资源即时失效。
* **私人藏馆与公开分享**：用户可将喜爱的方言藏品收入「我的藏馆」，一键切换公开/私密状态并生成分享链接（`/museum/view?username=...`）。
* **审核与管理后台**：提供全局数据概览、待审队列、藏品精选/下架、方言字典维护及用户角色/密码管理。

---

## 目录结构

```text
.
├── frontend/          # 前端应用（Next.js 16 + React 19 + Three.js）
│   ├── app/           # 页面路由（首页、地图、藏馆、投稿、审核、管理后台）
│   ├── components/    # 业务组件与水墨 UI 组件
│   ├── lib/           # API 客户端、Mock 演示引擎、Three.js 地图引擎
│   └── public/        # 中国地图 GeoJSON 与内置方言音视频/图片样本
└── backend/           # 后端 API 服务（Next.js Route Handlers + Zod + jose）
    ├── app/api/       # RESTful JSON 接口与模拟对象存储路由
    ├── lib/           # 领域服务、状态机、内存数据库与 .data/ 原子快照持久化
    └── scripts/       # 内置样本导入（seed:builtin）与全链路 E2E 测试（test:e2e）
```

---

## 快速开始（前后端联调模式）

要求 **Node.js ≥ 20.9**。

### 1. 启动后端服务（端口 `3001`）

```bash
cd backend
npm install
cp .env.example .env.local
```

编辑 `backend/.env.local`（至少将 `JWT_SECRET` 替换为 32 位以上随机字符串），然后导入内置的 36 条方言样本并启动服务：

```bash
npm run seed:builtin   # 导入 frontend/public/mock 中的 36 条方言音视频样本
npm run dev -- -p 3001
```

> 默认管理员/审核员账号由 `.env.local` 中的 `SEED_REVIEWER_USERNAME` / `SEED_REVIEWER_PASSWORD` 自动创建（`.env.example` 默认为 `admin` / `admin123`）。

### 2. 启动前端服务（端口 `3000`）

新开一个终端窗口：

```bash
cd frontend
npm install
cp .env.local.example .env.local   # 设置 NEXT_PUBLIC_API_MODE=http 与 BACKEND_URL=http://localhost:3001
npm run dev
```

打开浏览器访问 `http://localhost:3000` 即可体验完整前后端联调。

---

## 仅前端纯静态演示（Mock 模式）

如果只需快速预览交互与界面，无需启动后端，直接运行：

```bash
cd frontend
npm install
npm run dev
```

（未设置 `NEXT_PUBLIC_API_MODE=http` 时，前端自动启用内置 Mock 引擎与本地样本数据。）

---

## 质量校验与测试

```bash
# 后端类型检查与全链路 E2E 黑盒测试
cd backend
npm run typecheck
npm run test:e2e

# 前端类型检查与生产构建
cd frontend
npm run typecheck
npm run build
```
