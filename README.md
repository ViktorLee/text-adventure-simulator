# Text Adventure Simulator

External世界 的本地文字冒险 RPG 与 Codex 协作台。应用承载游玩界面和本地资料，Codex 负责 DM 推理、剧情推进与阶段整理。

## 启动

双击根目录的 [`启动游戏.bat`](./启动游戏.bat)。启动器会复用或后台启动本地服务，并打开 `http://127.0.0.1:4173/index.html`。

命令行启动：

```powershell
node scripts/ai-bridge.mjs
```

`worlds/` 保存本地世界包，`saves/` 保存本地会话资料；两者都属于用户数据，不受 Git 跟踪。资料库通过同一服务导入 External JSON、管理世界与存档。服务日志位于 `.cache/local-service/`。

## 游戏语言

进入世界时选择优先阅读的主要语言。正文以世界原语言生成，按需提供实时译文；例如英文世界选择中文时，中文在前、英文在下，关闭双语仍显示中文。新游戏直接进入角色选择，无需等待世界包翻译。当前优先保障正文实时双语，世界名称、人名、地名和资料说明暂时保留原文，其他内容的翻译以后再处理。界面语言仍由显示设置独立控制。

## 项目入口

- [`docs/README.md`](./docs/README.md)：完整文档索引，区分当前权威、专题规范、参考资料与历史归档。
- [`docs/tas/README.md`](./docs/tas/README.md)：当前动态项目权威入口。
- [`CHANGELOG.md`](./CHANGELOG.md)：正式产品版本与发布历史。
- [`AGENTS.md`](./AGENTS.md)：Codex 启动与任务路由。

每个正式版本对应 Git 提交和同名标签。当前版本与精确源码历史以实时 Git 为准。
