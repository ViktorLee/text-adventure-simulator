# UI 视觉素材与展示入口

本目录用于仓库自带的 UI 素材。导入世界和自定义角色的图像由世界／角色资料提供，展示来源按现行解析链处理。缺图时保留可读且可操作的展示。

## 目录约定

新增静态素材可按用途放在 portraits/、locations/、items/、maps/ 下；使用小写 kebab-case。优先 WebP，需要无损透明时可用 PNG。目录名是素材分类，不是运行时人物身份。

## 当前角色图像路径

- src/app.js 的 characterPortraitPresentation 调用 src/runtime/presentation-resolver.js 的 actorPortrait。
- actorPortrait 从角色自身 portraitUrl 及匹配模板的 portraitUrl / url 取得来源，并从角色／模板取得 portraitFocus、objectPosition 等裁切信息。
- characterPortraitSource 优先使用 managedPortraitUrl，再解析展示结果或角色的远端图像来源。
- renderPortraitPresentation 统一处理人物图像与缺图展示；普通世界 NPC 可沿模板／实体身份取得世界图像，自定义角色有自己的来源。
- 姓名和角色身份由 canonical Actor 数据提供。不要把早期原型的固定 portraits 字典当成全部角色图像的权威来源，也不要为了显示头像创建新的游戏状态。

头像要兼顾人物卡、对话、日志和档案的裁切；优先沿现有 focus 字段处理。素材的推荐构图与实际组件尺寸一起判断。

## 地点和地图

地图、地点／区域图随世界资料进入展示投影。src/styles.css 承担布局和样式；新增世界图片应接入既有世界图像解析与展示路径，不能只改某个固定 CSS 背景而跳过真实资料来源。

静态场景素材可采用横幅构图，避免主要内容被正文、工具栏或渐隐区域遮挡。

## 按需检查

修改素材来源、裁切或缺图处理时，检查与改动直接相关的路径：资源是否可取、缺图是否可读、人物是否裁切正确、文字对比是否足够。需要实际渲染才能判断时再进行针对性的预览；新增素材本身不自动要求全页面视觉巡检。

项目模块和数据边界见 [Repository Map](../../docs/tas/TAS_REPOSITORY_MAP.md)。
