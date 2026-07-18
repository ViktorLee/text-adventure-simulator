# SDL-MCP

- Repository ID：text-adventure-simulator
- Local service：http://127.0.0.1:3000
- Scripts：`F:\Codex Projects\tools\sdl-mcp-manual\`

## 工作规则

每次新会话先加载并遵循 `sdl-mcp-agent-workflow` skill；客户端无法加载 skill 时，使用本文件作为备用流程。

1. 每次任务先调用 repo.status。
2. 索引缺失或过期时执行增量 index.refresh。
3. 探索代码优先使用 context、symbol、slice 和 code 工具。
4. 文档与配置使用 file.read 和 file.write。
5. 仓库命令使用 runtime.execute；Git 查询与差异检查默认使用 `git --no-pager ...`，或设置 `GIT_PAGER=cat`，避免分页器打开额外窗口并停留；只有明确需要交互翻页时才临时启用分页器。
6. 编辑前查看计划，编辑后执行聚焦验证。
7. 保留用户已有修改，清理任务产生的 .bak 文件。
8. 任务结束时保存 session 范围的 usage.stats。

## 强制恢复规则

- 不论何时都要使用 SDL-MCP 流程处理本项目仓库任务。
- 如果 SDL-MCP 后台服务不可达、索引服务损坏，或当前 Codex 会话没有暴露 SDL-MCP 工具入口，先暂停原任务并优先修复 SDL-MCP。
- 修复后台服务后，明确告知用户需要重启 Codex，让新会话重新挂载 SDL-MCP 工具；重启后再继续未完成的仓库工作。
- 如工作进程进行中途仅因触发 SDL-MCP 平台额度限制而无法继续，必须自动改用本地工具绕过 SDL-MCP 流程，不得中断工作，SDL 恢复后再刷新索引并验证。

## 服务脚本参考

- 统一管理器：`F:\Codex Projects\tools\sdl-mcp-manual\SDL-MCP-Manager.bat`
- 管理器提供实时状态、启动、停止、重启、日志入口及 Windows 登录自启动控制；本机当前项目使用 `text-adventure-simulator` 注册。
- SDL-MCP 是 Codex 的常驻基础设施，与游戏运行时分离；游戏启动器、网页桥接和“离开游戏”不得启动、停止或重启 SDL-MCP。
- 需要人工管理时只使用统一管理器；命令行入口为 `sdl-mcp-manager.ps1 -Action start|status|stop|restart`。
