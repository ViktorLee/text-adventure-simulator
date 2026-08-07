# 03 — Session v2 and Migration

> 前置：任务 02A Atomic Guard MVP 已通过。

## 目标

实现动态实例、权威 revision、正史/任务容器和 v1→v2 迁移，保留旧存档备份和冲突报告。

## 必读

- `docs/engineering/04_SAVE_MIGRATION.md`
- Session v2 Schema
- `src/session-runtime.js`、`scripts/library-manager.mjs` 的存档读写路径

## 允许修改

- `src/runtime/session-v2.js`
- `src/runtime/migration-runtime.js`
- `src/session-runtime.js` façade
- 存档管理和迁移测试

## 禁止

- 不实现 StateOp 业务
- 不从旧 settlements 猜状态
- 不静默修正正史冲突
- 不删除旧存档

## 实施步骤

1. 创建/normalize/validate v2。
2. 动态 actor instance 与模板 ID 分离。
3. 实现 v1 migration 和 report。
4. 存档写入 temp + verified rename。
5. 旧世界 hash 差异进入 compatibility flow。
6. 修复 areaId/summary 合成边界。

## 必须新增或冻结的测试

- 最小 v1 round-trip。
- corrupted location fixture。
- hard fact vs old narrative conflict。
- 重复迁移幂等。
- 写入中断保留原文件。

## 阶段门禁

全量 Node tests + migration suite + fixture parse；旧存档手工副本试载。

## 阶段出口

v2 存档可创建、迁移、保存、重载；冲突可见且没有数据静默丢失。

## 建议提交

1. `feat: add session-v2 model`
2. `feat: migrate v1 saves with reports`
3. `test: cover migration conflicts and rollback`
4. `refactor: delegate session facade to v2`
