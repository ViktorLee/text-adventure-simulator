# Text Adventure Simulator

Text Adventure Simulator（TAS）是一个基于 Node.js 的文字冒险系统，采用本地 HTTP 服务和浏览器客户端。系统支持自然语言输入、回合制事件处理、世界包导入和本地存档。

## 运行环境

| 组件 | 要求 |
| --- | --- |
| 服务端 | Node.js 22.16 或更高版本，建议使用当前 LTS 版本 |
| 客户端 | 支持现代 JavaScript 的浏览器 |
| 模型服务 | 已登录的 Codex CLI 或配置完成的 API 后端 |

## 快速启动

在项目根目录执行以下命令。

```sh
node scripts/ai-bridge.mjs
```

访问 [http://127.0.0.1:4173/index.html](http://127.0.0.1:4173/index.html)。Windows 下也可运行 [启动游戏.bat](启动游戏.bat)。

1. 在设置中选择模型后端，配置叙事模型和辅助模型。
2. 在资料库中导入世界 JSON 文件。
3. 选择开场、角色和游戏语言，创建会话。

## 系统功能

| 模块 | 功能 |
| --- | --- |
| 世界管理 | JSON 导入、数据校验、版本管理和本地覆盖 |
| 角色与开场 | 预设角色、自定义角色、初始属性与物品、开场选择 |
| 回合处理 | 行动裁定、规则执行、战斗、任务进度和状态变更 |
| 叙事生成 | 结合场景、近期正文和长期记忆生成后续内容，支持正文重写 |
| 会话管理 | 本地保存、恢复、历史记录和回合用量统计 |
| 语言设置 | 界面语言、正文语言和资料翻译独立配置 |

## 配置与数据

| 路径 | 用途 |
| --- | --- |
| `.env.local` | 模型连接参数，字段见 [配置示例](.env.example) |
| `settings.json` | 本机应用设置 |
| `worlds/` | 已安装的世界及其本地配置 |
| `saves/` | 会话存档 |

自定义角色库使用浏览器本地存储。使用远程模型时，相关剧情和世界设定会随请求发送至所选服务。

## 开发

在项目根目录安装开发依赖并运行基础测试。

```sh
npm ci
node --test tests/dm-runtime.test.mjs tests/narrator-continuation.test.mjs
```

[游玩指南](docs/PLAYING.md) · [架构与目录](docs/tas/TAS_REPOSITORY_MAP.md) · [世界包规范](docs/specs/WORLD_PACKAGE_SPEC.md) · [测试说明](tests/README.md) · [更新记录](CHANGELOG.md)
