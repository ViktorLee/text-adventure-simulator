# Text Adventure Simulator

External世界 的本地文字冒险 RPG 与 Codex 协作台。应用负责承载游玩界面和本地资料，Codex 负责 DM 推理、剧情推进与阶段整理。

本文件只提供稳定入口和启动方式，不记录会随版本变化的 UI 细节。

## 文档入口

- [`CHANGELOG.md`](./CHANGELOG.md)：当前产品版本、界面行为和历史变化。
- [`docs/PROJECT_BRIEF.md`](./docs/PROJECT_BRIEF.md)：项目目标、范围、原则、路线和暂缓事项。
- [`docs/NARRATIVE_STYLE_GUIDE.md`](./docs/NARRATIVE_STYLE_GUIDE.md)：剧情正文、对白、回合结构和 AI 叙事输出的强制准则。
- [`docs/TASK_GENERATION_SPEC.md`](./docs/TASK_GENERATION_SPEC.md)：任务生成、运行、状态生命周期、信息揭示和自动验收的强制规范。
- [`docs/AI_NARRATIVE_TESTING.md`](./docs/AI_NARRATIVE_TESTING.md)：独立测试真实语言模型叙事质量与结构输出的本地烟雾测试。
- [`AGENTS.md`](./AGENTS.md)：Codex 协作规则、开发规则和文档职责。
- [`sessions/README.md`](./sessions/README.md)：游玩会话目录与记录规范。
- [`SDL.md`](./SDL.md)：SDL-MCP 工作流、服务脚本和恢复规则。
- [`src/assets/README.md`](./src/assets/README.md)：视觉素材命名与接入约定。
- [`docs/external-reference/README.md`](./docs/external-reference/README.md)：External V35 产品行为参考库，供后续功能设计与优化查阅。

## 本地启动

双击仓库根目录的 [`启动游戏.bat`](./启动游戏.bat)。启动器会复用已经运行的本地服务；服务未运行时会在后台启动，然后打开 `http://127.0.0.1:4173/index.html`。

4173 端口同时提供网页资源和本地 AI 叙事接口，因此无需再分别启动静态预览服务器与 4317 桥接服务。直接双击 `src/index.html` 也能连接已经运行的 4173 服务；浏览器自身无法从 `file://` 页面启动后台进程。

需要查看服务输出时，日志位于 `.cache/local-service/`。命令行启动方式为：

```powershell
node scripts/ai-bridge.mjs
```

## Git 历史

每个产品版本对应一个 Git 提交和同名标签。查看当前版本及历史时直接查询仓库，不在 README 中维护固定版本号：

```powershell
git status --short
git log --oneline --decorate
git tag --sort=v:refname
git describe --tags --abbrev=0
git show <tag>:src/index.html
```

发布流程和版本同步要求以 [`AGENTS.md`](./AGENTS.md) 与 [`CHANGELOG.md`](./CHANGELOG.md) 为准。
