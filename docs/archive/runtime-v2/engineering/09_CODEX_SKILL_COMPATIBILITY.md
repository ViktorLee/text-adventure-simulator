# Codex Skill 兼容规则

## 已启用 Skill

### sdl-mcp-agent-workflow

保留并使用。它负责：

- 先 `repo.status`；
- 按 symbol/card/slice/skeleton/hot-path 获取上下文；
- 通过 SDL 执行命令和编辑；
- 结束记录 usage stats。

工程规格不会要求 Codex 绕开 SDL。若 SDL 服务不可用，按仓库 `SDL.md` 恢复；仅平台额度触发时允许本地工具临时绕过。

### text-adventure-fastpaths

允许隐式启用，但受现有根 `AGENTS.md`、`00A_RUNTIME_V2_AGENT_ADDENDUM.md` 和阶段任务约束。

#### 被覆盖的默认规则

1. “最小适用检查”不能缩减阶段门禁。
2. “默认代码层验证”已被用户明确扩大为包含 UI 浏览器 E2E。
3. “同范围明显一致性问题”不能扩大任务边界；只记录延期问题。
4. 旧 `checks.md` 没有 Runtime v2、迁移、WorldIR、事务和 E2E 映射，阶段任务是更高优先级验证表。

## Preflight 报告

每个阶段开始前，Codex 必须列出：

```text
Loaded AGENTS files
Active/implicit Skills
SDL repo status
Current task file
Mandatory tests
Potential instruction conflicts
```

若发现其他 Skill 自动参与并可能修改架构、测试或依赖，停止编辑并请求用户确认。

## 不修改个人 Skill

本工程包不要求改用户主目录中的 Skill。项目专属规则留在仓库，避免个人 Skill 更新后与项目规格永久耦合。
