# 剪映 11.8 全量逆向归档 · 2026-12-02

目标版本：**JianyingPro 11.8.0.14778**。本 Release 保存完整二进制/素材归档，Git 树中保留文档、脚本、QML、AI 粗剪源码与关键证据。

## 附件

| 文件 | 大小 | 内容 |
| --- | ---: | --- |
| `jianying-rea-full-20261202.zip` | 275.9 MiB / 289,253,967 B | 全量：两轮文档 + 脚本 + 证据 + 361 个素材包 |
| `jianying-rea-lite-20261202.zip` | 1.6 MiB | 文档 + 脚本 + AI 粗剪源码，传阅用 |
| `jianying-rea-full-20261124.zip` | 84.5 MiB | 11.6 基线全量包 |
| `jianying-rea-docs-20261124.zip` | 49.2 MiB | 11.6 文档包 |
| `jianying-rea-lite-20261124.zip` | 1.0 MiB | 11.6 轻量包 |

## 快速入口

- 索引：`jianying-11.8-20261202/README.md`
- 12-02 实机抓取：`jianying-11.8-20261202/rea2/CAPTURE-1220.md`
- 时间线内核：`jianying-11.8-20261202/rea2/TIMELINE-KERNEL.md`
- 界面组件树：`jianying-11.8-20261202/rea2/UI-SOURCE.md`
- 智能剪口播：`jianying-11.8-20261202/rea2/SPEAKER-CUT.md`
- AI 粗剪源码：`jianying-11.8-20261202/rea2/skill-source/studioagent/skills/`
- 素材目录：`jianying-11.8-20261202/rea2/MATERIAL-CATALOG.csv`

## 校验

`jianying-11.8-20261202/packages/SHA256SUMS.txt`：

```text
818ec596b1e5027c18939c62f8bb03c6f6394a99a432c45e1bbb4dfb6ef4e220  jianying-rea-docs-20261124.zip
b9a7c5e31f2dd79911c3830dfe08f9fb1656bf5f5a4d504744768e331678e9cd  jianying-rea-full-20261124.zip
ecbc40ecb704f6a06ae6c9303a5baf7a6c793e5ea2e648d5bf3d7390247f0ceb  jianying-rea-full-20261202.zip
2cc46297014d55bd58ffe7c702662f08a2116edae5943f98c51b0556bec26827  jianying-rea-lite-20261124.zip
f735379169084474e4719bdfbcf6dcaa8398a89be27b7892e2f6cb8ef25b6507  jianying-rea-lite-20261202.zip
```

> 全量包包含 19,033 个素材文件与 361 个素材包，因此放在 Release 附件而不是 Git 对象库。原始目录结构保持不变。
