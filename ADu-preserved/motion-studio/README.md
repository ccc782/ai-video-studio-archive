# ADuDir Motion engine

阿杜导演内嵌的可编辑动效引擎，由桌面宿主管理运行时、工程和更新。

新工程使用 `composition.html`、`motion.json`（`adudir-motion-project/2`）及 `.adudir-motion/` 工具目录。旧工程格式不读取、不迁移；请按当前格式重新建立工程。桌面宿主为助手提供 `adu-motion` 命令，帮助见 [MANUAL.md](MANUAL.md)，画面协议见 [SPEC.md](SPEC.md)。

```sh
adu-motion                       # 阅读当前工具说明
adu-motion open <folder>          # 新建或打开当前格式工程
adu-motion look                  # 检查画面
adu-motion render                # 验证后导出视频
adu-motion get --help            # 查询已配置素材能力
```

开发者从本包运行 `pnpm dev`；其独立资料位于包内 `.dev/`。遇到旧入口须明确重新建工程，不能复用旧开发示例目录。

`window.film` 画面协议见 [SPEC.md](SPEC.md)，MotionGit 签名合同保持原定义。
