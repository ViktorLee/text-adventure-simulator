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

发行物由 `scripts/build-release.mjs` 从 Git 索引中的显式 allowlist 复制到空 staging。目录名进入 allowlist 后，也只复制其中已进入 Git 索引的文件，避免未跟踪的本地文件混入。

Player package 只包含运行必需内容：

```text
README.md
CHANGELOG.md
src/
schemas/world-entity-v1.schema.json
schemas/world-package-manifest-v1.schema.json
scripts/ai-bridge.mjs
scripts/ai-narrative-smoke.mjs
scripts/import-external-world.mjs
scripts/library-manager.mjs
scripts/start-local-game.ps1
scripts/world-package.mjs
启动游戏.bat
```

Developer package 在 Player package 基础上加入 `.gitignore`、`AGENTS.md`、`CLAUDE.md`、`SDL.md`、`docs/`、Runtime v2 Schema、发布与规格脚本、`tasks/`、`templates/` 和 `tests/`。

明确禁止：

```text
.git .cache .private .env* saves sessions worlds node_modules dist *.log *.tmp *.bak *.zip
```

## 4. 两类发行物

- Player package：只含运行必需文件、示例配置和说明。
- Developer source package：含测试、工程文档和 Git 之外的源码；仍不含本地数据。

文件名和版本由发布脚本统一生成，不能手工拖拽整个目录。

构建命令：

```powershell
node scripts/build-release.mjs --type all --output dist/release
```

输出包含两类 ZIP 与对应 `.sha256`。构建器会扫描 staging、解压 ZIP 到新的临时目录、再次扫描、确认中文启动器仍存在，并从解压目录启动服务完成健康检查；成功后清理 staging，避免发布树副本干扰仓库测试。诊断时可显式传入 `--keep-staging`。

## 5. 自动门禁

发布任务必须：

1. 在空 staging 目录构建；
2. 运行 `check-release-tree.mjs`；
3. 生成 ZIP 并解压到新的临时目录；
4. 对解压树再次运行 `check-release-tree.mjs`；
5. 从解压树启动服务并检查 `/health`；
6. 运行全量测试和阶段门禁；
7. 列出两类发布树供人工复核；
8. 生成 SHA-256。

## 6. Git 历史清理

是否改写公开历史是高风险决定，不能由 Codex 自动执行。先确认：

- 远端是否公开；
- 是否有人已克隆；
- 私人内容只在当前提交还是更早；
- 删除普通提交是否足够；
- 是否需要 `git filter-repo` 和强推。

任何历史清理前建立离线镜像备份，并让用户明确批准命令。
