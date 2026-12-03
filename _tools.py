import re, pathlib
for f in ("assistant_mcp.py", "mcp_server.py"):
    p = pathlib.Path(r"C:\Users\xinwang\AppData\Local\Programs\ADu Director\resources\backend\cli") / f
    s = p.read_text(encoding="utf-8", errors="replace")
    fns = re.findall(r"@mcp\.tool\([^)]*\)\s*(?:async\s+)?def\s+(\w+)", s)
    fns2 = re.findall(r"@\w+\.tool\([^)]*\)\s*(?:async\s+)?def\s+(\w+)", s)
    print(f"=== {f}: {len(set(fns+fns2))} 个工具 ===")
    print("  " + ", ".join(sorted(set(fns+fns2))))
    # 变量形式注册
    reg = re.findall(r'build_mcp\([^)]*tools=\[([^\]]*)\]', s)
    for r in reg: print("  build_mcp tools=", r.strip()[:300])
