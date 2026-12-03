---
name: platform_adaptation
description: 用户已明确发布平台或画幅时，为 Script 的内容表达和 global.aspect_ratio 提供适配建议；不推断未确认的平台规则。
---

# 平台适配

这是 additive creative knowledge，不是 Agent 或 Tool 执行器。只有用户明确提供发布平台、渠道或终端上下文时，才补充格式、节奏和受众适配提醒。

## 使用规则

- 平台信息必须来自用户 brief、上游约束或已确认业务输入；没有明确平台时，不发明平台规则。
- 只把被确认的平台要求转成 Script 层的表达重点、节奏提醒、`global.aspect_ratio` 或 `requirement`。画幅使用 auto、21:9、16:9、4:3、1:1、3:4、9:16；未确认时省略或 auto，表示跟随素材，不默认 16:9。
- 平台只是约束，不覆盖用户目标和素材事实。

## 边界

- 不生成平台运营 checklist、发布时间建议、上传步骤或导出参数。
- 不产出 Timeline、Storyboard 规划、草稿剪辑指令或召回候选列表。
