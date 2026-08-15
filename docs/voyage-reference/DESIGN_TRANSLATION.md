# 从 Voyage evidence 转译到 TAS

Voyage 提供外部 behavior reference；TAS Authority 来自 Owner、`docs/tas/`、专题规范与实时实现。

## 标准流程

```text
先查 Voyage behavior evidence
→ 区分 documented / authored / observed / inference / unknown
→ 抽取玩家体验和 responsibility boundary
→ 检查 TAS 当前 Authority 与真实调用链
→ 设计 TAS-native solution
→ 用 TAS 自己的 contract 验证
```

## 第一步：明确问题与版本

先问当前设计需要回答什么：玩家目标、状态职责、生命周期、反馈、恢复，或 AI/规则/界面边界。涉及 current Beta 时重新查 live Wiki；涉及 Alpha behavior 时查完整 Alpha corpus；涉及 authoring surface 时查 default/custom pack provenance。

## 第二步：只提取证据能支持的层

- **Beta documented**：当前 Beta 文档语义；随时间重新核验。
- **Alpha/Beta default authored**：默认作者指导与数据表面。
- **Alpha observed**：历史 save 实际结果。
- **Custom authored**：作者能表达和真实使用的 pattern。
- **Inference**：有证据的综合架构判断。
- **Unknown**：保持空白，作为 TAS 自行设计的问题。

跨 Alpha/Beta、authored/runtime 或 Voyage/TAS 边界时必须显式标注。

## 第三步：优先学习 responsibility boundary

Voyage 最有价值的参考是：

```text
proposal → resolution → rendering → persistence
```

它能帮助判断某个 bug 应由 input interpretation、Resolver、Narrator payload、State commit、Trigger/Event 或 memory handoff 修复。功能清单、private formula、world-package ceremony 与巨大 trigger volume 的参考价值较低。

## 第四步：生成 TAS-native contract

把观察改写成 TAS 问题：

- 哪个事实需要 canonical state？
- 谁能提出候选，谁能裁定，谁能持久化？
- Player agency 在哪条 boundary 保护？
- failure、cost、partial result、retry 和 recovery 如何表示？
- 缺少 optional world data 时 fallback 是什么？
- 哪些信息只用于 narrative guidance？

答案由 TAS 产品目标与当前架构决定。Voyage numeric constant、schema field、NPC tier 或 quest lifecycle 不自动成为 TAS contract。

## Recurring bug 的用法

若同类 bug 反复出现：

1. 找到 Voyage reference 中对应 responsibility split；
2. 检查 TAS 上游是否提供了足够、正确、唯一的 authoritative result；
3. 检查下游是否重复裁定同一事实；
4. 修正最早失真的 boundary；
5. 删除因此失去职责的重复 guard/gate。

Evidence 应帮助收敛 Authority，避免为了每个例子继续叠加 validator、prompt rule 与 UI patch。

## 停止与补采

以下情况需要补查：current Beta fact 未核 live source；Alpha trace 不能覆盖目标行为；authored 与 observed 冲突；Unknown 会直接改变 TAS 方案。其余情况使用现有证据完成 TAS-native 设计，并明确自己的假设。

## 交付检查

- 结论是否带正确 evidence label/version？
- 是否把 Custom authored 写成 Engine truth？
- 是否把 Beta rule 反投到 Alpha？
- 是否把 Voyage feature list 写进 TAS roadmap？
- 是否猜测 Unknown？
- 是否先修责任边界并收敛重复 guard？
- TAS 产品语义是否仍由 Owner/Authority 文档决定？
