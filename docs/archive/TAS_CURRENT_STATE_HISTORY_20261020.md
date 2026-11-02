> 历史快照：2026-10-20 文档整理前的工作区内容，包含当时未提交的文档调整。正文按原记录保留，仅相对链接按归档位置调整。日期、旧“当前／下一步”、Gate 和命令均只属于各自历史范围。现行入口：[当前状态](../tas/TAS_CURRENT_STATE.md)、[路线](../tas/TAS_ROADMAP_AND_DEFERRED.md)。

# TAS 当前状态

> 执行说明：本文件保存产品状态与各轮事实。旧阶段的 checkpoint、提交拆分、验收表和测试命令不构成新任务的执行要求；工作方式与验证范围遵循当前任务和全局 AGENTS.md。

> Snapshot：2026-10-08。Owner 最新确认、实时 Git、真实调用链和测试结果优先于本快照。下方 dated 记录保留各轮当时状态，当前交付以最新收口节为准。

## 0.10.1 开发分支收口（2026-10-08）

- Owner 授权：交叉核对 GitHub 与本地记录，更新受影响日志，将 `0.10.0` 提升至 `0.10.1` 后推送当前开发分支。开始时本地 HEAD 与远端均为 `374bcc3893bf176385ba9b024498d72b709e26eb`，没有未推送的既有提交；本轮承接 9 月 24 日以来工作区中的翻译、语言、界面、读档、AI 与资源图标累积改动。实现基线：`cf0286fa98f040c75d2085fdb2f31f94cd18e1f3`。
- 交付范围：公开资料渐进翻译、同页后台补译、来源实体字段复用、世界包本地词典及批量管理／补存恢复；主要语言统一生成与阅读、历史语言标签；紧凑角色／资源条与地图详情；动态 Codex 模型目录、在途请求取消、单次世界校验及开场引用上限修正；24 个资源图标的辅助模型分配和本地配置。正式版本行为见根 CHANGELOG，实际收口检查见 [Repair 0.10.1 跟进](../tas/TAS_REPAIR_EXECUTION_PLAN.md#0101-体验跟进2026-10-08)。
- 复用仍以世界范围／会话范围、原文、字段类型与目标语言为词典键；展示层先用实体 ID／templateId 及字段解析 canonical 来源。未改为仅按 ID 存储，也未完整实现官方译名自动校订或世界详情背景抓取。
- 版本元数据、锁文件、页面文案、静态资源缓存与 Codex 客户端标识同步为 `0.10.1`；Session `formatVersion: 2` 保持。发行白名单补齐新模块。既有 PM 结论按原范围保留，Final Acceptance 与 Repair overall 不因本轮收口升级。
- 本机 SDL 维护在共享工具安装与统一管理器中进行，属于开发环境记录，未作为游戏功能或依赖提交进仓库。


## 世界包资源图标（2026-10-07）

- Owner 定稿：统一 24 个 SVG 候选；财富使用钱袋 B、韧性使用回弹 B、侵蚀使用残蚀圆 C。资源图标选择由辅助模型读取稳定资源 ID、原名与用途说明后单次批量完成；现有数值、颜色与资源规则保持原路径。
- 首次进入世界后台分配；本地世界包 `presentation/resource-icons.json` 持久保存，读档和语言切换复用。仅原名／用途说明或图标库版本变化使自动项失效，数值变化不触发重新调用。按世界合并在途请求，失败记录保留到明确重试，缺失时使用中性圆环。
- 世界详情“概览”新增紧凑资源图标管理：手动选择、恢复自动、重试缺失、重新分配自动项。手动项在后台生成期间和整批重分配时优先保留。AI 仅返回候选 ID，缺项／重复／非法项整批拒绝；SVG 来自应用内固定图标库。
- 检查：资源图标持久化／并发／重试／定义变化／取消／辅助配置与 HTTP 入口，以及应用缓存显示与原有 presentation resolver 聚焦测试 11/11 通过。使用临时世界包与模拟模型；未调用真实辅助模型，未进行截图或网页实测。

## 生成与阅读语言统一（2026-09-25）

- Owner 确认：新叙事与新增实体的自然语言字段使用游戏主要语言；世界来源语言、稳定 ID 和原始事实保持不变。叙事记录及段落保存原文语言与已有译文语言，旧记录按变更前设置补齐标签。
- 设置可在回合之间切换游戏主要语言，保存失败回滚；生成／提交中拒绝切换。历史原文保持不变，缺少目标语言译文的可见段落从原文按需翻译，独立缓存复用；切回原语言直接读取原文。
- 资料翻译支持中文与英文目标，保留文风、语气和表达强度，规则与数字优先精确，禁止扩写或擅自美化。此节取代下方早期试用快照中“English 总是显示原文”和按世界语言生成叙事的旧语义。

- 验证：语言／存档／选择器／资料翻译与接口聚焦检查 103/103；正式回合落盘与重试链路 65/65；存档语言标记与 prompt compiler 52/52。Chromium 语言切换 3/3，资料翻译展示 29/29（含修正遮挡后的重测）。Gemini dispatch 仍有下文已记录的既有基线失败。全部使用本地夹具与模拟响应，未调用真实模型；未提交／推送。

## 大词典补存与恢复修正（2026-09-26）

- 浏览器旧词典按 JSON 实际 UTF-8 字节拆分，每次最多 240 KiB，兼容 bridge 默认 256 KiB 请求限制。常规批次写入复用同一分批路径。
- 首次迁入使用可恢复标记；部分文件已写入后遇错或刷新，按条目 ID 继续补齐缺失译文，不将半份文件误判为完整迁移。
- 文件载入失败时悬浮窗显示“译文保存待重试”并开放继续按钮；继续先重新载入／补存，再恢复原翻译队列。
- 隔离 Chromium 2/2 通过：约 750 KB 中文缓存分批、部分失败、刷新后继续、全部条目保存、队列恢复，以及词典管理回归。

## 引用资料显示与译文复用（2026-09-27）

- 后续复用调查：名称识别与 scope 选择曾使用两套判定，强标题等隐式名称在游玩界面落入会话范围；统一由展示适配器传递解析后的字段类型。特质名称／分类／说明绑定来源字段，地点历史拆分地点、区域、Realm、Region 与系统前缀；效果标签样式仅作用于外层 chip。
- 发现词典异步载入竞态：页面先入队、本地词典后载入时未退休重复任务。导入与发出批次前均检查可用译文，移除命中队列；本地导入提升条目版本以防已在途结果覆盖文件。会话字段可只读复用同一世界、同语言、同类型、完全相同原文的译文，不跨会话借用，也不复制成另一份词条。
- 验收使用预先落盘的特质、分类、物品、说明与地点译文，进入游戏并切换面板／地点历史后检查翻译请求不包含这些原文，区别于等待首次翻译完成后才验证复用。


- 对话说话人、场景卡、角色种族、任务卡与任务追踪、地点结算的资料字段显式接入显示翻译；正文、任务状态和操作按钮保持各自的语言路径。
- 展示时按实体类型、ID／templateId 和字段解析当前世界包来源，名称大小写差异使用来源字段统一。名称复用世界范围译文；与原始字段一致的描述使用世界范围，已变化的运行时描述保留会话范围。底层字典继续按范围、原文、类型、目标语言存储，未迁移为仅按 ID 的字典。
- 地点与区域名称分别翻译，任务“前往”前缀与地点分开。仅解析已挂载的公开资料，不通过引用扫描触发全世界预翻译。
- 修正场景卡两行中文姓名的裁切以及角色面板空标题栏占位。隔离浏览器覆盖 1600 与 900 像素窗口、同一 ID 的大小写差异、跨面板单次翻译、已变化描述不使用旧译文；8 项相关浏览器、17 项投影、31 项缓存测试通过。

## 世界包译文词典（2026-09-26）

- 世界详情新增“译文词典”，按名称／术语、说明／正文分类，支持状态和目标语言筛选、原文／译文搜索、每页 50 条多选及批量删除／重译。旧缓存没有实体种类来源，不推断人物／物品分类；内置固定词不列为缓存条目。
- Owner 要求资料译文保存在本地世界包内：`translations/dictionary.json` 为持久文件，浏览器仅加速。打开世界时读取文件；首次无文件时迁入现有浏览器译文，此后本地文件优先。原始世界包内容与 manifest 不变。
- 写入按批次合并并使用临时文件替换；批量删除同步文件，按条目失效旧请求，阻止迟到结果写回。跨世界重译沿用队列切换确认。
- 翻译队列／临时世界文件／HTTP API 检查 33/33 通过；词典筛选、删除、重译、刷新恢复及原有翻译入口由隔离浏览器验证。需重启 bridge 并刷新前端以启用新增文件接口。

## 当前页补译与句内术语修正（2026-09-26）

- Owner 调整范围：当前页／已打开类别先翻可见文字，再以低优先级翻译同页屏幕外内容，无需逐项点击或滚动；未打开的类别和后续世界资料仍不提前展开翻译。此规则替代下方严格仅视口入队的旧说明。
- 中文缓存显示时补全已知及同世界已翻译的 snake_case 名称，power_control 统一显示为“能力控制”；保留原始资料和数字，无需清空缓存。
- 翻译单元 30/30、当前页后台补译／准备流程渐进范围／创角术语复用 Chromium 3/3 通过。

## 创角加成术语复用（2026-09-25）

- 创角选项的效果名称与数值拆为独立展示节点，名称按 name 类型复用译文；加减号、数值与分隔符不送模型。补充近战、武术等常见属性／技能译名，避免不同数值组合形成独立整行译文。
- 29 项翻译单元检查及隔离 Chromium 专项通过，覆盖同一术语不同加成、负值、字符串效果与未知术语仅请求一次。

## 可见资料翻译优先级修正（2026-09-25）

- 创角选项等非 list 命名容器也按视口及所有滚动／裁剪祖先判断可见范围，避免整页屏幕外条目入队。缓存投影仍可在绘制前回填。
- 取消跨卡片的全局名称优先排序；当前可见文字在重新扫描时提升优先级，说明与属性按展示收集顺序处理。已发请求正常完成，下一批优先当前内容。
- 队列单元检查 29/29、既有展示适配器 13/13、新增创角滚动与应用渐进翻译／停止恢复／确认页聚焦 Chromium 4/4 通过；400 张卡片夹具证明初屏仅收集可见文字，滚到第 200 项时提升新内容且不预取末尾。

## 确认旅程页修正（2026-09-25）

- 角色名称、性别／称谓与背景接入同一资料翻译缓存；规则分组按自然高度分栏排版，保留全部条目，中间区无内部滚动，较小窗口由整页承载溢出。确认页主图跟随开局地点图／区域图，无配图时回退世界封面。
- 隔离 Chromium 用例验证译文、全部六类规则组、1600×1000 与 1280×720 布局，以及地点图、区域图、世界封面的切换；原始角色／世界数据未改变。

## 中文资料显示试用（2026-09-24）

- Owner 授权制作试用版，并进一步确认资料显示跟随“游戏主要语言”：中文启用资料译文，English 显示原文；界面菜单语言独立。默认开启“资料跟随游戏语言”，关闭可恢复原文。资料按实际展示渐进翻译：当前可见开场、模式、角色和创角选项才入队，游玩人物、物品和地点随探索／查看入队，不遍历整个世界包或隐藏准备面板；翻译队列独立于当前页面，返回世界选择、切换阅读语言或进入游戏时继续原世界包任务；新世界出现未译资料时，先确认是否停止旧队列并切换，已完成译文保留。开场中英文搜索共用同一原始条目身份。
- 新游戏页头统一为居中标题、紧凑高度与细分隔线，移除“新冒险 N/4”和进度条；选世界页保持中性背景，从语言页起由所选世界封面贯穿冒险准备、创角和旅程确认。世界切换后按封面与标题更新页头图片，原始世界数据不变。隔离 Chromium 用例验证五页标题位置、高度及封面加载。
- 准备页交互回归修复：开场与游戏模式选择只更新选中状态，保留列表／卡片节点、译文、焦点与滚动位置；创角保留标签按钮，异步预览只更新选项可用性，当前类别内不重新移动选项。选项卡与选项文字禁用文本选择／显示光标，背景等输入框保持正常编辑。新增 Chromium 用例覆盖翻译后开场滚动、模式鼠标／键盘选择、按下鼠标期间预览返回、选项文字点击与背景文字选择。
- 资料显示观察限定根节点的增量变化：缓存文字在绘制前投影；已译节点临时隐藏时保留译文，长列表缓存回填覆盖支持的展示范围，避免滚动／重现时闪原文；新内容的可见性与排队分片处理，视口外内容滚动到可见区域后按需处理。队列支持当前资料优先，普通页面切换保留队列；明确停止、确认更换翻译世界或退出时取消旧请求，旧批次迟到失败不会重新入队。
- 世界、开场、模式、预设与自定义角色预览、游玩人物和物品、地图详情接入限定展示节点；输入框保留原始输入。中文内容直接显示，英文与混合文本进入翻译队列。叙事正文沿既有原文／译文流程。
- 译文缓存独立保存在浏览器，按世界／会话范围、原文、字段类型和目标语言复用；世界包版本更新不整批失效，变化文本重新翻译。容量有上限，旧条目可被淘汰；失败保留原文并允许手动重试。世界包、Session v2、正式角色数据与 AI 叙事输入继续使用原始资料。
- 本轮缓存与优先级测试 23/23、展示适配器 Chromium 12/12、应用 Chromium 11/11 通过：覆盖主要语言独立于界面语言、准备资料渐进翻译、切换语言后保持原文显示／迟到译文不覆盖页面，以及原文切换、局部补译和存档原文保留。1200 条列表与详情同时更新的首帧投影通过；1400 条面板的重复按钮状态变更不增加翻译调用或几何读取。此前翻译接口 11/11、语言及 AI 配置 19/19 已通过。测试使用隔离资料与模拟翻译，未调用真实模型，翻译质量与首次耗时待 Owner 试用。
- 现有 bridge Gemini dispatch 一项测试失败已在 HEAD 原始 bridge 上复现，属于已知基线问题；其余相关 bridge 测试通过。产品维持 0.10.0，Session formatVersion 2；此次工作未提交或推送，不升级既有 Final Acceptance。

- 2026-09-25 跟进：设置中的说明文字统一为普通次级文案；翻译悬浮窗默认常驻，显示世界包与汇总进度，设置可隐藏／恢复，隐藏不停止任务。短字段批次上限提升至 64，仍受字符预算约束；缓存默认 5000 条／3 MiB，调用统计单独展示翻译调用、完成条目和 tokens。1200 个短字段模拟验证首次 19 次调用、缓存重访 0 次；实际调用量随资料长度变化。

## 0.10.0 开发分支收口（2026-09-23）

- Owner 授权将当前开发分支版本提升至 `0.10.0` 并推送。版本实现基线为 `66eef6a`：`package.json`、lockfile、页面版本文案与静态资源缓存参数已同步；Session 保持 `formatVersion: 2`。版本与打包相关 Node 检查 `17/17` 通过。此次不创建 Tag、GitHub Release，也不合并 main。
- 新游戏正式流程为世界 → 主要语言 → 冒险准备 → 确认旅程 → 开始。确认页世界封面只展示；故事开场和游戏模式卡片可点击返回对应编辑区。世界列表与详情复用缓存，世界介绍和开场介绍分开读取；故事开场有区域图片时展示锁定地图预览。最近 UI 修正已进入当前分支，最终视觉与游玩体验由 Owner 验收。
- 玩家保存的自定义角色位于按世界关联的浏览器本地角色库。世界包模式的作者 `difficulty` 随模式快照进入叙事指导；系统检定强度仍由独立的 `settings.gameIntensity` 控制，两者目前没有自动映射。
- AI 配置与 Narrative / Auxiliary 路由、四步 New Game wave 已获 Owner 转述的 ChatGPT 独立复核 `PM_REVIEWED / PASS`；当前版本号推进及之后的视觉修正不据此升级 Final Acceptance。Release 与 main merge 仍是独立 Owner checkpoint。

## 新建游戏体验与读取性能（2026-09-22）

- 世界列表与 setup 现采用浏览器会话缓存、服务端列表缓存和按来源指纹失效的磁盘详情缓存；返回主菜单后重新进入新游戏会复用已载入世界，世界包变化时自动失效。setup 响应继续保持面向准备流程的精简投影。
- 故事开场页把搜索并入左侧列表栏；有位置区域图片时，详情上半部显示同一世界地图来源的锁定预览，下半部显示完整开场说明。预览不提供拖拽、缩放、选择或旅行操作；区域没有图片时保持纯文字详情。
- 确认旅程页以左侧大角色档案、右侧紧凑冒险摘要组织最终检查。角色姓名与性别叠放在头像左上角，背景说明置于头像底部的独立有限高度滚动层；右侧规则资料展示属性、资源、技能、能力、初始物品和装备。故事开场与游戏模式卡片可点击返回对应编辑区域；世界封面只展示。角色卡使用真实边框，缺少角色时也保持完整轮廓。
- 动态创角侧栏使用连续步骤视觉；依赖条件暂不可选的子项自动排到当前类别底部。剩余属性点移动到“属性”页内，并在尚有点数时于属性标签显示发光提示。
- 玩家保存的自定义角色进入独立的浏览器本地角色库，按所属世界显示于新建角色卡之后并优先于世界预设。记录保存角色物化结果、创建选择、身份与世界键；重新进入流程仍可选择和编辑，世界包列表刷新或删除不会顺带清除此角色库。
- 角色选择卡使用固定宽高网格；详情栏从进入角色页起保持固定宽度，未选中角色时显示明确空档案，选择变化只更新选中状态与详情节点，不重建整组图片，避免卡片尺寸变化与全屏闪烁。默认头像焦点不再被误判为有效自定义草稿。游戏模式选中态移除左侧发光竖线，保留边框和柔和背景反馈。世界选择详情移除重复的“可用开场”名称列表，保留地点、预设角色和可玩开场数量。产品仍为 `0.9.1`，Session 仍为 `formatVersion: 2`。Owner 要求本轮由其自行测试，因此最新视觉与持久化调整未追加浏览器或测试命令；本节不升级既有 PM／Final Acceptance 结论。

## 新建游戏与角色编辑（2026-09-20）

- 本轮以撤销提交 `4dcac14dd52ec7ad4ddb8689f5d385261da4e763` 为起点，实现世界 → 主要语言 → 冒险准备 → 开始。实施位于 `refactor/task-03-session-v2` 工作区，尚未提交或推送。
- 准备页的故事开场、世界包模式、角色为三个平级左侧标签；新建卡片固定在角色列表首位，预设编辑与新建共用动态侧栏。属性、类别顺序及上限来自当前包，手动背景和 HTTP(S) 头像可独立编辑。
- 数据来源为只读 `official-world-larion-20260910.json` 与 `custom-world-dnd-de-20260917.json`。Library 从保留的来源顺序投影 `gameModes`、`characterCreation`；`POST /library/worlds/:id/character-preview` 验证来源 hash、特质约束与属性预算，并复用 `presentCharacterRules` 从原始基准计算。每次编辑重新计算初始授予，保存角色不写入世界包。
- Session v2 新增可选 `player.creation` 保存原始选择，`settings.worldGameMode` 保存作者模式快照；GM 将模式传入 `worldInstructions.gameMode`，最终 Narrator 编译至 `narrativeGuidance.gameMode`。公开描述与运行指令分开，已有全局体验设置保持独立；背景、头像和正式角色数值沿既有物化／存档链路保留。
- 2026-09-20 Owner 补充修正：开场按原始导出顺序排列；分界线等缺少地点的条目可选中阅读，列表名称以警示色显示，详情保留完整说明与不可用原因，并禁用开始旅程。不可用选择经过标签切换和语言页返回仍保留。世界封面移至准备页顶部标题背景，移除角色区重复横幅，精简准备流程中的管理用语。
- 多候选地点开场修正：Library 不再按数组位置拼接城市与区域，也不生成不存在的区域 ID；未冻结区域时只使用作者列出的候选区域，并沿已有编译器依据真实归属选择合法配对。真实 DND 的 Backstory Focus (Faerun) 覆盖 32 个选择值。
- 验证完成：最新完整 Node 1070/1070 通过；准备流程相关隔离 Chromium 统一回归 20/20 通过。覆盖真实包创角、全部 Larion 预设重复编辑、初始授予、显式约束、会话 round-trip、最终模式提示、HTTP 预览与开场编译。测试使用临时 worlds/saves、模拟叙事与独立浏览器，不构成真实 AI 质量结论。
- Owner 随后要求停止追加检查，不再执行完成后的验证。补充的超长文滚动用例已实际滚动至末尾，但 `scrollTop` 断言失败；用例改为检查标题实际坐标位移，按 Owner 要求未重跑，不计入上述 20 项通过结果。
- 本地复核截图与日志位于 `.cache/new-game-evidence/`：两套世界的选择、开场、模式、角色、动态类别、属性、背景与头像；含 1600×1000、1100×760，以及 1600×900 / 1920×1080 / 2560×1280 布局复核。真实 HTTP 导入、角色预览、开局、文件保存与 reload 均走生产路径；头像成功／失败、长文滚动、按钮命中、语言继承、过期请求、同世界重试和菜单返回均有覆盖。
- 产品 `0.9.1` / Session `formatVersion: 2` 保持。Owner hands-on、既有 PM 结论、Final Acceptance 与 Repair overall 仍按原状态维护。


## 角色头像占位统一（2026-09-18）

- 缺少头像的角色改为主题色 CSS 头肩轮廓，复用现有头像加载状态；真实图片加载成功时移除占位，加载失败时恢复占位。
- Journal 人物卡接入共享头像来源和渲染流程，修正仅查询 `portraitUrl` 导致世界包头像缺失，以及旧 CSS 无条件叠加人像的问题。数据与存档结构不变。

## 当前体验收口（2026-09-18）

- Owner 决定由 Codex 先收口已报告的导入、敌人登记、正文双语、任务显示问题，复用现有证据；Owner 暂不重跑验证表。优化以可持续游玩为目标，优先移除不必要的全局阻断，不新增系统重构或审查阶段。
- 基线为 `b481044` 加工作区既有修改。敌人登记与中文优先通过隔离 Luna high 的真实开场生成、正式保存与重载检查；任务重复来源回归及相关浏览器检查通过。详细范围、调用数、测试与局限统一见 [Repair 本轮体验收口](../tas/TAS_REPAIR_EXECUTION_PLAN.md#本轮体验收口2026-09-18)。真实存档未改写。
- Implementation：`f3ec9c8`。本轮技术证据不升级历史 PM 结论、Final Acceptance 或 Repair overall；版本 `0.9.1` / Session v2 保持。
- DND DE 20260917 的 3 条悬空地图 path 已按体验目标降为非阻断 warning；实际导入与 Library 读取成功（mountable，68 starts / 63 playable，world map 463 locations），其他缺失实体、Schema、lossless 与 source-accounting 检查仍保持阻断。

## 任务展示与译文跟进（2026-09-17）

- 任务模板统一保留 questLocation，并以精确来源引用绑定地点 ID；世界编译检查和实际资料库加载共用转换。无作者显式步骤时，展示层依据目的地、当前地点及正式移动记录投影旅行项；不写入合成 StateOp、不自动完成整项任务，不覆盖作者步骤。
- 任务卡片与详情共用公开说明／目标投影，移除 completionCondition.query 的可见 fallback；零步骤任务详情仍展示 questStatement 与 mainObjective。旧存档如能加载含原始地点的模板可补充展示，缺少来源数据时不猜测。
- 译文要求覆盖作者固定开场与 verbatim 原文，中文人名／地名允许一致音译，叙述标签本地化；英文原文继续遵守作者要求。未调用真实模型，既有错误译文不自动重写。
- 聚焦 Node 102/102、完整 Node 1058/1058、隔离 Chromium 3/3 已通过。改动未提交，保持 0.9.1 / Session formatVersion 2。


## Runtime 基线

- 当前开发分支产品版本：`0.10.1`；Session contract：`formatVersion: 2`。
- 当前开发分支：`refactor/task-03-session-v2`；PR #2 保持 Draft / Open / unmerged（最终状态以 GitHub 实时事实为准）。
- Unified Acceptance 历史结果保持 PASS；dated 执行证据已归档至 [`docs/archive/`](../archive/README.md)。
- 本轮已授权版本升至 `0.10.1` 并推送当前分支；GitHub CLI 未登录，最新 PR 状态本轮未独立确认，原记录只作历史导航。

## 敌人漏登记排查与提示修正（2026-09-17）

- Owner 最近两次游玩中，开场计划仅登记友方同行者与瞭望员，把登船敌人留在背景群体；正文已描写具体敌人，但没有对应 ActorInstance。第一份存档后续普通回合与正文重试也未补入敌人；UI 无正式角色可投影。诊断只读真实存档，未修改其内容。
- Opening Director 指令改为覆盖整个开场直至玩家接手，显式区分晚入场、沉默、无名但可独立行动／选取的敌人与背景群体余部。普通 Narrator 明确既有正文中未绑定的当前行动个体仍需正式提案。保持已有 Runtime materialization、群体不自动展开、重试冻结角色和存档契约。
- 本地未提交修正，基于 `b4810440c0ebb5f21f8b71654fd149b01787abc0`；聚焦 133/133 PASS，含提示长度预算、开场敌人 commit/save/reload/UI projection 与既有普通回合生成回归。尚未执行真实模型复测，提示修正不能证明模型永不漏提案；旧存档不会自动补写 NPC。原 HS-02 状态不据此升级，实际模型漏登记仍需 Owner hands-on 复核。

## 双语显示语义修正（2026-09-17）

- Owner 明确英文世界选择中文应调整原文／译文的显示位置。新游戏保持世界原语言生成，通过可选 primaryDisplayLanguage 保存阅读偏好；bilingualSubtitles 独立控制第二行显示。中文优先时显示中文译文在前、英文原文在下，关闭双语仍保留中文主文；保存的 text 与连续性仍使用原文。
- 共享只读 UI projection 统一旁白／对白的排序，重复相同的两栏只显示一次；生成契约显式指定两栏语言。设置页显示阅读语言，旧 Session 缺少新字段时沿用既有语义，不自动改写历史或用户存档。
- 本地聚焦 Node 210/210 PASS，完整 Node 1056/1056 PASS；隔离 Chromium 四项分轮通过，覆盖新游戏语言配置、旧双语全展示面、中文优先的旁白／对白、reload、关闭双语及原文持久化。未调用真实模型；已生成且缺少中文的历史段落无法仅凭换序补出译文。版本保持 0.9.1 / formatVersion 2，尚未提交。

## 最近完成：主要语言与正文翻译优先（2026-09-17）

- Owner 决定优先正文实时双语，静态名称和资料翻译延期。新游戏语言页改为“游戏主要语言”；其语义已按 Owner 后续纠正为优先阅读语言，参见下述双语显示修正，界面语言独立。
- 移除开局整包翻译确认、生成、浏览器缓存应用、临时 overlay 状态及相关样式；不同来源语言也直接进入角色选择。世界名称、角色与地点资料先显示原文。既有存档翻译读取和后端旧接口保留兼容，不删除用户翻译缓存，不新增按需翻译系统。
- Implementation baseline：`7031c3e076036c7a3ab1f214df63989170c142f5`，包含本轮累积地图相机、悬停、详情与开局语言简化。聚焦 Node / 文档 37/37 PASS；相关隔离 Chromium 28 个场景经分轮通过（语言/字幕/开局 9、地图 19，最终地图整组 18/18）。首次检查的字幕 fixture 未模拟行动裁定与滚轮次数不足已修正并通过重跑。最终地图连续缩放 P95 37.1ms / max 43.6ms / >50ms 0。README、产品原则与路线同步此范围；版本 0.9.1 / Session v2 保持。

## 最近完成：地图详情与悬停稳定性（2026-09-17）

- 本地／世界地图顶部介绍移除旧的 72ch 正文宽度限制，文字使用卡片完整内容宽度，保留现有三行摘要与正常边距。

- 背景介绍正文独立滚动：高度上限 min(24vh, 220px)，溢出时显示细滚动条，overscroll contain 阻止边缘滚动传递。隔离 Chromium 验证长文上下滚动、外层位置保持及短文无溢出通过。

- 详情可读性微调：加强下半部遮罩，正文 14px / 1.85 行高并提高对比度；背景介绍改为常展开 section，Region 标题使用“区域详情”。两项相关 Chromium 回归通过。

- Owner 最新纠正详情设计：地图详情改为最大 860px、88vh 的图文叠层面板，图片铺满，标题和正文布局于下半部，以向下加深的渐变保障可读性；右上角关闭按钮独立定位并居中。无图片时使用自然高度。点选卡片保持紧凑；3 项相关 Chromium 回归通过，已核对模拟图片渲染截图，真实插画构图仍待 Owner 实机确认。

- Owner 后续视觉调整：本地图片固定在 viewport 内，cover 裁切铺满，opacity .68 / brightness .65，比主舞台底图略亮；节点与连线独立移动。Local 名称仅悬停／聚焦显示，取消当前节点常驻名称。World 概览添加区块中央文字，scale .85–1.65 渐隐；世界缩放上限从 3.2 扩至 6.4，标记最大显示尺寸仍保持 32px。聚焦 Node / 文档 34/34 PASS；本轮 5 项隔离 Chromium 场景分轮通过，覆盖固定底图几何、图片回退、Local 悬停和正式移动、概览名称淡出、6.4 倍上限与连续缩放；最终缩放采样 P95 38.2ms，最大 43.4ms，无超过 50ms 帧。

- 世界地图顶部初始展示玩家当前 Region；Owner 后续明确点击大区块时只更新顶部名称与介绍，点击顶部查看该区块详情，大区块不显示地图内操作卡片；本地地图顶部固定展示整个当前 Location，并直接读取 Location 公开说明，防止场景投影中的 Area 描述混入。点击顶部打开相应详情。
- 地图点选改为独立的视口浮层，提供查看及符合条件的前往入口；共享详情面板支持 Region、大图、背景介绍和旅行操作。确认与取消不再替换顶部介绍；正式 MOVE / TRAVEL 继续走既有权限复核与回合执行链。当前地点及历史只读记录不提供旅行，当前 Location 详情仅列已知 Area。
- 移除 Region 左下角标题卡片；悬停标签提升层级，点选卡片位于地图标记上方。本地 Location 图片加载成功后替代斜线底图，失败保留回退背景。
- 修复远处圆圈悬停反馈循环：实际圆圈保持稳定命中，固定 32px 透明布局框不再接收鼠标；Region 与 Location 的 pointerleave 使用 relatedTarget 延续区块预览，避免启用圆圈 → Region 离开 → 禁用圆圈的反复切换。
- 最终追加验证 6/6 PASS；点选卡片打开时连续缩放，25 区块 / 241 地点、100 帧隔离位图采样：P95 27.7ms，最大 42.7ms，超过 50ms 为 0。
- 验证：聚焦 Node / 文档 34/34 PASS；18 个地图相关隔离 Chromium 场景经分轮验证全部通过，覆盖实际 MOVE、TRAVEL 确认与取消、历史只读、固定上下文、图片成功/失败、层级命中、远处圆圈悬停和相机回归。测试使用独立浏览器与模拟资源；Owner 实际世界包手感仍进入现有 hands-on 复核。保留 0.9.1 / Session v2，已包含于本轮 implementation `7031c3e`。

## 前序：世界地图交互与显示（2026-09-16）

- Owner 2026-09-17 确认：世界地图同时支持左键与中键拖拽；左键保留 5px 拖拽阈值以区分单击选择，地图图片的浏览器原生拖动已阻止。

- Owner 本轮要求已实现于工作区：世界地图中键拖拽、指针锚定滚轮缩放；区块移除整图渐变与常驻描边，悬停提供边界提示；概览标记为小实心点加同心圈，放大后平滑显示略大的地点缩略图；区块标题置于地点标记上层。
- Owner 后续实机反馈指出缩放卡顿、文字模糊与长地区名截断，已修正绘制路径：世界地图按视口投影区块和地点，取消整个画布的 scale / will-change；文字以屏幕尺寸绘制；地点采用固定 32px 布局加显示变换，避免逐帧改宽高；视口外节点隐藏并跳过几何更新。地区名按内容展开，长名称换行。中键拖拽、指针锚定与 8–32px 标记范围保持。
- 核对基线：`67f5cc3e66c7ec44ae3883fe320fc41513adbca2` 上的未提交工作区；地图相机行为与 world-session UI **26/26 PASS**。隔离 Chromium 六个相关场景均已通过（首轮 4/6，修正标记 CSS 优先级及视口裁剪对应测试后，受影响三项 3/3）：两种视口、远处地区交互、坐标对齐、标记/独立相机、连续缩放与完整名称。
- 连续缩放性能证据：1600×1000 隔离视口，25 区块 / 241 地点，以本地生成 1536px 位图替换测试图片，关闭 trace 录屏；最终截图核验轮 100 帧采样 P95 24.7ms、最大 28.7ms、超过 50ms 为 0。该结果只覆盖隔离位图场景，实际世界包与 Owner 手感仍待复核。版本 0.9.1 / Session v2 与产品阶段保持。SDL 旧符号窗口未覆盖工作区更新处时采用已知路径定点读取；Playwright 超出 SDL 30 秒上限后使用原生命令运行同一隔离测试。


## 当前阶段

Capability Gate 已由 ChatGPT 完成独立复核，当前状态为 **`PM_REVIEWED / PASS`**。该 Gate 只汇总 Owner 实际批准并已实现的能力：已完成的 Core / Actor-Opening / B3 prerequisite evidence、B4 F19、F17 v1，以及后续已批准且已有独立 PM 结论的 Repair capability / guard waves；明确延期或未批准能力不计入当前 Gate 失败。玩家当前获得的已批准支持范围包括 F19 owned NPC Ability binding 与 F17 v1 recent-conflict NPC opportunity；Runtime Authority、Reducer、Session v2、Retry 与 recovery 边界保持。

Final Acceptance 当前保持 **OPEN**，剩余主要条件为 Owner hands-on / gameplay experience acceptance。active RT-01–10 完整新执行记录仍为 `0/10`，只表示当前 active documentation 尚未形成这十项的完整新执行记录，不表示 Owner 从未游玩或测试。真实模型 evidence 已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**，active 状态为 `REAL_MODEL_LANE_PM_REVIEWED_PASS`：technical wiring READY；最小 production-chain evidence 在正式 `POST /narrate` 路径完成 conversation 与 combat 两个冻结样本，两者各 1 次 model attempt，均无 retry / fallback。总计 2 次 attempts、19,610 tokens 属于 Codex local bridge evidence，不是 PM 重跑。该结论不扩大为所有真实模型场景、叙事质量或长期 Session 体验验收。Repair overall 保持 OPEN；release、版本、Tag 与 main merge 仍由 Owner 单独决定。V-06 保持 `OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`，其余 deferred 能力没有被计为完成。

### F17 v1 NPC Conflict Opportunity（2026-09-16）

- F17 v1 已由 ChatGPT 完成独立 PM 复核，状态 **`PM_REVIEWED / PASS`**；该项属于当前 Capability Gate 已批准支持范围。Owner hands-on、Final Acceptance 与 Repair overall 仍保持开放。
- 实际起点 `9ce408f7782c16f18b5df0744b6f37c406e6d73a`；Wave A `cabd6b1f647e76cb39286742b61c7cd76615e2d4`，Wave B `8e3fb64a3086a97ba82771ead0d3a75cac88517c`，Wave C `139687ee6036880ec2ee0ba02e3cac950901110e`；最终测试 fixture `a56b7a5133212c1837ab20d6f79fa47febe4e92f`；PM review remote baseline `b7f3be3d8134e9e4bfffb339131e5079f80f70a5`。
- 仅从立即前一 gameplay transaction 的已解析 Player↔NPC attack Check 提供 narrative-only 机会；跳过末尾 committed narrative-retry audit。post-Player 物理资格与精确候选子集在请求及 apply 时共同重查；每回合最多一个现有 NPC attack→Player。失败 Check 继续 carry，no-op gameplay 提交自然终止 carry，安全对白无近期正式冲突即无机会。
- final Checks 一致保存到既有 gameplay audit；save/reload、committed Retry、Pending narrative/presentation/save recovery 保持一次 Check/伤害。F19 owned numeric Ability、generic fallback 与 invalid ref rejection 保持；livingWorld=false 仍可运行，off-screen action 独立有界。无新持久 hostility/initiative 或 migration。
- 最终直接邻接矩阵 **378/378 PASS**，其中 F17 套件 **34/34**；这些计数属于 Codex/local execution evidence，不是 PM 重跑。ChatGPT PM 独立复核了 remote/PR head、提交边界、关键 production 实现、真实调用链、测试覆盖与 active docs，未发现 implementation blocker。详细命令、首轮失败与 A–X 证据见 [Repair §6.3](../tas/TAS_REPAIR_EXECUTION_PLAN.md#63-f17--f19让-npc-在合理时机行动)。HS-08/F21 继续独立后续队列，V-06 保持 `OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`。
- HS-06 v1 已按 Owner 确认为 `PM_REVIEWED / PASS`；上一波 final docs HEAD `9ce408f7782c16f18b5df0744b6f37c406e6d73a`，401/401 为 Codex/local 执行记录。

### HS-06 v1 Lazy Soft-Prop Acquisition（2026-09-14）

- implementation `d7e99fa85d186cae90d437d919a4f1b3efef4d15`；状态 **`PM_REVIEWED / PASS`**（Owner 2026-09-16 确认）。场景边界判定 **`LATEST_RECORD_ONLY_SAFE`**：仅最新普通 committed Turn，使用已有 Retry snapshot 的 Location/Area 和连续 transaction audit 证明从来源回合至今没有 `player.move`；每次最多投影四个 narration block、每块 600 字符。
- 既有 Action Assessment 显式选择 record/block/quote；Bridge 剥离为按项 sidecar，App 明确传递，Runtime 根据当前已提交文本重查。Resolver 只为实际保留且成功的 Player 拾取 Attempt 发出既有 `inventory.grant`，正式 Item 优先；场景正式检定仍生效。
- Inventory 为 quantity 1 的普通 Item；record/block/quote span 决定稳定身份，`data.provenance` 保存来源、Location/Area、turn 和 acquisition transaction。机械属性与整段正文均不复制进 Item description。重复请求、重叠来源、重新 staging、save recovery 和 committed Retry 保持一份库存；JSON/normalize/validation/reload 保留身份与 provenance。
- PM blocker follow-up `59ae17097bb31cd2e154ac5eb0fde10cda5abcb0` 已拒绝同块仅大小写不同的重复标签（same-block case-variant duplicate labels are rejected）；精确 quote 与原始 span 保持。HS-06 v1 已由 ChatGPT PM 独立复核为 `PM_REVIEWED / PASS`；401/401 仍为 Codex 本地执行证据，未记为 PM 重跑。聚焦生产链 **401/401 PASS**，完整命令、A–O 证据与支持限制见 [Repair §6.2](../tas/TAS_REPAIR_EXECUTION_PLAN.md#62-hs-06-v1普通-soft-prop-首次取得的验证范围)。Opening、移动回合与旧记录不在来源窗口；长期存在、重取与新物品机制保持原延期边界。Capability Gate、Final Acceptance、Repair 收口与 Owner hands-on 状态保持。

### Structured Player agency / committed Narrative Retry（2026-09-14）

- 实际起点 `df39e69d756fbf71891f2231e856b56a2f2014de`；implementation `7934fe32a40bd83147114b2398e4d67a159adddd`。Wave A 与 Wave C 已由 Owner 确认为 **`PM_REVIEWED / PASS`**；PM 独立检查了实现、真实调用链与测试覆盖。Codex 测试计数属于本地执行证据，不是 PM 重跑；既有 Gate / Owner 状态保持。
- Assessment 每项必填八类 `agencyClasses`；Bridge 校验、去重定序、从 cloned Assessment 剥离后返回独立 sidecar。Runtime 绑定真实有序 Attempt 并过滤最终保留的有效 Player Attempt；失败的真实尝试保留选择权限，NPC、未执行尾部、阻挡及假设不贡献权限。普通回合八类 Player enactment 的关键词授权已替换为 `playerAgencyAuthority`；既有输出侧主语、否定、对白与 fixed-result 后果保护继续生效。
- Committed Retry 维持 same committed facts / prose-only。唯一持久化投影位于 `narrative.records[*].narrativeRetrySnapshot.plan.narrativeBrief.playerAgencyAuthority`；JSON、normalize、validation、reload 后直接复用。旧 ordinary snapshot 缺该对象仍可加载/保存/继续游戏，该条 committed Retry 返回 `structured-authority-insufficient`；显式空 authority 可重试，Pending recovery 与 Opening 路径保持。
- Snapshot 在最终 candidate 上合并既有 ref、正式世界 Actor 物化和生成 Actor 物化，补齐同 ref 的已保存描述；精确模板绑定可经成功物化映射到稳定 Actor，冲突 fail closed，无效目标不保存为有效绑定。Retry 只使用保存的正式 cast，新的 proposal 不取得对白身份；真实伤害回合的 checks、settlements 与全部 gameplay state 保持不变。
- 正式 offered Quest 持久保留，经过无关回合和 Retry 后仍可通过既有显式 accept 接受同一个 Quest ID。验证命令与计数见 [Repair §5.3](../tas/TAS_REPAIR_EXECUTION_PLAN.md#53-structured-player-agency--committed-retry2026-09-14)。Wave B 已调查：`OPEN / V06_UNCHANGED_BLOCKED_CLEAN_FIX`，现有禁止类别已到共享 contract，缺口在纯词形匹配，授权范围内没有干净结构修复。Wave C implementation `1a354a348c79f2e6a2763c3262ff4f0d8a06584f` 已补齐六个邻接测试文件的显式 sidecar，聚焦回归 72/72 与直接调用点回归 61/61 PASS。该波次最终推送基线为 `f6da29a17b71ca2fbe24da1be6ed0c427556984b`，PM 复核已通过。

### Validator positive Player-subject proof follow-up（2026-09-13）

- 实际起点 `9b995f3ce536be9660bbc2a507fee2c11cd7a958`；implementation `b0fa470656abe7ece2ec0f6dc723b3772a6850c6`；整个 Validator wave 已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**。四段 start→implementation 均为单 commit，修改边界只涉及 NarrativeDraft contract 与两个直接测试文件；测试计数仍是 Codex/local execution evidence，不是 PM 重跑。
- fatal agency guard 的 modifier 判断由 rejection blacklist 改为 positive bounded surface proof：明确 clause-initial Player 名称之后、consequential verb 之前只接受零词、英语 `-ly` 形态副词与小型 grammatical auxiliary class。任意 possessive/noun phrase、causative lexical material、coordination 或其他结构都无法取得 fatal attribution proof。
- `Cyran attacks/angrily attacks/quickly attacks` 与 `Cyran quietly refuses` 继续返回 `unapproved-player-agency`；`Cyran's hound attacks Coral.` 与 `Cyran lets the hound attack Coral.` 在 contract 和 Bridge 均安全，且不授权 NPC Hard State。
- Codex/SDL focused：新增两项根因回归在起点失败；修复后 contract/Bridge `77/77`、hands-on authority `11/11`、repository documentation `7/7`，三个 JS/MJS syntax 与 `git diff --check` PASS。组合测试首次因两个既有 HTTP case 随机选到 Node bad port 为 `75/77`，原命令立即重跑 `77/77`；Validator/新增 Bridge cases 两次均通过。未执行 full suite、Chromium 或真实模型。
- forbidden-outcome negation、approvedSource、Resolver/Reducer/Session/persistence、NPC Authority 均未改；未新增 semantic verb blacklist、dependency、parser、NER、AI judge、StateOp、schema、模型阶段或 BODY_LOSS 词汇。V-06 detached-arm 继续作为独立 unresolved red case。

### Validator unambiguous Player-subject final follow-up（2026-09-13）

- 实际起点 `64d4e866cad487c7ab6ef75885d20452a0256ddb`；implementation `cdf57760e93660c649b998766990ffbf652131e4`；整个 Validator wave 已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**。
- 移除“最近 known Actor 名称等于语法主语”的假设。fatal agency guard 现在只在 bounded local clause 从明确 named Player subject 开始、且 consequential verb 前没有 competing known Actor、embedded command 或 omitted-subject coordination 时成立；归因证据不充分的 prose 保留为 non-authoritative narrative。
- `Cyran attacks/angrily attacks/quickly attacks` 与 `Cyran quietly refuses` 继续返回 `unapproved-player-agency`；`Coral asks Cyran to attack...`、`Coral watches Cyran, then attacks...`、V-02、V-03 及带普通修饰语的 NPC subject 均不再因名字邻近被 fatal。
- Codex/SDL focused：起点新增两项回归失败；修复后 contract/Bridge `75/75`、hands-on authority `11/11`、repository documentation `7/7`，三个 JS/MJS syntax 与 `git diff --check` PASS。未执行 full suite、Chromium 或真实模型。
- forbidden-outcome negation、approvedSource、Resolver/Reducer/Session/persistence、NPC Authority 均未改；未新增 dependency、parser、NER、AI judge、StateOp、schema、模型阶段或 BODY_LOSS 词汇。V-06 detached-arm 继续作为独立 unresolved red case。

### Validator Player-subject attribution follow-up（2026-09-13）

- 实际起点 `c3a4b3e61222e4feb16ed5b2c164b670c5c2a8be`；implementation `40ca2cc9320414414be8ed6e294c9c6e0504c570`；Validator wave 已由 ChatGPT 独立复核为 **`PM_REVIEWED / PASS`**。
- Player-agency attribution 不再枚举允许的副词/直接修饰词。当前在 consequential verb 所在局部句段内选择前方最近的明确 known Actor 名称：Player 名最近时仍受 guard，Coral 等 Actor 名最近时不归给 Player；不引入 NER、parser、dependency 或 AI judge。
- 新增 `angrily`、`quickly` attack 与 `quietly refuses` 三项 affirmative Player-subject 回归，均返回 `unapproved-player-agency`；带普通修饰语的 NPC subject 与明确否定保持安全，协调句中的后续肯定 action 仍命中。
- Codex/local focused：新增根因回归在起点失败；修复后 `node --test tests/narrative-draft-contract.test.mjs tests/ai-bridge.test.js` 为 `73/73`，`node --test tests/hands-on-attack-authority.test.mjs` 为 `11/11`；三个修改 JS/MJS syntax 与 `git diff --check` PASS。未执行 full suite、Chromium 或真实模型。
- forbidden-outcome negation、approvedSource、Resolver/Reducer/Session/persistence 均未改。V-06 detached-arm 继续作为独立 unresolved red case；边界仍不覆盖代词、缺省主语、远距离从句或完整 NLP。

### Validator V-02–V-05 follow-up（2026-09-12）

- 实际起点 `c5d7aeccb150bf15c967012c70b49c3275b2abc1`；implementation `7b9234f852e7a0558a257706c84c03cd95e30f1a`；状态 **`PM_REVIEWED / PASS`**，其他 Gate 保持。
- Player-agency 改为局部 named subject 与既有 consequential verb 的绑定；同段 NPC 主语不归给 Player。forbidden outcome 逐匹配识别紧邻的明确否定，normalization 与 hard validation 共用判断；后续肯定结果仍能命中。未新增 parser、依赖、StateOp、模型阶段或 BODY_LOSS 词汇。
- 生产 contract/Bridge 的 V-01–V-05 均一次调用接受并保留原文，无 regeneration/fallback；未授权肯定 Player attack、肯定 blood/wound/death 和混合否定/肯定句仍阻止。V-03 不产生 NPC Attempt 或正式 ops。V-06 detached-arm 仍漏检，保持独立 unresolved red case。
- Codex/local focused：新增两项根因回归在起点各失败，修复后通过；`node --test tests/narrative-draft-contract.test.mjs tests/ai-bridge.test.js` 为 `70/70`，`node --test tests/hands-on-attack-authority.test.mjs` 为 `11/11`。三个修改 JS/MJS syntax 与 `git diff --check` PASS。未执行 full suite、Chromium 或真实模型；结果不等于 Owner 实机验收。
- 边界：局部 named subject/直接修饰词与紧邻否定的有界识别；不声称覆盖代词、远距离从句或全部自然语言。既有 approvedSource 规则、NPC Authority、Resolver/Reducer/Session/persistence 均保持。详细矩阵与执行记录见 [统一 Repair §5](../tas/TAS_REPAIR_EXECUTION_PLAN.md)。
- SDL 工具卡缺失，本机兼容入口未就绪（database_unavailable / 端口占用），一次显式启动失败后按 `SDL.md` 已知范围降级；本轮使用定点本地文件/Git/测试，未重建或刷新索引。

## HS-07 / Ability cooldown / HS-13 / Auxiliary AI（2026-09-11）

- 前一轮 implementation `642f1efaeebe64c737878370a187051cf86252f3`：HS-07 A–C、Ability cooldown E、HS-13 F、Auxiliary AI G–H 均为 `PM_REVIEWED`；HS-07D 在本 follow-up 起点独立确认为 `BLOCKED`。本 follow-up 实际起点 `9df8263a43bb0f91aa7d442acc7b9dad7ac6382b`，implementation `16c7589945a41379cf10ec01cf4a789ed919f7a2`，以及后续 `3b75caa5803c68d651e41fc1ae9be4d60762b800` 已由 ChatGPT 独立复核通过。按 Owner 本次确认同步：HS-07 Status v1 / cooldown 为 `PM_REVIEWED / CLOSED`；HS-07D Larion source-bound vertical path 为 `PM_REVIEWED / CLOSED`；HS-13 latest applied-resource semantics 与 Auxiliary AI 均保持 `PM_REVIEWED`。此处只同步既有决定，Owner 体验与 Capability Gate / Final Acceptance 保持独立。
- Status 使用 `data.periodicResourceEffects`（最多 8 项）：`{ resourceId, mode: 'flat' | 'fractionOfMax', amount, rounding }`。fraction 的绝对值最多 1，rounding 必须为 nearest/floor/ceil；对有效资源上限乘积的绝对值取整后恢复符号。状态在 `expiresAtTurn == null` 或大于当前 Session.turn 时生效；T5 新增不在 T5 脉冲，expiresAtTurn=6 在 T6 最后脉冲后显式移除。基础回合已过期的状态失效且只清理；当前回合显式 add/replace/remove 抑制旧状态脉冲。纯 planner 在行动与 NPC 规划后产生确定 ID 的 end-of-turn resource.adjust/status.remove，再交既有 Mortality Planner 处理 Health=0；共享 StateOp 排序与 Reducer 保持一致。Save/reload 保留数据，Narrative Retry 复用已固定结果。
- HS-07D follow-up：primary Action Assessment Task 仍为 `generateActionInfo`；若 registry 中存在 valid、非空的 `generateNPCUpdates.custom`，Runtime 将该原文以独立 `mechanics@N`、canonical `.../generateNPCUpdates/custom` sourceRef 与精确 fragment hash 投影为一个 secondary mechanics evidence。`mechanicalProposal.statusApplications` 只能提交 success-timed、精确 Actor/Resource、duration、既有 periodic effect representation 与 sourceRefs；Runtime 逐项验证、生成确定 Status ID 并编译 `status.add`。unknown/unbound Actor、Resource/source、`dying`/`dead` 及无明确 stacking/refresh 语义的 active equivalent reapplication 均逐项 fail closed，合法兄弟 mechanics 保留。
- Ability 的 authored cooldown 原已导入、保存并显示，起点没有 eligibility consumer。当前对有 authored 非负整数 cooldown 的正式绑定 Attempt，含失败 Check，产生窄 `ability.use { actorId, abilityId, usedTurn }`，仅持久化该所有者 Ability 的 `lastUsedTurn`。可用性为 `targetTurn - lastUsedTurn >= cooldown`；T5/cooldown3 在 T6/T7 阻止、T8 可用。无 lastUsedTurn 向后兼容为 ready，零 cooldown 无等待；无 authored cooldown 的 Ability 保持既有重复使用行为。提及、consideration、foreign/invalid refs 与未执行的阻挡不写 use op。Character Ability 同时显示 authored cooldown 与下一行动的 ready/remaining。
- HS-13：真实 TAS-H SHA-256 `207ec6e7c9f941aad003fd3bcb566c93f0086460f41265c672e5471e9442293e`，历史正文包含 “Cyran loses fifteen points of health from the self-inflicted wound.”。真实 GM + buildMessages 回归保持 Runtime/Settlement 的 15 与 99→84，provider projection 去除 approvedDamage/appliedDamage、Health before/after/max、combat.damage amount、resource.adjust delta 和 resource snapshot 精确值；保留 harm、alive/dying/dead、means 与 actor refs。物品等 diegetic 数量仍可进入叙事。
- Narrator resource follow-up：既有 GM Reducer preview 的 `operationTransitions` 现在为每个 `resource.adjust` 提供 applied qualitative direction；after<before 为 loss、after>before 为 gain、clamped no-op 为 unchanged 且不投影 gain/loss。provider payload 仍不含 before/after/max/delta/amount；Health 非零损失、恢复与既有 mortality projection 保持同一事实来源。
- Follow-up 验证：指定 focused Node `189/189`；schema 边界最后调整后定点 `41/41`；完整 Node 一次 `917/917`（约 37.6 秒）；9 个修改 JS/MJS syntax、`git diff --check` 与 repository documentation `7/7` PASS。真实 Larion source SHA 与 TAS-H 15 / 99→84 regression 均在 focused/full 中通过。未调用真实模型或 Chromium；产品 `0.9.1`、Session `formatVersion: 2` 保持。
- Codex 设置新增独立 Auxiliary Auto/Custom 与 model/effort，保存在现有 browser preferences，Session 无变更。Action Assessment Auto 优先 Luna medium，Narrative 深推理或显式高风险 structured profile 时 high；utility/localization 使用 Luna medium。Custom 在 catalog 支持时精确使用，失效项确定性回退且 UI 可见。/narrate、/gm/turn、/gm/opening-plan、/gm/world-agency-plan 保持 Narrative routing；现有 /localize-world 使用 Auxiliary。Bridge busy/concurrency 保持既有行为。
- 验证：汇总 20 组 focused Node `402/402`；最终生命周期/冷却/死亡与文档补充 `43/43`，Auxiliary/Bridge/settings `67/67`。首次完整 Node `906/910`：旧 HS-02 文案断言和 NPC provider exact damage 断言各一项，另两项 release packaging 因新增 Runtime 尚未进入 Git 文件清单失败；修正语义断言并暂存新文件后，三组定点复核 `59/59`，最终完整 Node `910/910`（约 43 秒）。完整运行共两次，第二次用于复核真实失败修正。focused Chromium：Auxiliary settings `1/1`、Ability cooldown `1/1`；27 个修改 JS/MJS syntax 与 diff check PASS。独立 bounded Runtime diff review 无剩余 actionable finding。本机 ignored 日志 `.cache/hs07-wave/full-node.log`、`full-failure-recheck.log`、`full-node-final.log` 保留两轮结果。未调用真实模型。产品 `0.9.1`、Session `formatVersion: 2` 保持。PM/Gate 与 Owner 体验结论独立确认。

### Status system / Status v1

- Generic Runtime：formal Status 持久化于 Session 并有实际规则作用；机械时钟只使用 `Session.turn`，`expiresAtTurn` 控制临时 lifetime，wall-clock 与 `time.advance` 不推进。stale Status 不再施效；same-turn formal removal 可抑制待执行 pulse。`data.forbiddenActions` 进入 Resolver，`data.periodicResourceEffects` 由 Runtime 确定执行并可进入既有 Mortality Planner；Save/reload/Retry 保持确定状态且不重复推进。Narrator 只表现结果。
- Source / creation：Narrator 或 Player prose、generic Damage 与普通 blood/wound 描述都不能创建 formal Status。Status 可来自既有 structured world/runtime Authority，也可由 world package 的 explicit authored mechanics 经 Assessment 一次翻译为 bounded proposal；原文仅是 source evidence，Runtime 验证并编译 `status.add` 后才成为 State Authority。
- HS-07D target/duplicate follow-up（implementation `3b75caa5803c68d651e41fc1ae9be4d60762b800`）：source-bound Status 的目标集合只取已完成 turn-local canonicalization 与 Action Assessment validation 后的 formal Actor `targetRefs`；其他 present Actor 与 Player/Actor 错配以 `mechanical-proposal-status-target-mismatch` fail closed，Check、Damage 与有效 sibling mechanic 保留。同一 proposal 内 canonical Actor + normalized `statusName` 相同的首项保留，后项沿用 conservative reapplication diagnostic，不产生第二个 `status.add` 或后续重复 pulse。
- Historical resource projection：audit records 只持久化 requested ops、没有 Reducer transition；因此 `authoritativeChangesSinceLastNarrative` 仅保留 Actor/Resource identity，provider payload 不从 requested `delta` 推断 gain/loss，也不投影精确 arithmetic。当前回合 `fixedResolution.approvedOps` 继续只使用同一次 Reducer preview 的实际 `appliedDirection`。
- Larion：当前没有 standalone structured `Bleeding StatusDefinition`；Ability description 与 AI-task mechanics instruction 共同提供 world-specific capital-B `Bleeding` 语义。本轮真实回归证明 First Cut success 可形成一个 Status，creation Turn 不 pulse，下一 exchange 按 NPC max Health 的 `-0.05`、`nearest` pulse 一次后到期。该常量永远不作为 TAS-global Bleeding 规则。
- 明确未实现为 global contract：generic stacking、refresh、replacement、任意 Status script/DSL、prose inference、Damage→Bleeding、universal per-Status per-Turn AI call，以及 world-time/wall-clock expiry。

## HS-02 Independent Narrative Actor Authority（2026-09-11）

- 状态：`PM_REVIEWED / CLOSED`（Owner 本轮确认）。实际起点 `f07370d22eb87f262e75d76cacdda2aba9d3ef9d`；implementation `4f18699e2e5b2f1f93c97a31c0941cc84695b6fa`。
- 生产模型输入为 `buildMessages() → compileNarratorPromptEnvelope() → authorityBoundary.dynamicActorProposal + outputSpec.actorProposals`。旧 compact prompt 已允许 descriptor，但未明确 ordinary Turn 的 required threshold；本轮补齐独立身份/行动、攻击/阻挡/受后果、rules resolution、独立可指向性及 continuity 必须提案，同角色/标签使用独立 refs，背景与无独立状态需求的 incidental speech/presence 保留 prose-only。旧 `buildNarrativeDraftContract()` 同步去除 named/persistence-only 限制；它不是本轮主要 provider 路径。
- [真实 TAS-H 回归](../../tests/hands-on-attack-authority.test.mjs) 校验原 JSON SHA-256，断言 T1 b7–b9 两名 boarder 的独立攻防及 T2 stuck-pike continuity。原正文配两份最小 proposal 经实际 GM stage/preflight、Reducer applied ops、save payload/normalize：恰好两个不同 actor.spawn/ActorInstance，当前 Location/Area/presence 与最终 Scene 一致，保留 Coral 身份，整段正文保持；同名 `Pelican boarder` 也保持两个 refs/IDs，重 staging ID 确定。collective crowd 与 incidental sailor 两个负例均零新 Actor。gm-runtime 无需修改。
- `node --test tests/narrative-prompt-compiler.test.mjs tests/narrative-draft-contract.test.mjs tests/hands-on-attack-authority.test.mjs`：**53/53 PASS**。新增生产消息 required-threshold 与 secondary-contract 两项在旧文案上先复现失败；真实 materialization 回归在旧 GM 即通过。最终保持原 prompt 压缩率门槛；5 文件 syntax 与 diff check PASS。原始存档未改。以上证明模型契约到达实际消息且 Runtime consumer 可用，不代表真实模型必定遵守；未运行 full Node、真实模型或 Chromium。上述为该轮 Codex 执行证据；PM 状态按 Owner 最新确认为 CLOSED。

## HS-03 / HS-04 Narrative final guard follow-up（2026-09-11）

- 状态：`PM_REVIEWED / CLOSED`（Owner 本轮确认）。实际起点 `3d8fe292b9612b1e7168086c8017264bd1f65363`；implementation `39f3ff0044fdc3d39fa56802eabf3f591c1f55d2`。PM follow-up 将剩余问题限定为 Narrative normalization，现已完成 PM 复核。
- `normalizeNarrativeDraftForValidation` 删除 `safeDisplayBlockCount` 旁路及整块 `ATTEMPT_ONLY_PATTERN` 豁免，仅用 `claimsForbiddenOutcome(block.text, brief)` 决定剥离。已有 outcome patterns 保留安全 attempt-only 正例；混合 attempt 与未授权既成结果的块整体剥离，不拆句改写。全违规稿剥离为空后交由既有 hard validation 处理。
- A–E 回归：单块 blood/wound 被剥离并触发空正文校验；两种混合 wound/body-loss 在独立块和存在安全块时均剥离；单独 safe attempt-to-sever 保留；真实 combat.damage 的即时 wound/blood 正例及永久身体／持续 Status／Death／Inventory 边界保持。混合块已进入原有 raw/accepted → stage/preflight → 文件 save/reload → next-turn continuity 回归，最终 renderedText 与保存 Narrative Record 无未授权结果。
- 本轮仅执行 `node --test tests/narrative-draft-contract.test.mjs tests/hands-on-attack-authority.test.mjs`：先在旧生产代码上复现 3 项失败，修复后 **19/19 PASS**；指定 3 文件 `node --check` 与 `git diff --check` PASS。未重跑 full Node、Chromium 或真实模型。上述计数保留为 Codex 执行证据，PM 状态见本节首项。

## HS-03 / HS-04 正式攻击与正文 Authority（2026-09-11）

- 状态：`PM_REVIEWED / CLOSED`（Owner 本轮确认）。实际起点 `9551c8deebcc5c8c327e0876c20804db70fad119`；implementation `adea36539a915366fd245e63d3fbc12a8d5d2e09`。该轮处理已批准的 hands-on attack / injury boundary，现已完成 PM 独立复核；Capability Gate、Final Acceptance 与 Repair Plan 状态保持既有边界。
- Shared Resolver 将 `consequenceFamily=attack` 的 formal kind 贯穿 mutating/status restriction、explicit rule compatibility、fallback lookup、generic authority 与最终 Check。真实已知 rule 的 kind/target 冲突返回 `action-check-rule-conflict`，零 Check/伤害并进入既有 forbidden-outcome scope；未命中的 proposal-only rule label 不取得 Rule Authority。valid owned skill 保留为 generic candidate；明确 unknown/foreign/空值或 malformed skill 不替换为其他 stat；只有真正缺省 stat 才由 shared Resolver 提供 transient untrained `skill:attack`，保留 caller policy override。DC 继续取正式 rule / bounded generic risk/environment / 既有 authorized adjustment，Assessment proposal difficulty 不取得 Authority。
- NarrativeDraft contract 只在现有 forbidden scope 下扩展真实 `severed/severing`、`blood spills/pooling`、`bloodied`、已成立 wound 及直接同族变体。即时伤害、永久身体缺失与持续 bleeding Status 分别受原有 damage、permanent-state、status boundary 约束；numeric damage 不升级为永久身体状态、Death、Canon 或衍生 Inventory。安全的尝试、犹豫、NPC 即时反应及普通场景细节有正例保护，无额外模型调用。
- [真实存档回归](../../tests/hands-on-attack-authority.test.mjs) 直接读取 TAS-L/H 两份提交 JSON 并验证原 SHA-256；只在内存副本中按 recorded equipment/damage ops 恢复回合前机械状态。TAS-L T1 经实际 GM→Resolver 得到 exact self `attack` / `skill:sword`、generic DC 16 和既有 `combat.damage`；TAS-H T1 保持 exact Coral target，使用 untrained `skill:attack`、generic DC 16，失败种子无 Damage。TAS-H T2 以真实 numeric-damage 记录为输入，保护即时 wound/blood 正文并拒绝原始 severing 段与未授权持续/永久后果。
- 无伤害 counterfactual 经 raw draft 与 accepted draft 两种生产入口 → `stageTurnV2` → `preflightTurnV2` → 文件 save/normalize reload → 下一回合 `buildMessages`：TAS-L 原 `block-6/7/9` 未授权伤势从 renderedText、Narrative Record.text/blocks 与 recent continuity/provider 输入消失；安全尝试、draw prose 和 Coral 两句即时反应保留。Player skill/Ability/inventory 在相应保存回归中未被 synthetic fallback 改写。
- Codex local evidence：要求的 focused 三文件 `42/42`；save-reference regression `8/8`；共享七文件首次 `168/169`，唯一失败为旧测试要求 known incompatible rule silent fallback，已按 Owner 本轮冻结语义改为 conflict/零后果断言并保留 unknown label 正例，随后 Resolver + 新回归 `79/79`；最终完整 Node **一次 `869/869`**（`node --test --test-reporter=tap`，约 54 秒）。修改的 5 个 JS/MJS syntax 与 `git diff --check` PASS。全量使用等价本地命令避开已知 SDL 30 秒限制；本机日志 `.cache/hs03-hs04/full-node.log`，未提交。
- 两份 save-reference JSON byte-unchanged；产品 `0.9.1`、Session `formatVersion: 2`、schema/persistence/Reducer/GM staging 保持。未运行真实模型或 Chromium；guard 为明确变体的 bounded protection，未宣称通用 prose parser 或 Owner hands-on 验收。HS-02/05/06/07/08 与 F06/F17/F18b/c/F21/F11b 未扩展；HS-03/04 已完成 PM 复核，Owner RT-02/RT-10 实机表现仍独立确认。

## 本轮执行证据待复核（2026-09-10）

- 起点 `04124f6aec3fd437a81f75ab975b66cc75b1e668`；测试提交 `f930bbff1573c08d57a1085ec51a61380630b38f`。该组六包 evidence wave 没有 production fix；随后追加 UI-OBS-01 implementation `f37b3af52cab8068db8d8fe49a1a76afa9402133`。该历史 evidence bundle 在当时记录为 Capability Gate 与 Final Acceptance `EVIDENCE_READY / AWAITING_PM_REVIEW`；当前 PM review 已完成，最新状态以本页“当前阶段”为准。
- F19 四目标文件 `121/121`；完整 Node `859/859`。原包六项 hash、migration、结构与 Library 检查已执行。Larion、DC x Marvel、Dominion、Overlord 均完成真实 New Game → Session v2 Turn 0 → 3 个直接发言普通回合 → 文件保存/normalize + 浏览器 reload → Turn 4 → committed Narrative Retry。每世界 6 次固定 Narrator fixture、0 次 Action Assessment；Retry 保持 hard state / appliedOpIds / record identity，仅新增无 ops 的 retry audit。测试使用现有 App/GM/存储入口；正文与 provider messages 是 deterministic fixture/builder evidence，未调用真实模型。
- Default Alpha/Beta 结构有效、导入保真；各有 1 个不可玩的 Random start、0 Area、0 playable start，Library 正式返回 `needs-review` / `mountable:false`。该参考包边界明确保留，未写成六包全部可游玩。DC x Marvel metadata 为 78/79 playable starts；本轮只执行选定的可玩开场，未验收每个角色或所有 Story Starts。
- `FINAL_REAL_MODEL_LANE_BLOCKED_INFRA` 是该历史 evidence bundle 当时的观察：隔离进程未选择 AI backend，正式模型入口在请求前报错。2026-09-16 root-cause PM 复核随后确认 wiring READY、no-model preflight PASS，并将阶段状态改为 `REAL_MODEL_LANE_BLOCKED_OWNER_OPT_IN`；Owner 授权后的最小真实模型 evidence 现已完成 PM 复核，active 状态见本页“当前阶段”。这些阶段事实均不构成真实叙事质量验收。
- `UI-OBS-01`：已完成 implementation `f37b3af52cab8068db8d8fe49a1a76afa9402133`。正常 committed turn finalize 现在无条件调用既有 `refreshPreparedSessionLocationPresentation(session)`；travel 专属 `setActiveMapMode('location', { render: false })` 仍只在 travel 分支。focused Chromium `npx playwright test tests/e2e/repair-evidence.spec.mjs` 为 `6/6`；四个可玩世界的普通非 travel Turn 4 提交后，正式 Session turn 与 `#sceneTime`（由 `uiSelectors.turn(session)` 驱动）一致，committed Narrative Retry 后 turn 不增加且标签继续一致。Session/state/save/retry Authority 未改。按 Owner 本次确认同步既有 PM 独立复核结论：`PM_REVIEWED`（不新增验收）；Final Acceptance 与玩家体验仍交 PM/Owner，真实模型 lane 的 active 状态见本页“当前阶段”。
- Resource icon follow-up（2026-09-10，implementation `93b970ee49f3c7552b688fbc7720bd9d1cc3135d`）：Larion `resourceSettings.tarnish` 已能经 `resourcePresentation` 识别为 `corruption`，角色面板此前只为 Health/Mana/Stamina 提供剪影，Tarnish 因而落到实心方块。新增 `resource-corruption` 颜色与 polygon 剪影，并在现有五栏 Character Panel 的隔离 Chromium 场景加入真实伪元素断言；`presentation-resolver` + `world-session-ui` 为 `22/22`，focused Chromium 为 `1/1`。未改 Session/schema/version；上述为 Codex local evidence，玩家视觉验收仍由 Owner 确认。
- 完整命令、重跑说明、能力边界与证据包说明见 Repair Plan §25.7–25.8；Capability Gate 与最小真实模型 evidence 均已完成 PM review，下一步为 Owner hands-on / gameplay experience acceptance 及独立 release/main merge 决定。

Repair 执行与 Owner 实测已于 2026-09-12 合并至 [统一修复、调查补充与实测计划](../tas/TAS_REPAIR_EXECUTION_PLAN.md)。本轮为文档整合，核对代码基线仍为 02cbaf985fe55ff77081ad74c2c9de750a569330；新增 Validator 反例、External 对照、F/HS/RT 映射与补充建议。已有 PM/Gate 决定保持；建议实施队列尚未批准，玩家尚未获得本轮代码变化。原始观察、历史执行记录与机器证据均已归档，后续 Repair 明细只更新统一主文档。

## B4 F19 NPC Ability binding

- 2026-09-09 核对：实际起点 `e3ad758d5b1aa797b0aebb839a1d183298bb3adc`；implementation `b6bf7b54bd3f7f412a42492d4831460535ed6f7b`。Owner 本轮确认 ChatGPT 独立复核已通过，状态 `PM_REVIEWED`。下列测试计数仍是 Codex local evidence。
- NPC 本人的受支持 numeric-damage Ability 经共享 `selectableAttackMeans/projectCandidate` 提供给 direct planner 与 World Agency request；每 NPC 最多 16 项，名称最多 120 字符，exact ref 最多 220 字符。唯一 singular `abilityRef` 经 normalizer 绑定后转成既有 ActionAssessment `abilityRefs`，进入 shared Resolver。
- Owner 本轮冻结：合法 attack proposal 省略 `abilityRef` 保留 generic/basic compatibility，transient `npcPlanning.proposal.fallbackReason = npc-attack-means-omitted`；显式 unknown/foreign/unsupported/malformed ref 拒绝 proposal，保留 Player Turn；`method` 不参与绑定；无 planner/no-op 保持无 NPC Attempt。
- 固定同一 actor/check/seed、Health 20：damage 1 与 1000 的真实 GM→Resolver 链在既有 critical-success 下分别批准 2 与 20，强能力受当前 Health 封顶。formal `combat.damage.sourceRef` 经本人 Ability lookup 投影 `{abilityRef,name}`，现有 combatResults/compiler 传到最终 Narrator；generic path 无伪造 means。两个同名 NPC/同名 Ability 的独立 refs 已通过 production provider 回归。
- 资源/规则范围：六个 manifest 原包 Ability 定义无 structured cost/damage，NPC abilities 均为 prose；定义中的 requirements 类型为 characterLevel/skill/trait，另有 bonus/cooldown。现有 `mechanicalProposal.resourceCosts` 没有这些 Ability 的正式 source mapping。本轮不扩大 Ability cost contract；只有既有 numeric damage 与允许的身份/描述/来源字段可选，其他 structured rules、冲突/不支持 damage、重复/超界 ref 均 fail closed。
- Codex local evidence：目标四文件 focused/production `121/121`，full Node `859/859`，documentation `7/7`，全部修改 JS/MJS syntax 与 diff checks PASS。SDL full suite 达到 30 秒上限后，等价本地 `node --test` 完整通过。测试未调用真实模型；无 UI 改动，未运行 Chromium。保持产品 `0.9.1`、Session v2/schema/persistence、Constitution 与发布边界；F17/F18b/c/F21/F11b/F06 扩展未启动。

## 既有阶段基线

Hands-on presentation stabilization 的 V36 visual pipeline 与 Quest presentation correction 已完成实现、真实 Larion 输入验证和完整 gate。Quest objective/metadata 统一 baseline：`8aa8be9`；External 输入目录 baseline：`696c7e6`；Quest 目标状态与 active controls 修正 baseline：`6ba3bee`（`fix: separate quest objectives and active controls`）。B1a F01/F03/F04 implementation baseline 为 `8bbf043e21bdccf3699aa59627c3e6f3af8004a2`，已由 PM 独立复核通过；B1b F13 follow-up `dea881778eb69649b23bbdaa9540974ff212af7a` 已由 PM 复核通过；B1c F05/F20 localization follow-up `cddb34c` 已由 PM 独立复核；B1d F12/F16-death implementation `786297447b614fbbc6723b9cd043240a24cd8f4e` 已由 PM 独立复核。Core Gate 已完成 PM 独立复核，状态为 `PM_REVIEWED`；本轮 B2a F02/F08 implementation `168f919c1192620a88a09b279ef9992f7a03ac4a` 已由 PM 独立复核为 `PM_REVIEWED`，独立检查未发现阻塞问题；B2b F09 implementation `df6d33070d50c746fda5eed861140f24a992627c` 已由 PM 独立复核为 `PM_REVIEWED`，PM 核对了 PR/commit boundaries、production diff、same-name staging regressions、explicit `actor@N` / structured existing Actor path、exact stable-ref collision safety 与 version/schema boundaries，未发现 blocking findings；F10 implementation 已由 PM 独立复核为 `PM_REVIEWED`，原始实现 `01763dd1acb71e280a369af162aa63f698501690` 与 participant-priority follow-up `042edf639b6320a7bf27ecff55700307d5a69425` 均已记录。PM 独立核对了 PR/commit boundaries、remote PR/head state（PR #2 为 Open / Draft / unmerged、base `main`、head `ba06873404dbb370f52636f5d41e77d23355bdc6`）、production diff、Trigger participant preservation、Opening hard-first priority、late-required real-chain regression、group/mentioned non-materialization、directed/fallback parity、existing Actor reuse、`MAX_CAST` boundary 与 version/schema boundaries，未发现 blocking findings。Actor/Opening Gate 已完成 Codex aggregate verification，状态为 `PM_REVIEWED`；PM 已独立复核 Gate 边界与证据。本轮测试计数均为 Codex local execution evidence，未表述为 PM 重跑。

## B3 F18a retained narrative recall

- 状态：`PM_REVIEWED`。ChatGPT 已独立核对 remote commit、production diff、关键调用链与测试代码，未发现 blocking finding。起点 `b7e9d730520a42143c5ac389bfc367f667a0e8cd`；implementation `99f04731d35ae5b4f9f852018c3855c4fed9862f`。
- Context Builder 保留 recent 3（或现有配置），再从仍 retained 的旧正文确定性选择最多 3 条、每条 primary prose 最多 600 Unicode 字符；保留 recordId、turn、action 与已有 block speakerInstanceId 来源。exact record/Actor source ref 加权，中文沿既有 CJK terms；召回片段围绕匹配词，旧召回按低相关性先裁，先于近期叙事和硬状态。
- 最终 provider envelope 独立 `softOlderRecall` 明示“曾提交的正文”，当前 Location/Actor/Health/资源/Inventory/Quest/关系、Canon 与 resolved results 优先。既有单一 softContinuity 路径保留，未把 recentNarrative 重复塞入 hard memory。
- Codex local evidence：叙事/production/provider `156/156`；行动/Session 相邻 `76/76`。新增真实链连续 40 次 beginTurnV2 → stageTurnV2 → preflightTurnV2 → buildSavePayload/file save/normalize reload；Turn 2 中文承诺在后续查询和最终两条 provider messages 中召回。另覆盖 80 候选、exact source refs、相关内容在长文后部、无相关结果、配置 recent limit、预算顺序、无 Session mutation。无新增模型调用、schema、summary/archive persistence 或版本变化；上述测试计数仍为 Codex local execution evidence，不代表 PM rerun 或 CI。
- B3 implementation 已覆盖全部计划项；aggregate Codex verification 已通过（full Node 854/854；B3 Chromium 9/9）；F18a 与 B3 aggregate 均已由 ChatGPT 完成 PM 独立复核，状态为 `PM_REVIEWED`；上述测试计数仍为 Codex local execution evidence，不代表 PM rerun 或 CI。

## B3 F14a world setup retry

- F14a 状态：`PM_REVIEWED`。实现提交 `5514baaa866bbc32ef5a3e8315c3102035366d70`；同一世界 setup 第一次失败后，玩家再次点击同一世界卡，成功响应会清除旧 `loadError`，展示最新描述/详情并恢复 `Continue`。
- 修复仅位于 `src/app.js::loadNewGameWorldSetup()` 成功合并；保留当前响应缺少 `sourceHash` 或 `worldVersion` 时的 validation `loadError`。没有加入 F14b 竞态机制，也没有修改 Session/schema/version。
- F14a 已完成 PM 独立复核，未发现阻塞问题；当前实现边界与上述 F14a scope 一致。

## B3 F11a Major Event Journal

- F11a 状态：`PM_REVIEWED`。PM 在 follow-up `0450e0c347878c64723df1eb31cee411e476760f` 之后已完成独立复核（Owner 本轮确认）。实际起点 SHA 为 `83f3c13c32c28db72d069a796f2441a0b7ee60f6`；原实现提交 `f015d4fa79c55c056de58741e01fdb94631e4eb8`；follow-up 提交 `0450e0c347878c64723df1eb31cee411e476760f`。
- 根因是 `src/gm-runtime.js::stageTurnV2()` 在 Opening Turn 将已提交的完整 `renderedText` 同时写入 `narrative.records[*].text` 与 `canon.events[*].details`。F11a follow-up 将 Major Event details 修正为只描述持久事件事实的短双语确定性模板；完整回合正文只保留在 Narrative Record，事件通过 `narrativeRecordIds` 复用原文入口。
- `src/app.js` 的 Journal Major Event card 只在关联 Narrative Record 仍存在时展示“查看原回合 / View original turn”入口；点击打开共享 detail sheet 显示原始 `record.text`。记录缺失时保留事件卡与短 details，不显示操作，也不重建或拼接正文。
- 持久化文案为中文 `开场已记录为系统事件。`、英文 `The opening was recorded as a system event.`；两者都不声明 Narrative Record 当前仍可用。验证覆盖长 Turn 0 prose、Journal DOM、原文打开、刷新后链接恢复、缺失记录降级、GM 请求计数为零，以及 save failure → retry 的单事件/单记录约束。F11b AI 总结仍保持延期；本轮没有新增 AI call、schema、Session formatVersion、retention 或 Authority 变化。

## B3 F15 新游戏步骤与返回状态小修

- F15 小修状态：`PM_REVIEWED`。Owner 本轮确认 PM 已在 implementation 后完成独立复核。实际起点 SHA：`7f01407682ff036c2dcb6fa90c4704d607d86b9a`；implementation SHA：`e1e0f8fad8204ff65020d32283bd0a70e1ee9372`。
- 新游戏维持 World → Language → Character 三个顶层阶段；Character create 是 Character 子路由。单一 `NEW_GAME_STEPS` / `newGameStep()` 投影语义阶段、index/total、可见与 accessible status、进度线及返回目的地：World `1/3` ≈33.33%，Language `2/3` ≈66.67%，Character select/create 均 `3/3` =100%。返回路径为 Language → World、Character select → Language、Character create → Character select；Escape 保留选人页先取消当前选中的行为，再按相同步骤返回。
- 同世界前后导航和 setup retry 保留仍有效的 premade、Story Start、叙事语言、字幕开关/语言，以及现有 creator DOM 中的姓名、代词、背景、目标和原型/开场选择。重新打开 creator 时按当前世界重新校验选项；新 setup 或实际换世界使旧 draft 失效。实际换世界清空世界绑定的角色/开场、creator 标记，同时保留通用语言/字幕偏好；开局 localization overlay 已按 2026-09-17 Owner 决定移除。
- 未复现当前 F15 选中/未选中角色布局缺陷（no current F15 layout defect reproduced）：isolated Chromium 在 `1600×900`、`1920×1080`、`2560×1280` 验证显式 `has-character-selection`、详情隐藏/显示、列表扩展、卡片边界与区域不重叠。CSS 只移除静态进度百分比；截图保存在本机 ignored `.cache/f15-evidence/`。
- Codex local execution evidence：新增 F15 Chromium `5/5`（中英文完整往返 `2`、换世界/本地化与 B Session 开局 `1`、失效选项/新 setup `1`、三个桌面尺寸布局 `1`）；相邻 Chromium `16/16`（加载/字幕设置/选人 `8`，含 F14a `2`；预设/自建开局 `4`；中英文恢复、字幕展示与 Quest 历史卡 `4`）。UI Node `18/18`、documentation `7/7`、修改 JS/MJS syntax、`git diff --check` PASS。导航断言确认未生成 Session、开局请求或保存；换世界随后明确开始 B 时只使用 B 数据。计数属于 Codex 本地执行，未标记 PM review。
- 边界：仅 transient setup state 与已有 DOM draft；无 persistent draft/schema/Session Authority 变化。产品 `0.9.1`、Session `formatVersion: 2` 保持；完整角色创建继续 deferred；F18a 与 B3 aggregate 均为 `PM_REVIEWED`，B4 保持既有授权边界。

## B3 F07 多资源消耗品原子执行

- F07 状态：`PM_REVIEWED`；Owner 本轮确认，PM 已在 implementation `def3607400969aab6f4922c5a1ea1b0c7880705e` 后完成独立复核。实际起点 SHA：`cb998fea11b2b675f199cffc333bf9f698c96f55`；implementation SHA：`def3607400969aab6f4922c5a1ea1b0c7880705e`。
- 玩家使用一个含多个已支持 resource effects 的物品时，所有效果按 source 顺序进入同一事务，精确选中 stack 只扣一次。一个恢复目标已满而另一个可改变时允许使用；全部效果无实际变化时不消耗；一个效果缺失、歧义、不支持或负费用不足时整次使用被阻止，永久资源和库存保持原值。
- App 仅为当前 stack 构造 transient `itemRules.effects`；Resolver 两个 use-item seam 共用归一化，继续兼容外部旧 `{ resourceId, delta, consumeQuantity }` 规则。非空 explicit resource ID 必须 exact match，错误 ID 不退回名称；仅无 ID 时允许唯一 exact legacy ID/name。保留 `data.effects` 优先和 identical legacy variants 兼容，冲突 variants 不拼接；effect op ID 补零保证超过九项仍按 source 顺序，库存沿既有 kind order 在资源之后。
- 使用既有 StateOp validation、Reducer preview/atomic rollback、transition evidence 和 App/TurnController save retry。真实 App 回归确认 HP `10→15`、Focus `2→5`、quantity `2→1`；保存失败时 live/persisted Session 保留原值，两次保存提交完全相同的 candidate，retry 后各效果与消费只落账一次，duplicate transaction apply 返回零 applied ops，reload 验证通过，ActionAssessment 请求数为零。
- 来源预检仅扫描 manifest 指定六包，哈希全部匹配。当前 itemTypes 使用 `bonuses: [{ type, variable, value }]`，没有消耗用 `effects` 数组；混合 resource/stat/skill/attribute 出现在独立保留的 bonuses 字段，当前 equipment modifier 路径与 F07 effects 路径可区分，未命中停止条件。精确统计、路径和示例见 Repair Plan §23.4 的 F07 预检记录。没有把 bonuses 或描述转换成新消耗效果。
- 边界：只支持已有 consumable resource adjustment；mixed unsupported effects 整次 fail closed，纯装备/passive effects 保持原用途。未改 Session schema/`formatVersion: 2`、产品 `0.9.1`、StateOp global order、Reducer、persistence 或 importer；没有通用 effect engine/B4 扩展。
- Codex local evidence：App compiler `12/12`；Resolver `71/71`、Reducer `23/23`（合计 `94/94`）；相邻 Action/Armor/compound/NPC/resource/atomic/TurnController/ActionSet/UI/production-cutover `156/156`；F07 isolated Chromium `12/12`（真实 UI/reload 与 save retry `2/2`，source/binding matrix `10/10`）；最终完整 Node `851/851`；documentation `7/7`、修改 JS/MJS syntax、`git diff --check` PASS。中间全量运行曾遇 HTTP fixture 随机端口的 `fetch: bad port`；起点 SHA 临时副本在固定 Fetch 禁用端口时复现同类失败，最终原命令重跑全部通过。SDL full Node 超时后使用等价本地命令取得完整结果；以上计数不代表 PM 重跑。

## B1a Rule correctness baseline

- 玩家攻击使用同一 actor/target/action/seed 时，合法 skill hint 不再改变 formal rule、skill、DC 或 outcome；显式 rule 引用只在现有结构化 `id/kind/target` 信息可证明适用时生效，generic 仅作为 formal candidates 之后的 fallback。
- Player incoming damage 先执行既有 armor mitigation 与 rounding，再按当前 Health 生成最终 `combat.damage.amount`；2HP + raw15 在 50%/90% armor 下均应用 2，减免到 0 时省略 damage op。
- 当前 scene 的 present actor 即使 `canRespond=false` 仍保留在 action-context catalog，合法 attack 仍进入 Resolver Check；需要回应的非 attack 行为继续保留 response restriction。
- 验证：focused Node `81/81`，相邻 Resolver/UI/NPC/compound/Reducer regression `50/50`，`node --check` 与 `git diff --check` 通过。未运行真实浏览器或长期 Session hands-on。

## B1b Recovery correctness baseline

- Normal V2 action、V2 Opening 与 `restoreTurnRecovery()` 共用 `src/app.js` 的 `stagePreparedTurn()`、`preflightPreparedTurn()` 与 `presentPreparedTurn()`；Session v2 使用 `stageTurnV2WithTriggers()` / `preflightTurnV2()`，legacy Session 保持原 adapter。Follow-up 进一步让 recovered presentation wrapper 把 shared rollback callback 交还给 TurnController。
- 当前 recovery envelope 为 `contractVersion: 1` + `recoveryContractVersion: 2`，`pipelineVersion` 只接受 `v2` / `legacy`，status 只接受 `awaiting-narrative-retry`、`awaiting-presentation-retry`、`recoverable-save-error`。V2 `narratorActorBindings.actorIdsByRef` Map 序列化为显式 `{ ref, actorInstanceId }` 数组，`blockedRefs` Set 序列化为数组；restore 时恢复为 Map/Set。旧 legacy transient snapshot 仅在当前 adapter/session 为 legacy、且缺少两个新 envelope 字段时兼容；缺版本的旧 V2 snapshot fail closed。数据仍只存在 browser `sessionStorage`，没有改 Session `formatVersion`、StateOp schema 或永久 persistence format。
- unsupported contract/envelope version、unknown pipeline/status、malformed payload、transaction mismatch、pipeline mismatch、缺 V2 actor bindings 与 restore exception 均 fail closed，保留原始 recovery blob 与具体 error code，并显示最小 explicit discard 控件；只有正式证明 revision 或 V2 base `updatedAt` 已变化时才将 recovery 分类为 `recovery-stale` 并自动清除，active Session 保持不变。JSON parse failure 同样保留原始字符串，等待玩家显式 discard。
- Narrative retry 复用原 Resolution、ActionAssessment、Checks、seed、approvedOps、Narrative plan 与 actor ref binding，并在 Narrative 成功后只 stage 一次；presentation retry 复用已 stage 的 candidate；save retry 复用已 presentation 的 staged candidate。三类 retry 都不会重新 adjudicate、reroll 或重复 apply；presentation/save 也不会重新 Narrate 或 stage。
- Shared presentation 顺序固定为 `Action → Check reveal → Narrative → Settlement`；Opening recovery 沿同一 controller/storage path reload 后重试并保持零 Check card。Follow-up App-level regression 已验证 recovery presentation 成功后 persist failure → abandon 会清除未提交 Action/Check/Narrative，保留 committed history，controller 回到 idle。

## B1c Result evidence baseline

- `stateReducer.applyStateOps()` 在成功 atomic commit 的返回值中提供 transient `operationTransitions`：每个真正 applied op 恰好一条；combat damage、Health `resource.adjust`、status add/remove 与 NPC `actor.despawn` 分别记录直接 before/after、实际 delta/applied damage、status presence 或 presence transition，并保留 Health max（可用时）。Session v2 schema、`formatVersion`、audit/persistence DTO 均未改变；duplicate、skipped、conflict、validation failure 与 mid-batch failure 返回空 evidence。
- `projectSettlements()` 的生产调用点传入同一 Reducer transition evidence。顺序 Health 投影可区分 `30 → 25 → 20`，damage/heal 与 multi-target 各自读取对应 operation 的前后值；没有 transition evidence 的旧直接调用只保留窄兼容，带 evidence 时不会用 old/new Session snapshot 重算或制造虚假 zero StateOp。
- `confirmedCombatContext()` 从 `resolution.actionSet.attempts`、Checks、approved StateOps 与同一 Reducer preview 的 transitions 生成完整有序 `combatResults`。每项绑定 `attemptId`、`checkId`、attacker、target、outcome、approved/applied damage、Health before/after/max（可用时）和直接关联的 dying/recovery/death flags；失败 Check 仍保留 result，`appliedDamage: 0` 不代表生成 damage op。
- `confirmedCombatContext()` 的 direct mortality flags 只取该 Attempt 自己的 applied ops，或取带 `causedByOpId` 且指向该 Attempt approved op 的 mortality operation；无结构化 cause 的 deadline death 保留在 turn-level `mortalityConsequences`，不会伪装成 combat Attempt 的 direct death。
- 所有进入 Narrator combat result 的 participant 在 `buildNarratorActorRefs()` 中转为现有 `actor@N` refs；`fixedResolution.attempts[*]` 优先保留 localized `actorRef`，同名 NPC 依 stable ActorInstance 分开。当前 localization follow-up 只允许这些明确 actor-reference fields 转换；formal IDs、evidence IDs 与 prose 保持原值。最终 provider messages 由 `compactCombatFacts()` 保留完整数组，legacy primary combat 字段只从第一项派生；没有 `.slice()` 丢弃当前合法结果。

## B1d Mortality presentation baseline

- `src/runtime/ui-selectors.js::mortalityState()` 是唯一 UI mortality selector：formal `dead` status / `dead|destroyed` presence 最高优先，formal `dying` 次之，随后只消费一个有效 Health Authority；Health=0 投影为 `dying`，正值投影为 `alive`，缺失/歧义/无效 Health 投影为 `unknown`。selector 只读，不写 status、capability 或 Session。
- `src/app.js` 的 Party 与 Scene compact Actor card 共同消费该 selector。正式死亡显示 `Dead / 死亡`，濒死显示 `Dying / 濒死`；Health meter 继续显示真实数值，unknown 保持 `Health unknown / 生命未知`；卡片 class、marker、aria-label 与 title 反映展示状态。
- 本轮只做 presentation projection 与文档语义收束，没有改 mortality planner、Reducer、Session v2 schema、`actor.despawn`、Scene/corpse persistence、targetability 或 F16 其他冲突。Narrator、`gm-runtime`、`narrative-prompt-compiler` 与 provider builder 继续只消费正式 `formalDeath` / `enteredDying` / `recoveredFromDying` evidence。
- F16 状态为部分关闭：death 子范围已关闭；本轮版本上限文案已按 importer/compatibility 实况纠正；Owner 已确认 Party Constitution §17 的当前/未来措辞，Constitution 已与当前 bounded Party membership Runtime 对齐；没有新增 Party Runtime 能力，见下方 F16 residual audit。

## Core Gate baseline

- 当前支持范围内，formal adjudication、damage ordering、attack target eligibility、Reducer per-op applied evidence、sequential Settlement projection、complete Attempt-local combat provider facts、Dying/Death formal projection 与 V2 recovery consistency 已通过 Core Gate verification。
- Reducer、Settlement、Narrator/provider 与 UI mortality projection 继续消费同一正式 evidence；Core Gate 没有新增产品机制，也没有改变产品版本 `0.9.1`、Session `formatVersion: 2` 或永久 persistence contract。
- Core Gate 不包含 Actor identity/Opening、F02/F08 action-context/error、long-term memory、quest rewards、continuous NPC agency、unsupported damage capabilities、corpse persistence / Scene corpse semantics、full NPC equipment 或 B2/B3/B4 其他延期设计。

## B2a F02/F08 implementation baseline

- F02 的根因是 `gm-runtime.js::buildActionAdjudicationRequestV2()` 已经接收并生成 `planningGuidance`，而 `scripts/ai-narrative-smoke.mjs::buildActionAssessmentMessages()` 的最终 user JSON 没有携带它；请求也缺少可区分当前对话与硬状态的 request-level soft context。当前实现新增派生字段 `interpretationContext`，不写入 Session：最近已提交 `dialogue` / `narration` fragments 按时间顺序取末 3 条，附 `recordId`、`turn`、`kind`、bounded text；同时提供上一玩家行动与当前 Location/Area 的可见摘要。字幕字段不进入该 context。
- F02 的预算固定为每个 fragment 最多 600 Unicode characters、上一玩家行动最多 180、可见摘要最多 400、soft prose 合计最多 2400；最终 `planningGuidance` 与 `interpretationContext` 均进入 provider user JSON。`authoritativeContext` 继续是硬 Authority；只有同一请求硬目录中的 exact Actor ref 可成为绑定。离场/历史 Actor 只保留带 provenance 的软 speaker label；多个当前候选无法区分时沿用 clarification / `missingFacts` 语义，不按 Actor 数组顺序或名称相似度选取。
- F08 的根因是 bridge 在 ActionAssessment schema validation 失败后把请求计入成功与 recovered、以 HTTP 200 返回 `assessment:null`；浏览器 helper 过去只检查 HTTP 状态，无法把 malformed `200` 当成不可用结果。当前 bridge 对 model call 已完成但 assessment 无效的情况返回 HTTP `422`、`ok:false`、`code: action-assessment-schema-invalid`，不返回 partial assessment；`failedRequests` / `failedModelAttempts`、tokens、latency 与 audit 均按失败计入，`successful*` 与 `recoveredModelAttempts` 保持不增加。App helper 同时拒绝非 2xx、`ok !== true` 与非数组对象之外的 assessment；既有 Runtime fail-closed path 保持不变。
- implementation SHA：`168f919c1192620a88a09b279ef9992f7a03ac4a`。focused Action/AI message `74/74`、bridge `43/43`、UI + Runtime V2 cutover `76/76`、Resolver + TurnController `67/67`、完整 Node `801/801`、ActionAssessment isolated Chromium `2/2`；相关 `node --check` 与 `git diff --check` 通过。

## B2b F09 NPC independent identity baseline

- F09 implementation status：`PM_REVIEWED`。PM independently reviewed PR/commit boundaries, production diff, same-name staging regressions, explicit `actor@N` / structured existing Actor path, exact stable-ref collision safety and version/schema boundaries；未发现 blocking findings。根因是 `src/gm-runtime.js::resolveActorProposalAuthorities()` 按 proposal name / normalized name / authoritative aliases 把未绑定 proposal 提升为既有 Session Actor 或 canonical Actor definition，`planGeneratedActors()` 又以 Player、既有 Actor、authoritative definition 与新 proposal 的 normalized name 建立 `reservedNames`，导致不同 proposal refs 的独立人物被合并或阻断。
- 最小结构修复：删除这两处名称/别名 Authority heuristic；只保留 `definitions[proposal.ref]` 等已有 exact structured authoritative path。validated unbound `participantKind: "individual"` + `sceneParticipant: true` proposal 继续按自己的 ref 生成 stable Actor ID；generated stable ID、exact instanceId/templateId/ref collision 与同事务 proposal-ref 幂等检查保持不变。显式 `actor@N` / structured existing ref reuse 路径保持。
- implementation SHA：`df6d33070d50c746fda5eed861140f24a992627c`。直接 Runtime staging 回归：`tests/runtime-v2-production-cutover.test.mjs` `61/61`；contract + formal NPC focused：`10/10`；完整 Node `805/805`；`node --check src/gm-runtime.js` 与 `git diff --check` 通过。覆盖 existing same-name Actor、两个同名新 refs / 两个 distinct speakers、Player 同名、canonical name/alias/display label 无 Authority、explicit actor@N reuse、exact stable-ref collision、participantKind/ref contract 边界。
- 本轮未改 schema、Session `formatVersion: 2`、产品版本 `0.9.1`、Reducer、persistence、Opening 生产代码或 F10 capacity semantics。Narrative Retry 语义保持原样；duplicate proposal-ref policy 未扩展。Actor/Opening Gate aggregate verification 已完成，状态为 `PM_REVIEWED`；不扩大到 Group Population / Group Resolution。
- F10 implementation status：`PM_REVIEWED`。原始实现 SHA：`01763dd1acb71e280a369af162aa63f698501690`；participant-priority follow-up SHA：`042edf639b6320a7bf27ecff55700307d5a69425`。Story Start IR schema/compiler 保留 `mentionedOnly` 与 `backgroundGroups`，Trigger event context 将完整结构化 `participants` 传入 Opening Source Capsule；Capsule 在单一 Actor cast bound seam 稳定地把 required/forbidden/offstage hard participant 放在 optional participant 前，hard actionable individuals 先占用现有 `MAX_CAST = 16`，Director optional individuals 只填剩余容量，group/mentioned 不占 Actor capacity。
- F10 验证证据：Story Start、WorldIR、OpeningPlan、Trigger、Turn 0 与 production cutover focused `175/175`；完整 Node `817/817`；所有本轮修改的 JS/MJS `node --check` 与 `git diff --check` 通过。新增真实 Turn 0 回归覆盖 16 个 Story Start optional 后接 1 个 required、event context → Capsule 保留与 hard-first cast；当前 active world packages 的 Story Start `startingPartyNPCs` 最大为 `1`，未发现超过 16 个 hard actionable individuals；现有 packages 未因 prose 获得 group/mentioned hard classification。以上本地测试计数属于 Codex local execution evidence；PM review 未将其表述为 PM rerun。
- F10 PM 独立复核已完成；Actor/Opening Gate 已完成 Codex aggregate verification，状态为 `PM_REVIEWED`，仍保持独立于 F10 的 PM 状态。F10 明确排除 persistent group state、group combat 与 group-to-Actor promotion。
- **Group Population / Group Resolution B0** 只读调查已完成；调查没有产生 production implementation，也不改变当前 Gate 边界。

- Actor/Opening Gate PM review：PM 独立复核：remote PR/head `0d612fbd70314885275b3e3e755dcfccd4cf2b54`（PR #2 Open / Draft / unmerged，base `main`）；Gate commit boundary 仅三份进度文档；F09/F10 production implementation 在各自 PM review 后保持不变；Gate scope 与 evidence 均未包含 Group Population / Group Resolution。测试计数保持 Codex local execution evidence，不代表 PM rerun 或 CI。

## Group / Faction 当前能力边界

- 当前最强的结构化 Group 表达沿 `StoryStartIR.backgroundGroups` → Opening Source Capsule → `OpeningPlan.cast.backgroundGroups` 进入 Narrator opening guidance；Runtime 尚无 first-class persistent mutable group current-state Authority，无法正式维护后续 Turn 的 presence、population、casualties、organization condition 或 group-scale resolution。最终 Group schema、storage 与 StateOps 仍未冻结。
- External/world import 已将 source `factions` 保留为 `world/factions` 下的 `faction` entity，WorldIR 继续保留其 content、data、references 与 provenance；Runtime 尚无正式的 Actor/Group affiliation、Location faction control、声望/外交或 faction-wide gameplay contract。最终 Faction affiliation/control contract 仍未冻结。
- Group current state 与 Faction/organization affiliation 是不同概念。层级式 Faction/subfaction/organization 仅是未来 TAS 设计可能性，既未实现或冻结，也不属于 External parity 要求。本阶段优先级回到 `TAS_REPAIR_EXECUTION_PLAN.md` 中既有 repair program，Group/Faction production capability 保持延期。

## 本轮玩家变化

- Library 在 `getWorldDetails()` 前统一解析 legacy flat `imageUrl`、V36 Region `images.map`、Location/Area `images.establishingShot` 与 `crop.focus`；Area art 已进入 HTTP world payload 和 browser presentation。
- NPC ActorInstance 可通过稳定 `templateId` / `entityId` 从 `world.art.characters` 取得普通 world NPC portrait；premade Player portrait 保持原路径，Session 不复制新的 portrait gameplay state。
- compact Actor 卡使用安全的当前 player-visible short label。西式两至三段人名可显示首个 personal name；CJK 无空格姓名、单名、title/organization-like labels 保持完整。完整当前名称继续用于 profile、tooltip 与 accessibility。
- Party rail 显示 Player + `session.party.memberActorIds`；Scene cast 从正式 Scene characters 中排除 Party IDs。join 后卡片移到 Party；leave 后仅在 Actor 仍 present/reachable 时回到 Scene；Scene presence 本身不被改写。
- committed Turn 中的 Quest offer 使用与其他 settlement record 相同的轻量容器；接受或终结后历史记录收束为明确状态事件标签 + Quest 标题且无按钮。Journal 卡片使用 TAS 细描边、12px 圆角与 flat 深色容器；仅被追踪的 active Quest 使用主题色进行中语法，untracked Quest 显示为中性的“已接受”。completed 目标整体灰化并加删除线。当前正式 step 与 `mainObjective` 同时存在且文本不同时均显示；底部快捷面板只显示当前一步，透明融入 action dock、无额外光晕，并从页面左缘内缩 8px。
- V36 `questSource`、`questStatement` 与正式 `completionCondition` 由 Library Quest template 保留到 Session。真实 Larion `Complete Your Initiate Trial` 的 authored `steps` 为空；Journal 将正式完成条件与 Quest-level `mainObjective` 分成两项目标呈现。每个显式 step 使用自己的状态，单步完成只灰化并划掉该行，Quest lifecycle 保持 active。
- active Quest 卡恢复“放弃 / 清除激活”操作；清除激活只取消底部快捷追踪并保持任务进行中，随后可“设为激活”。这些操作经 Quest command → StateOp → Reducer → atomic persistence 保存。
- bilingual subtitle 使用约 84–86% primary prose 的 secondary narrative scale。Narrator contract 要求 preserve source voice rather than source syntax，并禁止超出 source 的润色；primary `text` 仍是唯一 continuity / Authority。
- Resource arrays 继续完全由 world/session 数据驱动。built-in semantic icon registry 与 stable unknown fallback 只决定 presentation；真实 Resource display name 通过 aria label 与 hover/focus/touch-compatible tooltip 可发现，显式 source color 保留。
- Mortality card projection 统一 Party 与 Scene 的 formal lifecycle display：Health=0 显示 `Dying / 濒死`，formal dead 显示 `Dead / 死亡`，恢复或缺失 Health 分别回到 `alive` 或 `unknown`；展示层不创建 status、death、capability 或 targetability side effect。
- Action Assessment 的短指代与对话承接现在可读取最近已提交叙事的 bounded soft context；当前硬 Actor/Item/Location binding 仍只来自 `authoritativeContext`。
- authored `planningGuidance` 会随 Action Assessment request 到达最终 provider user JSON，且只作为规划提示，不能创建事实、结果、target binding 或 StateOps。
- provider 返回无效 ActionAssessment 时，Player Loop 显示可重试的 fail-closed 状态，保留行动输入，不进入 Narrator、Check、StateOps 或 persistence。

## 已验证契约

- Story Start 与 ordinary Turns 继续产出结构化 Runtime 状态；Reducer 持有永久状态，Settlement 只投影实际 `appliedOps`。
- Quest lifecycle 保持 `offered → active` 或 `offered → declined`，active 可独立 track/untrack 或进入 abandoned；save/reload 保留状态。历史 Turn card 只在 persisted settlement evidence 存在时重建，Journal 始终提供恢复入口。
- Party membership 与 Scene presence 是两个事实；presentation exclusivity 不成为第二 Party/Scene Authority。
- 当前 source/import contract 未发现 structured appellation / hidden true-name reveal 字段，因此本轮没有推断秘密身份或加入 prose regex。
- subtitle 仍由单次 Narrator/provider request 生成 `text + subtitleText`；没有第二 translation request、queue 或 validator。

## 验证状态

- 真实 `Official World - Larion - 20260828.json` 已进入 `docs/external-reference/world-packages/`，并在隔离临时资料库完成 import → Library → `getWorldDetails()` 验证：package validation 通过、world mountable、30/30 Story Starts playable。原始 Quest 数据确认 `Complete Your Initiate Trial` 含 `questSource`、`questStatement` 与一个 `mainObjective`；第二个动态位置目标不在 authored package 内。
- `docs/external-reference/world-packages/` 每个逻辑世界只保留一个当前版本；Larion 旧包和 DC x Marvel `20260815` 已统一进入 `archived-world-packages/`，External 存档导出已独立进入 `save-references/`。DC x Marvel 当前输入更新为 `20260822`。
- Quest offered/active/terminal grammar、来源/描述贯通、双目标投影、呼吸圆点、completed 灰化删除线、历史 settlement live-state 动作解析、Area HTTP payload、普通 NPC portrait 与 legacy flat image 均有聚焦回归。
- 隔离 Chromium 已视觉检查 offered/active Journal、active historical settlement、world map art、local establishing art 与普通 NPC portrait。
- 完整 Node：`773/773`；完整 Chromium：`70/70`；`git diff --check` 通过。
- 本次 Quest panel/metadata 修正追加验证：相关 Node `105/105`（Library/Story Start/Trigger/UI + WorldIR）、聚焦 Chromium `4/4`，并重新检查 offered/active/completed 实际截图。
- 本次 External 输入整理追加验证：真实 Larion `20260828` 隔离导入通过；受影响 Node `83/83`、release build/tree `47/47`、完整 Chromium `71/71`、`git diff --check` 通过。
- 本次 Quest objective/control 修正追加验证：完整 Node `775/775`、完整 Chromium `73/73`、`git diff --check` 通过；浏览器覆盖 accept → clear active → set active、零步骤双目标投影，以及单步完成/整项 active 的独立视觉状态。
- 本次 Quest presentation follow-up 追加验证：完整 Chromium `74/74`；覆盖 settlement 容器与 resolved 状态事件记录、untracked accepted 语法、快捷栏透明/无光晕/左侧内缩，以及目标首行呼吸点像素级居中。
- B1b F13 follow-up 追加验证：TurnController + Runtime V2 focused `74/74`；Atomic/Reducer/UI/NPC/compound adjacent `62/62`；isolated Chromium follow-up recovery `4/4`（App wrapper save-failure→abandon、malformed/unsupported/pipeline/status/transaction/actor-binding discard、V2 narrative reload、V2 stale recovery）；`node --test tests/repository-documentation.test.mjs` `7/7`；相关 `node --check` 与 `git diff --check` 通过。
- B1c F05/F20 Codex 验证：Reducer/Settlement/Narrative/NPC focused `62/62`；compound focused `8/8`；生产 Runtime V2 cutover `56/56`；B1a Resolver/Action/Armor/Actor adjacent `81/81`；Atomic/Mortality/TurnController/UI adjacent `59/59`；相关 JS `node --check` 与 `git diff --check` 通过。覆盖 sequential Health、damage+heal、multi-target、zero-effect result、dying/death order、Player + NPC formal Attempts、compound Attempts、same-name actor refs、atomic failure 与 retry no-new-transition。SDL runtime executor 本轮因 `STORAGE_NOT_WRITE_READY` 未能执行；本地 Node 结果已完成，isolated Chromium 本轮未运行（UI settlement rendering 未改）。
- B1c F05/F20 localization follow-up `cddb34c` 已验证：直接 cluster `128/128`；在保留同目标两击（第一击 `enteredDying=false`、第二击 `true`）、turn-level deadline death 与 combat direct death 分离、complete combat results、Player/NPC Attempts 与同名 refs 的基础上，新增 actor-reference 字段级回归，确认 `attemptId`、`checkId`、`opId`、`causedByOpId` 与 `intent.rawText`/`assessment.method` 保真；B1a adjacent `81/81`、Atomic/Mortality/TurnController/UI adjacent `59/59`、文档契约 `7/7`；相关 `node --check` 与 `git diff --check` 通过。SDL `repo.status` 因 LadybugDB 未初始化不可用；本轮未运行 isolated Chromium（UI settlement rendering 未改）。
- B1d F12/F16-death implementation `786297447b614fbbc6723b9cd043240a24cd8f4e` 验证：mortality/UI focused `43/43`；Narrator/Context/Reducer/Settlement/Runtime V2 adjacent `160/160`；B1a Resolver/Action/Armor/Actor adjacent `81/81`；Atomic/TurnController/compound/NPC/UI adjacent `59/59`；isolated Chromium mortality/Health authority `3/3`（中文濒死恢复、英文正式 Dead 优先、unknown Health）；`node --check` 与 `git diff --check` 通过。SDL runtime executor 本轮不可用，以上结果由本地 Node 与 Playwright 取得；未运行 full suite、完整 Chromium 或长期 Session hands-on。
- Core Gate Codex verification：实际起点 SHA `cc47e7d472b100e4d9010b041b861b9dc9657aa5`；B1a focused `81/81`、B1b focused `88/88`、B1c focused `104/104`、B1d focused `43/43`、repository documentation `7/7`、full Node `797/797`；isolated Chromium recovery `4/4`，mortality/Health projection `3/3`；相关 `node --check`、`git diff --check` 通过。B1a—B1d direct contracts 与 cross-wave regression 未发现阻塞问题。Node test commands 因 SDL runtime policy 无诊断拒绝而使用等价仓库本地命令；SDL graph 随后已 safe-rebuild 并恢复为 health 100/100。
- F10 Codex verification follow-up：实际起点 SHA `999422c5523836166b6dadda7f192801d96ff813`；原始实现 `01763dd1acb71e280a369af162aa63f698501690`；follow-up implementation `042edf639b6320a7bf27ecff55700307d5a69425`；focused Story Start/WorldIR/OpeningPlan/Trigger/Turn 0/production cutover `175/175`；完整 Node `817/817`；修改 JS/MJS `node --check` 与 `git diff --check` 通过。follow-up scope 为移除 Trigger 的重复 participant bound、在 Opening Capsule 统一 Actor cast bound 并稳定优先 hard required/forbidden participant；保留三类 Opening requirement、fallback parity 与 existing Actor reuse；未改 Session `formatVersion: 2`、persistent group state、group combat、promotion 或 production implementation outside F10. 上述 `175/175`、`817/817`、`node --check` 与 `git diff --check` 均为 Codex local execution evidence；PM review 未表述为 PM rerun。
- Actor/Opening Gate Codex aggregate verification：F09 identity focused evidence 与 F10 opening focused matrix 合计 `185/185`；完整 Node `817/817`；`node --test tests/repository-documentation.test.mjs` 与 `git diff --check` 在本轮文档收口后复核通过。验证覆盖 same-name independent refs、same-name Player、structured existing Actor reuse、exact stable-ref collision/idempotency、hard-first/late-required chain、forbidden/offstage preservation、group/mentioned non-materialization、fallback parity 与 GM 仅 materialize `sceneParticipants`；Group Population / Group Resolution 保持 gate 外。
- B3 F14a Codex verification：实际起点 SHA `cd03ff8f70221842a6a7eeb1695b2dbf2432a7c6`；实现 SHA `5514baaa866bbc32ef5a3e8315c3102035366d70`。真实 New Game UI 回归 `2/2`（controlled failure → same-world retry success → latest description/details → Continue restored → language setup reached，Session storage remains empty）；相邻 New Game world-loading E2E `4/4`；`node --test tests/world-session-ui.test.js` `18/18`；`node --test tests/repository-documentation.test.mjs` `7/7`；`node --check src/app.js` 与 `git diff --check` PASS。另有 successful setup 缺少 source hash/version 的 validation regression，仍保持 unavailable 与当前错误。以上均为 Codex local execution evidence，F14b 未实现；F14a 已完成 PM 独立复核并标记为 `PM_REVIEWED`。
- B3 F11a Codex verification：实际起点 SHA `83f3c13c32c28db72d069a796f2441a0b7ee60f6`；原实现 SHA `f015d4fa79c55c056de58741e01fdb94631e4eb8`；follow-up SHA `0450e0c347878c64723df1eb31cee411e476760f`。Runtime V2 production cutover `61/61`；`node --test tests/world-session-ui.test.js` `18/18`；focused Chromium `1/1`（长 Opening Major Event details 保持短且不含完整正文、关联原回合打开、刷新后链接恢复、缺失记录保留事件卡但不显示操作，且短文案不宣称原文仍可用）；前一轮 save failure → retry `1/1`（保持一条 Major Event、一条 Narrative Record 与一次 Narrator request）；`node --check src/gm-runtime.js`、`git diff --check` PASS。持久化文案为中文 `开场已记录为系统事件。`、英文 `The opening was recorded as a system event.`；完整正文仍只在 Narrative Record，Major Event 通过 `narrativeRecordIds` 指向它，未新增 AI call。以上为 Codex local execution evidence；F11b AI 总结仍延期，F11a 已在 follow-up `0450e0c347878c64723df1eb31cee411e476760f` 后完成 PM 独立复核，状态为 `PM_REVIEWED`。

## 近期有效历史基线

- `d5662c0`：bilingual subtitle setup/display implementation；`892aa067`：对应 current-state docs baseline。
- `da1764f`：Story Start material-fact fidelity closure；`c473340`：bridge preview turn-local actor projection；`228aac7`：consequence-family implementation；`7389630`：此前 hands-on repair；`8579f90`：V36 importer repair。
- 历史 Unified Acceptance 包含 Larion、DC x Marvel、Dominion 的 Turn 0、ordinary Turns、save/reload 与 Retry matrix；当前六项仓库输入由 [`TAS_ACCEPTANCE_CORPUS.json`](../tas/TAS_ACCEPTANCE_CORPUS.json) 固定 repo-relative path、角色与 SHA-256。

## 下一步与授权边界

1. Capability Gate 保持 **`PM_REVIEWED / PASS`**；Final Acceptance PM evidence review 已完成但仍为 OPEN，Repair overall 亦保持 OPEN。Group/Faction 和其他延期范围不因当前 Gate PASS 而视为完成。
2. Owner 继续 hands-on acceptance，按 Repair RT/UI 清单复核真实玩家体验与长期 Session；当前完整 RT 新执行记录为 `0/10`。
3. 最小真实模型 evidence 已为 `PM_REVIEWED / PASS`；其范围只覆盖 conversation / combat 两个冻结样本。ordinary prose continuity、provider 波动与长期体验继续由 Owner hands-on 独立观察。
4. Release、版本升版、Tag、main merge 与 PR metadata 仍需 Owner 单独授权。

## F14b controlled race outcome

- `4e6b570778a5e1834cf349ef4c31d7386ad583fa`：isolated Chromium `2/2`，A setup held → B selected/resolved → A late completion；正常 Fetch cancellation 与测试层仅移除 network signal 两个变体均通过，后者确认 A response body 实际被消费。B 选中标记、列表、详情与 Continue 保持，导航无 Session 创建。
- 结论：**controlled race covered / no production defect reproduced**。生产函数已有 per-request controller.signal.aborted、list requestId 与 selectedWorldKey guard；本轮仅新增回归测试。F14a retry/missing metadata/selected setup 相邻 Chromium `3/3` 通过。当前证据无需 F14b production fix。

## F16 residual audit

- `WORLD_PACKAGE_SPEC.md` §5 已移除 obsolete V35 上限/强制逐版本迁移表述。`migrateExternalSource()`（`scripts/import-external-world.mjs:170`）验证正整数并保留源版本，支持边界由结构/编译报告决定。`tests/external-world-importer.test.mjs:73` 已有 35/36/999 及无效版本测试；`tests/library-manager.test.mjs:985` 有 V999 import→mountable 回归。Importer/Library/Party/Story Start 聚焦 `75/75` PASS。
- Party 当前事实：explicit recruitable Actor 可通过 `party.join`/`party.leave` 进入/离开 `party.memberActorIds`；Story Start 可提供初始成员；存储和 UI 将 membership 与 Scene presence 分开。Owner 已确认 Constitution §17 开头改为 “Party currently supports explicit optional membership, join/leave, and authored starting members. Full travelling-companion mechanics remain future work.”；Constitution 已与当前 bounded Party membership Runtime 对齐。
- Party §17 已由 Owner 确认并完成 Constitution 对齐；Scene/reachable/generated NPC 不自动入队原则保持。没有新增 Party Runtime 能力，也没有定义完整 Party 机制。

## Overnight campaign 收口（2026-09-09）

- B3 aggregate：`PM_REVIEWED`；F07/F11a/F14a/F15/F18a 均 `PM_REVIEWED`。F18a 是本轮唯一 production repair；F14b controlled race 无缺陷复现，仅保留测试；F16 版本文案已纠正，Party §17 已完成 Owner 确认与 Constitution 对齐。
- 完整 Node `854/854`；B3 Chromium `9/9`（F07 2、F11a 1、F14a 1、F15 5）；F14b Chromium `2/2`、setup adjacent `3/3`；F18a focused `156/156`、Action/Session `76/76`、F16 `75/75`，docs `7/7`。所有计数属于 Codex local execution evidence，不代表 PM rerun 或 CI；套件覆盖有重叠。SDL 长命令各遇 30 秒上限后等价 native gate 完整通过，未有未解决产品失败。
- B4 历史 preflight 的完整 chain/data/contract/最小 checkpoint 矩阵见 Repair Plan §23.4。六包 hashes 匹配，全部嵌套对象无 damage/reward/rewards 字段；F06 当前 corpus 无新格式需要。F19 随后完成实现并经 ChatGPT 独立复核为 `PM_REVIEWED`（Owner 本轮确认）。
- Owner 本轮冻结 deferred list：F06 第二阶段 `NOT_REQUIRED_FOR_CURRENT_CORPUS`；F17 v1 已按 2026-09-16 授权交付窄 recent-conflict opportunity，并经 ChatGPT 独立复核为 `PM_REVIEWED / PASS`，其余广义 time/initiative 语义延期；F18b/c 的 summary revision/storage/失败策略延期；F21 `NO_CURRENT_SOURCE_DESCRIPTOR`，rewardApplied 仍不能证明到账；F11b AI summary contract 延期。这些能力不阻塞当前已批准 Repair 范围，也不宣称已经实现。
- Capability Gate 与最小真实模型 evidence 均已完成 ChatGPT 独立复核并为 `PM_REVIEWED / PASS`；Final Acceptance 与 Repair overall 保持 OPEN，等待 Owner hands-on / gameplay experience acceptance。产品 `0.9.1`、Session `formatVersion: 2`、Constitution 与发布边界保持。

2026-09-10 Owner 已授权将 TAS-L/H 两份实机存档复制并提交至独立的 [TAS 存档参考目录](../tas-reference/save-references/README.md)，供上述验证记录直接复核；副本与源文件哈希一致，当前 Gate 状态保持。
