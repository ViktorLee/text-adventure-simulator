# Sessions

每个游玩会话使用独立目录，建议命名为 YYYY-MM-DD-short-name。

    sessions/<session-id>/
      SESSION.md
      STATE.md
      CANON.md
      LOG.md
      THREADS.md
      TODO.md
      checkpoints/

- SESSION.md：会话信息和内容边界。
- STATE.md：当前有效状态。
- CANON.md：已确认事实及来源。
- LOG.md：玩家输入、Codex 输出和裁定。
- THREADS.md：未决线索、传闻和谜团。
- TODO.md：玩家计划和整理任务。
- checkpoints/：可恢复快照。

日志默认追加。推断和传闻不能直接写入正史。重大推进前创建检查点，阶段结束后更新状态、正史和未决线索。