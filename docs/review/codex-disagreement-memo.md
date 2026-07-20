# Codex 分歧与保留意见备忘录

> 状态：待评审  
> 基线：当前仓库 `v0.8.0`、`TAS_Engineering_Spec_v0.8.0-r1.zip`、引用的 ChatGPT 对话  
> 范围：只记录分歧、保留意见和不同方案；未开始实施。

## 1. 对当前运行时的定性过于绝对

1. **分歧主题**  
   当前产品是否可以概括为“自然语言行动 → Narrator 直接写正文 → 保存正文”的 AI 续写器。

2. **现有规格或 ChatGPT 的主张**  
   ChatGPT 审查用上述简化链路概括当前实现，并据此认为程序基本没有运行 RPG。

3. **我的不同判断**  
   这句话准确指出了权威状态闭环缺失，却抹掉了当前已经存在的事务快照、修订号检查、结构化正文、场景人物约束和证据引用验证。当前实现应定性为“带有限事务与叙事验证的生成式会话运行时，规则裁定和持久状态变更仍严重不足”。这个表述更适合作为迁移基线，避免重构时误删已有保护。

4. **依据的具体代码、文件、数据或运行链路**  
   - `src/gm-runtime.js` 的 `beginTurn()`（约 220–258 行）记录 `revision`、`turn`、`updatedAt`，并创建带 `contractVersion` 的计划。
   - `src/gm-runtime.js` 的 `stageTurn()`（约 274–405 行）检查 Narrative Draft、required fact evidence、场景人物变化引用，并生成 `nextSession`。
   - `src/gm-runtime.js` 的 `commitTurn()`（约 407 行起）比较当前 Session 与 staged base 的 `revision`、`turn`、`updatedAt`，检测生成期间的并发变化。
   - 同一文件仍在 `beginTurn()` 中固定写入 `ruling.status: 'allowed'`；`stageTurn()` 只把 `draft.settlements` 当展示数据复制，缺少资源、物品和任务的通用状态归约。这部分支持 ChatGPT 对核心缺陷的判断。

5. **分歧类型**  
   事实判断分歧。

6. **采用现有方案的风险**  
   把现有运行时视为空壳后，实施者可能重写已经可用的事务检查和叙事校验，扩大迁移面并引入回归。

7. **采用我方案的风险**  
   更细的定性可能让团队低估规则闭环缺失的严重程度，继续在旧结构上打补丁。

8. **建议的最终方案**  
   保留 ChatGPT 对“权威状态没有真正变化”的核心结论；把系统基线改写为“有限事务保护已存在，StateOp、Resolver 和持久规则闭环缺失”。阶段 00 的测试同时冻结已有保护与已知失败。

9. **是否会阻塞当前阶段实施**  
   会阻塞阶段 00 的基线描述和回归测试范围；不会阻塞只读审计。

10. **希望审查者回答的具体问题**  
    是否同意将 `beginTurn()`、`stageTurn()`、`commitTurn()` 的现有并发与验证行为列为必须保留的迁移基线，而非由 Runtime v2 自由替换？

## 2. External 私有字段与 Prompt 语义必须保持未知

1. **分歧主题**  
   是否可以根据 Larion 导出包推断 External 对 Prompt scope、NPC location 和 Story Start 的官方解释方式。

2. **现有规格或 ChatGPT 的主张**  
   ChatGPT 早期回答曾把 `Never write in second person` 推测成只约束旁白，并把 External 的 location 候选解释为住所、初始位置、常见活动区或当前实例位置。原工程包也使用过“语义编译”表述。

3. **我的不同判断**  
   External 私有 World Engine 的消费规则属于**未知**。导出字段、公开产品说明和本项目中的异常表现只能支持本项目自己的映射设计，不能证明 External 官方语义。r1 已基本修正这一点，我同意 r1 的认识边界。

4. **依据的具体代码、文件、数据或运行链路**  
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/REVISION_NOTES.md` 明确将未知 Prompt scope 保留为 `unknown`，并取消对 location 的强制分类。
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/repo-files/docs/engineering/05_EXTERNAL_IMPORT_COMPILER.md` 要求使用 `explicit / inferred / unresolved`。
   - 当前仓库 `docs/external-reference/README.md` 明确说明样本来自单个官方世界和有限回合，并将“推断”与 L1 实测、L2 状态、L3 官方资料分开。
   - `docs/WORLD_PACKAGE_SPEC.md` 能证明本项目当前怎样保存和消费 location、Prompt 与 script，不能证明 External 私有引擎怎样消费它们。

5. **分歧类型**  
   对 External 行为的推测分歧。

6. **采用现有方案的风险**  
   将猜测固化为转换规则后，导入器会产生虚假的兼容保证；后续世界可能在无诊断的情况下被错误解释。

7. **采用我方案的风险**  
   更多输入会停留在 `unresolved` 或需要人工确认，降低“一键可玩”的比例。

8. **建议的最终方案**  
   采用 r1 的认识边界；同时区分两个维度：`evidenceLevel` 记录证据来源，`interpretationStatus` 记录本项目映射确定性。所有映射说明使用“本项目决定”措辞。

9. **是否会阻塞当前阶段实施**  
   已被 r1 方向性解决，不阻塞阶段 00/01；会阻塞任何仍把未知字段写成官方语义的阶段 02/07 契约。

10. **希望审查者回答的具体问题**  
    是否确认 r1 的认识边界正式取代 ChatGPT 对话中较早的 Prompt scope、location 和 Story Start 私有语义推测？

## 3. 工程规格包不应覆盖仓库根 `AGENTS.md`

1. **分歧主题**  
   工程规格的安装方式和权威文档入口。

2. **现有规格或 ChatGPT 的主张**  
   工程包提供安装器，将包内 `repo-files/AGENTS.md` 安装为仓库根 `AGENTS.md`；旧文件仅备份到 `docs/engineering/archive/AGENTS.before-refactor.md`。包内工程 Schema 和阶段任务被赋予高于现有产品专用文档的权威级别。

3. **我的不同判断**  
   根 `AGENTS.md` 已承担项目启动路由、版本规则、叙事规范、任务规范、世界包规范和 SDL 恢复规则。工程规格应该接入这套入口，不能替换入口。新增工程文档也应服从现有产品规格的职责边界，除非用户逐项确认权威迁移。

4. **依据的具体代码、文件、数据或运行链路**  
   - 当前 `AGENTS.md` 的“启动清单”“权威文档”“开发规则”将 `docs/PROJECT_BRIEF.md`、`docs/NARRATIVE_STYLE_GUIDE.md`、`docs/TASK_GENERATION_SPEC.md`、`docs/WORLD_PACKAGE_SPEC.md`、`CHANGELOG.md` 分配为不同领域的权威来源。
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/install-engineering-spec.ps1` 第 36–48 行先备份根 `AGENTS.md`，随后用 `Copy-Item ... -Force` 覆盖它。
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/repo-files/AGENTS.md` 第 3 节把冻结测试、正式 Schema 和当前阶段任务排在现有产品专用文档之前。
   - 当前 `docs/WORLD_PACKAGE_SPEC.md` 已定义 External 导入和世界包边界；工程包另建 `docs/engineering/05_EXTERNAL_IMPORT_COMPILER.md`，两者存在漂移入口。

5. **分歧类型**  
   命名或文档表述分歧。

6. **采用现有方案的风险**  
   Codex 新会话可能跳过当前项目文档、版本规则或叙事/任务强制规范；同一主题出现两套高权威说明，冲突只能靠临场判断。

7. **采用我方案的风险**  
   合并过程需要人工核对，可能漏掉工程包中的阶段门禁；根入口会稍微变长。

8. **建议的最终方案**  
   安装器只复制 `docs/engineering/`、Schema、任务和夹具；对根 `AGENTS.md` 生成待审补丁或仅增加一个“Runtime v2 大修任务路由”。领域语义仍由现有产品专用文档管理，工程文档负责迁移计划与验收。

9. **是否会阻塞当前阶段实施**  
   会阻塞执行安装器 `-Apply` 和阶段 00 正式启动。

10. **希望审查者回答的具体问题**  
    是否批准保留当前根 `AGENTS.md`，并将工程包规则以最小增量合并，而不是整文件替换？

## 4. 阶段 02 同时冻结全部契约，范围过大

1. **分歧主题**  
   Runtime v2 开工前需要冻结多少 Schema。

2. **现有规格或 ChatGPT 的主张**  
   `tasks/refactor/02-contracts-and-schema-validation.md` 要求一次冻结 Session v2、StateOp、TurnIntent、TurnResolution、NarrativeDraft、WorldIR 和兼容性报告，并建立浏览器/Node 共享验证器。

3. **我的不同判断**  
   可以先冻结回合事务最小核心：Session envelope、revision、StateOp envelope、TurnIntent、TurnResolution 与提交结果。WorldIR、兼容性报告、完整任务/关系/活世界字段仍受 External 未知语义和后续垂直切片影响，应保持版本化试验状态。一次冻结全部契约会把未经运行验证的设计变成迁移负担。

4. **依据的具体代码、文件、数据或运行链路**  
   - 当前运行时为普通 JavaScript：`src/gm-runtime.js`、`src/session-runtime.js`、`src/app.js` 尚未共享正式 Schema validator。
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/repo-files/schemas/runtime-v2/` 同时定义 Session、StateOp、TurnIntent、TurnResolution、NarrativeDraft、StoryStartIR、WorldIR、兼容性报告等多个尚未落地的契约。
   - `docs/PROJECT_BRIEF.md` 仍把文件写入、检查点方案、Codex 调用和世界包回写范围列为待决定事项。
   - `docs/external-reference/README.md` 对任务完成、关系、长期遗忘和多个移动场景仍标记为待补采或未知。

5. **分歧类型**  
   架构方案分歧。

6. **采用现有方案的风险**  
   大量字段会在实际 reducer、迁移和浏览器链路出现前被固定；实现阶段为了符合 Schema 被迫维护无用字段，或频繁升级整个契约族。

7. **采用我方案的风险**  
   WorldIR 和兼容性报告晚些才能获得稳定接口；阶段间可能出现短期 adapter。

8. **建议的最终方案**  
   阶段 02 分成“稳定核心契约”和“实验扩展契约”。稳定核心达到向后兼容要求；实验契约明确 `experimental`、独立版本号和可变更窗口。每完成一个垂直切片，再把对应扩展提升为稳定。

9. **是否会阻塞当前阶段实施**  
   不阻塞阶段 00/01；会阻塞阶段 02 的“全部冻结”完成定义。

10. **希望审查者回答的具体问题**  
    哪些契约必须在第一条“药水使用 → 真实状态变化 → 保存重载一致”垂直切片前稳定，哪些允许保持实验状态？

## 5. `Playable` 认识门禁目前只有文案，没有机器保证

1. **分歧主题**  
   r1 的 `explicit / inferred / unresolved` 与 `Playable` 阻断是否已经形成正式可执行契约。

2. **现有规格或 ChatGPT 的主张**  
   r1 说明任何影响玩法的 `unresolved` 映射都会阻止 `Playable`，并称 Schema 已加入解释状态、置信度和 Playable 阻断信息。

3. **我的不同判断**  
   r1 完成了字段设计，尚未完成机器门禁。现有 Schema 允许省略解释状态，也允许报告同时声明 `status: playable` 和 `blocksPlayable: true`。规格自检脚本只检查 JSON 可解析、`$schema/$id/title` 和重复 `$id`。

4. **依据的具体代码、文件、数据或运行链路**  
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/repo-files/schemas/runtime-v2/compatibility-report.schema.json` 的 diagnostic `required` 只有 `code`、`severity`、`message`；`interpretationStatus`、`confidence`、`blocksPlayable` 均为可选。
   - 同一 Schema 没有条件约束，禁止 `status: playable` 与 blocking unresolved diagnostic 共存。
   - `.../world-ir.schema.json` 没有把根级 `unresolvedMappings` 加入 `required`；policy 的 `interpretationStatus`、`confidence`、`interpretationNotes` 也没有条件必填规则。
   - `.../scripts/spec/validate-spec-package.mjs` 第 20–39 行只解析 Schema 和 fixture JSON，没有解析 `$ref`、用 Schema 验证夹具或执行 Playable 业务断言。

5. **分歧类型**  
   事实判断分歧。

6. **采用现有方案的风险**  
   导入器可以生成自相矛盾但形式合法的兼容性报告；“可玩”继续成为调用方自行解释的标签。

7. **采用我方案的风险**  
   条件验证和跨数组业务约束增加实现复杂度；部分规则需要确定性代码，无法只靠 JSON Schema 表达。

8. **建议的最终方案**  
   Schema 强制每个解释性映射带 `interpretationStatus`；`inferred` 强制 `sourceRefs`、`confidence`、`interpretationNotes`；`unresolved` 强制 `blocksPlayable`。另写确定性 `assertPlayableCompatibilityReport()`，拒绝任何 blocking unresolved、error diagnostic 或未通过必要 check 的 `playable` 报告，并用反例夹具验证。

9. **是否会阻塞当前阶段实施**  
   会阻塞阶段 02 的契约验收和阶段 07 的 Playable 状态发布；不阻塞阶段 00/01。

10. **希望审查者回答的具体问题**  
    `Playable` 门禁应由 JSON Schema、确定性 validator，还是两者共同负责？哪一层拥有最终权威？

## 6. Narrator 完全失去受控状态提议能力，可能削弱开放世界生成

1. **分歧主题**  
   Narrator 是否只能叙述 Resolver 预先批准的全部事实，还是可以提出经过二次验证的低权限场景事实。

2. **现有规格或 ChatGPT 的主张**  
   ChatGPT 和工程规格强调“先批准全部结果，再让 Narrator 叙述”；包内 `narrative-draft.schema.json` 只有 `blocks` 与 `evidence`，StateOp 的 `source` 也只允许 `rule`、`story-start`、`migration`、`system`。

3. **我的不同判断**  
   资源、伤害、物品、移动、任务状态等权威变化必须在 Narrator 前批准。开放式场景仍会产生 Resolver 事前无法穷举的非机械细节，例如无名道具、环境变化或对话中首次明确的低风险事实。Narrator 可以输出受限 `proposedObservations`，随后由验证器接受、降级为纯表现或转换成 `fact.assert`；提交前仍保持单一原子事务。

4. **依据的具体代码、文件、数据或运行链路**  
   - 当前 `docs/PROJECT_BRIEF.md` 把 Narrator 职责写为“依据已经批准的回合计划写作正文和对白，提议本回合实际发生的场景变化；不直接写入正式状态”。
   - 当前 `src/gm-runtime.js` 的 `stageTurn()` 已接收 `sceneChanges` 并验证进入/离开人物的 evidence，说明项目已有“模型提议 → 程序验证 → 提交”的雏形。
   - 工程包 `narrative-draft.schema.json` 根属性只有 `contractVersion`、`blocks`、`evidence`，无法表达受控提议。
   - 工程包 `state-op.schema.json` 的 `fact.assert` 可以由 `system` 产生，因此验证器可在 Narrator 后把获准 observation 转成系统操作，无需允许模型直接生成 StateOp。

5. **分歧类型**  
   架构方案分歧。

6. **采用现有方案的风险**  
   Resolver 必须提前生成所有细节，职责会膨胀成第二个 Narrator；或者正文产生的新事实永远不进入正史，长期连续性仍会丢失。

7. **采用我方案的风险**  
   二次验证稍微增加回合复杂度；宽松验证会重新引入“模型说了就算”的状态污染。

8. **建议的最终方案**  
   保持机械结果全部预批准；为 NarrativeDraft 增加严格白名单的 `proposedObservations`，只允许低权限、可拒绝的场景事实。验证失败时删除对应事实或局部重写正文，任何提议都不能直接成为 StateOp。

9. **是否会阻塞当前阶段实施**  
   会阻塞阶段 02 的 NarrativeDraft 最终契约；不阻塞阶段 00/01。

10. **希望审查者回答的具体问题**  
    产品是否允许 Narrator 在正文生成后提出低权限场景事实？如果允许，哪些事实类型必须永久禁止进入该通道？

## 7. 原子回合控制器排到阶段 09 过晚

1. **分歧主题**  
   hydration、生成、提交、渲染和保存的最小事务修复应该何时进入路线。

2. **现有规格或 ChatGPT 的主张**  
   工程包顺序为阶段 03 Session v2、04 StateOp、05 Resolver、06 Story Start、07 WorldIR、08 Context/Memory/Language，阶段 09 才建立 Atomic Turn Controller。

3. **我的不同判断**  
   完整状态机可以留在阶段 09，但最小的生命周期屏障必须在 Session v2 迁移前落地：开场必须等待 hydration；持久 Session 提交必须与保存成功建立清楚关系；渲染失败不能把已提交回合包装成生成失败。否则阶段 03–08 都会在已知竞态和半提交路径上调试。

4. **依据的具体代码、文件、数据或运行链路**  
   - `src/app.js` 的 `enterPreparedSession()`（约 3556–3585 行）执行 `void hydrateActiveSessionFromWorld()`，随后同一同步流程调用 `generatePreparedSessionOpening(session)`，没有等待 hydration。
   - `hydrateActiveSessionFromWorld()`（约 3358–3382 行）异步调用 `sessionRuntime.hydrateSession(session, payload.world)`，直接修改活动 Session 并另行 `persistActiveSession()`。
   - `generatePreparedSessionOpening()`（约 3456–3489 行）先 `gmRuntime.commitTurn(session, staged)`，再渲染正文；保存统一放在 `finally` 的 `persistActiveSession()`。
   - `gm-runtime.js` 的 `commitTurn()` 能检测普通回合 base revision 变化，但 hydration 路径没有显示的 revision 提升契约。

5. **分歧类型**  
   实施顺序分歧。

6. **采用现有方案的风险**  
   新 Session、StateOp、Story Start 和 Context 逻辑会在不可靠生命周期上产生间歇失败；测试结果难以判断来自新模块还是旧控制器。

7. **采用我方案的风险**  
   早期需要引入一个临时或最小控制器，阶段 09 可能再次重构它。

8. **建议的最终方案**  
   在阶段 03 前增加“Atomic Guard MVP”：等待 hydration、统一 busy 状态、明确 commit/save 顺序、渲染错误分类、revision 提升。阶段 09 再补播放状态机、取消、重试、幂等和完整恢复。

9. **是否会阻塞当前阶段实施**  
   不阻塞阶段 00–02；会阻塞阶段 03 及其后的运行时迁移。

10. **希望审查者回答的具体问题**  
    是否接受把 Atomic Turn Controller 拆成早期生命周期屏障和后期完整状态机两个阶段？

## 8. 预期失败测试不应污染默认 `node --test`

1. **分歧主题**  
   阶段 00 如何冻结当前失败基线。

2. **现有规格或 ChatGPT 的主张**  
   `tasks/refactor/00-preflight-and-frozen-baseline.md` 的阶段门禁允许新增冻结测试在默认 `node --test` 中失败，同时要求另有 baseline test 命令精确展示预期失败。

3. **我的不同判断**  
   默认测试入口应持续全绿。已知失败复现应进入独立命令，由 harness 断言“目标测试以指定错误失败”；这样失败基线自身可以通过。默认测试长期为红会掩盖新回归，也削弱后续阶段门禁。

4. **依据的具体代码、文件、数据或运行链路**  
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/repo-files/tasks/refactor/00-preflight-and-frozen-baseline.md` 第 42–46 行明确写出 `node --test` 允许新增冻结测试失败。
   - 当前仓库正式测试基线为 68 项通过；ChatGPT 对话也以“68 项全绿但覆盖不足”作为审计起点。
   - 工程包 `docs/engineering/08_TEST_STRATEGY.md` 要求阶段门禁可判断回归；默认命令持续失败会使这一目标变得含糊。

5. **分歧类型**  
   实施顺序分歧。

6. **采用现有方案的风险**  
   CI 和本地检查长期红灯；开发者难以区分预期失败数量变化、错误信息变化和真正新增的失败。

7. **采用我方案的风险**  
   需要维护 expected-failure harness；错误信息过度精确时可能造成脆弱测试。

8. **建议的最终方案**  
   默认 `node --test` 保持全绿；新增 `test:baseline-red`，其进程验证指定场景当前失败且失败原因匹配稳定错误码。修复某场景时，将它从 red harness 移入普通回归测试。

9. **是否会阻塞当前阶段实施**  
   会阻塞阶段 00 的测试落地与完成定义。

10. **希望审查者回答的具体问题**  
    是否确认默认测试命令必须始终为绿，并采用独立 expected-failure harness 保存红基线？

## 9. Quest、Relationship 与 Live World 不宜作为同一 MVP 阶段

1. **分歧主题**  
   阶段 12 的工作包边界。

2. **现有规格或 ChatGPT 的主张**  
   `tasks/refactor/12-quest-relationship-and-live-world-mvp.md` 在一个阶段同时补最小任务、关系和后台世界事件闭环，并允许修改 resolver、reducer、session selectors 和 UI panels。

3. **我的不同判断**  
   三个系统共享 StateOp 基础，但生命周期、时间尺度、可见性和验收方式差异很大。任务闭环已有专门产品规范，应先单独完成；关系需要维度和信息可见性决策；Live World 还需要离线推进、时间和冲突合并策略。合并会形成范围很大的“最小”阶段。

4. **依据的具体代码、文件、数据或运行链路**  
   - 当前 `docs/TASK_GENERATION_SPEC.md` 已是任务生成、提案、接受、推进、完成和状态投影的权威规范。
   - 当前 `docs/PROJECT_BRIEF.md` 的首个可玩里程碑聚焦会话、状态、正史、检查点和上下文，并没有确认后台世界模拟的产品承诺。
   - `TAS_Engineering_Spec_v0.8.0-r1.zip!/repo-files/schemas/runtime-v2/state-op.schema.json` 已同时预定义 `quest.create`、`quest.update`、`relationship.adjust`、`time.advance`，但共享操作格式不能替代各系统的生命周期规格。
   - `.../tasks/refactor/12-quest-relationship-and-live-world-mvp.md` 的单一阶段会横跨规则、状态、选择器和多个 UI 面板。

5. **分歧类型**  
   实施顺序分歧。

6. **采用现有方案的风险**  
   阶段难以独立验收，任务问题、关系问题和后台事件问题会互相阻塞；Codex 容易扩大范围或为共用抽象提前设计过多机制。

7. **采用我方案的风险**  
   里程碑数量增加；关系和 Live World 会更晚出现，部分共享 selector 可能重复调整。

8. **建议的最终方案**  
   拆成 12A Quest lifecycle、12B Relationship projection、12C Live World scheduler。12A 使用 Bark 提案/接受/推进/保存重载作为纵向验收；12B 和 12C 在各自产品决定与失败恢复规则确认后启动。

9. **是否会阻塞当前阶段实施**  
   不阻塞阶段 00–11；会阻塞阶段 12 作为单一任务包开工。

10. **希望审查者回答的具体问题**  
    是否批准把阶段 12 拆成三个独立验收阶段，并把 Live World 继续保留为待确认范围，直到时间推进和离线事件策略获批？

## 待评审结论

本文不改变工程规格的权威状态。上述分歧在审查者明确答复前保持开放；任何标记为阻塞的项目都只阻塞对应阶段，不授权开始实施。
