# TAS AI DM First：真实 6.1 场景试玩与修复

> 记录日期：2026-11-05。接续[第 6–8 节受控组合验证](TAS_AI_DM_FIRST_SECTIONS6_8_EXECUTION.md)，本次选择实施指南第 8 节的“普通交谈”和“合理自由行动”，调用真实登录 CLI 模型。本文仅描述下面的合成场景与实际执行边界。

## 实际调用环境

- 主模型为 `gpt-6.1-sol / low`，调用后端为 Codex；辅助配置为 `gpt-6.1-terra / low`，本次选取的场景实际辅助调用为零，不能据此判断辅助模型生成质量。
- 本机当前用户 npm CLI 为 0.166.0，真实模型目录包含 Sol 与 Terra 6.1。SDL runtime 子进程解析到另一份仓库缓存 CLI 0.145.0，其目录与当前用户不同；此前据该目录判断“本机没有 6.1”属于环境范围判断错误。
- 真实请求改用当前用户环境，显式指定已核对的 0.166.0 可执行文件；runner 在读取目录和每次调用前检查选中的执行文件。游戏模型偏好和个人 CLI 安装沿用原值。
- Fixture 使用合成世界、稳定角色 ID、临时服务端口和临时文件存档。链路为真实 HTTP DM Director 查询／执行反馈 → GM begin → 真实 Narrator → GM stage → 原文归档准备 → atomic persist/apply → 文件 checkpoint 重开。未进行浏览器交互；此 runner 直接使用 atomic runtime，TurnController 的组合证据仍以此前受控回归为准。

## 普通交谈：两轮问路与雨天建议

输入：

1. “老板，从这里去渡口怎么走？我得赶明早的船。”
2. “那明早要是还下雨，怎么走比较稳妥？”

两轮 DM 都直接 finish，没有查询、检定或 StateOp。乔婶按既有身份说明“旅店门口左转 → 高堤 → 旧柳树 → 石阶 → 渡口”，并保留夜雨可能持续到明早、湿石阶易滑的条件。第二轮重用先前路线，未把天气预测写成必然。

首次请求在 Narrator 的 HTTP 入参检查被拒绝，尚未调用 Narrator 模型：`brief.requiredFacts must contain at least one fact.` 普通交谈没有永久后果，合法 brief 的 `requiredFacts=[]` 被这条检查误拒绝。

修复 `scripts/ai-bridge.mjs`：保留 requiredFacts 必须为数组的形状契约，允许空数组；沿现有 Narrator 与 GM 校验执行，未添加人工事实或虚构状态变化。定向回归通过真实 GM no-op brief、HTTP Narrator 路由与 stage；缺失字段、对象和字符串仍在 provider 前被拒绝。

修复后复用首轮已经成功返回且尚未提交的真实 DM 决定，避免重复付费；第二轮完整重新调用真实模型。两轮真实 Narrator 都无 fallback、无 validationErrors，分别提交 revision 1、2，文件重开保留原文。地点、资源、人物与 Canon 事实保持原值。

阅读观察：人物口气与路线依据相符；简单问答各生成约八个阅读块，重复描述雨声、手势和路线，节奏偏慢。这是本次阅读判断，尚未改为硬字数或块数限制。

## 自由行动：撒灰、拉同伴、翻桌撤入后巷

输入：“我抓起炉边的冷灰扬向逼近的追兵，拉住伊莉娅，翻过桌子从后门撤进巷子。”

### 首次完成链路时暴露的实际问题

真实 DM 查询规则与出口后，进行敏捷检定，roll 18、total 20、difficulty 12，为 critical-success。随后选用 `move`，在 `parameters.locationId/areaId` 中给出后巷目的地，同时附带伊莉娅移动和抵达事实；该响应未提供 `targetIds`。

原 DM 适配只读取 targetIds。底层移动因此返回需要目的地，但上层只将 blocked 判为失败，仍执行附带效果并报告 applied，造成“玩家仍在大堂、同伴已到后巷”。DM 读到真实反馈后尝试用 NPC 的 actor.move 移动玩家，被 unknown-actor 正确拒绝；随后撤回过早的共同抵达事实，最终以未完成撤离收束。此轮管线提交与重开成功，玩家目标没有实现，不能记为撤离验收通过。

### 局部修复与回归

`src/runtime/dm-runtime.js` 现在在未提供 targetIds 时，接入 move 的 parameters.areaId、travel 的 parameters.locationId；已有显式 targetIds 保持优先。移动未产生实际 player.move 时，先阻止同一行动中的附带效果，向 Director 返回目的地缺失的具体反馈，避免只移动同伴或提前写入抵达事实。

新增三项定向回归先在修复前全部复现失败，修复后与相关既有旅行、同行及费用检查共七项通过：

- 仅给区域参数时，玩家、跟随同伴与抵达事实一致，stage、文件格式重开后仍一致；显式目标优先于冲突的区域参数。
- 新地点创建后，仅给地点参数的 travel 可抵达并重开。
- 缺目的地时，同一行动里的同伴移动与抵达事实一起阻止。

复验中还观察到 DM 把玩家 ID 代入只面向 NPC 的 actor.move，该行动被现有校验整体拒绝。为减少这种契约误用，在 Director 提示中明确玩家使用 move／travel、目标字段与 NPC actor.move 的适用身份；此提示澄清为静态审阅，未另外增加付费生成。本次复验进程在提示修改前已启动，使用原有提示，结果说明该次执行反馈中的实际纠正行为。

将首次真实 DM 的前两段 execute 原响应交给修复后的 runtime 原样重放，玩家与伊莉娅均进入 `area:pursuit-alley`。这是原响应的本地重放，以下另记修复后的真实模型复验。

### 修复后的真实模型复验

复验沿用相同 fixture、角色 ID、输入和模型配置，使用已修复的 runtime；Director 的后续提示澄清尚未进入本进程。本次共五次真实 DM 调用（含两条查询）。第一次将玩家代入 actor.move 的执行被整次阻止，未应用其抵达事实；DM 读取反馈后单独检定，roll 19、total 21、difficulty 12，为 critical-success，接着用只在 parameters 中给出目的地的 move 正确执行撤离。

GM receipt 明确记录一次 blocked、随后检定与移动 applied；实际批准操作同时包含玩家 player.move、伊莉娅 actor.move、旧位置事实撤回和新撤离事实。真实 Narrator 随后成功生成七个阅读块，fallbackUsed=false、validationErrors=[]；正文描写两人进入后巷，追兵留在大堂，未宣告追踪彻底结束。管线提交 revision 1、turn 1，真实文件 checkpoint 重开后，玩家和伊莉娅的 areaId 都是 area:pursuit-alley，两名追兵都仍是 area:pursuit-room，体力保持 10。报告 requestedOutcome 的两个位置匹配均为 true。

本次 Narrator 仍返回 evidence-map-missing，以及第二人称文字与第三人称目标不一致的 perspective-deviation 软警告。这些警告保留原样；实际 stage 接受与无 validationErrors 只说明当前正式校验通过。尚未将人称／证据映射告警解释为已解决，叙事质量仍按正文与实际反馈评估。

## 等待、用量与证据范围

本次对话样本每次 DM 调用约 119 秒，Narrator 约 136 秒。这里的 latencyMs 覆盖 Codex 子进程从启动到 close 的完整生命周期；外层 runner 额外耗时约 117–141 毫秒。定向源码检查未找到正常成功路径中的固定 sleep，现有计时没有 stdout 首末字节或 exit 分段，无法区分 CLI 连接、服务端处理、模型生成与进程退出各自耗时。不能据此推断 Owner 日常游戏的速度。追逐首次失败还因移动反馈问题增加了纠正回合，具体调用与用量保留在原始报告。

原始报告包含实际模型、DM 决定、查询、receipt、检定、Narrator 正文及提交前后状态；管线状态与追逐目标的实际位置匹配分开记录：

- `.cache/ai-dm-live-20261105/run-6H4FTV/`：首轮真实 DM 与 Narrator 入参错误；原 runner 的追逐请求只留下未知 TypeError，精确传输原因未确认。
- `.cache/ai-dm-live-20261105/run-SA4AZn/`：首轮 DM 复用后的两轮对话，以及暴露移动缺陷的追逐完整链。
- `.cache/ai-dm-live-20261105/run-fvti0A/`：修复后的追逐真实复验。

上述 cache 仅作本机原始证据，本记录保留可接续的结论与边界。本次结果不覆盖第 8 节全部场景，不升级 Final Acceptance 或 Repair overall。

## 重复执行入口

默认命令只验证 fixture、模块、文件重开与临时服务准备，不调用模型：

```powershell
node scripts/spec/ai-dm-live-playtest.mjs
node scripts/spec/ai-dm-live-playtest.mjs --scenario pursuit
```

需要真实调用时显式传入 `--live`，并使用已核对的本机 Codex 可执行文件：

```powershell
node scripts/spec/ai-dm-live-playtest.mjs --live --scenario pursuit --codex "<已确认支持6.1的codex.exe绝对路径>" --output ".cache/ai-dm-live-20261105"
```

runner 每次创建独立 run 目录。`--resume-from` 仅复用输入、fixture、配置、事务和 revision 均匹配且未提交的 DM 决定；已提交场景拒绝复用。真实模型生成存在成本，不作为默认测试运行。

本次新增／受影响检查：

```powershell
node --test --test-name-pattern='ordinary DM conversations|Narrator accepts the returned turn configuration' tests/dm-bridge-config.test.mjs
node --test --test-name-pattern='AI bridge accepts validated GM turn plans' tests/ai-bridge.test.js
node --test --test-name-pattern='^DM (move|travel|movement)|stay duty|new location is queryable|paid travel|travel costs|unaffordable' tests/dm-world-continuity-integration.test.mjs
```

实际执行的 Narrator 新回归一项、既有 bridge/config 两项及移动相关七项均通过。原测试来源与范围分别保留，未扩大到全仓测试。

调查、编辑预览和定向测试使用 SDL；当前用户 CLI 的目录探测和真实调用因已证实的子进程环境差异使用原生执行。源码窗口不足及 indexed file.read 拒绝时，仅对已定位文件有界补读；实际写入采用桌面原生编辑卡片。未刷新索引，改动留在工作区。

本轮复用的 runner 子任务与延迟调查子任务均已返回；当前工具未提供独立的 close_agent 接口。
