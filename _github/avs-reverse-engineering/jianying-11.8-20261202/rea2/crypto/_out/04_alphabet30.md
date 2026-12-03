# 30 字符表判定（自动生成）

## 1. 映射 buf[i] = TABLE[buf[i] %% 30] 的信息量

- 输入字节域 256 个值，取模 30 后只剩 **30** 个等价类
- 每个等价类平均压 8 个字节值（最少 8，最多 9）
- 结论：该映射 **不可逆**，只能用于把字节渲染成可读短码（指纹/展示码），不能用于密文容器编码。

## 2. 密文文本实际使用字符集

| 样本 | 不同字符数 | 是否含 '=' | 用到的字符 |
|---|---|---|---|
| 视频切片 | 65 | 是 | `+/0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz` |
| 1.飘柔 | 65 | 是 | `+/0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz` |
| 11月23日 | 65 | 是 | `+/0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz` |
| 11月21日 | 64 | 否 | `+/0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz` |

判读：字符集是完整 **64 + '='**，即标准 base64 字母表；若是 base30 只会出现 30 个字符。
→ **30 字符表不是密文容器的字母表**（此假设证伪）。

## 3. 把 30 字符表当 base30 去解码

- 字符是否全部落在 30 字符表内：**False**
- 越界字符（不在表内）：`+/KLMNOPQRSTUVWXYZkl` → 该样本**根本不是 base30 文本**
- 结论：**证伪**。30 字符表与密文容器无关。

## 4. 256 字节高熵块里的 `MTJ4` / `NCk6N` 是什么

- 该块不同字节值 160 个，不是 0..255 的置换（不是 S 盒/查找表）
- 块内 ≥3 连续可打印片段：`.",`, ` #MTJ4`, `j"D`, `8DP`, `\F|`, `NCk6N`, `'!9 "`, ``;1P`
- 随机数据里出现 4 连可打印的概率 ≈ (95/256)^4，256 字节里期望出现 **310.7** 次
- 结论：`MTJ4`、`NCk6N` 是**随机碰撞出的可打印串**，不是魔数/版本号。