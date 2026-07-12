# UI 视觉素材约定

原型中的所有图片槽位都有纯 CSS 占位效果，缺少素材时界面仍可使用。

建议目录：

```text
assets/
  locations/
    silt-archive.jpg
  portraits/
    cyrus-card.jpg
    cyrus-dialogue.jpg
    cyrus-profile.jpg
    mira-card.jpg
    mira-dialogue.jpg
    mira-profile.jpg
    lorne-card.jpg
    lorne-dialogue.jpg
    lorne-profile.jpg
  items/
  maps/
```

构图建议：

- `*-card`：方形或 4:5 半身头像，面部位于上方 60% 区域。
- `*-dialogue`：3:4 竖幅胸像，保留肩部轮廓，背景应能承受暗色遮罩。
- `*-profile`：4:5 角色档案立绘，可展示更多服装细节。
- 地点图：16:9，中央下部预留安静区域，便于覆盖故事标题与控件。

接入素材时，将对应元素的 `--portrait` CSS 变量替换为 `url(...)`，地点图则替换 `.scene-art` 的首层背景即可。
