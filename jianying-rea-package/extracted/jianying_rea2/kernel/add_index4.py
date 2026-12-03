p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `security\\SECURITY-MECHANISM.md` | **安全/反调试/完整性五件套**：VESafeGuard 策略、gp 系反作弊（API 全隐藏）、metasecml 签名、preSign 99 行白名单、lv_safe_guard.ini 可写开关 | 8 KB |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'SECURITY-MECHANISM.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
# 追加"已动过手"记录
t=t.replace('## 6. 还没证到的（诚实边界）', '''## 5.5 已动手记录（2026-11-24 16:3x）

- 静态分析安全五件套，产出 `security\SECURITY-MECHANISM.md`
- 管道探测：`videoeditor-runtime-<pid>` **当前不存在**（只在播放/打开草稿时创建）；发现另有 `jianying_data_sync_server__<port>` 业务管道
- `lv_safe_guard.ini` mtime = **2026-10-14 21:18:32**（安装当天，40 天未被服务端覆盖）→ 本地改动大概率持久

## 6. 还没证到的（诚实边界）''')
open(p,'w',encoding='utf-8').write(t)
print('ok')
