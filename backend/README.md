# 乡音 · 方言收藏馆 — 后端服务

`endangered-dialect-frontend` 配套的独立 API 服务：只提供 JSON 接口与模拟文件存储，不渲染页面。
前端通过 `next.config.ts` 中的 rewrite 把 `/api/*` 代理到本服务（默认端口 3001）。

## 技术栈

- Next.js 16 Route Handlers（App Router）+ TypeScript
- Zod 请求校验、统一错误契约
- jose（JWT 会话 Cookie）+ bcryptjs（密码哈希）
- 进程内数据库（`MemoryDatabase`）与对象存储（`MemoryStorage`），数据变更同步落盘到 `.data/`：接口已按可替换实现抽象，重启后数据保留

## 快速开始

要求 Node.js ≥ 20.9。

```bash
npm install
cp .env.example .env.local   # 填入 JWT_SECRET 等必填项
npm run dev -- -p 3001       # 启动 API（前端 rewrite 默认指向 3001）
```

其他脚本：

```bash
npm run typecheck    # tsc --noEmit
npm run seed:pack    # 导入 dialect-seeds-pack 开源方言音频种子（需先停止后端）
npm run test:e2e     # next build 后以 3100 端口启动，跑完整链路黑盒测试
```

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `JWT_SECRET` | 是 | 会话 JWT 签名密钥，至少 32 个字符 |
| `SITE_URL` | 是 | 前端站点地址，用于同源校验与存储 URL 生成，例如 `http://localhost:3000` |
| `DATA_DIR` | 否 | 数据持久化目录，默认 `<项目根目录>/.data`；测试时可指向临时目录隔离数据 |
| `SEED_REVIEWER_USERNAME` | 否 | 预置审核员用户名（3–20 位）；与密码同时配置时启动时自动创建 |
| `SEED_REVIEWER_PASSWORD` | 否 | 预置审核员密码（8–72 位） |
| `SEED_PACK_DIR` | 否 | 开源方言种子包目录，默认 `../dialect-seeds-pack/seeds`；仅 `npm run seed:pack` 使用 |

## 预置数据

启动时播种：

- 34 个省级行政区（`mapKey` 与中文名一致，匹配前端中国省级地图 GeoJSON）
- 5 个预置方言选项：闽南语、粤语、吴语、北京官话、客家话
- 可选审核员账号（由 `SEED_REVIEWER_*` 决定）

按当前设计不预置收藏品；演示内容需通过投稿 → 审核发布产生。

### 导入开源方言种子包

仓库不提交音频二进制。将 `dialect-seeds-pack` 放在后端同级目录，或用 `SEED_PACK_DIR` 指向其 `seeds` 目录，然后执行：

```bash
npm run seed:pack
```

脚本会以幂等方式导入 `dialect-samples.json` 中的 6 条开源录音：

- 缺少的方言选项（北京官话、客家话）自动补建
- 创建不可登录的系统归档账号 `seed_archive`（公开署名仍为匿名）
- 音频写入私有区并复制到公开区，条目以 `published + public` 状态落库，`featured` 沿用清单
- 已导入的条目重复执行时跳过；需重启后端以重新加载内存快照

## 数据持久化

所有业务数据默认写入 `.data/`（可用 `DATA_DIR` 覆盖），进程重启后自动恢复：

```
.data/
├── db.json                 # 账号、语言、地区、投稿、审核日志的完整快照
└── storage/
    ├── manifest.json       # 对象键 → MIME / 大小索引
    ├── private-uploads/    # 私有区媒体（投稿原文件）
    └── public-media/       # 公开区媒体（已发布复制件）
```

- 数据库：每次业务写入同步重写 `db.json`（先写 `.tmp` 再原子重命名）；事务内的多次写入合并为一次落盘，事务回滚后同样按回滚结果落盘。
- 上传文件：写入私有区的同时同步落盘；发布复制、撤回删除同样写穿，`manifest.json` 随对象变化更新。
- 启动顺序：优先读取快照恢复；若 `db.json` 缺失或损坏，损坏文件备份为 `db.json.corrupt-{时间戳}` 后按空库重新播种，避免静默丢数据。
- 恢复后仍会补建 `SEED_REVIEWER_*` 配置的审核员账号，保证审核后台可登录。
- 上传 / 下载签名令牌只存内存，重启前签发的临时 URL 会失效，需重新签发。
- 清空演示数据：停止服务后删除 `.data/` 目录即可。

## 接口一览

成功响应直接返回数据体；失败统一为 `{ error: { code, message, fields? } }`。

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | 注册（用户名仅字母数字下划线，3–20 位；密码 8–72 位） |
| POST | `/api/auth/login` | 公开 | 登录，下发 `xy_session` Cookie（7 天） |
| POST | `/api/auth/logout` | 登录 | 退出登录，清除会话（204） |
| GET | `/api/me` | 登录 | 当前用户信息 |
| GET | `/api/home` | 公开 | 首页数据（精选、最新、统计） |
| GET | `/api/collections` | 公开 | 收藏馆列表，参数 `q/type/languageId/regionId/sort/page/limit` |
| GET | `/api/collections/:id` | 公开 | 收藏品详情（含字幕、释义、文化背景、相关推荐） |
| GET | `/api/languages?scope=public\|all` | 公开 | 方言选项（public 带条目计数） |
| GET | `/api/regions?scope=public\|all` | 公开 | 省级地区（public 带条目计数） |
| GET | `/api/map/regions` | 公开 | 地图聚合数据 |
| GET | `/api/map/overview` | 公开 | 地图概览统计 |
| POST | `/api/submissions` | 投稿者 | 创建投稿（引用已上传的私有媒体路径） |
| GET | `/api/submissions/:id` | 本人/审核员 | 投稿详情（含审核记录） |
| PATCH | `/api/submissions/:id` | 本人 | 退回后修改并重提 |
| POST | `/api/submissions/:id/withdraw` | 本人 | 撤回投稿 |
| GET | `/api/my-submissions?status=&page=&limit=` | 投稿者 | 我的投稿列表 |
| GET | `/api/review/submissions?status=&sort=&page=&limit=` | 审核员 | 审核列表（默认 `status=pending&sort=oldest`） |
| GET | `/api/review/submissions/:id` | 审核员 | 审核详情 |
| POST | `/api/review/submissions/:id/publish` | 审核员 | 发布，私有媒体复制到公开区 |
| POST | `/api/review/submissions/:id/return` | 审核员 | 退回补改，`reason` 5–500 字 |
| POST | `/api/uploads/sign` | 投稿者 | 签发音频 / 主视觉私有区上传地址 |
| PUT | `/api/mock-storage/upload/:token` | 令牌 | 模拟签名直传目标（演示存储实现） |
| GET | `/api/mock-storage/public/:key` | 公开 | 已发布媒体匿名读取 |
| GET | `/api/mock-storage/private/:token` | 令牌 | 私有媒体临时预览（10 分钟） |

通用分页：`page` 默认 1，`limit` 默认 12、最大 50；列表返回 `{ items, total, page, limit }`。

## 内容状态机

```
pending ──发布──▶ published
   │                  │
   └──退回──▶ needs_changes ──修改重提──▶ pending

pending / needs_changes / published 均可撤回 → withdrawn（终态）
```

- 仅 `published + public` 的条目对外可见（列表、详情、地图、首页）。
- 审核动作写入只追加的审核日志；退回必须填写原因。
- 发布时把私有桶媒体复制到公开桶；撤回时删除公开媒体，旧链接立即 404。

## 上传流程

1. `POST /api/uploads/sign` 提交文件名、MIME 与字节数，返回 `{ path, uploadUrl, token }`。
2. 将文件二进制 `PUT` 到 `uploadUrl`（当前实现即 `/api/mock-storage/upload/{token}`，文件同时落盘）。
3. 创建 / 修改投稿时只引用 `path`；服务端二次核验归属目录、对象存在性、格式与大小。
4. 发布时由服务端复制到公开桶，生成 `publicAudioUrl` / `publicVisualUrl`。

媒体限制：

| 类别 | 允许格式 | 上限 |
| --- | --- | --- |
| 音频 | mp3 / m4a / wav | 30 MB |
| 图片 | jpg / jpeg / png / webp | 8 MB |
| 视频 | mp4 / webm | 50 MB |

路径规则：私有对象必须位于 `{userId}/audio/` 或 `{userId}/visual/` 下，文件名由服务端生成 UUID；发布后公开键为 `items/{itemId}/audio.{ext}` 与 `items/{itemId}/visual.{ext}`。

## 登录限流

同一 IP + 用户名 15 分钟内最多 10 次失败，超出返回 429 `RATE_LIMITED`；登录成功清零。

## 目录结构

```
app/api/**/route.ts          路由层：鉴权、校验、响应（业务逻辑在 lib/services）
lib/db/memory/*              进程内数据库实现与种子数据
lib/db/snapshot.ts           数据库快照的原子读写
lib/storage/*                存储网关、内存实现（含落盘恢复）、上传签名、发布复制
lib/services/*               认证、投稿、审核、公开浏览的领域逻辑与投影
lib/validation/*             Zod 请求校验
lib/http/*                   路由包装、统一错误与响应格式
scripts/e2e.ts               全链路黑盒测试（含重启持久化校验）
```

## 已知限制

- 数据以 JSON 快照 + 文件目录方式落盘，面向单进程 / 单实例演示；多实例并发写同一 `DATA_DIR` 不受保护，正式部署应替换为真实数据库与对象存储。
- 快照在每次写入时全量重写，适合当前数据量；数据规模增长后需改为增量或数据库方案。
- `mock-storage` 路由为签名直传 / 读取模拟，接入真实对象存储后连同该目录一并移除。