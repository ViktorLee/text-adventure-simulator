# Runtime v2 Migration Operator Guide

## 迁移前

1. 保留整个 `sessions/` 目录的外部副本。
2. 运行 `node scripts/refactor/migration-dry-run.mjs --json`，确认固定样本仍为 2 ready、1 blocked，且 `writesPerformed` 为 `false`。
3. 运行 `node scripts/refactor/check-stage.mjs --task=14 --milestone`。
4. 确认工作区干净，并记录当前提交 SHA。

## 正式迁移

从资料库加载 v1 文件存档时，服务调用 `POST /library/saves/:id/migrate-v2`。每个存档依次执行：

1. 以排他方式创建 `game-state.json.v1-backup-<timestamp>`。
2. 解析原文件并生成确定性的 Session v2 与 compatibility/migration reports。
3. 写入 `diagnostic-tmp`，重新读取并完成 schema 验证。
4. 将原文件移动到 `rollback-v1`，再将已验证临时文件 rename 为正式文件。
5. 提交成功后清理 rollback 文件；独立 v1 backup 继续保留。

迁移报告为 `blocked` 时停止游玩并处理 conflicts。warnings 保留在报告中，不会被静默丢弃。

## 故障恢复

- `not-committed`：正式文件仍是 v1，保留 backup 与诊断临时文件后排查，再重试。
- `committed`：正式文件已是验证通过的 v2；清理警告会给出残留 rollback 文件名，可在核对哈希后人工归档。
- `rollback-required`：停止服务。使用错误对象列出的 `recoveryPaths`，先复制全部候选文件，再以 `v1-backup` 恢复 `game-state.json`。
- 不覆盖现有 backup，不手工编辑迁移中的 JSON，不批量删除 `diagnostic-tmp` 或 `rollback-v1`。

恢复后重新启动服务，读取存档并运行 Session schema 验证。任何 unresolved actor/location/template conflict 都保持只读阻断，交由人工映射。

## 发布收口

从干净检出构建 Player 和 Developer 包，记录 ZIP SHA-256，解压后运行隐私扫描和服务启动检查。正式版本号、Changelog、发布提交、标签与 main 合并都需要用户明确确认。
