# 14 — Final Migration and Release Gate

## 目标

完成旧存档批量迁移验证、独立审计、清洁发行和版本收口。

## 必读

- 所有 engineering docs
- release/privacy spec
- decision log
- all task reports

## 允许修改

- 迁移工具、release scripts、版本号、Changelog（产品变化）
- 最终 docs

## 禁止

- 不在最后阶段顺手新增玩法
- 不跳过未关闭的 P0/P1
- 不自动改写历史

## 实施步骤

1. 收集每阶段出口证据。
2. 对匿名旧存档样本批量 dry-run。
3. 新 Codex 对话做独立架构/diff/测试审查。
4. 全量 Node + E2E + long-run + release staging。
5. 构建 Player/Developer 包。
6. 版本号、标签和 Changelog 由用户确认后处理。

## 必须新增或冻结的测试

- 所有 A01–A15。
- migration rollback。
- clean checkout build。
- release tree scan。
- 安装包解压启动。

## 阶段门禁

所有测试门禁；零 blocker；已知非阻断问题有明确延期记录。

## 阶段出口

用户拿到可审核的发布候选、迁移报告、SHA-256 和回滚说明；是否发布由用户最后确认。

## 建议提交

1. `test: complete runtime-v2 release gate`
2. `docs: finalize migration and operator guide`
3. `release: vX.Y.Z`（仅用户批准后）
