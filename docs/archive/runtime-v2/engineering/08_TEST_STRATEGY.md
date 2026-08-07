# 测试策略与门禁

## 1. 原则

- 默认 `node --test` 必须始终全绿；旧测试全绿不能阻止建立独立的已知失败复现。
- 测试固定产品语义，不固定当前函数名或正则片段。
- 结构存在测试只用于静态壳；核心行为必须调用真实模块并检查状态前后差异。
- 所有 AI 相关业务有确定性 fake response；真实模型只做额外 smoke。

## 2. 分层

### Schema / Contract

验证示例、required 字段、oneOf、未知操作和版本。

### Reducer 单元测试

每种 StateOp：正常、边界、非法目标、幂等、组合顺序、整批回滚。

### Resolver 单元测试

- 无需检定的普通行动；
- blocked；
- needs-check；
- 成功/失败/partial；
- 强度设置映射；
- 物品、资源、能力和地点限制。

### Story Start / Importer

- 指定人物动态入场；
- required/forbidden 冲突；
- fixed phrase 本地化；
- Prompt scope；
- sourceRef；
- V34/V35 adapter；
- Playable gate。

### 事务集成

- stale revision；
- Narrative 失败不提交；
- 播放取消；
- 双击提交；
- 保存失败恢复；
- 重复 transaction/op 幂等。

### 浏览器 E2E

使用本地服务和 fake Narrator 覆盖 `11_ACCEPTANCE_SCENARIOS.md` 中 UI 标记场景。

### 长回合一致性

确定性生成 50–100 回合状态变化，检查：

- 资源和库存守恒；
- NPC 不复活；
- 任务不重复创建/完成；
- 正史事实不互相覆盖；
- 存档 round-trip；
- Context Builder 能检索早期相关事实。

## 3. 命令基线

当前项目：

```powershell
node --test
node --check src/app.js
node --check src/gm-runtime.js
node --check src/session-runtime.js
```

重构后建议增加但不强制一次完成：

```powershell
node --test tests/contracts tests/runtime tests/importer tests/integration
node scripts/spec/validate-spec-package.mjs .
node scripts/spec/check-release-tree.mjs <staging-dir>
npx playwright test
```

阶段任务列出的命令是最低集合，`text-adventure-fastpaths` 不能再缩减。

## 4. 冻结失败场景

任务 00 至少加入以下在旧实现上失败的测试：

1. 喝药：HP 增加、数量减少、刷新后一致、settlement 从状态差异生成。
2. Bark 开场：Story Start 允许指定角色动态入场，不由 Ember 替代。
3. 中文叙事：不输出未本地化英文固定开头；对白允许第二人称。
4. hydration：旧事务不能覆盖新增世界资料；areaId/summary 一致。
5. NPC 离场：不会因模板候选在下一回合原地重新出现。
6. save failure：页面和内存不宣布回合完成。
7. 自定义原型：驱动力、traits 和规则数据进入 Session 与 Context。

这些场景进入独立 expected-failure harness。harness 只有在旧实现以预期稳定错误码失败时才返回成功；修复某场景的同一提交必须把它从红基线清单移入普通回归测试。禁止让默认 `node --test` 长期红灯，也禁止只写 `todo` 占位。

## 5. 测试修改审计

每次 diff 若修改现有测试，阶段报告必须列出：

- 原断言；
- 新断言；
- 规格依据；
- 是否降低覆盖。

独立复审对“实现和测试由同一对话同时重写”的部分重点检查。


## 6. Expected-failure harness

建议命令：`node scripts/known-failures/run-known-failures.mjs`。它读取场景清单、执行确定性复现、校验预期错误码和失败阶段，并在所有已知失败准确重现时退出 0。任何错误消失、错误码漂移或出现额外副作用都使 harness 失败，迫使阶段报告说明变化。

使用结构化源码证据的 sentinel 必须标记为 `provisional` 并声明强制替换阶段。目标阶段一旦能提供最小、无副作用、可注入的测试 seam，必须在该阶段把 sentinel 换成真实行为测试；不得让 structural sentinel 成为长期验收依据。
