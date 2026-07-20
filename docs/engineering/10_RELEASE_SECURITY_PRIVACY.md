# 发布、安全与隐私规范

## 1. 当前问题

`v0.8.0` 工作目录 ZIP 不是清洁发行物，包含 Git 元数据、本地配置、缓存、存档、世界包和 `.private`。`CHANGELOG.md` 中还出现私人图片说明。这种“压缩整个仓库目录”的发布方式必须停止。

## 2. 立即措施

- 停止继续分发当前 ZIP。
- 从 `CHANGELOG.md` 删除私人说明；产品 Changelog 只写产品行为。
- 检查远端 Git 是否已经包含私人文字；若公开，提交隐私事件决策。
- `.private` 文件虽然被 ignore，但已进入 ZIP；确认分发范围并删除公开副本。
- 审查 `.env.local`，即使当前只有非密钥配置，也永远不进入发行物。

## 3. 清洁发布树

发行物使用 allowlist，从 `git archive` 或受控 staging 生成。默认只包含：

```text
README.md
CHANGELOG.md
AGENTS.md（若面向开发者发行；玩家包可排除）
SDL.md（开发者包）
docs/（按发行类型）
schemas/
scripts/（运行必需部分）
src/
tests/（开发者包）
启动游戏.bat
.env.example
```

明确禁止：

```text
.git .cache .private .env.local saves sessions(实际会话) worlds node_modules *.log *.zip
```

## 4. 两类发行物

- Player package：只含运行必需文件、示例配置和说明。
- Developer source package：含测试、工程文档和 Git 之外的源码；仍不含本地数据。

文件名和版本由发布脚本统一生成，不能手工拖拽整个目录。

## 5. 自动门禁

发布任务必须：

1. 在空 staging 目录构建；
2. 运行 `check-release-tree.mjs`；
3. 启动 staging 中的服务；
4. 运行全量测试和最小 E2E；
5. 检查可见版本、缓存参数和标签一致；
6. 列出 ZIP 内容供人工复核；
7. 生成 SHA-256。

## 6. Git 历史清理

是否改写公开历史是高风险决定，不能由 Codex 自动执行。先确认：

- 远端是否公开；
- 是否有人已克隆；
- 私人内容只在当前提交还是更早；
- 删除普通提交是否足够；
- 是否需要 `git filter-repo` 和强推。

任何历史清理前建立离线镜像备份，并让用户明确批准命令。
