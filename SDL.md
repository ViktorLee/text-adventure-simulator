# SDL-MCP

- Repository ID：text-adventure-simulator
- Local service：http://127.0.0.1:24300
- 工具用法：`sdl-mcp-agent-workflow`；参数以当前服务 schema 为准。
- 索引过期本身不触发刷新。只有任务确实依赖刷新，且当前轮得到 Owner 明确批准时，才执行 incremental refresh；完整重建走统一管理器的 safe-rebuild，不对已有图原地 full。
- SDL-MCP 是常驻开发基础设施，与游戏运行时分离；游戏启动器、网页桥接和“离开游戏”不得启动、停止或重启 SDL-MCP。
- 管理器：`<SDL-MCP-TOOLS-ROOT>/sdl-mcp-manual/SDL-MCP-Manager.bat`。
- 命令行入口：`<SDL-MCP-TOOLS-ROOT>/sdl-mcp-manual/sdl-mcp-manager.ps1 -Action start|status|stop|restart`。
