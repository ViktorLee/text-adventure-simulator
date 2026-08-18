# SDL-MCP

- Repository ID：text-adventure-simulator
- Local service：http://127.0.0.1:3000
- Scripts：使用本机 SDL-MCP 安装目录中的统一管理器。

## 工作规则

每次新会话先加载并遵循 `sdl-mcp-agent-workflow` skill；客户端无法加载 skill 时，使用本文件作为备用流程。

1. 每次任务先调用 `repo.status`；仅用它判断索引是否存在、是否过期或图完整性时可使用默认参数。凡要报告索引健康度、监听器可用性或服务运行质量，必须传 `includeTelemetry: true`；未返回 `healthScore` 只能记为“未请求”，不得解释为 0、错误或不可访问。
2. 索引缺失或过期时执行 `index.refresh`，始终传 `mode: "incremental"`；已有图禁止原地 `full`，完整重建只走统一管理器的 safe-rebuild。
3. 探索代码优先使用 context、symbol、slice 和 code 工具。
4. 文档与配置使用 file.read 和 file.write。
5. 仓库命令使用 runtime.execute；Git 查询与差异检查默认使用 `git --no-pager ...`，或设置 `GIT_PAGER=cat`，避免分页器打开额外窗口并停留；只有明确需要交互翻页时才临时启用分页器。
6. 编辑前查看计划，编辑后执行聚焦验证。
7. 保留用户已有修改，清理任务产生的 .bak 文件。
8. 任务结束时保存 session 范围的 usage.stats。

## SDL 优先与降级规则

- SDL-MCP 是本项目首选的仓库探索、索引、编辑和命令接口，但不是所有已知范围任务的单点故障。
- SDL 可用时优先使用；只有状态报告索引缺失/过期且本任务依赖当前索引时才刷新，不为仪式感重复 refresh。
- 如果 SDL 后台或索引故障，而任务需要跨文件探索、影响范围判断或依赖 SDL 独有能力，先暂停原任务并恢复 SDL；恢复后按需要重启 Codex 重新挂载工具。
- 如果 SDL 不可用，但任务范围已经由当前证据精确限定，且可以用本地 Git、精确文件读取和项目测试安全完成，则允许临时降级到本地工具；必须记录降级原因，避免扩大范围，不得把降级当成跳过仓库验证的理由。
- 如仅因 SDL 平台额度限制而无法继续，优先按上一条安全降级，不中断已经边界清楚的工作；SDL 恢复后只在确有需要时刷新索引并做针对性复核。

## 服务脚本参考

- 统一管理器：使用 `<SDL-MCP-TOOLS-ROOT>/sdl-mcp-manual/SDL-MCP-Manager.bat`。
- 管理器提供实时状态、启动、停止、重启、日志入口及 Windows 登录自启动控制；本机当前项目使用 `text-adventure-simulator` 注册。
- SDL-MCP 是 Codex 的常驻基础设施，与游戏运行时分离；游戏启动器、网页桥接和“离开游戏”不得启动、停止或重启 SDL-MCP。
- 需要人工管理时只使用统一管理器；命令行入口为 `<SDL-MCP-TOOLS-ROOT>/sdl-mcp-manual/sdl-mcp-manager.ps1 -Action start|status|stop|restart`。
