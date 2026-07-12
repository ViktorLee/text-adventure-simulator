# Text Adventure Simulator

External世界 的本地文字冒险 RPG 与 Codex 协作台。UI 管理日志、状态、存档和待办，Codex 负责 DM 推理、剧情推进和世界整理。

## 当前状态

项目处于文件驱动原型阶段。`src/` 已加入一个无需构建工具的桌面 16:9 交互式 UI 原型，用于验证逐句弹窗叙事、居中阅读、左右资料区、角色档案、日志、地图与行动输入体验；暂未连接 Codex 或真实游玩状态。其他宽高比与手机端暂不进入本阶段适配范围。

当前版本与版本变化记录以 `CHANGELOG.md` 为准。

## UI 原型

预览原型时先从 `src/` 启动本地 HTTP 服务，再用内置浏览器打开 localhost 地址。这样可以避开 `file://` 本地 HTML 在内置浏览器里的访问限制，也更接近真实前端运行环境。

```powershell
python -m http.server 4173 --directory src
```

Codex 需要后台预览服务时使用：

```powershell
Start-Process -WindowStyle Hidden python -ArgumentList '-m','http.server','4173','--directory','src'
```

打开：`http://127.0.0.1:4173/index.html`。如果端口被占用，换一个空闲端口。

原型包含：

- 强制聚焦的角色发言框与键盘继续操作。
- 逐句弹窗进入正文的故事播放节奏。
- 左右常驻信息区与可同时打开的左右抽屉面板。
- 角色、日志、地图和阅读设置面板。
- 桌面 16:9 居中故事阅读区、局势信息与行动输入。
- 可替换的角色和地点视觉素材槽位。

## 版本管理

历史版本已迁移为标准 Git 提交，并使用同名标签标记，例如 `v0.2.7`。不再创建 `archives/` 完整目录副本。

```powershell
git log --oneline --decorate
git tag --sort=v:refname
git show v0.2.6:src/index.html
```

每次完成一个明确版本后，先更新界面版本号和 `CHANGELOG.md`，再提交并创建同名标签。

## 结构

- AGENTS.md：Codex 协作规则。
- CHANGELOG.md：当前版本与版本变化记录。
- SDL.md：SDL-MCP 使用规则。
- docs/PROJECT_BRIEF.md：项目目标、范围和路线。
- sessions/README.md：会话文件规范。
- src/：应用代码。
- src/assets/README.md：视觉素材命名与接入约定。
- `F:\Codex Projects\tools\sdl-mcp-manual\`：SDL-MCP 本地工具脚本。
