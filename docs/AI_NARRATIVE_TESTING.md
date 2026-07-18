# AI 叙事烟雾测试

本工具用于在接入游戏回合前，独立比较语言模型的中文叙事质量、结构服从与响应速度。它只生成候选正文，不修改游戏状态。设置中的“AI 引擎”页提供桥接状态、模型配置、当前进程用量和真实生成测试。它可以复用本机 Codex 已保存的 ChatGPT 登录，ChatGPT Plus 用户无需另购 API 或提供密钥；为避免误耗额度，必须显式选择后端。

## 当前范围

- 默认通过本机 `codex exec` 调用 Codex，使用当前 ChatGPT/Codex 套餐额度；
- 可选使用 OpenAI-compatible Chat Completions 供应商；
- 内置购物、闲聊、旅行和战斗四个固定场景；
- 要求模型返回 `narration` / `dialogue` 块及事实证据引用；
- 在本地验证块结构、角色范围和必要事实引用；
- 把完整结果保存在 `.cache/ai-tests/`，方便比较模型与提示版本。

## 直接运行（ChatGPT 登录）

先确认 Codex CLI 已登录：

```powershell
codex login status
```

若确定要消耗 Codex 套餐额度进行测试，先复制 `.env.example` 为 `.env.local` 并显式设置 `AI_BACKEND=codex`。Windows 应用商店版的 `codex` 命令无法直接执行时，测试器会自动使用 Codex App 管理的本地 CLI，也可以显式指定：

```dotenv
AI_BACKEND=codex
AI_CODEX_PATH=C:\Users\你的用户名\.codex\.sandbox-bin\codex.exe
AI_TIMEOUT_MS=120000
```

`AI_MODEL` 可以留空，此时使用当前 Codex 默认模型。脚本以临时工作目录、只读沙箱和临时会话运行，不允许叙事模型检查或修改项目文件。

## 运行

查看场景：

```powershell
node scripts/ai-narrative-smoke.mjs --list
```

运行单个场景：

```powershell
node scripts/ai-narrative-smoke.mjs shopping
node scripts/ai-narrative-smoke.mjs conversation
node scripts/ai-narrative-smoke.mjs travel
node scripts/ai-narrative-smoke.mjs combat
```

依次运行全部场景：

```powershell
node scripts/ai-narrative-smoke.mjs --all
```

每次调用会消耗 ChatGPT 套餐中的 Codex 使用额度，并受套餐速率限制。报告保存在 `.cache/ai-tests/`。

## 本地游戏与测试接口

双击仓库根目录的 `启动游戏.bat`，即可启动只监听本机的统一服务并打开游戏。命令行方式为：

```powershell
node scripts/ai-bridge.mjs
```

默认地址为 `http://127.0.0.1:4173`。同一服务负责托管 `src/` 网页资源，并提供：

- `GET /health`：查看后端配置、服务默认模型、最近一次实际请求模型和忙碌状态，不调用模型；
- `GET /models`：读取当前允许的测试模型、默认推理级别和支持范围，不调用模型；
- `GET /scenarios`：列出固定烟雾测试场景，不调用模型；
- `GET /usage`：读取本次桥接进程的请求数、Token 总量、平均耗时和最近一次请求，不调用模型；
- `POST /service/ai/start`：启用 AI 叙事调用；
- `POST /service/ai/stop`：停止接受新的 AI 叙事调用，网页与状态接口继续运行；
- `POST /service/shutdown`：结束统一的本地游戏与 AI 服务；
- `POST /narrate`：提交固定场景或完整简报，并携带 `model` 与 `reasoningEffort`，调用一次 Codex 后返回结构化草稿与可播放正文。

当前白名单来自本机 Codex 模型目录：GPT-5.6 Sol、Terra、Luna 与 GPT-5.5。“AI 引擎”页会从桥接服务刷新模型和场景目录，保存模型与推理级别，并把它们附加到下一次请求；服务端会拒绝模型不支持的组合，例如 GPT-5.5 + `ultra`。用量统计只代表当前桥接进程已经实际执行的请求，不冒充账号剩余额度或订阅配额。

统一服务只监听本机，只接受 `localhost` / `127.0.0.1` 浏览器来源以及本地文件页，同时只允许一个模型请求运行。重复点击会返回 HTTP 429，不会排队追加 Codex 消耗。它当前使用稳定的 `codex exec` 临时会话；确认延迟与输出质量后，再评估是否值得换成实验性的持久 `codex app-server`。

“AI 引擎”页的启动与关闭按钮控制 AI 调用开关；关闭后仍可继续浏览游戏和查看设置。“离开游戏”会关闭统一服务并退出当前页面。SDL-MCP 作为 Codex 开发基础服务独立运行，不随游戏退出。

## 可选 API 后端

只有比较其他模型供应商时才需要 API 配置。复制 `.env.example` 为 `.env.local`，设置 `AI_BACKEND=api`，再填写供应商的完整 Chat Completions 地址、密钥和模型 ID。`.env.local` 已被 Git 忽略，脚本不会打印或保存密钥。

## 进入游戏前的验收

至少重复运行同一场景数次，并记录：

- 玩家行动是否自然进入第一段；
- 正文是否呈现连续场景，而非逐条扩写 `requiredFacts`；
- 人物对白是否具有即时欲望和关系感；
- 环境是否参与动作与后果；
- 是否停在指定的玩家决策边界；
- 原始候选结构通过率、重试率、耗时和用量。

烟雾测试达到稳定质量后，再把相同的 `NarrativeBrief → NarrativeDraft` 契约接入现有 `planTurn` 与播放流程。浏览器只访问本地桥接端点；桥接服务托管 Codex 进程，浏览器无法接触 Codex 登录凭据。需要低延迟和连续线程时，再从逐次调用的 `codex exec` 升级为实验性的 `codex app-server`。
