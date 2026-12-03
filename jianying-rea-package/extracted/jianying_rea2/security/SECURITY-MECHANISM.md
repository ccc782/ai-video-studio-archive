# 剪映安全 / 反调试 / 完整性校验 机制（A1，静态实证）

> 目标：JianyingPro 11.6.0.14552，采样 2026-11-24（软件运行中，主进程 pid 35648 / 2.4 GB）
> 方法：PE 导入表 + 导出表（REA `inspect-pe-imports` / `inspect-native-exports`）+ 配置文件直读
> 原始证据：`security\imports-*.json`、`security\exports-*.json`、`security\EXPORT-NAMES.md`、`security\GUARD-MECHANISM.md`
> 分档：【实测】文件/导入表直读；【推断】由证据推出，未动态验证

---

## 0. 一句话

这套安全体系不是"一个壳"，是**五件套分工**：

```
策略层   lv_safe_guard.ini（可写开关）+ safe_guard.dat
  ↓
执行层   VESafeGuard.dll（4 个导出：首次加载 / 异常退出监控 / 更新设置 / 更新反注入设置）
  ↓
检测层   gp.dll + gpShell.dll + gpHackerProc.dll（字节通用反作弊 GPM 系，API 全隐藏）
  ↓
校验层   metasecml.dll（WinVerifyTrust 签名）+ preSign.dat（99 行 DLL 白名单）+ VEFileVerify.exe
```

**最关键的发现**：`User Data\Config\lv_safe_guard.ini` 是**明文本地开关**，里面直接写着 `inject_check_enable=1`、`inject_app_sign_check=1`，还能看到注入模块黑名单。

---

## 1. 组件分工（实测）

| 组件 | 体积 | 导出 | 职责 |
|---|---|---|---|
| `VESafeGuard.dll` | 1.4 MB | **4** | 策略执行器：`safe_guard_first_load` / `safe_guard_except_exit_monitor` / `safe_guard_update_setting` / `safe_guard_update_uninject_setting` |
| `gp.dll` | 6.8 MB | 939（**932 是 CRT**，7 个序号-only，业务 API **零导出**）| 通用反作弊主库：进程枚举、内存读写、调试检测 |
| `gpShell.dll` | — | **1**（`gShell`）| 外壳入口，拉起 gp 体系 |
| `gpHackerProc.dll` | — | **0** | 纯内部：`VirtualProtectEx` / `WriteProcessMemory` / `NtSetInformationThread`（典型注入/反调试手法）|
| `metasecml.dll` | 7.2 MB | **3**（`MSBridgeML` / `MSBridgeOV` / `o0o0`）| 元数据安全桥 + **WinVerifyTrust 签名校验** |
| `VEFileVerify.exe` | 726 KB | 0 | 独立文件校验器（配 `VEFileVerify.dat`）|
| `preSign.dat` | 2,317 B | — | **99 行 DLL 白名单** |
| `lv_safe_guard.ini` | 380 B | — | **本地开关与黑名单（可写）** |

> `ttheif_dec.dll` 虽然名字像安全组件，实际是 40 个导出的 **HEIF/ByteVC1 解码器**（`heif_decode_to_yuv420p`、`create_bytevc1_decoder`）——不是防护，别误判。

---

## 2. 检测手段（导入表实证，逐个对应功能）

### 2.1 反调试（两路并行）

```
IsDebuggerPresent          gp / gpShell / gpHackerProc / metasecml / VESafeGuard   ← 用户态标志
NtQueryInformationProcess  gp / gpShell / gpHackerProc                            ← ProcessDebugPort 等
NtSetInformationThread     gpHackerProc                                           ← 隐藏线程（反反调试惯用）
```

### 2.2 进程/模块枚举（找外挂、找注入）

```
CreateToolhelp32Snapshot   gp ×2 / gpShell / metasecml
Process32First/Next        metasecml
NtQuerySystemInformation   gp / gpHackerProc / metasecml
OpenProcess                gp / gpShell / gpHackerProc / metasecml
ReadProcessMemory          gp / gpHackerProc / metasecml      ← 反读外部进程
WriteProcessMemory         gp / gpHackerProc                  ← 也在写（可能做主动对抗）
```

### 2.3 内存保护修改（自校验、解密段、防 dump）

```
VirtualProtect             gp ×2 / gpShell / VESafeGuard
VirtualProtectEx           gpHackerProc
```

### 2.4 签名/完整性

```
WinVerifyTrust             metasecml          ← 校验 Authenticode
bcrypt.dll / CRYPT32.dll   gp / gpHackerProc / metasecml   ← 哈希/签名
CreateFileW ×N             gp ×2 / gpShell / gpHackerProc / metasecml / VESafeGuard
```

### 2.5 环境与会话

```
WTSAPI32.dll + USERENV.dll  gpShell / gpHackerProc   ← 会话/远程桌面/沙箱判定
WLDAP32.dll + WS2_32.dll    gp / gpHackerProc / metasecml  ← 上报通道
SetUnhandledExceptionFilter 全部组件                 ← 异常接管（防崩溃被调试器接管）
```

---

## 3. 本地开关（全文实测，`User Data\Config\lv_safe_guard.ini`）

```ini
[global]
inject_check_enable=1         ← 注入检测：开
inject_sign_check=0           ← 注入模块签名校验：关
inject_app_sign_check=1       ← 应用自身签名校验：开
privacy_check_enable=0        ← 隐私检查：关
[inject_module_blacklist]
module1=nahimicosd.dll        ← Nahimic 音频（常见误报源）
module2=audiodevprops2.dll
module3=shellexc64.dll
module4=rtsshooks64.dll       ← RTS 挂钩（录屏/直播软件）
module5=grooveex.dll
module_size=5
[app_sign_check_list]
app_sign_dir1=.
app_sign_dir1_mod1=openvino.dll
app_sign_dir1_size=1
app_sign_size=1
```

**解读**：

- **黑名单只有 5 个模块**，全是音频/录屏/挂钩类第三方 DLL —— 说明它的注入检测是"针对性黑名单"，不是白名单全域扫描。
- **`inject_sign_check=0`** 说明"注入模块要不要验签"默认关，只对 `openvino.dll` 单独开了应用签名校验（`app_sign_check_list` 只列它一个）。
- **这些值是可写的**，而且 `VESafeGuard` 有两个导出正是用来"更新设置 / 更新反注入设置"——【推断】服务端可能下发覆盖本地值，改完要观察是否被重置。

---

## 4. 白名单机制（`preSign.dat`，99 行）

内容是纯文本 DLL 名清单，逐行：

```
VEConfig.dll
Qt6Core.dll
msvcp140.dll
…（Qt6 全家、msvcp140/vcruntime、metasecml.dll、deviceregister_shared.dll、
   pc_push.dll、lynx.dll、renderkit_windows.dll、ever_cloud_sdk.dll、
   PlatinumWebView.dll、base.dll、bytebench.dll、avcodec/avformat/avutil/swscale/
   swresample/dav1d、res_pool.dll、FusionUI.dll、boringssl.dll、uploader.dll、
   GeckoSDK.dll、EffectPlatform.dll、TTNetDownloaderCrossPlatform.dll、parlib、
   mmkv.dll、bd_mojo.dll、audioeffect.dll、avfilter-10.dll、ttheif_dec.dll、
   libmp3lame-0.dll、libvpl.dll、AGFX.dll、raw_r.dll、concrt140.dll、
   D3DCompiler_47.dll、ffmpeg.dll、ByteVC1_dec.dll、SvtAv1Enc.dll …）
```

两个关键点【实测+推断】：

1. **`renderkit_windows.dll` 在名单里但磁盘上没有** → 名单是**跨版本/跨平台共用**的，校验大概率只核对"实际存在且有签名的项"，不缺必错。
2. `AGFX.dll`、`FusionUI.dll`、`PlatinumWebView.dll`、`renderkit_windows.dll` 这几项在当前安装目录里也没全见到 —— 说明名单比实际发版大，是**白名单式放行**，不是**强校验式清单**。

`VEFileVerify.exe`（726 KB）+ `VEFileVerify.dat` 是配套的独立校验器，【推断】按上表逐项验签/比对，结果通过 `parsec`/`WLDAP32` 上报。

---

## 5. 改造时的实操结论

### 5.1 想换 / 改某个 DLL 之前必须处理的三件事

| # | 要处理的东西 | 在哪 | 说明 |
|---|---|---|---|
| 1 | 白名单 | `preSign.dat`（99 行） | 新文件名不在名单里 → 【推断】直接判失败 |
| 2 | 签名校验开关 | `lv_safe_guard.ini` 的 `inject_app_sign_check` / `inject_sign_check` | 改成 0；注意可能被服务端覆盖 |
| 3 | 独立校验器 | `VEFileVerify.exe` + `VEFileVerify.dat` | 它可能被主进程拉起单独跑 |

### 5.2 想让调试器/注入器不被发现

```
inject_check_enable=0         ← 关注入检测（最直接）
inject_module_blacklist 清空  ← 删掉 5 个黑名单项
```
【推断】`gp.dll` 还会独立跑自己的检测（导入表里 IsDebuggerPresent/NtQueryInformationProcess 都有），改 ini 不一定影响它——**这两套是分开的**：ini 管的是 `VESafeGuard` 的注入策略，`gp` 的反调试走自身逻辑。

### 5.3 目前最安全的动手顺序

1. 备份 `lv_safe_guard.ini` + `preSign.dat` + `VEFileVerify.dat`
2. 先只改 `inject_check_enable=0`，观察是否被重置（对比 mtime 与内容）
3. 需要换 DLL 时：文件名保持原样（复用白名单项），别新增文件名
4. 处理 `VEFileVerify.exe`（重命名/占位）之前，先确认主进程是否真的会拉起它——**这一步需要动态观察，本轮没做**

---

## 6. 没做到的（诚实边界）

| 项 | 状态 |
|---|---|
| `gp.dll` 内部逻辑 | **未反汇编**：939 导出里 932 是 CRT、7 个序号-only，业务 API 全隐藏。要看内部必须 Ghidra/IDA（本机未装） |
| `safe_guard.dat`（630 B，`User Data\Config`）| 未解，可能是策略签名/状态位 |
| `VEFileVerify.dat`（26 KB）| 未解，可能是哈希表 |
| 服务端是否下发覆盖 `lv_safe_guard.ini` | **未验证**（需要跑两次对比，或抓 `sscronet`/`WLDAP32` 上报） |
| 反调试具体触发点（哪一步检测、检测到后做什么：崩溃/降级/上报）| 未动态验证 |
| `gpHackerProc.dll` 到底注入到谁 | 未验证（导入表显示它会 WriteProcessMemory，但目标是运行时才知道） |
| 是否存在完整性自校验（自身代码段 CRC）| 未验证：`VirtualProtect` 存在但用途不明 |

---

## 7. 复现

```powershell
$app='C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
# 导入/导出取证
rea inspect-pe-imports "$app\gp.dll" --json
rea inspect-native-exports "$app\gp.dll" --json
# 生成报告
python jianying_rea2\security\dump_exports2.py
python jianying_rea2\security\guard_mech.py
# 直接看开关与白名单
Get-Content "$env:LOCALAPPDATA\JianyingPro\User Data\Config\lv_safe_guard.ini"
Get-Content "$app\preSign.dat"
```