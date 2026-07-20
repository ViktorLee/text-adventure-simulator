# v0.8.0 基线与大修范围

## 固定基线

```text
标签      v0.8.0
提交      4e78687fb03f558e5916b58f8cca274f3f6f4b20
测试      node --test → 68 passed
app.js    4294 行
styles.css 5984 行
gm-runtime.js 426 行
session-runtime.js 810 行
```

关键文件 SHA-256：

```text
src/app.js                  015feb26a43a233f47b3bdf9033e68fb576409d475ec3cacd618c5ba128eb835
src/gm-runtime.js           3c992a7c04f35244f798b4a391793d39c3ffa12c6832f0adb1a3cbf321c5c042
src/session-runtime.js      6563e619d69ee96815a8c0dadfd8038ef9a3ba5b201691d424267cfa008ef365
scripts/import-external-world.mjs ebaefac90e914410d818994a9514e7c5052149e9cc29c09613b47c4759171927
scripts/library-manager.mjs 69d7392a7d2c3046ff58883a59d736934a236f18b6f8b0a41acea8e9acf7c741
```

此前审查的 `(3)` 工作区与正式 `(4)` 发布版核心代码一致。差异仅为 `src/index.html` 版本号、对应测试中的版本号和 `CHANGELOG.md` 发布记录。


## 当前运行时的准确基线定性

当前产品不是纯粹的“模型续写后保存正文”。`beginTurn()`、`stageTurn()`、`commitTurn()` 已经提供：私有事务快照、revision/turn/updatedAt 并发检查、结构化 narrative blocks、场景人物约束和 required-fact evidence 引用验证。

这些保护属于迁移基线，必须先被回归测试冻结。Runtime v2 可以更换实现和 API，但不能无证据删除其可观察保障。

核心缺陷仍然成立：所有非空行动默认 allowed，通用 StateOp/reducer/Resolver 缺失，`settlements` 不驱动持久状态，因此规则裁定和权威状态闭环严重不足。

## 自动测试的真实含义

68 项测试证明当前实现满足当前测试中写下的断言。它没有证明：

- 物品、资源、任务和关系会按 AI 结算真实改变；
- Story Start 的自由文本要求与静态角色位置可同时满足；
- 长回合正史不会冲突；
- 浏览器中的所有按钮连接到正式运行时；
- UI 失败后不会产生半提交；
- 中文叙事不会混入世界包硬编码英文；
- External 转换后的语义与 External 运行时等价。

因此任务 00 必须先把已复现缺陷变成失败测试，不能把“68/68”当作可玩性证明。

## 已确认的 P0

1. GM 对所有非空行动固定 `allowed`，没有检查、难度、成功等级和结构化后果。
2. Narrator 返回的 `settlements` 只写入日志，不改变玩家资源或库存。
3. Story Start 指定人物可能被静态位置候选规则排除；Larion 多数点名开场都存在这种冲突。
4. 世界模板与动态实例混用，NPC 离场、旅行和重新 hydration 后可能回到模板状态。
5. hydration 不提升事务 revision，生成中的旧快照可覆盖新加载资料。
6. 回合先提交内存状态，再执行部分 UI 呈现和保存；后续异常会造成“界面失败、状态已成功”。
7. 初始任务和大量 External 内容被导入但未进入通用运行闭环。

## 已确认的 P1

- 每回合主要只看最近三回合尾部，缺少长期正史和相关实体检索。
- 自定义角色原型只保存名称，驱动力、人格和多数规则数据丢失。
- 地点 `areaName` 与 `summary` 会被不同来源合并成两个场景。
- 人物传入 Narrator 时被压缩为名称、role 和一行摘要，完整人格、欲望、关系、知识大量丢失。
- 世界包 Prompt 直接拼接，缺少作用域、语言和“逐字/语义”分类。
- 证据验证只检查块 ID 存在，未验证文本是否真的支持事实。
- 正式世界模式没有完整复用逐段播放、跳过和提交后的统一呈现流程。
- 对话数据与渲染器可能各加一次外围引号。
- 会话规则控件含义重叠且多数未接入规则。

## UI 审计边界

此前只完成代码级和局部截图审查，未完成所有页面、错误态、分辨率和键盘操作的浏览器矩阵。大修把 UI 浏览器 E2E 作为正式阶段，不得继续称“已完整审计”。

## 发布基线风险

当前发布 ZIP 包含：

- `.git/`
- `.env.local`
- `.cache/`
- `saves/`
- `.private/`
- 本地世界目录

`CHANGELOG.md` 还记录了私人图片说明。即使这些文件未被 Git 跟踪，打包整个工作目录仍会泄露。任务 01 必须建立 allowlist 发布树和隐私清理流程，之后才能继续公开分发。

## 本轮包含

- Session v2 与确定性迁移
- StateOp 与纯 reducer
- 最小可玩裁定闭环
- Story Start 编译
- External WorldIR 与兼容报告
- 上下文检索、正史和语言分层
- 原子回合控制器
- 正式 UI 运行时统一和浏览器 E2E
- 任务生命周期最小闭环
- 关系投影的独立最小闭环
- Live World 仅在产品策略确认后进入可选阶段
- 发布清洁、性能和最终迁移门禁

## 本轮不包含

见 `13_DEFERRED_SCOPE.md`。尤其不做完整 D&D 战斗引擎、通用脚本语言、移动端重做、多人同步或前端框架迁移。
