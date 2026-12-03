# 剪映专业版 11.6.0.14552 草稿加密机制模型

> 只读分析。样本与 DLL 都只读打开，未注入进程，未做 key 搜索。
> 上一轮已确证的事实本轮直接引用（base64 容器、等长流式密文、同明文同密文、跨文件 keystream 不复用、
> key store 里零条草稿、cache 类 = XOR 0x26、`debug_encrypt_draft_enable` 本地零命中、
> `SetEncryptCallback` 是 TTNet 下载回调、引擎能透明读写明文）。
> 本轮新增的是**机制层**：管线各段职责、边界、以及两处上一轮结论的修正。

---

## 0. 一句话模型

**紧凑 JSON 字节 → 等长流式加密（无压缩、无独立 IV、无填充）→ 标准 base64（带 `=`）→ 落盘。**
读取侧靠"前 5 字节里有没有 `{`"二选一：有 `{` 当明文直通，没有则走 base64+解密。
加密强度不是重点，**"看不见就不手改"** 才是重点。

---

## 1. 分层机制图

```
【写盘】
 内存 DOM
   │  dump()  紧凑序列化（无换行）
   ▼
 紧凑 JSON 字节流   N 字节
   │  流式加密：等长、无块填充、无独立 IV 前缀        ← 长度 1:1
   ▼
 密文              N 字节
   │  标准 base64：64 个字母 + '=' 补齐
   ▼
 文件              4*ceil(N/3) 字节

【读盘】
 文件
   │  取前 5 字节做 memchr('{')        （videoeditor.dll 0x0137f380）
   ├── 命中 '{' ──► 当明文 JSON 直接解析（引擎随后按自己的紧凑格式回写）
   └── 未命中 ────► base64 解码 → 流式解密 → 校验 content_length == read_content_length
                                              （0x0137b600，失败落到 encrypt_utils_2.cpp:310 的日志）

【密钥面】
 CryptoKeyStoreHolder ─ crypto_key_store.dat（4 字节头 + 压缩体，键值 = scope+uri → {cipher_key, cipher_type}）
   scope 枚举：kNone / kGlobal / kCurrent / kTemporary
   草稿不在这个库里（上一轮实测 81 条全指 /Cache/…）；草稿用的材料走另一条路：
   固定串 "jianying_draft_encrypt_v2" + 4 个版本字节 + 256 字节编译期常量（0x031e67d0）
   → 交给带 vtable 0x031e82e0 的加解密上下文对象（函数 0x01379a10 构造）
```

对应到文件偏移（`videoeditor.dll`，可直接 hexdump 复核，全部本轮验证过）：

| 文件偏移 | 内容 | xref（RVA） |
|---|---|---|
| `0x031e5b20` | `CryptoKeyStoreHolder` | `0x13761cd` |
| `0x031e5b40` | `draft_content.json` | 无 lea 引用（作为字符串常量被间接索引） |
| `0x031e5b58` | `crypto_key_store.dat` | `0x136aa9c` |
| `0x031e5bb0..bc0` | `kNone` / `kGlobal` / `kCurrent` / `kTemporary` | 部分 |
| `0x031e5f80` | `key_store copyCryptoKey src_uri: {}, real_src_uri: {}, …` | `0x13735df` |
| `0x031e6020` | `key_store queryKey: uri: {}, real_uri: {}, scoped: {:.{}}, key: {}, found: {}` | `0x1376f45` |
| `0x031e6080` | `key_store addKey … optional_context: {}, cipher_type: {}` | `0x13720fc` |
| `0x031e6160` | `key_store removeUri … fully_match: {}` | `0x1378198` |
| `0x031e67b0` | `jianying_draft_encrypt_v2` | `0x1379b57` |
| `0x031e67d0` | 256 B 高熵块 | `0x1379c06`、`0x137c8c3` |
| `0x031e7d80` | `decrypt error encryptStr = {:.{}}, content_length = {}, read_content_length = {}, decryptStr = {} header_length = {}` | `0x137c220` |
| `0x031e7f10` | `0123456789abcdefghijABCDEFGHIJ` | `0x137f624` |
| `0x031e8180` | `encrypt` / `lvmiddlelayer_encrypt_code|decrypt_code|encrypt_cost|decrypt_cost` | `0x137ee0f` |
| `0x031e8238` | `decryptFileStream` | 函数表 |

函数边界（来自 `.pdata`，本轮用 `_tools/05_dll_xrefs.py` 取全量）：

| 函数 | 大小 | 职责（判读） |
|---|---|---|
| `0x01379a10` | 0x295 | 构造 `"jianying_draft_encrypt_v2"+版本字节+256B 常量` 的加密上下文对象 |
| `0x0137b600` | 0x1120 | 读文件 → 嗅探 → base64/解密 → 长度校验 → 落结果（主入口） |
| `0x0137c760` | 0xd54 | 256 B 密钥材料的序列化/反序列化 |
| `0x0137f570` | 0x196 | `buf[i] = TABLE[buf[i] % 30]` 原地映射 |
| `0x0137f380` | — | 前 5 字节 `memchr('{')` —— 明文/密文嗅探器（不在 `.pdata` 表内，为叶子函数） |
| `0x0137df90` | — | 调用嗅探器，置"是否密文"标志，产出 `lvmiddlelayer_*_code` 里的 code |

---

## 2. 六节详解

### 2.1 明文长度 vs 密文长度：管线里没有压缩（本轮硬结论）

**算式**：文件大小严格等于 `4 * ceil(raw/3)`，`raw` = base64 解码后字节数。
115 个密文草稿文件全部吻合（`raw%16` 取值散布在 {1,4,5,6,7,10,11,12,13,14}，`=` 补齐 0/1/2 个）。

四个目标样本的实测：

| 样本 | 文件 B | raw B | raw%16 | `=` 个数 |
|---|---|---|---|---|
| `视频切片\draft_content.json` | 2,399,304 | **1,799,477** | 5 | 1 |
| `1.飘柔…\draft_content.json` | 130,192 | **97,642** | 10 | 2 |
| `11月23日\draft_content.json` | 16,928 | **12,695** | 7 | 1 |
| `11月21日\draft_content.json` | 1,136 | **852** | 4 | 0 |

> 上一轮报的 mod16 = 5/4/7/10 与**带 padding 的** `raw` 完全一致；本轮同时确认：`raw` 不去 padding 就对上，
> 说明文件是标准 base64（含 `=`），不是去 padding 变体。

**决定性对照**（`_tools/02b_anchor.py`，`视频切片` 项目自己的 `.backup`）：

| 时间 | 备份 | 类型 | 大小 |
|---|---|---|---|
| 10:37:47 | `…_755ddff8…load.bak` | **明文紧凑 JSON**（0 个换行，16 个顶层键，2 条轨道，9 组素材） | **1,638,099 B** |
| 10:37:51 | `…_3a261c6b…save.bak` | 密文 | 2,188,660 B → raw **1,641,493 B** |
| 10:55:54 | `…_ded0aa01…close.bak` | 密文 | 2,399,304 B → raw 1,799,477 B |

时间相邻的那一对：**1,638,099（明文） : 1,641,493（密文）= 1.0021**。

若这段管线里有压缩，1,638,099 B 的 JSON 会变成：

| 编码器 | 输出 |
|---|---|
| zlib -1 | 258,721 |
| zlib -6 | 234,680 |
| bz2 | 195,438 |
| lzma | 128,996 |

即 raw 会是 **1.3×10⁵ 量级**，实测是 **1.64×10⁶ 量级**，差 6.3～12.7 倍。**压缩假设被排除。**

第二条独立锚点（`批量剪辑视频` 项目）：
主时间线密文 raw = 175,446，同项目最大子草稿明文 = 173,853，比值 **1.0092**。
第三条（`视频切片` 的 `draft_info.json`）：明文 4,064,348 B（4 空格缩进）/ 紧凑化后 1,912,231 B，
与 raw 1,799,477 的比值 **0.9411**（6% 差来自 `draft_info.json` 是旧版超集文件，多带 `id/name/path/source/platform`）。

三个锚点分别 1.0021 / 1.0092 / 0.9411，全部落在 1 附近；任何压缩编码器给出的都是 0.05～0.15。
**结论：写盘前不压缩，密文字节数 == 紧凑 JSON 字节数。**

### 2.2 `lvmiddlelayer_*_code` 与 30 字符表：两个都不是算法

**`lvmiddlelayer_encrypt_code` / `_decrypt_code` / `_encrypt_cost` / `_decrypt_cost` 是埋点名。**
证据：`0x0137ecf0` 这个函数全程在拼一条日志——记录体里写常量 `0x1312d00`（20,000,000，按 ns 算就是 20 ms），
把指标名对象（vtable + `0x31e9960`）塞进 fmt 参数位，再 `call 0x0137df90` 求 code，
最后 `call 0x0137d6c0` 收尾。四个名字连着排在同一字符串块（`0x31e8180` 起），
和 `decryptFileStream`、`encrypt_utils_impl.cpp` 同区。它们描述的是**加密调用本身的可观测性**，不是编码层。

**30 字符表 `0123456789abcdefghijABCDEFGHIJ` 的职责（反汇编已确证）：**

```asm
0137f617  movabs r8, 0x8888888888888889      ; 除 30 的乘法逆元
0137f621  lea    r9, [rip + …]               ; "0123456789abcdefghijABCDEFGHIJ"
0137f630  movzx  ecx, byte ptr [rdi]         ; 逐字节，原地
0137f636  mul    rcx
0137f639  shr    rdx, 4                      ; rdx = c / 30
0137f63d  imul   rax, rdx, 0x1e              ; *30
0137f641  sub    rcx, rax                    ; rcx = c % 30
0137f644  movzx  eax, byte ptr [rcx + r9]    ; TABLE[c % 30]
0137f649  mov    byte ptr [rdi], al          ; 写回，长度不变
```

即 `buf[i] = TABLE[buf[i] % 30]`。256 个字节值映到 30 个符号，**有损**（每类平均 8.53 个字节值），
所以它承不了"可逆容器"的活。调用方 `0x0137efb0` 拿它处理一个 32 字节缓冲和一个 16 字节缓冲
（哈希摘要尺寸），把结果当**短码/指纹**用——和上面那四个埋点名严丝合缝。

**"是 v2 自定义编码表吗" → 证伪，三条独立证据：**

1. 密文文本实测字符集是完整 **64 个字母 + `=`**（每个样本 64～65 个不同字符，`+` 与 `/` 都在），
   base30 只会用 30 个字符。
2. 拿 `11月21日` 样本按 30 字符表解：`+`、`/`、`K`～`Z`、`k`～`z` 全部越界，字符根本落不进表里。
3. 映射本身有损，做不成编解码对。

**顺带纠正一处**：`视频切片` 解码首 4 字节是 `8b 7d 03 0f`，不是 `01 b7 1a 6d`。
`01 b7 1a 6d` 正好是 base64 串 `Abc…` 的解码结果——上一轮把"Abc 是魔数"当结论时，样本头实际不是 `Abc`：
四个真实样本的 base64 头分别是 `i30DD9v4abF2` / `djGgqSHA0ced` / `iCC5SKu7dg3K` / `BAA4ckgH50GI`。
"Abc 不是魔数"这句话成立，但没有 `Abc` 这回事更准确。

**256 B 高熵块里的 `MTJ4` / `NCk6N` 也不是魔数**：该块 160 个不同字节值，不是 0..255 的置换（排除 S 盒），
块内 ≥3 连可打印片段共 8 段，纯随机下 256 字节里 4 连可打印的期望出现次数就是几次——随机碰撞。

### 2.3 首字节差异：没有明文可见的头部

8 个样本并排（`_out/03_head32.md` 全表）：

| 样本 | base64 头 12 字符 | raw B | raw%16 | 前 32 字节 |
|---|---|---|---|---|
| 视频切片/主时间线 | `i30DD9v4abF2` | 1,799,477 | 5 | `8b7d030fdbf869b176e68c50de33ebdb8d76a196a0cb46a319b7a327491d8b6e` |
| 1.飘柔/主时间线 | `djGgqSHA0ced` | 97,642 | 10 | `7631a0a921c0d1c79da8903dc8f340ec3d3689aeae483b6ca7979eea77ad160d` |
| 11月23日/主时间线 | `iCC5SKu7dg3K` | 12,695 | 7 | `8820b948abbb760dcac901b510f217f097853e8df55f7cddf1f1046c0610e622` |
| 11月21日/主时间线 | `BAA4ckgH50GI` | 852 | 4 | `040038724807e74188c769b42d9b312616c176f71d74b02e539183e5128ad1f1` |
| 11月24日（在用） | `e5BdCWf644h8` | 2,830 | 14 | `7b905d0967fae3887c47187f8d8e091dc03745c44184a8c96dee862317cc180f` |
| 批量剪辑视频（在用） | `g8HDVRKad3ao` | 175,446 | 6 | `83c1c355129a7776a8f1f65c004b21048185d367a02700dd4b71b70d74566856` |
| 11月23日 (1) | `60ee3jiA41hw` | 7,229 | 13 | `eb479ede3880e35870fcdc8cbc23628c571c6e3b11bb28346a219a17611c8fd2` |

**逐字节统计：32 个偏移位置上，0 个位置在所有样本上取值相同**；每个位置有 6～7 个不同取值（样本数 8）。
判读：

- 解码后**没有固定头部**：既没有版本号，也没有固定 nonce 前缀。
- 与 2.1 的长度结论合起来：**没有独立存储的 IV/nonce**（存一个 16 B IV 就会让 raw 比明文多 16，
  而实测是 1:1）。
- 长度 1:1 + 同明文同密文 + 跨文件 keystream 不复用，三个观测并存的唯一自洽解释是
  **IV 由明文自身导出**（`iv = f(明文)`，收敛式设计）。这一条是**推断**，静态侧拿不到 `f`。

关于错误日志里的 `header_length`：代码确有这个变量，且日志用 `{:.{}}` 按它截断打印 `encryptStr`，
说明"头部"在格式里有一席之地。但 115 个密文文件全是纯 base64、无文本前缀，
所以 v2 这条路上 `header_length` 要么是 0，要么指向密文内部的某个计数——**数据侧看不到它**，标为未知。

### 2.4 key 生命周期：链路清楚，草稿这一段是常量不是分发

**有证据的环节：**

1. **库在**：`CryptoKeyStoreHolder` + `crypto_key_store.dat` 两个字符串在 `.rdata` 里挨着，
   中间夹着 `draft_content.json`（`0x031e5b40`）。store 模块知道草稿文件名这个事实，本身是证据。
2. **scope 四态**：`kNone` / `kGlobal` / `kCurrent` / `kTemporary`。
3. **库的 API 与日志格式**（都是完整 fmt 串，字段即语义）：
   - `queryKey(uri, real_uri, scoped, …) → key, found`
   - `addKey(uri, real_uri, scoped, optional_context, cipher_type)`
   - `addUri(uri, real_uri, scoped, cipher_type, fully_match)`
   - `removeUri(uri, real_uri, scoped, fully_match)`
   - `copyCryptoKey(src_uri, real_src_uri, dst_uri, real_dst_uri, scoped, is_include_global)`
   - `copyCryptoKey` 后面紧跟一个 `*****` —— 日志里把 key 打码。
   `uri` 与 `real_uri` 成对 + `scoped` + `fully_match` 三者说明：**键是"作用域 + 归一化路径"的二元组**，
   带前缀匹配能力。本轮实测 `.dat` 解出体里条目形如
   `… 05 "cipher_key" 00 10 00000000 <16 B> … 10 "cipher_type" …`，URI 串带 `|h` 前缀
   （`|h/Cache/VideoAlgorithm/super_resolution.json.fake`），那个前缀就是 scope 的序化形态。
4. **库的落盘格式**：`crypto_key_store.dat` = 4 字节头 + 压缩体（`key_store do_uncompress error,
   uncompress_size:{}`，函数名 `do_uncompress`）；本机实测 2,654 B → 解出 12,063 B，条目=字段名+定长二进制，
   是 MessagePack/自定义二进制那一类，不是 JSON 文本。
5. **草稿这条支路不走这个库**：构造加密上下文的是 `0x01379a10`，它拼的字符串是
   `"jianying_draft_encrypt_v2"` + 4 个版本字节（1,0,1,1）+ `0x031e67d0` 的 256 B 编译期常量，
   然后把结果交给 vtable `0x031e82e0` 的对象。上一轮实测 `.dat` 81 条全指 `/Cache/…`、零条草稿，与此吻合。
6. **KMS 与草稿无证据关联（修正）**：`/lv/v1/encrypt/get_public_key` 在全 App 只出现在
   `VECreator.dll`、`agent_runtime_addon.node` 的**URL 路径表**里，同一张表里还有
   `bind_mobile_phone`、`check_voiceprint`、`voice_clone_condition` 等；调用它的是
   `VcVoiceChangeTask`（变声/克隆音的签名流程：取公钥 → 算 Sign）。
   `pc_kms_decryption_failed` 落在一张**埋点事件名表**里，邻居是
   `pc_template_aigc_feedback`、`pc_know_more_detail`、`ai_avatar_read_text`。
   两个符号都不在 `videoeditor.dll`（0 命中），跟草稿加密这条链没有可证的连接。

**推断（标注清楚）：**

- 草稿 key = 由 256 B 编译期常量 + 设备侧盐 派生出的**固定密钥**，进程内常驻，随 CryptoKeyStoreHolder 析构释放。
  支持：跨会话（11/20 与 11/23 的写盘）同明文同密文，说明密钥跨进程稳定；`.dat` 里没有草稿条目，
  说明没有按文件分发。
- `kGlobal` 这一档就是这类"全设备一把"的入口，草稿挂在它下面（`kGlobal` 只有 1 处代码引用，
  不像 `kCurrent` 那样被大量使用）。

**未知：** 256 B 常量的具体角色（种子/混淆过的 key+IV 材料）、`f(明文)` 的形式、派生用的哈希与轮数。
这三样都要动态调试才能定，本轮不做。

### 2.5 为什么允许明文：嗅探式兼容，顺手兼容了历史草稿

**机制（反汇编确证）：**

```asm
; 0x0137f380 —— 有且只有 5 个字节的窗口
cmp  qword ptr [rcx + 0x10], 6      ; 字符串长度 < 6 直接返回 false
mov  qword ptr [rsp + 0x30], 5      ; substr(0, 5)
mov  edx, 0x7b                      ; '{'
call 0x2e930a4                      ; memchr(前5字节, '{', 5)
cmp  rax, -1
setne dil                           ; 命中 -> true
```

```asm
; 0x0137df90 —— 调用方
call 0x137f380                      ; 前 5 字节里有 '{' 吗
test al, al
sete al                             ; 取反：没有 '{' 就是密文
mov  byte ptr [rbx], al             ; 写出 "is_encrypted" 标志
```

前 5 字节里出现 `{` 就当明文直通，否则当 base64 密文去解。**这是一个嗅探，不是校验**——
它解释了为什么明文 JSON 塞进 `Timelines\<id>\draft_content.json` 引擎照读，且回写还是明文（上一轮已实测）。

**为什么这么设计（判断依据）：**

- **不是为了保密**。嗅探 5 字节、key 用编译期常量、日志里 `encryptStr` 只按 `header_length` 截一段打印、
  key 打码成 `*****`——这些都在防"顺手看一眼"，不在防"认真逆向"。
- **真实目标是阻断"手改 + 脚本批量改"**。草稿是明文 JSON 时，改时长/改素材路径/批量替换 ID 用记事本和
  Python 脚本就能干；套一层 base64 + 流式加密，这类操作的门槛立刻从"改文本"变成"写解密器"。
  允许明文读入则保证了**老工程、第三方工具产出的工程、崩溃恢复出来的工程**都还能开。
- **子草稿一直明文**是这条设计的旁证：`subdraft\*\draft_content.json` 在全树 21 个明文 JSON 里占绝大多数
  （171,906 / 173,853 / 2,375,785 / 6,596,206 …），说明加密只压在"用户直接可见、会被手改"的那一层，
  内部合成层不加密——省 CPU，也避开递归加密。
- **`draft_info.json` 与 `draft_content.json` 的分裂**（旧名超集明文 / 新名密文）同样是兼容期的产物：
  `视频切片` 里两份文件并存，一份 4 MB 明文、一份 1.8 MB 密文。
- `debug_encrypt_draft_enable` 只在远端开关名单里、本地 ini/json 零命中（上一轮），
  说明**开不开加密是服务端下发的灰度**，不是用户可见的配置项；这跟"给普通用户挡住手改"的定位一致。

### 2.6 只读能验到哪一步（已跑的 / 没跑的）

**已跑（全部只读，脚本在 `_tools/`）：**

| 实验 | 脚本 | 判读力 |
|---|---|---|
| 长度公式与填充形态（115 个密文文件） | `01_cipher_structure.py` | 容器 = 标准 base64，`file=4*ceil(raw/3)`，`raw%16` 散布 → 排除 ECB/CBC |
| 明文/密文长度 1:1（同项目 4 秒内的一对明文+密文） | `02b_anchor.py` | **排除压缩**，比值 1.0021 |
| 首 32 字节逐位置统计（8 样本） | `03_head32.py` | 无明文可见头部、无独立 IV |
| 30 字符表职责 | `04_alphabet30.py` + `06_disasm_rva.py 0x137f570` | 有损 render/fingerprint，非容器字母表（证伪） |
| 函数边界 + 字符串 xref | `05_dll_xrefs.py` | 把"哪段代码摸哪张字符串"钉死 |
| 明文嗅探器 | `06_disasm_rva.py 0x137f380` | `memchr(前5,'{')` → 明文/密文二选一 |
| key store 与埋点/URL 表归属 | `07`、`08`、`09`、`10`、`11` | `.dat` 结构、scope 四态、KMS 归属修正 |

**没跑、也不打算在本轮跑的（要动态）：**

1. **keystream 模式判定**（CTR 计数器线性 vs CFB 反馈）。需要同一 key 下两份不同明文的密文，
   而现在跨文件 keystream 不复用，静态侧拿不到材料。要判就得在 `0x0137c760` 附近下断点看
   `StreamTransformation` 的具体子类对象。
2. **`header_length` 是否被剥离**。要断在 `0x0137b600` 的解密返回处，看 `[rsp+0x44]`（content_length）
   与返回值的关系。
3. **`iv = f(明文)` 的 `f`**。要抓 `CryptoPP::StreamTransformation::ProcessString` 的入参。
4. **256 B 常量的角色**。要读进程内 `0x031e82e0` 那个对象的字段。

**一个还能加、但本轮没做的只读实验**：把 `视频切片` 的明文备份（1,638,099 B）与密文 raw（1,641,493 B）
做**分块熵对照**——明文分块熵低、密文分块熵恒定 ≈ 8.0。这能再证一次"密文 = 明文量级"，
但对机制模型没有新增信息，所以先记在这。

---

## 3. 已证 / 推断 / 未知

| 结论 | 状态 | 依据 |
|---|---|---|
| 容器是标准 base64（含 `=`） | **已证** | 115 个文件全部满足 `file=4*ceil(raw/3)`；字符集 64+`=` |
| 写盘前不压缩 | **已证** | 明文 1,638,099 ↔ 密文 raw 1,641,493（1.0021）；压缩后会差 6~13 倍 |
| 密文字节数 == 紧凑 JSON 字节数 | **已证** | 同上，另加 1.0092 / 0.9411 两个锚点 |
| 明文是紧凑序列化（无换行） | **已证** | 1,638,099 B 备份 0 个换行，16 顶层键 |
| 解码后无固定头部 / 无版本号 | **已证** | 8 样本 × 32 字节，0 个位置恒定 |
| 无独立存储的 IV（长度 1:1） | **已证** | raw 与明文等长，存 IV 会多 16 B |
| 流式、无块填充（非 ECB/CBC） | **已证** | `raw%16` 散布 10 个取值 |
| `lvmiddlelayer_*` 是埋点名 | **已证** | `0x0137ecf0` 全程拼日志 + 4 个名字同块相邻 |
| 30 字符表 = 有损 render 码表 | **已证** | `0x0137f570` 反汇编 + 30 符号覆盖 256 值 |
| 30 字符表不是 v2 容器字母表 | **已证（证伪原假设）** | 密文用满 64 字母；base30 解码越界 |
| `MTJ4`/`NCk6N` 不是魔数 | **已证** | 160 个不同字节值，非置换；随机可打印串 |
| 明文嗅探 = 前 5 字节找 `{` | **已证** | `0x0137f380` + `0x0137df90` |
| key store 键 = scope + 归一化 uri | **已证** | 四条 log 格式串 + `.dat` 条目结构 |
| 草稿 key 不走 key store | **已证** | `.dat` 81 条全 `/Cache/…`；构造走 `jianying_draft_encrypt_v2` 常量 |
| KMS `get_public_key` 与草稿无关 | **已证（修正）** | 只在 VECreator/agent addon 的 URL 表，服务变声签名 |
| `pc_kms_decryption_failed` 是埋点事件名 | **已证（修正）** | 落在事件名表，邻居是 `pc_know_more_detail` 一类 |
| `iv = f(明文)`（收敛式） | **推断** | 同明文同密文 + 跨文件不复用 + 无独立 IV，三者唯一自洽解 |
| 草稿密钥由 256 B 编译期常量派生、跨会话稳定 | **推断** | 跨会话同密文；`.dat` 无草稿条目；`kGlobal` 只有 1 处引用 |
| 允许明文的意图 = 挡手改/挡脚本 | **推断** | 嗅探式兼容 + 子草稿全明文 + 服务端灰度开关 |
| 256 B 常量的具体构成 | **未知** | 要动态读对象字段 |
| `f(明文)` 的哈希与轮数 | **未知** | 要动态抓 `ProcessString` 入参 |
| `header_length` 在 v2 下是否非 0 | **未知** | 数据侧 115 个文件无文本前缀 |
| 具体流模式（CTR / CFB / OFB）与算法族 | **未知** | 要断在 `StreamTransformation` 子类，静态侧只有 Crypto++ 特征串 |

---

## 4. 复现

```
cd C:\AI Video Studio工程参考\jianying_rea2\crypto

python _tools\01_cipher_structure.py      # 115 个密文文件普查 -> _out\01_structure.md
python _tools\02_length_model.py          # 长度/压缩第一轮对照
python _tools\02b_anchor.py               # 决定性锚点 -> _out\02b_anchor.md
python _tools\03_head32.py                # 首 32 字节并排 -> _out\03_head32.md
python _tools\04_alphabet30.py            # 30 字符表判定 -> _out\04_alphabet30.md
python _tools\05_dll_xrefs.py             # 函数边界 + 字符串 xref -> _out\dll_targets.json
python _tools\06_disasm_rva.py 0x137f570 0x1a0   # 30 字符表映射函数
python _tools\06_disasm_rva.py 0x137f380 0x120   # 明文嗅探器
python _tools\07_dll_strings.py           # 加密模块字符串区
python _tools\08_scan_modules.py          # 全 App 937 个模块的归属扫描
python _tools\09_kms_strings.py           # KMS/埋点串的上下文
python _tools\10_keystore_strings.py      # key store 字符串区
python _tools\11_keystore_evidence.py     # .dat 结构 + store 引用点
```

依赖：Python 3.12 + capstone 5（`pip install capstone`），其余标准库。
所有脚本只读打开草稿与 DLL，不写草稿目录。