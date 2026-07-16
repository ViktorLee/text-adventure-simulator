# UI 视觉素材约定

原型中的视觉槽位保留 CSS 兜底效果。缺少图片素材时，界面仍应完整显示并保持可操作。

## 目录与命名

素材放在 `src/assets/` 下，按用途分目录：

```text
assets/
  portraits/
    <asset-key>.webp
  locations/
    <scene-key>.webp
  items/
  maps/
```

- 文件名使用小写 kebab-case，不包含空格和版本号。
- 优先使用 WebP；需要无损透明时使用 PNG，已有摄影素材可保留 JPEG。
- 代码中的素材键负责建立角色或场景与文件的关系，文档不维护角色名单。

## 角色肖像

角色肖像的权威映射位于 `src/app.js` 的 `portraits` 对象。每个值必须是合法的 CSS 图像值，例如：

```js
const portraits = {
  characterKey: 'url("./assets/portraits/character-key.webp"), linear-gradient(145deg, #252b33, #0b0e12)'
};
```

`characters` 中的角色再通过 `portrait: portraits.characterKey` 引用该素材。运行时会把这个值写入各组件的 `--portrait` 变量，因此不要在 HTML 上手工覆盖 `--portrait`。

当前组件会复用同一张角色图用于小队栏、场景人物卡、正文与弹窗对白、冒险日志和人物档案。小队栏与场景人物卡使用整卡铺满的肖像背景；素材建议使用 4:5 竖幅半身构图，面部位于上方区域，并保证窄幅中央裁切后仍可识别。缺少图片时继续显示角色主题渐变与姓名首字。需要为不同组件使用独立裁切时，应先扩展数据结构，再更新本文件。

## 场景图

场景图由 `src/styles.css` 中的 `.scene-art` 背景层控制。接入图片时，将 `url("./assets/locations/<scene-key>.webp") center / cover no-repeat` 放在遮罩渐变下方、兜底色层上方，并保留现有遮罩与暗色兜底。

场景素材建议使用 16:9 构图，重要主体避开顶部工具栏、两侧信息区和底部渐隐区域。

## 修改检查

接入或替换素材后至少确认：

1. 本地 HTTP 预览中没有 404 请求。
2. 缺失图片时 CSS 兜底仍可读。
3. 小尺寸肖像没有裁掉主要识别特征。
4. 场景图不会压低正文、按钮和状态信息的对比度。
