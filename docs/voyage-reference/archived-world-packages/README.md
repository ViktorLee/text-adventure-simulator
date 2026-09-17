# Voyage 旧版世界包归档

本目录统一保存被当前版本替换的 Voyage 世界导出，只用于 provenance、历史差异与既有测试复核。它们不参与当前验收输入选择；原始 JSON 内容保持不变。

Larion 的 `20260722` 与 `20260726` payload byte-identical，SHA-256 均为 `80e6b39b73291b12f692432109578b540b470e6816a1807acdc108b838d229ff`，两个版本名继续保留。`20260822` 的 SHA-256 为 `aaafa273b29f519e8710f989131b51f066bcfb19c8171504ddc3f9a575d7fd27`；`20260828` 的 SHA-256 为 `448b026b963a27d2ab24b295498fdc60c642ce13567d72fb5a5de129be4c4cce`。

`custom-world-larion-20260810.json` 与 `custom-world-larion-20260815.json` 保留早期研究采用的稳定 repo filename；`official-world-larion-legacy-undated.json` 对应原始无日期文件 `Official World - Larion.json`。`custom-world-dc-x-marvel-20260815.json` 已由 `20260822` 替换。`historical-default-v35-export.json` 与 `historical-default-world-20260722.json` 保留既有历史测试与差异证据。

`custom-world-dnd-de-20260722.json` 已由 2026-09-17 V36 导出替换；旧版 SHA-256 保持 `e4ef3377c6ebca4bf1b81dd64d15c36b998fe31930616394ff2c447d38733437`。

当前世界包位于 [`../world-packages/`](../world-packages/README.md)。新增当前版本时，先验证格式、敏感字段、hash 与真实导入链，再把同一逻辑世界的旧 current 文件移入本目录并同步所有引用。
