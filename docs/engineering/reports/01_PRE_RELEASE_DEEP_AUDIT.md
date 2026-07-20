# 附录说明

本报告基于 v0.8.0 发布前的同一核心工作区。正式发布只改变版本号、对应测试和 Changelog，故代码问题分析仍适用；Git 状态和发布基线以本规格包的 `01_BASELINE_AND_SCOPE.md` 为准。

# Text Adventure Simulator 最新版深度审查与修复路线

> 审查对象：`Text Adventure Simulator(3).zip`  
> 工作区 HEAD：`19649dd`  
> 审查日期：2026-07-21  
> 审查范围：项目结构、Git 状态、测试、启动服务、世界包导入与投影、角色创建、开场生成、GM 回合契约、叙事验证、场景/NPC 状态、资源与物品、任务、长期记忆、存档兼容、资料库、设置、性能和发布内容。

---

## 一、结论先行

最新版的主要问题已经不能概括成“提示词写得不够好”或“Codex 生成偶尔失误”。当前实现存在四个更根本的断层：

1. **External 世界数据被成功导入，但绝大多数数据没有进入游玩运行时。**
2. **开场脚本、静态地图占位和场景准入规则互相冲突，导致模型无法合法完成世界包要求。**
3. **GM 没有真正裁定行动，也没有权威状态变更；Narrator 只是在描述一场并未由程序运行的 RPG。**
4. **文档、测试和界面展示了大量“已经存在”的能力，正式世界模式却没有接通这些能力。**

这版最明显的新问题，是导入了体量很大的 Larion / External V35 世界后，运行时仍按一个很小的“静态地点 + 当前角色 + 三回合尾巴”模型工作。世界包越完整，冲突越多，结果反而越荒唐。

可以用一句话概括当前产品：

> **导入器在努力保存 External，正式运行时却只读取了 External 的封面、开场总提示和当前房间名单。**

因此修复顺序必须改变。旧报告中“先做 Session v2 和通用状态操作”的方向仍然成立，但最新版还要在它之前插入一个新的最高优先级：

> **先建立 StoryStart 编译器，把开场参与者、固定事件、对白、禁用角色、初始任务和语言规则编译成无冲突的结构化计划。**

否则连 Turn 0 都不可靠，后面的任务、记忆和战斗系统没有稳定起点。

---

## 二、审查方法与边界

本次进行了以下检查：

- 解包并检查真实工作区和 Git 状态；
- 对比上一版压缩包与最新版；
- 运行全部顶层自动测试；
- 启动本地统一服务并检查路由与返回体量；
- 阅读正式运行链路，而不是只看 Demo；
- 检查 Larion 世界包实体、Prompt、Story Start、地图、NPC 与任务数据；
- 检查真实存档的开场、场景成员、任务和正文；
- 用最小脚本复现：
  - 结算文字不改变生命和物品；
  - NPC 离场后立即重新成为当前区域候选；
  - hydration 后旧事务仍能覆盖新资料；
  - 对白重复引号；
  - 自定义角色丢失原型规则内容；
  - Story Start 指定角色不在准入列表；
- 对 22 个 Story Start 做已知 NPC 名称与允许候选的交叉检查。

没有消耗用户额度运行大批真实模型回归。这里发现的关键错误都能由静态代码、确定性测试和真实存档直接证明，不依赖模型随机性。

---

## 三、当前基线并不干净

### 3.1 Git 状态

HEAD 为 `19649dd`，工作区包含大量未提交修改：

- `docs/NARRATIVE_STYLE_GUIDE.md`
- `docs/PROJECT_BRIEF.md`
- `docs/WORLD_PACKAGE_SPEC.md`
- `scripts/ai-bridge.mjs`
- `scripts/ai-narrative-smoke.mjs`
- `scripts/import-external-world.mjs`
- `scripts/library-manager.mjs`
- `src/app.js`
- `src/index.html`
- `src/session-runtime.js`
- `src/styles.css`
- 多个测试文件
- 未跟踪的 `src/gm-runtime.js`
- 未跟踪的 `tests/gm-runtime.test.js`

同时，正确的 `启动游戏.bat` 被标记删除，压缩包里出现了乱码文件名的 `.bat`。README 仍要求双击 `启动游戏.bat`。这意味着压缩包在部分 Windows 环境里会直接找不到文档所说的入口。

### 3.2 自动测试

正确执行方式下，顶层测试为：

```text
68 passed
0 failed
```

这个数字非常容易误导。测试构成中有大量旧 Demo 行为测试，例如：

- 消耗品扣除；
- 战斗退出；
- 任务接受和完成；
- XP 与升级；
- 死亡和尸体持久化；
- 亲密场景授权。

这些能力主要属于旧 Demo 运行时，不代表正式世界模式已经拥有它们。

另一些 UI 测试只是搜索源码里是否出现某段 HTML、CSS 或函数名，没有真正启动浏览器点击一遍。于是会出现：

> 68 项测试全部通过，但正式开场连世界包指定 NPC 都无法登场。

测试本身没有撒谎，它们只验证了错误的边界。

### 3.3 规模和工程风险

当前几个核心文件：

| 文件 | 行数 | 大小 |
|---|---:|---:|
| `src/app.js` | 4294 | 218,565 B |
| `src/styles.css` | 5984 | 235,553 B |
| `src/session-runtime.js` | 810 | 36,030 B |
| `src/gm-runtime.js` | 426 | 20,744 B |

`app.js` 同时承载设置、资料库、新游戏、地图、角色面板、叙事请求、Demo 残留和正式会话。双运行时共享全局状态，是大量“界面看起来有，正式模式没接上”的来源。

---

## 四、最新版相较上一版，究竟哪里变得更糟

代码并没有全部推倒重写。真正变化更大的是：

1. 加入了官方 Larion / External V35 世界包；
2. 导入器与验证器保存了更多原始内容；
3. 正式 GM 增加了角色准入、能力限制和证据验证；
4. 运行时仍缺少 Story Start 语义编译、实体实例状态和规则结算。

所以出现了一种典型的“局部强化导致整体更坏”：

- 以前模型能随便让任何人出现，虽然不严谨，开场可能碰巧能写对；
- 现在系统开始严格限制“只有当前房间候选角色能登场”；
- Story Start 指定 NPC 却常常静态住在别处；
- 结果模型被同时要求“必须让 Bark 冲进来”和“Bark 不允许进入场景”。

这不是模型能力问题，而是契约不可满足。

---

# 五、P0：阻断正常游玩的核心错误

## P0-1：Story Start 的指定角色被场景规则排除

### 现象

Larion 的 Story Start `Of Hogs and Halflings` 明确要求：

- 地点为 Hearthhome；
- 前门被撞开；
- Bark Balewood 冲进来；
- Bark 说出指定危机对白；
- 不得发明其他角色；
- 在该局面停下。

世界实体中：

- Bark 的静态 `currentArea` 是 `Bark and Dandy's Home`；
- Ember 的静态 `currentArea` 是 `Hearthhome`。

正式运行时的候选角色来自 `sceneCharactersByArea`，它只按 NPC 的静态 `currentLocation/currentArea` 建表。于是当前场景允许 Ember，排除 Bark。

`gm-runtime.js:210-214` 又把这些候选 ID 编译成唯一允许进入场景的角色列表。

Narrator 面对的规则实际是：

```text
世界包：Bark 必须冲进门并说话。
场景规则：Bark 不允许进入；只有 Ember 可以。
世界包：不得添加其他角色。
```

任何输出都会违反至少一条规则。

### 真实存档证据

最新版自带存档中，这个 Story Start 最终没有出现 Bark，也没有出现松露猪危机，而是生成了 Ember 的无关闲聊。它还没有创建对应初始任务。

这不是一次偶发跑偏，而是运行时把正确答案判成非法以后，模型被迫找了一个错误但合法的替代品。

### 系统性统计

对 22 个 Story Start 做已知 NPC 名称交叉检查：

- 10 个开场明确提到了已知 NPC；
- 其中 9 个至少有一名指定 NPC 不在当前允许候选集合；
- 共识别 15 次明确 NPC 提及，13 次不在允许列表。

涉及的开场包括但不限于：

- `Field Trip`
- `First Blood`
- `Of Ales and Ambitions`
- `Of Hogs and Halflings`
- `Return of the Dragon Queen`
- `Seven Dead Must Die`
- `Inside Job`
- `Trollfood`
- `Two of Swords`

所以 Story Start 失败属于**架构性缺陷**。

### 根因

导入器只保存自由文本开场提示，没有编译出：

- 必须出现的角色 ID；
- 可选角色 ID；
- 禁止角色范围；
- 必须发生的事件；
- 固定对白；
- 停止条件；
- 初始任务；
- 开场特例移动。

静态 NPC 所在区域被错误当成了动态场景准入白名单。

### 修复原则

新增结构化 `StoryStartPlan`：

```ts
interface StoryStartPlan {
  id: string;
  locationId: string;
  areaId: string;
  requiredParticipantIds: string[];
  optionalParticipantIds: string[];
  forbiddenParticipantIds?: string[];
  requiredEvents: RequiredEvent[];
  exactDialogueConstraints: DialogueConstraint[];
  initialQuestOffer?: QuestSeed;
  languagePolicy: LanguagePolicy;
  sourcePrompts: PromptSource[];
  conflicts: CompileConflict[];
}
```

开场候选角色必须来自：

```text
requiredParticipants
+ optionalParticipants
+ 明确允许的当前区域动态实例
```

静态 `currentArea` 只能作为初始世界种子，不能覆盖 Story Start 的显式要求。

### 验收条件

- 22 个 Story Start 全部编译；无法解析的必须在资料库明确标红，禁止静默启动；
- 所有显式命名角色都能解析为唯一实体 ID；
- `Of Hogs and Halflings` 开场必有 Bark，不能擅自替换成 Ember；
- “不得出现其他角色”转化为真正的白名单；
- 固定事件、对白和停止点均有结构化验证；
- Story Start 编译冲突在模型调用前就被发现。

---

## P0-2：GM 不裁定任何行动，所有输入都默认允许

`src/gm-runtime.js:220-257` 中，任何非空玩家输入都得到：

```js
ruling: {
  status: 'allowed',
  scope: 'Resolve only direct, locally supportable consequences...'
}
```

系统没有分析：

- 玩家到底做了几个动作；
- 动作目标是谁；
- 是否在场；
- 是否有对应技能或道具；
- 距离、状态和资源是否允许；
- 是否需要检定；
- 难度是多少；
- 成功、部分成功还是失败；
- 应产生哪些权威后果。

因此当前“GM”只做了三件事：

1. 把玩家原话塞进 Prompt；
2. 列出当前人物；
3. 验证 Narrator 没使用未允许角色。

它更接近 Narrative Gatekeeper，不是 Game Master。

### 直接后果

- “查看桌面”和“徒手杀死巨龙”在系统层面同样 allowed；
- 是否成功完全由 Narrator 临场决定；
- 下一回合无法根据权威结果继续；
- 难度设置没有落点；
- 角色能力、资源和物品成为装饰数据。

### 修复原则

引入独立的 `TurnResolution`，Narrator 只能叙述批准后的结果：

```ts
interface TurnResolution {
  transactionId: string;
  intents: ParsedIntent[];
  targets: ResolvedTarget[];
  feasibility: FeasibilityResult;
  checks: CheckResult[];
  outcome: 'success' | 'partial' | 'failure' | 'blocked';
  stateOps: StateOp[];
  narrativeFacts: ApprovedNarrativeFact[];
  sceneChanges: SceneChange[];
  audit: ResolutionAudit;
}
```

正确顺序是：

```text
玩家行动
→ 解析意图
→ 解析目标
→ 检查规则与上下文
→ 计算结果
→ 生成 StateOp
→ Narrator 叙述批准事实
```

而不是让 Narrator 先写，再从文案里猜发生了什么。

---

## P0-3：结算只是 UI 文案，不会改变任何状态

`compileRulesContext()` 明确告诉 Narrator 不得自行修改数值、物品和状态，这条规则本身是对的。但 GM 也没有任何对应修改机制。

我注入了一个最小回合：

```text
使用药水
结算：药水 -1
结算：生命 +5
```

提交后：

- 生命值未变化；
- 药水数量未变化；
- 结算栏照常显示“药水 -1”和“生命 +5”。

这说明 `settlements` 是一组展示对象，不是状态变更的投影。

更糟的是，正式 Narrator JSON Schema 当前根本没有稳定定义权威 `settlements` 或 `stateDelta`。即使模型偶尔返回，运行时也不会应用。

### 必须改成

所有持久变化只能通过白名单 `StateOp`：

```ts
type StateOp =
  | { type: 'AdjustResource'; entityId: string; resourceId: string; delta: number }
  | { type: 'ConsumeItem'; entityId: string; itemId: string; quantity: number }
  | { type: 'GrantItem'; entityId: string; itemId: string; quantity: number }
  | { type: 'AddStatus'; entityId: string; status: StatusInstance }
  | { type: 'RemoveStatus'; entityId: string; statusId: string }
  | { type: 'MoveEntity'; entityId: string; locationId: string; areaId: string }
  | { type: 'SetScenePresence'; entityId: string; present: boolean }
  | { type: 'CreateQuest'; quest: QuestInstance }
  | { type: 'AdvanceQuest'; questId: string; stepId: string }
  | { type: 'CloseQuest'; questId: string; result: 'completed' | 'failed' }
  | { type: 'SetRelationship'; fromId: string; toId: string; delta: number }
  | { type: 'RevealKnowledge'; ownerId: string; factId: string }
  | { type: 'AdvanceClock'; minutes: number };
```

`settlements` 必须由已经成功应用的 `StateOp` 自动生成：

```text
StateOp → reducer → committed state → settlement projection
```

模型不能直接写账单。

### 验收条件

- 使用药水后数量只扣一次；
- 生命变化受上限和下限约束；
- 保存再加载后结果一致；
- 重放同一事务不会重复扣除；
- 结算栏和状态差异一一对应；
- reducer 拒绝负库存、未知实体、未知资源和非法状态。

---

## P0-4：NPC 没有动态实体状态，离场后会立刻“复活”成候选

场景候选来自世界包静态 NPC 的 `currentLocation/currentArea`。场景进入和离开只更新 `session.scene.characters`，没有更新 NPC 实例位置。

最小复现：

1. Ember 是 Hearthhome 的静态候选；
2. 让 Ember 进入当前场景；
3. 让 Ember 离开；
4. 当前场景为空；
5. 重新计算候选，Ember 立即再次出现，因为世界包仍写着她住在这里。

这意味着：

- NPC 离场没有持久意义；
- NPC 无法旅行；
- NPC 无法被拘捕、死亡、跟随或留在别处；
- 同一人物可能反复被当作“刚刚出现”；
- 静态包定义与动态世界状态混为一谈。

### 修复原则

世界包实体只做不可变定义：

```ts
WorldDefinition {
  npcDefinitions,
  locationDefinitions,
  itemDefinitions,
  ...
}
```

会话中建立动态实例：

```ts
EntityInstance {
  entityId,
  locationId,
  areaId,
  scenePresence,
  aliveState,
  statuses,
  resources,
  relationshipState,
  knowledgeState,
  lastUpdatedTurn
}
```

场景候选由动态实例查询，而不是重复读取导入包静态字段。

---

## P0-5：开场初始任务被完整导入，然后完整忽略

`presentStoryStart()` 已经把 `firstQuestContext` 投影出来，但：

- `createSession()` 不把它变成任务或任务提议；
- GM Context 不发送它；
- 开场 requiredFacts 甚至写着“无需自动生成任务”；
- 真实存档的 `objective` 为空。

以 `Of Hogs and Halflings` 为例，世界包明确提供了第一项危机和任务背景，游戏却既不显示任务提议，也不维护任务状态。

### 正确语义

初始任务不应该开场即“自动接受”。它应进入一个结构化的 Offer 生命周期：

```text
hidden seed
→ revealed offer
→ player accepts / defers / rejects
→ active quest
→ completed / failed / abandoned
```

Story Start 可以声明：

- `revealOnOpening: true`
- `autoAccept: false`
- `offerSourceCharacterId`
- `objectiveText`
- `initialSteps`

这能同时满足 External 的任务设计和“不要替玩家自动接受任务”的规则。

---

## P0-6：hydration 可以被旧事务合法覆盖

GM 的乐观锁只比较：

- revision；
- turn；
- updatedAt。

但 `hydrateSession()` 可以更改世界 Prompt、地点、人物等权威内容，却不提升 revision，也不可靠更新 updatedAt。

确定性复现：

1. 旧会话 Prompt 为 `OLD`；
2. 开启一个基于 OLD 快照的事务；
3. hydration 把 Prompt 更新为 `NEW`；
4. revision / turn / updatedAt 未变化；
5. 旧事务提交通过；
6. 会话 Prompt 又变回 `OLD`。

### 影响范围

最新版新建游戏阶段通常已经拿到完整世界详情，所以不能夸大成“每次新开局必然竞态”。真正高风险的场景是：

- 恢复旧存档；
- 世界包刷新；
- 兼容迁移；
- 异常恢复；
- 本地缓存不完整；
- 会话进入时后台补全资料。

### 修复原则

任何权威变更都必须：

- 走统一 reducer 或 migration transaction；
- 增加 revision；
- 记录 mutation ID；
- 更新 updatedAt；
- 禁止在活动回合事务中悄悄更换世界上下文。

进入游戏前必须 `await hydrate`。hydration 失败不得静默吞掉。

---

## P0-7：回合提交与 UI 呈现不是原子流程

正式回合大致顺序：

```text
begin
→ 请求模型
→ stage
→ commit session
→ 操作 DOM
→ persist
→ 展示 settlement
```

如果 commit 后的 DOM 或 persist 抛错，catch 会告诉玩家“本回合未能生成”，但内存中的 session 可能已经进入下一回合。

后果包括：

- 页面显示失败，状态已提交；
- 玩家重试同一行动，可能发生双重结果；
- 存档、内存和视图不同步；
- 错误提示与真实状态相反。

### 目标事务

根据项目文档对演出的要求，更合理的链路是：

```text
读取稳定快照
→ Resolve
→ 生成叙事
→ 验证
→ 在缓冲区逐段播放
→ 播放完成后原子应用 StateOp + NarrativeRecord
→ 原子持久化
→ 所有 UI 从 committed snapshot 刷新
```

如果决定先提交再播放，也必须把“回合已提交、播放失败”作为可恢复状态，而不能说“生成失败”。两者只能选一套并贯彻到底。

---

# 六、P1：严重削弱体验但不一定立刻崩溃的问题

## P1-1：世界资料库巨大，正式回合却没有检索

Larion 世界包包含约：

- 3081 个实体；
- 964 个区域；
- 296 篇 Lore；
- 20 个 Prompt；
- 22 个 Story Start。

项目已经实现 `WorldPackage.searchEntities()` 和 `buildGmContext()`，测试也通过。但正式 `compileContext()` 没调用它们。

回合生成主要只看到：

- 当前玩家；
- 当前场景角色；
- 当前区域静态候选；
- 上一段 tail；
- 最近三回合每回合末尾最多 500 字。

玩家提到一个远处地点、派系、历史人物、物品或旧任务时，没有检索对应实体。

结果就是：

- 世界大，但体验仍像通用奇幻续写；
- 地名和人物关系容易胡编；
- 隐藏信息无法按需揭示；
- Lore 只存在资料库，不存在游戏里。

### 修复方向

构建 Context Retrieval Pipeline：

```text
玩家动作关键词 / 实体提及
+ 当前区域
+ 当前 NPC
+ 活跃任务
+ 未解决线索
+ 最近关系变化
→ 检索候选
→ 可见性过滤
→ 去重和 token 预算
→ GM Context Slice
```

不能把整个世界包塞给模型，也不能继续完全不用。

---

## P1-2：只记最近三回合尾部，长期一致性必然崩

`compileContinuity()` 只保留最近 3 条记录：

- 玩家行动最多 160 字；
- 正文末尾最多 500 字。

它没有维护：

- 重要事实；
- 已答应的事情；
- 人物关系；
- 发现的线索；
- 活跃任务；
- 未解决威胁；
- 世界时间；
- NPC 去向；
- 知识来源。

因此只要游玩超过十几回合，前后不一致就会越来越频繁。

### 目标记忆结构

至少三层：

1. **短期事件窗口**：最近 3–5 回合的结构化事件；
2. **章节摘要**：按场景/任务压缩的 episode summary；
3. **正史账本**：人物、关系、承诺、线索、状态、位置和世界变化。

正史事实应有 provenance：

```ts
CanonFact {
  id,
  subjectId,
  predicate,
  value,
  visibility,
  sourceTurn,
  sourceBlockId,
  confidence,
  supersedes?
}
```

---

## P1-3：真实存档已经出现硬事实与正文正史冲突

旧存档中某高等精灵的权威摘要明确说明：

- 无法移动；
- 无法说话；
- 无法回应外界。

已经提交的正文却让他：

- 睁眼观察玩家；
- 主动放松肩膀；
- 偏头；
- 说出完整对白。

最新版新增的能力验证可能阻止未来继续生成类似段落，但旧正文仍会作为 continuity 发送给模型。

于是下一回合上下文同时含有：

```text
硬事实：此人不能说话。
最近正史：此人刚刚说了话。
```

当前没有冲突迁移或正史修复机制。

### 修复方式

Session v1 → v2 迁移时扫描：

- 已提交正文与硬事实冲突；
- 已删除实体仍在场；
- 区域 ID 与摘要不一致；
- 任务文字存在但 ledger 缺失；
- 角色资源缺失。

无法自动判断的冲突放入 `canonConflicts`，并提供三种策略：

- 以世界硬事实为准，旧正文标记为 retconned；
- 以旧正文为准，生成 session override；
- 用户选择。

不要默默把互斥事实一起继续喂给模型。

---

## P1-4：地点名称和地点摘要会错位

真实存档中出现：

```text
areaName：神经装置室
summary：植入舱室的描述
```

原因是 session 同时存储可变的：

- locationId；
- areaId；
- areaName；
- summary；
- exits；
- sceneCharacters。

hydration/normalize 过程中，会从包的默认地点或旧数据重新填 summary，导致 areaId 与 summary 分裂。

### 修复原则

`currentLocation` 只存身份和动态覆盖：

```ts
currentPosition: {
  locationId,
  areaId
}
```

名称、公开摘要、静态出口等从世界定义按 ID 派生。只有确实发生世界变化时，才写 session overlay。

Session validator 必须检查：

- area 属于 location；
- areaName 与定义一致；
- summary 来源明确；
- exits 的引用有效。

---

## P1-5：自定义角色只是名字和背景，原型数据被丢掉

世界包角色原型包含：

- Drives；
- Traits；
- Morality；
- Relationships 等模板。

资料库投影只保留：

```js
{id, name, description}
```

创建角色时最终保存：

- archetypeId；
- archetypeName；
- 背景；
- 目标；
- 空 traits。

最小复现的自定义角色拥有：

- 0 属性；
- 0 资源；
- 0 技能；
- 0 能力；
- 0 物品；
- 0 traits。

这使“选择原型”几乎只改了一个标签。

### 修复方向

建立 `CharacterBuildPlan`：

```ts
CharacterBuildPlan {
  archetypeId,
  traitIds,
  attributeAllocation,
  startingResources,
  startingSkills,
  startingAbilities,
  startingItems,
  drives,
  morality,
  relationshipSeeds,
  customBackground,
  personalGoal
}
```

创建前进行规则验证；创建后生成可审计的初始化 StateOps。

---

## P1-6：导入了 20 套 External Prompt，只用了两套

世界包包含诸如：

- Action 信息生成；
- DM Response；
- Encounter；
- NPC 更新；
- Resource 更新；
- Story；
- Item 使用；
- Summarization；
- Quest Guidance；
- World Background。

正式投影只读取：

- `generateInitialStart`
- `narrator-style`

这解释了为什么产品“看起来导入了 External”，行为却远不如 External。External 的体验来自多任务流水线，而不是单一 Narrator Prompt。

修复时也不能简单把 20 个 Prompt 全堆进一次调用。需要先识别每个 Prompt 的职责，把它们映射到：

- StoryStart Compiler；
- Intent Parser；
- Rules Resolver；
- State Update Planner；
- Narrator；
- Memory Summarizer；
- Quest Manager；
- Living World Scheduler。

无对应运行模块的 Prompt 应标记为“已导入未启用”，而不是制造一种已完整支持的假象。

---

## P1-7：Prompt 之间存在语言和格式冲突

导入的开场 Prompt 要求类似：

```text
ALWAYS begin ... NARRATOR: Long ago, in the world of LARION...
```

平台 Prompt 又要求：

- 输出中文；
- 不得出现 Narrator 标签；
- 使用结构化 blocks。

验证器随后会把 `Narrator:` 或 `旁白:` 标签剥掉，而不是把冲突当作编译错误。

真实开场因此出现中英混合：

```text
Long ago, in the world of LARION, Veska推开……
```

### 修复原则

新增 Prompt Compiler，建立明确优先级：

```text
平台安全/结构契约
> 会话语言策略
> Story Start 结构化约束
> 世界叙事风格
> 世界原始文本建议
```

原始 Prompt 不是无条件指令，而是需要解析和归一化的来源。

语言策略也应独立：

```ts
LanguagePolicy {
  interfaceLanguage,
  narrativeLanguage,
  preserveProperNouns,
  translateFixedPhrases,
  dialoguePunctuation
}
```

界面写着“界面语言不会翻译故事”，正式 Narrator 却始终强制中文，这也必须统一。

---

## P1-8：叙事证据验证仍然偏形式化

当前验证能检查：

- block ID 是否存在；
- 对话者是否在场；
- 角色是否允许说话、移动、回应；
- 进入/离开是否符合白名单。

这些是进步，但仍缺少语义验证：

- requiredFact 是否真的被正文支持；
- 固定事件是否发生；
- stopCondition 是否满足；
- forbiddenFacts 是否出现；
- 正文长度是否达标；
- 角色知识是否越权；
- 结算事实是否对应 StateOp。

验证器还会根据“某人说话”自动推断“某人进入场景”的证据，这属于循环证明：

```text
因为他被写成说话，所以证明他已经进入；
因为证明他进入，所以允许这句说话。
```

开场 fallback 更危险：一个通用兜底段落会被登记为所有 requiredFacts 的证据，等于让验证器自己伪造通过条件。

### 修复方向

只对会改变状态或正史的事实做证据要求，并建立结构化匹配：

```ts
ApprovedFact {
  id,
  type,
  subjectId,
  objectId?,
  requiredSemanticEvent,
  sourceConstraint
}
```

验证失败时：

1. 原草稿不提交；
2. 发出一次定向 repair；
3. repair 仍失败则展示可重试错误；
4. 状态保持不变；
5. 不生成假证据。

---

## P1-9：正式模式绕开了较完整的逐段播放系统

旧 Demo 已经拥有逐段播放、自动播放、跳过、对白呈现等逻辑。正式世界模式使用 `appendPreparedNarrative()` 一次性插入所有 blocks。

于是正式模式：

- 没有逐段节奏；
- 没有统一播放队列；
- 没有播放完成后的提交钩子；
- 演出体验比 Demo 更弱；
- 两套代码继续分叉。

修复方向不是把 Demo 再接回来，而是抽出单一 `NarrativePlaybackController`，Demo 和正式模式都只能调用同一接口，最终删除 Demo 专用状态机。

---

## P1-10：地图是展示地图，不是世界旅行系统

当前正式旅行主要支持同一 `currentLocation` 内的 area 切换。世界地图上的大量 location 多数只是视觉数据，并没有统一的跨地点路线、时间、队伍、遭遇和 NPC 移动。

旅行还会清空场景人物，不维护：

- 同行者；
- 队伍；
- 被护送目标；
- 追踪者；
- 坐骑/载具；
- 途中时间；
- 路线事件。

因此地图规模越大，玩家越容易发现它只是资料页。

---

# 七、P2：性能、资料库、设置和发布问题

## P2-1：新游戏页会并行下载每个世界的完整详情

`refreshNewGameWorlds()` 会对所有已安装世界请求完整 details。

单个 Larion world detail 约 1.46 MB。其中大头为：

- storyStarts 约 1.02 MB；
- premadeCharacters 约 0.23 MB；
- worldMap 约 0.17 MB。

一些 Story Start 自身达到 120–235 KB，因为每个 start 都复制整份 location / area / scene data。

当安装多个世界时，新游戏页会并行拉取全部大 JSON，解析并保存在内存里。

### 修复方向

拆分接口：

```text
GET /library/worlds                 → 轻量卡片摘要
GET /library/worlds/:id/setup       → Story Start 与角色创建摘要
GET /library/worlds/:id/start/:sid  → 单个 Story Start
GET /library/worlds/:id/map         → 地图分页/分区
GET /library/worlds/:id/entity/:eid → 单个实体
```

Story Start 只存 ID 引用，避免复制完整 areas。

---

## P2-2：世界回收站缺少完整恢复闭环

界面允许把世界移入回收区，但：

- 没有同等清晰的恢复入口；
- 没有检查依赖它的存档；
- 世界被移走后存档会因找不到已安装世界而无法加载；
- 世界回收使用 `renameSync`，没有复用导入器已有的 Windows rename fallback。

世界删除前至少要显示：

- 依赖存档数量；
- 活跃会话；
- 恢复路径；
- 是否保留兼容快照。

在恢复 UI 完成前，宁可隐藏世界删除按钮。

---

## P2-3：兼容检查过于刚性，世界更新可能直接锁死存档

存档要求世界 ID、版本和 hash 匹配。世界刷新后，即使只是修复描述或补充图片，也可能导致存档不可加载。

需要兼容策略：

- exact：完全相同；
- compatible：实体 ID 稳定，可迁移；
- needs-migration：有已知 schema 转换；
- incompatible：关键实体消失或语义破坏。

保存时应记录使用到的定义引用和必要快照，而不是只靠整个包 hash。

---

## P2-4：三个“会话规则”设置目前都是假设置

当前 `gameMode`、`difficulty`、`rulingStyle`、`livingWorld` 等主要保存在 localStorage，没有进入 GM Resolver 或 Narrator Context。

因此之前讨论的界面困惑只是表层问题。更大的问题是：

> 玩家无论选“宽容”还是“严苛”，正式规则行为都没有变化。

主界面最终可以压成两项：

1. **体验重点**：控制事件内容分布；
2. **游戏强度**：控制 DC、资源压力和失败后果。

但必须等 Resolver 有实际参数后再开放。

建议映射：

```ts
SessionPolicy {
  experienceFocus: {
    narrative: number,
    exploration: number,
    combat: number,
    survival: number
  },
  pressure: {
    baseDcShift: number,
    resourceCostMultiplier: number,
    consequenceTier: number,
    deathEnabled: boolean
  },
  readingLength: {
    targetChars: number,
    tolerance: number
  }
}
```

“阅读单位”应只控制生成长度和播放分页，不应该和难度混在一起。

---

## P2-5：Compatible API 后端忽略 UI 模型设置

Codex 后端会检查界面传入的模型和 reasoning 配置。Compatible API 调用链没有把相同 options 传给 `callCompatibleChatApi()`，模型主要来自环境变量。

用户在 UI 里改模型，可能只改了显示值。

必须：

- 统一 Provider 接口；
- 每个请求携带 validated model options；
- UI 显示服务端实际生效模型；
- 保存时区分“请求值”和“实际值”。

---

## P2-6：对话重复引号

Renderer 会自动给 dialogue block 添加中文引号，但模型输出本身可能已经带引号，导致：

```text
Ember没好气地说““门会自己关……””
```

修复很简单，但应该放进结构契约：dialogue block 的 `text` 必须是不含外层引号的纯对白。解析器统一剥掉一层成对引号，renderer 只负责呈现。

---

## P2-7：输入长度没有前端边界

行动输入框没有明确 maxlength，本地 HTTP body 上限约 256 KB。超长输入会：

- 增加 Prompt；
- 挤掉世界上下文；
- 导致成本和超时；
- 破坏 UI。

建议：

- 常规行动 1000–2000 Unicode 字符上限；
- 明确字数提示；
- 超长文本需要单独“长指令/背景补充”入口；
- 后端再次验证。

---

## P2-8：发布包包含不该交付的内容

压缩包包含：

- `.git`
- `.env.local`
- `.private`
- `.cache`
- `saves`
- 本地 worlds
- 乱码启动脚本

当前 `.env.local` 没有看到 API key，但发布流程依然危险。以后只要有人把密钥写进去，整个压缩包就会泄露。

建议新增确定性 release 脚本，白名单复制：

```text
src/
scripts/
schemas/
docs/ 必要文档
README.md
CHANGELOG.md
.env.example
启动游戏.bat
```

世界包和个人存档作为独立可选附件。

---

# 八、真实存档法医分析

最新版自带存档提供了比单元测试更有价值的证据。

## 8.1 开场被错误角色替换

存档选择：

- 世界：Larion；
- Story Start：`Of Hogs and Halflings`；
- 地点：Hearthhome。

预期：Bark 冲入，带来松露猪危机。

实际：Ember 出现并闲聊，Bark 和危机均缺失。

这与候选白名单冲突完全一致。

## 8.2 初始任务为空

Story Start 已包含 `firstQuestContext`，存档 `objective` 却为空，也没有 quest ledger。

## 8.3 对白标点重复

正文出现双层中文引号，说明生成 Schema 和 Renderer 的职责没有划清。

## 8.4 区域身份与摘要分裂

另一个存档进入“神经装置室”后，摘要仍描述上一间“植入舱室”。GM 同时接收新名字和旧事实，后续几个“继续”只会重复写走路、黏液、震动等泛化内容。

## 8.5 旧正史和新硬事实冲突

已有正文允许无法说话的角色开口。新 validator 会拒绝后续同类输出，但旧文本仍处于正史。没有迁移就继续游玩，模型只能在矛盾上下文里猜。

---

# 九、根因树

```text
体验不如 External
├─ 回合没有真正裁定
│  ├─ 所有行动默认 allowed
│  ├─ 无 check / outcome
│  └─ 无 StateOp / reducer
├─ 世界数据没有转成运行语义
│  ├─ Story Start 仍是自由文本
│  ├─ 指定 NPC 未转 ID
│  ├─ firstQuestContext 未进入任务
│  ├─ 20 个任务 Prompt 只用 2 个
│  └─ Lore/实体检索未接入
├─ 静态定义与动态状态混用
│  ├─ NPC currentArea 被当作实时位置
│  ├─ scene leave 不改变实例位置
│  ├─ area summary 重复存储
│  └─ 世界 hash 更新锁死存档
├─ Narrator 承担了过多职责
│  ├─ 同时决定规则结果和写正文
│  ├─ 证据验证只检查形式
│  ├─ Prompt 来源互相冲突
│  └─ fallback 伪造证据
├─ 事务边界错误
│  ├─ hydration 不提升 revision
│  ├─ commit 早于 UI/persist
│  └─ 错误提示与真实状态不一致
└─ 测试验证了错误的产品
   ├─ 大量测试属于 Demo
   ├─ UI 测试多为源码正则
   ├─ 无真实世界 Story Start 集成测试
   └─ 无浏览器 E2E / 长回合一致性测试
```

---

# 十、目标架构

## 10.1 单一权威状态

建议 Session v2：

```ts
interface SessionV2 {
  schemaVersion: 2;
  id: string;
  worldRef: WorldRef;
  policy: SessionPolicy;
  playerId: string;
  party: PartyState;
  currentPosition: PositionRef;
  worldClock: WorldClock;

  entityInstances: Record<string, EntityInstance>;
  quests: Record<string, QuestInstance>;
  relationships: RelationshipLedger;
  knowledge: KnowledgeLedger;
  canon: CanonLedger;
  openThreads: OpenThread[];

  narrative: NarrativeState;
  eventLog: CommittedTurnEvent[];

  revision: number;
  updatedAt: string;
}
```

世界包是 definition，Session 是 instance。不要再把动态世界写回静态投影对象。

## 10.2 单一回合流水线

```text
A. Capture stable snapshot
B. Parse intents
C. Retrieve relevant world/canon context
D. Resolve targets and feasibility
E. Run checks / calculate consequences
F. Produce TurnResolution + StateOps
G. Generate Narrator draft from approved facts
H. Validate narrative contract semantically
I. Play buffered narrative
J. Atomically commit StateOps + narrative + memory deltas
K. Persist one committed snapshot/event
L. Refresh UI solely from committed state
```

## 10.3 模型职责分离

可以使用同一底层模型，但任务契约必须分开：

| 模块 | 职责 | 能否改状态 |
|---|---|---|
| Intent Parser | 解析玩家意图、目标和顺序 | 否 |
| Context Retriever | 选择相关世界事实 | 否 |
| Rules Resolver | 计算可行性、检定与后果 | 只输出候选 StateOps |
| State Validator/Reducer | 验证并应用 StateOps | 是，唯一入口 |
| Narrator | 叙述批准结果 | 否 |
| Memory Extractor | 提取候选正史事实 | 需验证后提交 |
| Quest Manager | 任务状态机 | 通过 StateOps |
| Living World Scheduler | 离屏事件 | 通过 StateOps |

---

# 十一、缜密修复路线

下面的阶段按依赖排列。不要让 Codex 一次“全部修复”，它会在缺少数据契约时继续堆补丁。

## 阶段 -1：冻结与围堵

**预计：1–2 天**

### 任务

1. 给当前工作区打审查基线标签，例如 `audit/latest-broken-baseline`；
2. 保留真实失败存档作为只读 fixture；
3. 从 Larion 提取一个小型集成 fixture，只保留：
   - `Of Hogs and Halflings`；
   - Bark；
   - Ember；
   - Hearthhome；
   - 初始任务；
   - 相关 Prompt；
4. 新增确定性失败测试；
5. 修复启动脚本文件名和 dialogue 双引号；
6. 新增 release 白名单脚本；
7. 暂时隐藏或标记未生效的难度、裁定、活世界设置；
8. 在 Story Start 无法解析指定参与者时阻止启动，别再生成错误开场。

### 阶段出口

- 能一键复现当前 5 个核心失败；
- 压缩包不再携带个人配置和 Git；
- 错误 Story Start 会明确报错，不会静默替换角色。

---

## 阶段 0：Story Start Compiler

**预计：3–5 天**

这是最新版新增的最高优先级。

### 任务

1. 定义 `StoryStartPlan` Schema；
2. 导入器解析显式实体引用；
3. 对自由文本做辅助名称解析，但任何歧义必须生成诊断；
4. 支持 overrides 手工指定 participant IDs；
5. 编译：
   - required participants；
   - optional participants；
   - forbidden cast；
   - required events；
   - exact dialogue；
   - stop condition；
   - initial quest offer；
   - language policy；
6. 为 Prompt 来源建立优先级和冲突报告；
7. 开场 `allowedEnterCharacterIds` 由编译结果生成；
8. Story Start 需要的角色可通过一次开场 StateOp 临时移动/入场。

### 验收测试

- 22 个 Story Start 编译报告；
- 10 个命名 NPC 开场全部解析；
- 13 个缺失准入问题归零；
- Of Hogs 开场固定通过；
- forbidden cast 能拒绝 Ember；
- fixed dialogue 在语言策略下有明确处理方式；
- firstQuestContext 产生结构化 Offer。

---

## 阶段 1：Session v2 与动态实体实例

**预计：1–2 周**

### 任务

1. 定义 Session v2；
2. 世界 definition 与 session instance 分离；
3. 为玩家和 NPC 建立 `EntityInstance`；
4. currentPosition 只保留 locationId/areaId；
5. 动态场景、NPC 位置、队伍、状态写入实例；
6. 任何权威 mutation 增加 revision；
7. hydration 改为 migration transaction；
8. 建立 v1→v2 迁移；
9. 建立 `canonConflicts`；
10. 扩展 validator：
    - 位置引用；
    - 区域所属；
    - 资源上下限；
    - 库存非负；
    - 场景人物位置一致；
    - quest refs；
    - turn/revision/event log 一致。

### 验收测试

- NPC 离开后不会瞬间重新成为原地候选；
- NPC 可移动到另一个区域并保存；
- 同行者随玩家旅行；
- area summary 始终由 areaId 派生；
- hydration 会使旧事务 stale；
- v1 存档可迁移，冲突被报告。

---

## 阶段 2：StateOp + 纯 Reducer

**预计：4–7 天**

### 任务

1. 定义白名单 StateOp；
2. 写纯函数 reducer；
3. 每个 op 做前置条件检查；
4. 支持 transaction idempotency；
5. 写 state diff；
6. settlement 仅由 applied ops 生成；
7. 建立 rollback / dry-run；
8. event log 记录输入、结果、ops 和 hash。

### 验收测试

- 药水扣一次；
- 生命恢复不超过上限；
- 未拥有物品无法使用；
- 同一事务重复提交无副作用；
- 非法 op 整批拒绝，不出现半应用；
- settlement 与 diff 完全一致。

---

## 阶段 3：TurnResolution 与最小可玩规则闭环

**预计：1–2 周**

先做垂直切片，别一上来造完整 D&D。

### MVP 行为

- 观察；
- 对话；
- 移动；
- 使用物品；
- 使用能力；
- 通用属性检定；
- 生命/法力/耐力；
- 简单状态；
- 一次攻击/防御交换；
- 受阻行动；
- 部分成功；
- 跨 location 旅行。

### 规则原则

- 无风险日常行为不检定；
- 不确定且有代价的行为才检定；
- 检定使用可重放随机种子；
- outcome 在 Narrator 之前确定；
- 玩家越权动作可以 blocked 或 reframed，不能默认成功；
- 所有持久结果必须对应 StateOp。

### 两项会话设置在此阶段真正接入

1. **体验重点**：只影响内容选择权重；
2. **游戏强度**：影响 DC、资源成本、后果等级和死亡开关。

“裁定方式”先移入高级设置，只有当它确实独立于难度时再开放。

### 验收测试

建立 30 个表驱动场景，包括：

- 无风险观察；
- 没有钥匙开锁；
- 有钥匙开锁；
- 药水不足；
- 资源耗尽；
- 状态阻止行动；
- 简单攻击；
- 部分成功；
- 致命失败；
- 轻松/标准/严苛强度差异。

---

## 阶段 4：世界检索与正史记忆

**预计：1 周**

### 任务

1. 把 `WorldPackage.buildGmContext()` 接入正式 GM；
2. 从玩家动作解析实体 mention；
3. 按当前场景、活跃任务、open threads 补充检索；
4. 做 visibility/filter；
5. 设 token budget；
6. 建立 Canon Ledger；
7. 每回合提取候选事实，再由 validator 审批；
8. 建立 episode summary；
9. 建立 unresolved threads；
10. 保存 knowledge provenance。

### 验收测试

- 20 回合后仍记得名字、承诺和线索；
- 提及远方已知地点时能检索正确资料；
- NPC 不会知道未获知秘密；
- 隐藏 Lore 不会因搜索直接泄露；
- Context 大小稳定在预算内；
- 同一事实不重复堆积。

---

## 阶段 5：Narrator Contract 与语义验证

**预计：4–7 天**

### 任务

1. Narrator 输入只含批准结果和允许叙述的事实；
2. dialogue text 规定不含外层引号；
3. SceneChange 只能反映已批准变更；
4. RequiredEvent 做结构化语义检查；
5. 检查 fixed dialogue、stop condition、forbidden facts、长度；
6. 检查角色知识边界；
7. validation failure → targeted repair；
8. repair failure → 不提交、可重试；
9. 删除 generic fallback 假证据；
10. Prompt Compiler 统一语言和格式。

### 验收测试

- 指定角色和事件缺失时必失败；
- 未批准伤害/奖励不进入正文；
- 不再出现双引号；
- 失败 fallback 不改变状态；
- 固定对白的翻译策略稳定；
- 不再自动剥掉冲突标签来假装合法。

---

## 阶段 6：原子回合控制器和正式 UI 统一

**预计：1 周**

### 任务

1. 新建 `TurnController`；
2. 统一 loading/cancel/retry；
3. 统一逐段播放队列；
4. 播放缓冲与 committed state 分离；
5. 一次性提交 narrative + ops + memory；
6. 一次性持久化；
7. UI 从 committed snapshot 重绘；
8. 删除 Demo 专用回合状态；
9. 增加 Playwright 或同级真实浏览器 E2E。

### E2E 必测

- 新游戏 → 开场 → 行动 → 保存 → 刷新 → 恢复；
- 使用物品；
- NPC 进出；
- 旅行；
- 模型返回非法草稿；
- 模型超时；
- commit 后渲染异常；
- 本地存储满；
- 世界包更新；
- 存档迁移。

---

## 阶段 7：任务、关系和活世界

**预计：至少 2 周，视范围增加**

只有前六阶段稳定后再做。

### 任务系统

- Offer / Accept / Defer / Reject；
- 目标步骤；
- 前置条件；
- 成功/失败；
- 奖励 StateOps；
- 来源和证据；
- 多任务冲突。

### 关系系统

- 结构化关系值；
- 关系事实；
- 信任、恐惧、敌意等维度；
- 可见表现与隐藏状态分离。

### 活世界

- 世界时钟；
- 调度队列；
- 离屏实体行动；
- 只通过 StateOps 更新；
- 玩家可感知后才进入 Narrative Context。

在真实 scheduler 完成前，删除或隐藏“活世界”开关。

---

## 阶段 8：性能、资料库与发布整理

**预计：4–7 天**

- 轻量世界列表；
- Story Start 按需加载；
- 地图分页或分区；
- 实体按需读取；
- Story Start 不再复制整份 location data；
- 世界回收站恢复；
- 删除前检查存档依赖；
- 世界兼容迁移；
- 拆分 `app.js`；
- 删除正式路径中的 Demo；
- 自动 release zip；
- 发布前 secret scan。

---

# 十二、建议的前 24 个 Git 提交

每个提交都应独立通过测试，Codex 一次只处理一个。

1. `test: add Larion opening integration fixture`
2. `test: reproduce missing required story-start participants`
3. `fix: normalize dialogue outer quotes`
4. `chore: restore correctly named Windows launcher`
5. `build: add release whitelist and secret exclusions`
6. `feat: define StoryStartPlan schema`
7. `feat: add story-start participant resolver diagnostics`
8. `fix: compile Of Hogs required cast and forbidden cast`
9. `feat: compile required events and stop conditions`
10. `feat: convert firstQuestContext into quest offer seed`
11. `fix: await hydration before opening and increment revision`
12. `fix: derive active area presentation from areaId`
13. `feat: introduce Session v2 schema and v1 migration`
14. `feat: add dynamic entity instances and scene positions`
15. `feat: define StateOp schema`
16. `feat: add validated idempotent state reducer`
17. `fix: derive settlements from applied StateOps`
18. `feat: implement item/resource/status vertical slice`
19. `feat: implement generic checks and pressure policy`
20. `feat: implement party-aware inter-location travel`
21. `feat: wire world context retrieval into GM`
22. `feat: add canon ledger and open-thread memory`
23. `feat: enforce narrator semantic contract and repair`
24. `refactor: add atomic TurnController and browser E2E`

之后才开始完整任务、关系和活世界。

---

# 十三、测试矩阵必须重做

## 13.1 单元测试

- StoryStart compiler；
- entity resolver；
- reducer；
- rule checks；
- memory dedup；
- migration；
- Prompt compiler。

## 13.2 契约测试

- 每个 Provider 返回统一 Draft Schema；
- Narrator 不能越权写 StateOp；
- required event 和 fixed dialogue；
- language policy；
- error/retry contract。

## 13.3 集成测试

至少保留 5 个真实世界切片：

1. 指定外来 NPC 冲入的开场；
2. 当前区域静态 NPC 不应出现；
3. 初始任务提议；
4. 跨地点旅行；
5. 隐藏 Lore 按条件揭示。

## 13.4 浏览器 E2E

不要继续用源码正则代替点击。必须跑：

- 设置；
- 新游戏；
- 角色创建；
- 开场；
- 输入；
- 播放；
- 面板更新；
- 保存；
- 恢复；
- 错误处理。

## 13.5 长回合一致性

固定 RNG 和模型 fixture，跑：

- 20 回合；
- 50 回合；
- 100 回合事件日志回放。

检查：

- NPC 位置；
- 资源守恒；
- 任务状态；
- 关系事实；
- 不可逆事件；
- 记忆召回；
- event log 重放 hash。

---

# 十四、迁移与兼容策略

修复不能直接让现有存档全废。

## v1 → v2 建议

1. 读取旧 Session；
2. 通过 world definition 解析所有 ID；
3. 用 scene characters 和正文尾部推断当前动态实例；
4. 将 player rules 转为 instance；
5. 将 objective 转为 legacy quest；
6. 扫描 narrative records 提取候选 canon；
7. 检测硬事实冲突；
8. 生成迁移报告；
9. 保存原文件备份；
10. 新存档写 schemaVersion 2。

对于无法证明的旧状态，不要凭模型自动决定。用：

```text
unknown / unresolved / needs-user-choice
```

比编造一个看似完整的迁移结果更可靠。

---

# 十五、暂时不要做的事

1. **不要继续大规模堆 Narrator Prompt。**缺的是权威结果和相关事实，不是更多形容词。
2. **不要先做完整战斗系统。**先让一次药水、一次检定和一次移动可靠提交。
3. **不要先润色三个会话规则下拉框。**现在它们不生效，文案优化没有实际价值。
4. **不要把 External 的 20 个 Prompt 全塞进一次模型调用。**那只会制造更长的冲突指令。
5. **不要让模型直接修改任意 JSON Patch。**必须使用白名单 StateOp 和纯 reducer。
6. **不要继续维护 Demo 与正式世界两套状态机。**测试越多，假安全感越强。
7. **不要静默修复非法输出。**剥标签、补证据、替换角色都会掩盖契约错误。
8. **不要一次让 Codex“完成整个路线”。**每个提交都要有失败测试、明确输入输出和验收条件。

---

# 十六、优先级总表

| 优先级 | 问题 | 当前影响 | 先决条件 |
|---|---|---|---|
| P0 | Story Start 指定角色被排除 | 开场无法按世界包执行 | StoryStart Compiler |
| P0 | 所有行动默认 allowed | 没有真正游戏裁定 | TurnResolution |
| P0 | 结算不改变状态 | RPG 数值与物品是假的 | StateOp / reducer |
| P0 | NPC 无动态位置 | 场景连续性崩溃 | Session v2 |
| P0 | firstQuestContext 被忽略 | 开局任务消失 | StoryStart + Quest Offer |
| P0 | hydration 可被旧事务覆盖 | 世界资料回滚 | revisioned mutation |
| P0 | commit/UI/persist 半事务 | 显示与存档不一致 | TurnController |
| P1 | 世界检索未接 | 大世界仍是泛化续写 | Retrieval pipeline |
| P1 | 记忆只有三回合尾部 | 长局必忘 | Canon ledger |
| P1 | area summary 错位 | 当前场景自相矛盾 | 派生视图 |
| P1 | 自定义角色空壳 | 角色选择无规则意义 | CharacterBuildPlan |
| P1 | Prompt 冲突 | 中英混合、格式打架 | Prompt Compiler |
| P1 | 验证只看形式 | 错正文可合法提交 | semantic validator |
| P1 | 正式模式绕开播放 | 演出弱于 Demo | unified playback |
| P2 | 世界详情过大 | 新游戏页扩展差 | lazy API |
| P2 | 世界回收不可恢复 | 存档可能失效 | dependency-aware trash |
| P2 | 设置未生效 | UI 欺骗玩家 | SessionPolicy + Resolver |
| P2 | API 模型设置忽略 | 选择与实际不符 | provider abstraction |
| P2 | 发布包夹带私有内容 | 泄露/体积风险 | release script |

---

# 十七、最终判断

最新版暴露的问题确实比上一版多，但需要区分两件事：

- 核心代码没有突然全面退化；
- 更完整的世界包把原本潜伏的集成缺陷全部照了出来。

现在最糟糕的地方并非“AI 写得不够像 External”，而是系统导入了 External 的复杂语义，却把它压扁成：

```text
一段开场提示
+ 当前房间静态 NPC
+ 三回合尾部
+ 一个只会说 allowed 的 GM
```

要真正超过 External，靠的是更明确、更可审计的架构：

```text
StoryStartPlan
→ Session v2
→ TurnResolution
→ StateOp Reducer
→ Context Retrieval
→ Canon Memory
→ Narrator
→ Atomic Turn Controller
```

修复成功的第一块里程碑不应该写“支持完整 RPG”。应当是下面这条可验证的垂直切片：

> 选择 `Of Hogs and Halflings`，Bark 按指定方式入场并说出危机；任务作为提议出现；玩家接受后使用一件物品、进行一次检定、移动到另一个区域；所有 NPC 位置、库存、资源、任务、正文和存档在刷新后完全一致。

这条链路跑通以后，项目才从“有 RPG UI 的 AI 续写器”跨进“可以继续扩展的文字 RPG”。
