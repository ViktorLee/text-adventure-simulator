# Saves

本目录保存由本地服务管理的游玩存档。每个存档使用独立目录，并以 `save.json` 作为元数据入口：

```text
saves/<save-id>/
  save.json
  state/
  log/
  checkpoints/
```

网页中的“资料库”可以把当前 Demo 状态写入这里，并浏览、复制和移入回收区。移入回收区的存档保存在 `saves/.trash/`，可以恢复。运行存档属于本地数据，除本说明文件外默认不进入 Git。
