"""flux_native.node 静态分析：PE 结构、导出表、字符串、RTTI、依赖。"""
import json, os, re, struct

NODE = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\flux\node_modules\@chatcut\flux-win32-x64\bin\flux_native.node"
OUT = r"C:\AI Video Studio工程参考\chatcut_binary"
os.makedirs(OUT, exist_ok=True)

# 找实际路径
if not os.path.exists(NODE):
    cands = []
    for root in [r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources"]:
        for r, d, f in os.walk(root):
            for fn in f:
                if fn == "flux_native.node":
                    cands.append(os.path.join(r, fn))
    print("候选:", cands)
    if cands:
        NODE = cands[0]

print("目标:", NODE)
print("存在:", os.path.exists(NODE))
if not os.path.exists(NODE):
    raise SystemExit("找不到 flux_native.node")

import pefile
sz = os.path.getsize(NODE)
print("大小: %.1f MB" % (sz / 1048576))

pe = pefile.PE(NODE, fast_load=True)
report = {"path": NODE, "bytes": sz}

# 基本信息
report["machine"] = hex(pe.FILE_HEADER.Machine)
report["timeDateStamp"] = pe.FILE_HEADER.TimeDateStamp
report["characteristics"] = hex(pe.FILE_HEADER.Characteristics)
report["subsystem"] = pe.OPTIONAL_HEADER.Subsystem
report["imageBase"] = hex(pe.OPTIONAL_HEADER.ImageBase)
report["entryPoint"] = hex(pe.OPTIONAL_HEADER.AddressOfEntryPoint)
report["dllCharacteristics"] = hex(pe.OPTIONAL_HEADER.DllCharacteristics)

print("\n=== PE 头 ===")
print("  Machine:", report["machine"], "(0x8664 = x64)")
print("  ImageBase:", report["imageBase"])
print("  Subsystem:", report["subsystem"], "(2=GUI, 3=Console)")
print("  DllCharacteristics:", report["dllCharacteristics"])

# 节表
report["sections"] = []
print("\n=== 节表 ===")
print("  %-10s %12s %12s %10s" % ("name", "vaddr", "vsize", "rawsize"))
for s in pe.sections:
    name = s.Name.rstrip(b"\x00").decode("utf-8", "replace")
    report["sections"].append({
        "name": name,
        "virtualAddress": hex(s.VirtualAddress),
        "virtualSize": s.Misc_VirtualSize,
        "rawSize": s.SizeOfRawData,
        "characteristics": hex(s.Characteristics),
    })
    print("  %-10s %12s %12d %10d" % (name, hex(s.VirtualAddress), s.Misc_VirtualSize, s.SizeOfRawData))

# 导入表
pe.parse_data_directories()
report["imports"] = {}
if hasattr(pe, "DIRECTORY_ENTRY_IMPORT"):
    print("\n=== 导入 DLL ===")
    for entry in pe.DIRECTORY_ENTRY_IMPORT:
        dll = entry.dll.decode("utf-8", "replace")
        fns = []
        for imp in entry.imports:
            if imp.name:
                fns.append(imp.name.decode("utf-8", "replace"))
        report["imports"][dll] = fns
        print("  %-28s %3d 函数" % (dll, len(fns)))

# 导出表
report["exports"] = []
if hasattr(pe, "DIRECTORY_ENTRY_EXPORT"):
    print("\n=== 导出函数 ===")
    for exp in pe.DIRECTORY_ENTRY_EXPORT.symbols:
        name = exp.name.decode("utf-8", "replace") if exp.name else "(ordinal %d)" % exp.ordinal
        report["exports"].append({"name": name, "ordinal": exp.ordinal,
                                  "address": hex(exp.address)})
        print("  %-60s @ %s" % (name, hex(exp.address)))

json.dump(report, open(os.path.join(OUT, "flux-native-pe.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote flux-native-pe.json")
