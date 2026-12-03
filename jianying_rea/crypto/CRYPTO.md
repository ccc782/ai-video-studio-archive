# 剪映 11.6.0.14552 草稿加密 — 逆向结论

样本根目录 `C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\`
复现脚本：`verify_findings.py`（全部「实测」项可一键复跑）、`keystore_dump.py`、`cache_xor26.py`

---

## 一、结构解剖（实测）

| 样本 | 文件字节 | base64 解出 | mod 16 | 熵 |
|---|---|---|---|---|
| 视频切片 | 2,399,304 | 1,799,477 | 5 | 8.000 |
| 11月21日 | 1,136 | 852 | 4 | 7.773 |
| 11月23日 | 16,928 | 12,695 | 7 | 7.983 |
| 1.飘柔直接宣告倒闭_八卦线 | 130,192 | 97,642 | 10 | 7.998 |

- **没有 `Abc` 魔数。** 全文是**标准 base64**（字母表 `A-Za-z0-9+/=`，无 URL-safe 变体，无非可打印字节）。`Abc` 只是 base64 串开头三个字符，解码后前 3 字节是 `01 b7 1a`（视频切片）。
  - 证据：`base64("Abc") = 01 bb`，样本解码首 4 字节 `01 b7 1a 6d` 与 `Abc` + 后续字符 `abdt` 完全对应；`11月21日` 首个字符是 `B`（无 Abc），尾部也无 `=`，长度 1136 = 284×4，仍是合法 base64。
- 解出即为**高熵二进制**，头部无 zlib（`78 01/9c/da`）、无 gzip（`1f 8b`）、无已知魔数。
- 自定义字母表 `0123456789abcdefghijABCDEFGHIJ`（30 字符，`videoeditor.dll` 0x031e7f10）**与本层编码无关** —— 标准 base64 已完全解码成功，该表另有用途。

## 二、分组模式判定（实测 → 结论明确）

1. **长度非 16 倍数**：四个样本 mod16 = 5 / 4 / 7 / 10。
2. **零个重复 16 字节块**：视频切片 112,467 块全唯一；飘柔 6,102 块全唯一。ECB 被排除。
3. **不存在统一头部长度**：要满足 `(len - h) % 16 == 0` 需 h ≡ 5,4,7,10 (mod 16)，无解。

→ **纯流式（CTR / CFB / OFB / RC4 类），无填充、无定长 IV 头，明文长度 == 密文长度**。
→ 也因此**没有"第 N 块 XOR"可拿**，不存在 ECB 块重复或固定 nonce 复用。

## 三、密钥/nonce 复用判定（实测，负面）

- **确定性**：`视频切片\draft_content.json` 与 `.backup\20261123171033_..._close.bak` **逐字节相同**（sha256 前 24 位均为 `f621eeb6d6cdbf9ac6d3606a`，均 2,399,304 B）。同一明文 → 同一密文。
- 但**跨文件 keystream 不复用**：A^B、A^C、A^D、B^C、C^D 前 96 字节零字节数 = 0/96、1/96、0/96、1/96、0/96，全部随机。

→ 每个文件独立 key 或独立 nonce。**已知明文攻击 / keystream 复用路线全灭**（这是本次最省的排除项，别再试）。

## 四、本地密钥库（实测，已破解容器）

`User Data\Config\crypto_key_store.dat`（2654 B）：
- 前 4 字节 `00 00 2f 1f` 只是长度/魔数，**偏移 4 起是 zlib(deflate)**，解出 12,063 B。
- 结构：`\x03keys\x00` + 4 字节长度 + 每项 `\x03<hex序号>\x00` + u32 长度 + `\x05cipher_key\x00\x10\x00\x00\x00\x00` + 16 字节 key + `cipher_type(=2) / optional_context / uri`。
- **实测 81 条**，uris 全是**缓存文件**：`/Cache/recognize/*.m4a`、`/Cache/onlineMaterial/*.mp4`、`/Cache/VideoAlgorithm/*.json.fake`。`—` 条目序号是"半十六进制"（`0..9,a..f,10..1f,2,20..2f,3,30..3f,4,40..4d,4f,5,51,53,6..9`），共 81 个，不是 47。
- 第二份 `User Data\Cache\limitfree\crypto_key_store.dat`（174 B，同样 zlib@+4）只有 2 条：`/p/cachedata.json`、`/p/cachedata.json.tmp`。
- **两份库里都没有任何草稿 uri** → 草稿 key 不走这个库。配合 `agent_runtime_addon.node` 的 `pc_kms_decryption_failed` / `/lv/v1/encrypt/get_public_key`，草稿 key 来自 KMS 下发（或绑定机器派生），**本次未拿到**。

## 五、cache 类密文算法已实证（重要旁证）

用库里 `9c91db7a4f89d041fcb87577aa2f77ff.m4a`（key `bac4689573683e79937627780b1cbf61`，cipher_type=2）验证：

- 该文件是**裸二进制**（非 base64），首字节 `26 26 26 3a 40 52 5f 56 6b 12 67 06 ...`。
- **整文件 XOR 0x26 即得合法 MP4**：`\x00\x00\x00\x1cftypM4A \x00\x00\x02\x00M4A isomiso2` + `free` + `mdat` + `Lavc61.3.100`；尾部 XOR 后出现 `moov`@12,417,550、`mvhd`@12,417,558、`mp4a`/`esds`@12,417,971/12,418,007、`stsz`、`stco`、`ilst`、`aencoder`。
- 例外：**最后 0x44 字节是明文尾记录** `size=0x44 bdve` + `size=0x30 crpt`（version 1, flags 3）+ 32 字节 `352851a5...fa297f` + `size box` —— 疑似 wrap 后的 key/nonce 记录。
- 该 key 的 XOR 折叠 = `0xac` ≠ `0x26`，说明 0x26 这个常量与库里 16 字节 key **不是**简单关系。

→ **`cipher_type=2` 在这条链路上是"单字节 XOR 混淆"，不是 AES。** 但草稿链路用的是真流密码（第二节、第三节证据），两者实现不同。
→ 交付物 `cache_xor26.py` 可完整还原该类缓存媒体（已实测能解出 ftyp/moov/mdat 结构）。

## 六、`debug_encrypt_draft_enable` 开关（实测，本地不可写）

- 该字符串在 `Apps\11.6.0.14552\agent_runtime_addon.node` 偏移 **5,022,352**，处在一张**feature-flag 名字表**里，同行还有 `highlight_penetrate_enabled`、`tools_draft_auto_check_enabled`、`local_test_update_switch`、`show_looki_dispatch_status`、`debug_store_region_enable`、`feature_preview_skip_enabled` 等 10 个左右同级 flag。
- 把 `User Data` 下全部 `*.ini` / `*.json`（<3 MB）全量 grep 这些 flag 名 → **零命中**。`Config\commonSetting.ini`、`globalSetting`、`ve_ab_conf.ini`、`activity.ini`、`lv_safe_guard.ini` 皆无。
- → 这类 flag 由服务端配置/abtest 下发，**本地没有可写的落点**，改 ini 不可行。`SetEncryptCallback` 在同一文件偏移 7,710,460，是 TTNet 下载器的回调，与草稿加密无关。

## 七、明文稿件路径（实测，最实用的落地线索）

- **`subdraft\<uuid>\draft_content.json` 全部是明文 JSON**，且是**同一套 schema**：
  - `视频切片\subdraft\697D288B-...\draft_content.json` 2,375,785 B，`json.load` 通过；顶层键 `canvas_config / color_space / config / cover / create_time / draft_type / duration / extra_info / fps / group_container / id / is_drop_frame_timecode / materials / tracks ...`，`tracks=1`，`materials=56`。
  - `视频切片\subdraft\D15F83FA-...\draft_content.json` 171,906 B，同 schema。
  - `11月23日\subdraft\*`（28,573 / 38,424 B）同样明文。
- `视频切片\draft_info.json` 4,064,348 B 明文，顶层键多出 `id/name/path/source/version/new_version/platform`，`tracks=2`、`materials=45`、`canvas 1920x1080` —— 是**另一套旧全量格式**，与 draft_content.json 非同快照。
- 结论：同一文件名 `draft_content.json` 在 subdraft 路径下以明文存在并被读取 → **读取侧至少存在一条明文通路**。这比破解流密码省事得多。

## 八、判定

| 项 | 结论 |
|---|---|
| 拿到草稿解密 key | **未拿到** |
| 草稿加密算法 | 实测：base64(流密码)，长度保持、无填充、无定长 IV 头、每文件独立 key/nonce、确定性加密 |
| 已排除 | ECB/CBC、固定 nonce 复用、单字节 XOR、keystream 复用、双字节常量表猜测 |
| 已实证 | cache 类（cipher_type=2）= XOR 0x26；密钥库容器 = zlib@+4 明文 TLV |
| 首选集成方向 | 明文通路：subdraft 已验证明文同 schema；需在真机上确认主 `draft_content.json` 是否接受明文（见下） |

### 下一步最省的验证动作（真机，约 5 分钟）
1. 复制整个 `视频切片` 草稿目录为 `plain_probe`。
2. 把 `plain_probe\subdraft\697D288B-...\draft_content.json`（明文，2.37 MB）复制覆盖 `plain_probe\draft_content.json`。
3. 启动剪映打开 `plain_probe`。
4. 若草稿能正常打开/编辑 → **加密对写入侧完全不设防，直接写明文即可，密码学部分可以全部放弃**；若打开报错 → 读侧强校验，再回头攻 KMS key（顺 `crpt` 尾记录那 32 字节，它是本轮最有价值的未解物）。

---
*本文件只记录本机实测。未验证的假设一律标"未知"，不做推断性填充。*