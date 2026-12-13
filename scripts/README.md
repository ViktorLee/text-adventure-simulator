# 服务与开发工具

[首页](../README.md) · [客户端](../src/README.md) · [检查入口](../tests/README.md)

| 方向 | 入口与去向 |
| --- | --- |
| 启动本地游戏 | [启动器](start-local-game.ps1) → [本地 HTTP 服务](ai-bridge.mjs)。本机偏好与连接信息分开保存 |
| 从分享链接获取 | [开发工具](external-pull.mjs) → [格式适配目录](external/) → [世界包导入器](import-external-world.mjs) |
| 从文件导入 | [资料库](library-manager.mjs) → 同一导入器 → [WorldIR 编译](external/world-ir-compiler.mjs) → [WorldPackage](world-package.mjs)。编译器仍在生产路径 |
| 保存和恢复 | [资料库](library-manager.mjs) 处理世界与存档目录，[叙事归档](narrative-archive.mjs) 处理正文分支与重写 |
| 发起模型请求 | [DM](dm-director.mjs) 与 [叙事、辅助请求](ai-narrative-smoke.mjs) 由本地服务调用。后者也是生产模块 |
| 构建 | [发布白名单](build-release.mjs) 分开玩家与开发包。新生产模块必须能在发行目录解析 |

本地下载、账号资料和自动生成的包不进入开发夹具。更完整的模块职责见 [导航图](../docs/tas/TAS_REPOSITORY_MAP.md)。
