# AI DM First 领域审查：应用、世界资料与持久化

> 审查日期：2026-11-02。本附录记录本轮实时工作区的源码证据及后续建议；建议接口与实施次序均待具体任务决定。工作区原有未提交修改是本轮基线，游戏实现和用户资料未被本轮文档修改。
>
> 动态证据仅为第 3 节的隔离存储双失败 probe；其余为源码与测试源码静态审阅。没有运行真实游戏、模型、浏览器或全量测试；历史通过记录按原范围保留。

主指南：[AI DM First 后续实施指南](../TAS_AI_DM_FIRST_IMPLEMENTATION_GUIDE.md)。AI/叙事、世界/任务/物品、战斗/状态的具体结论见同目录其他附录。本文件聚焦应用接线、磁盘与浏览器保存、世界资料、角色准备、展示、翻译及运行发布边界。

## 1. 结论与状态

| 领域 | 本轮状态 | 证据与范围 | 后续方向 |
| --- | --- | --- | --- |
| 文件 checkpoint 双失败恢复 | 已实现有缺陷，隔离 probe 已复现指定路径 | 安装 metadata 失败后，state rollback 再失败时旧 state 的恢复副本仍被清理；只说明该双失败，不说明正常保存失败 | 独立修复；仅在提交成功或对应恢复成功后清理，恢复失败保留路径并报告 |
| 浏览器回合持久化与磁盘存档 | 两条路径已实现；长期历史承接未确认 | 普通候选存 localStorage；玩家 checkpoint 才写本地服务 state/meta；当前保存读写未发现裁剪旧正文另存或回填 | 清楚区分两者，长史提供可查询、可恢复的持久来源 |
| 世界实体与资料 | 已实现且本轮无缺陷证据，DM 查询接线部分实现 | 实体索引、按 ID/名称搜索、关联实体、lore/prompt 和 GM/public 投影已存在；尚非通用 DM 查询循环 | 复用只读查询，控制隐藏事实的公开投影 |
| 开场任务 | 已解析 ID 的 offered 创建已实现；未解析自然语言承接部分实现 | firstQuestContext 保留，resolved 候选生成 initialQuestTemplateIds 并 materialize | 维持已解析链；以实际来源补未解析内容的动态 offer |
| 对话展示 | 模式切换、speaker、portrait、字幕和播放队列已实现 | 一个 dialogueBox 在 narration/event/dialogue 类间切换 | 复用队列和身份，另设计 Narrator 与角色展示区域 |
| 状态 UI 与日志 | 角色面板刷新修复已有；部分玩家文案与日志分支有缺陷 | R12 保持 actor/tab；日志含工程术语及不可达的第二 timeline 分支 | 新结果接现有 selector/card，修可见措辞及确切死分支 |
| 物品使用上下文 | 资源消耗品部分已实现 | App 构造资源效果并固定消费一件；非资源效果被阻断 | 将机制上下文整理为共享入口，保留消耗品行为，再接一般工具 |
| 创角及角色保存 | 预设、traits、点数、派生值及本地角色库已实现 | 世界关联角色存在独立 localStorage；AI 创角及迁移需要另行设计 | 保留现有创建和数据，按授权处理迁移 |
| 翻译与资源图标 | 已实现且本轮无相应缺陷证据 | 分语言/来源翻译词典、分批持久化与恢复；图标 fingerprint、手动覆盖及自动失效 | 保持原文、稳定身份与显示专用边界，按真实反馈改善 |
| 服务、发布和源码加载 | 已实现；模块迁移需维持生产链 | 本地桥、请求取消、发布白名单、浏览器 global 加载链均有具体消费者 | 按职责渐进拆分，保留 Node/shared 和发布依赖 |

“已实现且无缺陷证据”仅指表中已经核对的范围；没有本轮体验、视觉或性能保证。

## 2. 现有保存的两层职责

普通回合经 src/app.js 的 persistSessionCandidateStrict（约 6815–6821）通过 atomicRuntime 将规范 Session 保存到 localStorage 的 CURRENT_SESSION_STORAGE_KEY。应用回合的 candidate、revision、恢复、重试及先持久化再应用/播放由现有 Atomic Guard 和 TurnController 协作；详见 [战斗与状态附录](COMBAT_AND_STATE_AUDIT.md)。

玩家主动保存时，saveActiveSession（约 5442–5470）先制作 snapshot，经 buildSavePayload 发给 /library/saves，成功后更新 lastCheckpointAt。scripts/library-manager.mjs 的 writeSaveSnapshot（约 1851、1907、1922）克隆并在 HTTP 等信任边界校验 Session，再调用 commitSaveArtifacts；readSaveSnapshot（约 1929–1934）读取 meta/state JSON。

这两条路径解决不同保存场景。Session v2、snapshot、schema 及跨 HTTP 的身份/完整性校验保护边界各不相同，不能因为都在“校验”就合并删除。程序内对同一不可变候选的重复计算则应按具体调用判断；R08 已处理无新 ops 时的一次预演复用。

现有 stageTurnV2 在准备候选时将正文记录裁为最近 80 条；候选正式持久化并应用后成为当前 Session，AI recall 检索其中仍保留的记录。以上文件保存路径和 readSaveSnapshot 没发现为已裁旧记录另存或自动回填的 archive；不推断整个磁盘从无旧备份，也不推断真实用户存档已经丢失什么。后续长史应保留可查询原文、来源与事务对应关系；推荐沿本地服务增量或分段持久化，并设计失败恢复与隔离。具体存储格式留给实现任务。只移除 80 条限制会让同步 localStorage 序列化及旧史扫描无限增长，不能单凭扩大数组解决长期承接。

## 3. 独立缺陷：文件安装失败后恢复副本也被删

### 控制流和触发

scripts/library-manager.mjs 的 commitSaveArtifacts（约 1774–1822）先为 state 和 metadata 分别写临时文件，再逐项 rename 安装；安装失败后 catch 自末项逆序尝试恢复旧文件。若 metadata 临时文件安装失败，随后旧 state 的 rollback rename 也失败，约 1813 行吞掉该恢复异常，而 finally 约 1819–1820 行仍删除 rollback 文件。

因此这个特定的两次文件系统失败可导致旧 state 既没有恢复到原路径，也没有保留恢复副本；metadata 旧文件仍存在。失败信息只报告原安装错误，调用方无法从中获得旧数据的保留位置。

### 本轮隔离 probe

主审使用生产 writeSaveSnapshot，在隔离临时目录写入非 Session 存储对象，先写入旧值，再对 metadata 安装及旧 state 恢复两次 rename 注入错误：

```json
{"fixture":"isolated non-session storage object","injectedMetadataInstallFailure":true,"injectedStateRollbackFailure":true,"reportedError":"Save commit failed: probe: metadata install failed","stateFileExists":false,"retainedStateRollbackCount":0,"metadataFileExists":true,"fixtureRemoved":true}
```

该 probe 没有访问真实用户 session，临时夹具已清理。它只复现同时出现安装失败与恢复失败的指定路径；没有证明普通写入不可靠，也没有证明现有用户资料受影响。

### 后续修改

1. 保留现有临时安装和逆序恢复结构，分别跟踪每个文件的安装、恢复及恢复副本状态。
2. 成功提交后可清理对应旧副本；失败时仅在对应旧文件成功恢复后清理其副本。恢复失败则保留可恢复副本，返回足够定位它的路径和原错误、恢复错误，避免向上报告成功。
3. 保持 state/meta 成对一致性的现有意图，清理不再需要的临时文件时避免删掉唯一恢复源；不要以数据库迁移作为修复前置。
4. 在隔离目录覆盖正常保存、metadata 安装失败而 rollback 成功、安装与 rollback 都失败三种路径，确认旧值可恢复、异常诚实且失败后恢复副本仍在。测试应针对实际文件内容和保留路径；本轮未实现或运行这些回归。

## 4. 世界资料、开场和角色准备

### 世界包可查询资产

scripts/world-package.mjs 约 55–62 行构造实体、lore 和 prompt 索引；getEntity（69–79）提供 GM/public 投影并过滤隐藏资料及 gmSummary；searchEntities（88–113）以 ID/name/sourceId 打分分页；relatedEntityIds（116–132）、getLore（135）、getPrompt（144）提供关联与资料读取。scripts/ai-bridge.mjs 约 1830 行已有 entities route。scripts/library-manager.mjs 的 getWorldDetails（1347–1380）编译 policies、tasks、triggers、questTemplates、itemTemplates；WorldIR 的 projectEntity 也保留 content/data。

这些接口可为 DM 的有界只读查询提供基础：按稳定身份查当前实体、按需搜索、再取得关联资料。它们并不代表当前 DM 已有工具循环，也不说明全部字段已进入正式 prompt。玩家可见输出需使用允许公开的事实，DM 能读取的隐藏资料不能直接透传至玩家资料或叙事。保留原始世界导出；作者脚本目前作为 inactive 数据保留，编译器约 497、570–571 行记录该边界，不能执行任意导入脚本。

### firstQuest 与难度

scripts/refactor/world-ir-compiler.mjs 的 compileStoryStarts（约 230、243–253）保留 firstQuestContext，并将解析成功的 startingQuestCandidates 转为 initialQuestTemplateIds；library-manager 约 1241 行保留上下文；src/runtime/story-start-compiler.js 约 350、392–397 行校验 ID 并创建 offered Quest。玩家仍需实际接受任务。

剩余问题是未解析的 firstQuest prose 如何由 DM 理解并形成可接受的动态 offer，需要具体世界输入和新领域契约，不能据此重写或否定已解析的开场链。作者 mode difficulty 经 library-manager 约 651–657 行原样保存并在 app.js 约 6174 行显示；gameIntensity 是会话压力设置（app.js 约 4440、7978），当前未发现两者自动映射。先清楚表达其不同来源和作用，是否建立关联由实际玩法决定。

### 创建和保存角色

library-manager.prepareWorldCharacter（约 660–751）已处理预设、traits 互斥/前置、点数和派生值，并从来源重建；未修改的作者预设即使超过自定义约束也有保留语义。app.js 约 4371–4388 行按 worldKey 将自定义角色另存浏览器 localStorage。它们是可复用的角色创建基础；AI 创角与跨设备可迁移性是单独需求，不因本次审查移动既有角色或重新设计整套创角。

## 5. 应用展示与玩家措辞

### 对话与状态投影

app.js updateDialogue（约 798–828）以单个 dialogueBox 的 narration、event、dialogue class 切换模式，并已有 speaker、portrait、字幕和播放队列；index.html 约 700 行是单一 dialogueBox，styles.css 约 871–926 行有对应样式。Owner 希望分别设计 Narrator 与角色对话框，实施时可沿用 beats、稳定说话人身份、队列、跳过和恢复。新战场读取同一 Actor/HP/库存状态，避免在面板里复制权威数值。

refreshPreparedSessionLocationPresentation（约 7134–7160）已经刷新 party、cast 和 map；打开的 profile 保留 activeProfileCharacterId 与 active tab，quicksheet 使用 focus:false。它是 R12 的现有修复，具体历史检查见 [Repair 台账](../../tas/TAS_REPAIR_EXECUTION_PLAN.md)。不可据此断言所有 UI 均已完成，也没有证据将上述数值显示概括为普遍不刷新。

styles.css 约 1–55 行已有 tokens，项目有卡片、modal、presentation-resolver 等组件。建议只在受影响的新卡片、按钮、详情和状态投影中统一这些约定；本轮没有渲染，无法评价画面好坏或任何视口效果。

### 日志与工程术语

app.js phaseMessage（约 7254–7263）包含“世界资料水合失败”“回合提交失败”等工程用词；renderActiveSessionJournal（约 3155、3160、3197）也包含“已验证人物”“地点实体去重”等开发描述。面向玩家时应说明发生了什么、游戏状态是否已保存、可如何继续；原始诊断保留在适当的技术入口，避免把内部实现当作剧情。

同一函数约 3135 行 timeline 分支无条件 return，约 3185 行的第二 timeline 分支因此不可达。重大事件仍可能经 entries 显示，不能概括为所有重大事件均不显示。后续修改 Journal 时删除该确切死分支，保留有效 entries 与时间线消费者。

renderActiveObjective（约 876–901）已读取 uiSelectors.activeQuest/currentQuestStep，createQuestPresentationCard（约 1109–1183）复用于 Journal/Settlement，涵盖标题、来源、描述、状态、目标、接受/拒绝及追踪。新任务经历和结果应接入现有投影，实际结果不再机械勾完旧步骤；原承诺、玩家真实行动与世界内可见结局分别可追溯。

## 6. 物品规则、翻译和图标

app.js buildSessionV2TurnContext（约 7407–7488）读取库存，使用 effects 或唯一 legacyVariants，只有 resource 效果进入 itemRules；不支持非 resource 效果时阻断，检查数值和资源身份，最终 consumeQuantity 固定 1 并编译 use-item。现有资源消耗品真实可用，工具、钥匙的一般非消耗使用尚未统一。本轮建议先将这些既有机制来源整理到共享 runtime context/编译位置，保留现有 stack 绑定与消费语义，再为 DM 增加无需消耗物件的实际用途；具体入口及数据变更见 [世界、任务与物品附录](WORLD_QUESTS_AND_ITEMS_AUDIT.md)。

display-localization 的 identityFrom 约 90 行以 scope、语言、原文和 kind 区分缓存，服务使用有界批次；view 排除输入与 narrative-record 并分片投影；app.js 约 4840–4869 行按世界以约 240 KiB 批存，ensureTranslationStore 约 4871 行起恢复补缺；library-manager 约 2130–2160 行提供世界词典持久化。保留原文、稳定 ID、语言与来源隔离；更广背景和官方译名质量本轮未验。翻译不必成为每次剧情裁定的阻断前置。

resource-icon-manager 约 11、65、91 行采用 fingerprint，手动覆盖优先、自动选择失效后可更新；固定 SVG 目录与图标属于 presentation-only。应继续让资源身份和实际数值来自正式状态，不从图标推断机制。

## 7. 服务、发布与渐进拆分

start-local-game.ps1 约 34–45 行复用正确服务并对端口冲突报错，约 52–59 行隐藏 Node 后台并等待 health。ai-bridge 约 1514–1543 行提供 origin 边界及每请求 abort，约 1987 行提供保存入口，世界库、模型和翻译已有服务入口。SDL 是独立开发基础设施，不进入游戏运行依赖。

build-release.mjs 约 15–43 行的玩家发布白名单包含 ai-narrative-smoke、world-ir-compiler 等生产模块；文件位于 scripts 或名字含 smoke 不能证明只供测试。index.html 约 728–777 行还依赖 browser global 脚本加载顺序。迁移共享 runtime/规则上下文时应同时处理浏览器加载、Node/shared 消费与发布打包，按实际变化维护对应入口；不要求 React、TypeScript、多包或引擎迁移。

## 8. 后续工作与验证边界

1. **独立可靠性修复。** 按第 3 节覆盖文件安装与双失败恢复；同步修其他附录已经定位的独立接线问题。
2. **事实读取和执行。** 将 WorldPackage 的只读查询和 Session 当前状态、重要事实、长期历史接给 DM，明确隐藏事实投影；结果仍进入既有事务和执行层。
3. **内容与展示。** 使用同一事实来源承接动态任务、物件、状态与 Journal；沿用可播放队列及现有卡片，玩家文案描述可采取的行动。
4. **局部拆分。** 触及物品规则与界面时分别梳理 runtime context 和 UI projection；保护发布白名单、加载顺序、现有翻译及图标行为。

后续检查只选择相关入口：存储用隔离文件故障注入；世界查询检查稳定身份、隐藏事实、分页及来源；创角验证已有预设语义；UI 有视觉或交互问题时覆盖具体受影响视图；模块迁移检查实际 Node/browser/release 消费者。以上均为建议，本轮没有执行这些后续检查。
