# 二进制容器与台账格式（本轮静态攻坚）

> 时间：2026-11-24 16:4x（剪映已关闭，纯静态）
> 方法：魔数识别 + XOR 尝试 + DPAPI 调用 + SQLite 只读打开
> 证据：`kernel\_scratch\binary-formats.txt`、`safeguard-dpapi.txt`、`vefileverify-decoded.md`、`ledger-dump.md`、`ledger-scan.md`

---

## 0. 本轮三条确定结论

| # | 发现 | 状态 |
|---|---|---|
| 1 | **`safe_guard.dat` 是 DPAPI 加密，已解开** —— 里面就是 `lv_safe_guard.ini` 的 JSON 镜像 | 【实测】解密成功 412 B |
| 2 | **`agent_adoption_ledger.db` 是标准 SQLite**，7 张表 schema 全拿到；**数据全空**（没走过 agent 采纳） | 【实测】 |
| 3 | **`VEFileVerify.dat` 不是单字节 XOR**（0x5F 只是把字节推到可打印区），未解，但 `preSign.dat` 已给出等价信息 | 【实测】排除 |

---

## 1. `safe_guard.dat` —— DPAPI 策略副本（最有价值）

**结构**（630 B）：

```
01 00 00 00                                        ← DPAPI blob v1
d0 8c 9d df 01 15 d1 11 8c 7a 00 c0 4f c2 97 eb    ← provider GUID {df9d8cd0-1501-11d1-8c7a-00c04fc297eb}
01 00 00 00 29 dc 0e 60 52 af 25 40 …             ← 加密载荷
```

**用 `CryptUnprotectData`（当前用户上下文）直接解开**，得到 412 B 明文 JSON：

```json
{"global":{"inject_check_enable":1,"inject_sign_check":0,"inject_app_sign_check":1,"privacy_check_enable":0},
 "inject_module_blacklist":{"module1":"nahimicosd.dll","module2":"audiodevprops2.dll",
   "module3":"shellexc64.dll","module4":"rtsshooks64.dll","module5":"grooveex.dll","module_size":5},
 "app_sign_check_list":{"app_sign_dir1":".","app_sign_dir1_mod1":"openvino.dll","app_sign_dir1_size":1,"app_sign_size":1}}
```

**与 `lv_safe_guard.ini` 逐字段完全一致**（ini 是它的明文物化）。

### 这条的实操含义

```
服务端下发策略
   ↓  VESafeGuard::safe_guard_update_setting
safe_guard.dat（DPAPI 保护，防外部篡改）   ← 权威副本
   ↓  物化
lv_safe_guard.ini（明文，380 B）
```

所以：**只改 ini 不够**。下次 `safe_guard_first_load` 极可能用 dat 覆盖 ini。
要真正生效，两条路：

1. 改 ini **并且**用同一用户上下文重新 `CryptProtectData` 生成新 dat（结构简单，就是那段 JSON）；
2. 或者让 `safe_guard_first_load` 读不到 dat（重命名），走 ini 兜底——**是否兜底未验证**。

> 注意：dat 用当前用户/机器密钥加密，**换用户/换机器解不开**（DPAPI 特性）。

---

## 2. `VEFileVerify.dat` —— 单字节 XOR 不成立

- 26,248 B，头 `46 56 01 00`（`"FV"` + `01 00`）
- 单字节 XOR 暴力：最佳 key `0x5F`，可打印率 **96.81%**，但解出的是**语义不成立的字符流**（`p;9=xtVQY_w09%1tdVwa"` 这类重复片段）
- 说明底层是"路径/哈希清单"再叠加了**周期密钥或按位置密钥**，不是简单 XOR

**判断**：`preSign.dat`（99 行明文 DLL 白名单）已经给出了它要校验什么，`VEFileVerify.dat` 大概率是同一名单的**逐项摘要/签名**。
→ 对实操没有新增价值，**不继续啃**。要解就得上动态（挂 `VEFileVerify.exe` 看它读什么、比什么）。

---

## 3. `agent_adoption_ledger.db` —— 标准 SQLite，7 张表（全空）

所有草稿（含回收站里的）都是 **106,496 B 同一个尺寸**，说明是**预建 schema 模板**，从来没写入过数据。

| 表 | 关键列 | 说明 |
|---|---|---|
| `adoption_records` | `capability`, `property_path`, `before_digest`, `after_digest`, `attribution_json`, `change_kind`, `object_type`, `object_id`, `relation_target_*` | **AI 编辑采纳溯源模型**：每次改了什么能力、哪个属性、前后摘要 |
| `card_candidates` | `card_id`, `raw_card_id`, `tool_call_id`, `message_id`, `tool_name`, `section_id` | **小球卡片的候选记录**（卡片 ↔ 工具调用绑定） |
| `material_adoption_candidates` | `candidate_token`, `idempotency_key`, `baseline_material_ids_json`, `baseline_captured`, `status` | 素材采纳候选（基线快照 + 幂等键） |
| `material_adoption_candidate_items` | `candidate_token`, `alias_type`, `alias_value`, `material_type`, `material_name` | **素材别名表**（vimo 引用怎么解析到真实素材） |
| `tool_call_results` | `context_json`, `status`, `error_code/msg` | 工具调用结果 |
| `section_facts` | `intent`, `status`, `denominator` | 段落级事实 |
| `agent_action_tracking_snapshots` | `payload_json`, `action_id` | 动作快照 |

**这一组 schema 就是"AI 改草稿如何可撤销/可溯源"的设计**：改前摘要（`before_digest`）+ 改后摘要（`after_digest`）+ 能力名（`capability`）+ 属性路径（`property_path`），全部可按 `draft_id`/`tid` 定位。

`deepagent.db` 恒定 159,744 B，**不是 SQLite**（`file is not a database`），是加密/自定义容器，同样从未写入。→ 要解它得知道构造它的模块（`DeepAgentsService.dll`）。

---

## 4. `draft.extra` —— 自研 TLV

两份样本（实测）：

```
空草稿   26 B : 69 06 00 00 00 | 69 00 00 00 | 00 65 69 00 00 00 | 00 02 00 00 00 | 7b 7d
                 0x69 + u32=6      0x69 + u32   …                    长度 2        "{}"
13,016 B     : 69 06 00 00 00 | 69 01 00 00 00 | 65 69 01 00 00 00 | c0 32 00 00 | 61 44 30 42 …("aD0B…")
                                                                ↑ 长度 0x32c0=12992
```

可读出的结构：**`0x69`（'i'）作类型标记 + u32 长度**，13 KB 版里装的是 **base64 密文块**（`aD0BxBU0…`）。
→ 私有扩展字段，装的是加密后的自定义数据。**用途未解**（无对应读取方证据）。

---

## 5. 其他容器格式结论

| 文件 | 大小 | 事实 |
|---|---|---|
| `asr-cur-model/model` | **728,440,166 B（694 MB）** | 头 `02 00 00 00 d1 12 d4 01 …`，随后是**双字节 token 表**（`sb` / `bm` / `ee` / `ss` / `bb` / `se`…）→ 量化 ASR 模型 + 符号表（配 `symbol.txt`/`label_map.txt`）|
| `ptl_1.dat` | 586,659 B | 高熵 + 高可打印率，编码/加密（与 VEFileVerify 同类手法），未解 |
| `ptl_2.dat` | 31.0 MB | 同上 |
| `ptl_*.idx` | 6,382 B 级 | 同上 |
| `deepagent.db` | 159,744 B | 非 SQLite，加密/自定义 |
| `preSign.dat` | 2,317 B | **明文**，99 行 DLL 白名单 |
| `lv_safe_guard.ini` | 380 B | **明文**，安全开关 |
| `safe_guard.dat` | 630 B | **DPAPI 加密**（已解） |

---

## 6. 修正与新增（相对上一轮）

| # | 上一轮说法 | 本轮实测 |
|---|---|---|
| 1 | `safe_guard.dat` 未解，可能是策略签名 | **已解**：DPAPI 加密的 JSON 策略镜像，与 ini 完全一致 |
| 2 | `agent_adoption_ledger.db` 非 SQLite | **是标准 SQLite**，7 张表 schema 已全部提取；之前打不开是因为连到了 `deepagent.db` |
| 3 | `VEFileVerify.dat` 可能是哈希表 | 方向对，但**不是单字节 XOR**；继续解需要动态 |
| 4 | `asr-cur-model` 格式未知 | 量化模型 + 双字节符号表，728 MB |

---

## 7. 复现

```powershell
# DPAPI 解密（当前用户上下文）
python jianying_rea2\kernel\safeguard_dpapi.py
# 台账 schema
python jianying_rea2\kernel\ledger.py
python jianying_rea2\kernel\ledger_scan.py
# 格式魔数
python jianying_rea2\kernel\binary_formats.py
```