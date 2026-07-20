# 01 — Release Hygiene and Privacy

## 目标

停止把整个工作目录当发行包，移除产品文档中的私人内容，建立 allowlist staging 和自动扫描。

## 必读

- `docs/engineering/10_RELEASE_SECURITY_PRIVACY.md`
- `.gitignore`、`CHANGELOG.md`、启动脚本和现有发布规则

## 允许修改

- `CHANGELOG.md`
- 发布脚本、release 测试、`.gitignore` 和文档
- 不涉及运行时玩法的版本显示

## 禁止

- 未经用户确认不重写 Git 历史或强推
- 不读取/复制 `.private` 内容到测试
- 不自动发布 v0.8.1

## 实施步骤

1. 删除 Changelog 私人段落并记录隐私修复，不复述其内容。
2. 增加 clean staging 构建脚本，分 Player/Developer 包。
3. 使用 allowlist，不靠不断追加 denylist。
4. 增加 release tree 扫描。
5. 生成历史清理决策报告，等待用户决定远端处理。

## 必须新增或冻结的测试

- staging 不含禁止目录。
- 启动脚本中文名在 ZIP round-trip 后仍正确。
- 构建产物中无绝对路径和私人关键词。

## 阶段门禁

`node --test`
`node scripts/spec/check-release-tree.mjs <temporary-staging>`
解压构建的 ZIP 后再次扫描并启动服务。

## 阶段出口

可以从干净 checkout 生成可运行的两类发行物；当前工作目录 ZIP 被明确废弃。

## 建议提交

1. `security: remove private release metadata`
2. `build: add allowlisted release staging`
3. `test: gate release tree contents`
