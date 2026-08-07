# 目标架构

## 1. 三层边界

```text
External Source / 手工世界素材
        ↓ 无损导入、版本适配、语义提取与本项目映射
WorldIR 与原生世界模板
        ↓ 开场/实体/任务/Prompt 编译
Session v2 动态实例与权威状态
        ↓ TurnIntent → TurnResolution → NarrativeDraft → Commit
UI、存档、日志和结算投影
```

### 世界模板层

保存不会随单次游玩直接变化的内容：人物模板、地点模板、规则定义、Story Start、任务模板、Lore、Prompt policy、来源追踪和本地化词表。

### 会话实例层

保存已发生的事实：玩家资源、物品堆栈、NPC 当前区域、死亡/离场、关系、知识、任务状态、已发现地图、当前场景、正史和应用过的操作 ID。

任何 hydration 都只能补全模板引用和缺失展示数据，不能覆盖已提交实例事实。

### 呈现层

UI 只读取会话快照和派生视图。面板、结算、角色卡、任务栏和地图都不能维护第二份独立“真实状态”。

## 2. 目标模块

在不引入生产框架的前提下，逐步增加浏览器/Node 双用 IIFE 模块：

```text
src/runtime/
  contract-runtime.js       运行时结构验证与版本常量
  session-v2.js             创建、规范化、只读选择器
  migration-runtime.js      v1→v2 与冲突报告
  state-ops.js              StateOp 校验、排序和幂等
  state-reducer.js          纯函数 applyStateOps
  rule-resolver.js          意图、检查、失败和 approvedOps
  story-start-compiler.js   开场 IR → 初始事务与 NarrativeContract
  context-builder.js        相关实体、正史、人物和语言上下文
  turn-controller.js        事务状态机与恢复
  settlement-projector.js   StateOp → 玩家可见结算
  narrative-validator.js    结构、证据、人物能力和语言验证
```

现有文件的演进：

- `src/session-runtime.js`：保留兼容 façade，逐步委托给 v2 模块。
- `src/gm-runtime.js`：保留公共入口，移除“所有行动 allowed”和直接采信 settlements。
- `src/app.js`：只做 DOM 绑定、视图投影和控制器调用；不新增规则。
- `scripts/import-external-world.mjs`：改为版本适配与 WorldIR 编译入口。
- `scripts/library-manager.mjs`：只挂载通过兼容验证的编译产物。

## 3. 单一回合流水线

```text
Idle
  → Hydrating/Guarded Ready
  → Planning
  → Resolving
  → AwaitingNarrative
  → ValidatingNarrative
  → Presenting
  → Committing
  → Persisting
  → Idle
```

失败分支：

```text
Planning/Resolving 失败 → 不创建正文，不修改状态
Narrative 失败       → 保留 resolution，可有限重试，不修改状态
Presenting 取消      → 保留待提交事务，可恢复或明确放弃
Commit 冲突          → 拒绝旧事务，重新基于新 revision 规划
Persist 失败         → 内存不得宣布完成；进入 recoverable-save-error
```

## 4. 权威职责

### Rule Resolver

负责：

- 识别行动目标和类型；
- 检查人物能力、地点、物品、资源和状态；
- 按游戏强度决定检查与失败后果；
- 产生 `TurnResolution.approvedOps`；
- 拒绝不可表达或不合法的操作。

### Narrator

只负责：

- 依据已批准结果写正文和对白；
- 标注每项 required fact / approved op 的正文证据；
- 通过 `proposedObservations` 提议严格白名单、可拒绝的低权限场景事实；
- 不能创造或修改资源、库存、任务、关系、人物实例、路线、伤害和其他机械状态。

### Reducer

负责：

- 校验并按顺序应用 StateOp；
- 保证幂等和边界；
- 输出新快照和应用报告；
- 不访问 DOM、网络、模型或文件系统。

### Turn Controller

负责：

- 生命周期、重试、取消和 stale transaction；
- 播放完成后的原子提交；
- 保存失败恢复；
- 防重复点击和同一事务重复应用。

## 5. Revision 规则

- `session.revision` 是所有权威状态的单调整数。
- hydration 若会改变会话内可见模板快照，也必须创建受控 migration/hydration 事务并提升 revision；纯缓存填充不得写回 session。
- `baseRevision` 不匹配时拒绝提交。
- `transactionId` 和每个 `opId` 必须全局唯一；已应用 op 再次提交返回幂等成功，不重复改变状态。

## 6. 设置简化

主界面保留两项：

1. `experienceFocus`：故事更常围绕什么内容展开。
2. `gameIntensity`：裁定严格度、资源压力和失败后果。

内部可以保留高级 policy，但主界面不再展示三个含义重叠的抽象设置。每个选项必须映射到明确 resolver 参数和测试，未接入前隐藏。

## 7. 不允许的捷径

- 让 Narrator 返回完整 Session 或任意 JSON Patch。
- 为每个世界注册专用 JavaScript 回合逻辑。
- 在 reducer 中根据中文文本猜测状态变化。
- 用 `app.js` DOM 文字作为状态来源。
- 为兼容旧存档静默恢复已知错误事实。
- 把所有未知行为默认判为成功。

## 8. 两阶段事务控制

在 Session v2 前先实施 Atomic Guard MVP：开场等待 hydration、会话 busy/transaction identity、防旧 revision 覆盖、错误阶段分类、候选持久化与活动内存切换顺序。阶段 09 再加入播放恢复、取消、重试、幂等和完整状态机。
