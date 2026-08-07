# 端到端验收场景

每个场景必须有确定性自动测试；标记 UI 的场景还要有浏览器 E2E。

## A01 治疗药水闭环（UI）

**Given** 玩家 HP 10/20，治疗药水 2。
**When** 输入“喝下一瓶治疗药水”。
**Then** resolver 批准一个 inventory -1 和 resource +N；Narrator 只叙述批准结果；播放和保存成功后 HP 与数量变化；结算从 applied ops 生成；刷新读档后仍一致；重复 transaction 不二次扣除。

## A02 资源已满

满 HP 使用药水时按世界/规则定义返回 blocked 或只消耗为 0 的明确结果；不得正文说恢复、状态不变却仍扣物品。

## A03 Larion 指定角色开场（UI）

Story Start 要求 Bark 冲入 Hearthhome。Bark 通过 initial transition 创建实例并进入场景；模板居所不阻止；禁止人物不出现；Ember 不顶替；固定对白按 semantic/literal policy 处理。

## A04 中文叙事（UI）

`narrativeLanguage=zh-CN`，英文源世界。开场不出现未本地化 `Long ago, in the world of LARION`；专名按词表；对白可自然使用“你”；旁白保持指定视角；无双层引号。

## A05 地点旅行与 hydration（UI）

从区域 A 旅行到 B。标题、地图 current node、摘要和候选人物全部绑定 B；异步 hydration 或刷新不能把摘要写回 A；旧事务提交被 stale revision 拒绝。

## A06 NPC 离场和返回

NPC 从 A 离场到 B 后，不再作为 A 的模板候选自动复活。只有新的规则 op 或 Story Start transition 能改变实例位置。

## A07 Narrative 验证失败

Narrator 让不可说话角色对白。验证失败，turn/revision/状态/存档均不变；UI 展示重试；第二次合法结果仍使用同一 resolution 或明确新 transaction，不重复规则 roll。

## A08 保存失败恢复（UI）

正文播放完成后模拟磁盘写入失败。UI 进入 recoverable-save-error，不接受下一回合，不显示最终结算；重试保存成功后一次提交；刷新可恢复。

## A09 双击与 Enter（UI）

快速双击发送并同时按 Enter，只产生一个 transaction、一个模型请求和一个 turn。

## A10 自定义原型

选择包含性格、驱动力、traits、resources 和 skills 的原型。创建 Session 后数据完整，Context Builder 能检索；UI 预览与存档一致。

## A11 任务提议与接受（UI）

开场揭示请求时创建 `offered` 任务；玩家明确接受后变 `active`；拒绝保持可追踪但不惩罚；完成只结算一次。

## A12 世界升级

存档引用旧世界哈希，安装兼容新版本。适配器重绑定模板 ID并生成报告；无阻断冲突可继续；有冲突只读打开，不静默覆盖。

## A13 50 回合记忆

第 2 回合建立人物承诺，第 40 回合再次提及。Context Builder 检索该事实；Narrator 不依赖最近三回合尾部也能保持一致。

## A14 导入状态

有未解析 script 或普通待审映射的 External 包显示 Needs review；来源内容保持禁用且没有运行 blocker 时允许挂载测试。Story Start 硬冲突、损坏引用或无法建立默认开场的包保持不可挂载；修正 override 后重新编译并通过开场模拟。

## A15 发布树

从发布脚本生成 ZIP，内容不含任何禁止目录、绝对路径、真实存档或私人文字；解压后服务可启动，版本与标签一致。
