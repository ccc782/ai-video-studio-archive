# key 生命周期：证据（自动生成）

## 1. videoeditor.dll 内的引用点

| 字符串 | RVA | 代码引用点 |
|---|---|---|
| `draft_content.json` | 0x31e7140 | 无直接 lea |
| `crypto_key_store.dat` | 0x31e7158 | 0x136aa9c |
| `CryptoKeyStoreHolder` | 0x31e7120 | 0x13761cd |
| `kGlobal` | 0x31e71b8 | 无直接 lea |
| `kCurrent` | 0x31e71c0 | 0x29e4d10 |
| `kTemporary` | 0x31e71d0 | 无直接 lea |
| `cipher_key` | 0x31e74c0 | 0x1372cf5, 0x1374f4d |
| `cipher_type` | 0x31e74b0 | 0x1372c97, 0x1374e7f |
| `copyCryptoKey_log` | 0x31e7580 | 0x13735df |
| `queryKey_log` | 0x31e7620 | 0x1376f45 |
| `addKey_log` | 0x31e7680 | 0x13720fc |
| `removeUri_log` | 0x31e7760 | 0x1378198 |

## 2. crypto_key_store.dat 实测结构

- 文件 2654 B；前 4 字节 `00002f1f`，其余 zlib 压缩，解出 12063 B
- 解出体内最长可读串 326 条，例：`cipher_key`, `cipher_type`, `optional_context`, `|h/Cache/VideoAlgorithm/super_resolution.json.fake`, `cipher_key`, `cipher_type`