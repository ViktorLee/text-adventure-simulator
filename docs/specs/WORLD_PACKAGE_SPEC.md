# 世界包与 External 转换规范

链接下载、组件输入、转换报告、刷新旧版与存档副本迁移见 [External 接入与进度迁移](EXTERNAL_COMPATIBILITY.md)。以下格式中的世界来源重组以规范化导出为边界。运行时仍存在由名称生成的 ID，新版在线包另存原始实体索引。

本文件定义 Text Adventure Simulator 的世界包格式，以及 External 世界导出转换成世界包的可重复流程。世界包负责稳定世界资料、规则、开场、生成指令和来源追踪；会话运行状态与存档另行管理。

## 1. 设计目标

- 世界资料按实体拆分，方便检索、局部修改和按需送入 GM 上下文。
- 每个实体使用稳定、带类型命名空间的 ID，名称只用于显示。
- 玩家可见摘要、GM 隐藏摘要、机制数据和实体引用分开保存。
- 原始 External 数据能够无损重组，任何字段都有可追溯来源。
- 手工修改与自动导入分层，刷新来源包时保留本地调整。
- 世界包中的 External 脚本只作为待转译数据保存，不直接执行。
- 新增 External 顶层字段时使用兼容区兜底，转换报告不得静默遗漏数据。

## 2. 目录职责

```text
worlds/<任意文件夹名>/
  manifest.json
  content/
    actors/
    automation/
    generation/
    geography/
    mechanics/
    narrative/
    rules/
    world/
  lore/
  prompts/
  indexes/
  provenance/
  reports/
  overrides/
```

世界目录名只是本地存储键，可以使用空格、中文或随时重命名。世界身份、显示名称和内容版本以包内 `manifest.json` 为准；资料库刷新时重新扫描 `worlds/` 的直接子目录，不要求目录名等于世界 ID。接口以目录名作为无歧义的访问键，同时兼容在世界 ID 唯一时按 ID 查找。

游戏仓库不内置世界包，`worlds/` 整体排除 Git 跟踪。官方、社区或个人世界包作为独立文件分发，导入后只存在于玩家本地资料库。

玩家在新建游戏中保存的自定义角色不写入世界包，也不属于 `overrides/`。浏览器将角色物化结果、创建选择与身份保存在独立本地角色目录，并以世界目录键建立显示关联；刷新、重新导入或删除世界包不会隐式删除玩家角色。世界包继续只拥有作者资料与规则。

- `content/`：从来源包规范化后的基础实体与设置。
- `lore/`：适合检索和直接送入 GM 上下文的长篇世界知识。
- `prompts/`：按 AI Task 拆分的世界级指令；平台公共规则始终拥有更高优先级。
- `indexes/`：实体、类型、文档、外部素材引用和文件哈希索引。
- `provenance/`：按 External 顶层分区保存的结构无损来源分片。
- `reports/`：字段覆盖、数量和验证结果。
- `overrides/`：不会在来源刷新时被覆盖的本地调整层。

## 3. 实体格式

规范化实体至少包含：

```text
id               带 kind 命名空间的稳定 ID
kind             realm、location、area、npc、skill 等实体类型
name             玩家或作者使用的显示名称
source           External 版本、顶层分区和来源 ID
visibility       初始已知、隐藏或未指定
content          玩家可见摘要与 GM 隐藏摘要
data             机制字段和类型专有字段
references       指向其他稳定实体 ID 的关系
```

地点内的 Area 被提升为独立实体。地点保存 `areaIds`，Area 保存父地点和路径引用，GM 可以只读取当前 Area 及其邻接对象。潜在 NPC 与玩家已经遭遇的场景角色仍属于不同的运行状态；世界包内的地点或 NPC 关系不直接授权界面显示人物。

角色实体可以在 `data.hardFacts` 中保存不可被身份标签覆盖的事实字符串，并在 `data.capabilities` 中显式提供 `canMove`、`canSpeak`、`canRespond` 三态能力。省略的能力保持未知；运行时也会从旧包公开摘要中明确写出的限制做兼容归一化。三个字段在所有世界中含义一致，世界包不能借此注册专用回合逻辑。

## 4. 覆盖层

手工修改使用与基础文件相同的相对路径放入 `overrides/`：

- JSON 使用 RFC 7396 JSON Merge Patch；
- Markdown 和其他文本使用完整替换；
- 基础层没有对应路径时，覆盖文件表示本地新增内容。

转换器使用 `--refresh` 更新既有世界时，会重建基础层并原样保留 `overrides/`。未来世界编辑器只写覆盖层，从而让来源更新、人工修订和 Git 差异保持清楚。

## 5. External 导入

External 来源的 `heroesVersion` 必须为正整数，并作为来源元数据原样保留；当前 `migrateExternalSource()` 不按版本号迁移或设最高版本，`inputVersion` 与 `outputVersion` 保持输入值，`migrations` 为空。实际兼容能力由结构验证、转换与 WorldIR 编译报告决定，版本号本身不保证任意新结构可用。回归覆盖 35、36、999 的来源保真与无效版本拒绝，资料库验证覆盖 V999 结构兼容输入的导入和挂载。原始输入及规范哈希继续用于来源追溯；External 内部结构版本不在玩家世界列表中显示。

首次导入：

```powershell
node scripts/import-external-world.mjs import `
  --source "path/to/world.json" `
  --output "worlds/world-id" `
  --id "world-id" `
  --title "World Title" `
  --world-version "0.1.0" `
  --language "en"
```

更新来源包并保留覆盖层：

```powershell
node scripts/import-external-world.mjs import `
  --source "path/to/new-world.json" `
  --output "worlds/world-id" `
  --id "world-id" `
  --title "World Title" `
  --world-version "0.2.0" `
  --language "en" `
  --refresh
```

验证：

```powershell
node scripts/import-external-world.mjs validate --world "worlds/world-id"
```

按名称检查实体或生成 GM 上下文切片：

```powershell
node scripts/world-package.mjs inspect --world "worlds/world-id" --query "location name" --kind location
node scripts/world-package.mjs context --world "worlds/world-id" --entities "location:Location Name" --depth 1
```

运行时读取器直接使用已经生成的索引；完整哈希验证在导入、刷新和挂载世界包时执行一次，避免每个 GM 回合重复扫描全部文件。

转换成功必须同时满足：

1. 所有顶层分区进入明确转换策略或兼容区；
2. 来源分片重组后的规范哈希与迁移后对象一致；发生迁移时，原始输入文件的规范哈希也必须独立通过；
3. 实体 ID 唯一，结构引用目标存在；普通地图出口（`relation: path`，目标为 Area/Location）缺失时记录非阻断 warning，运行投影跳过该出口，来源与 catalog 保持原样；`inside`、`contains` 及其他缺失引用继续阻断；
4. 文件索引的大小和 SHA-256 与磁盘内容一致；
5. 转换报告中的 `unaccountedSections` 为空。

## 6. 运行边界

导入任务、触发器和叙事事件只建立世界内容层。任务激活、角色知识、场景人物、尸体、关系、资源和世界演变仍由会话事务管理，并遵循播放后原子提交规则。

External 的 `script` 字段保存在触发器实体中，运行时默认禁用。需要采用的逻辑必须先转成受控条件、守卫、去重键和结构化效果，再通过本项目验证器。

## 7. 本地资料库

统一 4173 本地服务提供确定性资料库接口，网页设置页中的“资料库”是当前入口：

- 概览：读取 `worlds/` 与 `saves/` 的本地路径和数量；
- 世界：列出清单、开场和实体索引，可按名称、ID 与类型查询，并可将整个世界目录移入 `worlds/.trash/`；
- 转换：接收 External 导出的 JSON，调用本规范中的转换器，完整验证通过后才报告成功；
- 存档：浏览、复制、移入 `saves/.trash/` 和恢复文件存档。

资料库操作不调用叙事模型，也不计入 Codex usage。导入临时文件在转换结束后删除，世界包的 `manifest.source.sourceFile` 继续保留玩家选择的原始文件名。刷新同名世界时必须显式开启刷新选项，并继续保留 `overrides/`。

网页只显示 `worlds/`、`saves/` 等项目相对路径。服务端从自身模块位置解析项目根目录，启动脚本从脚本所在目录设置工作目录；项目所在盘符或父文件夹不得写入产品配置、接口响应和界面文本。运行时内部可以使用解析后的绝对路径执行文件操作，但不得把它当作持久标识或展示数据。

当前资料库模块按可迁移组件组织；独立主菜单完成后，整组二级页面和本地接口保持不变，只迁移入口与容器。
