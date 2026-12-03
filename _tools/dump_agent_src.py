"""导出 Agent 接入层源码：MCP server、ACP、preload 桥、工具注册。"""
import json, os, shutil

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
OUT = r"C:\AI Video Studio工程参考\chatcut_agent_src"
os.makedirs(OUT, exist_ok=True)

def cp(src_rel, dst_rel=None):
    src = os.path.join(RAW, src_rel.replace("/", os.sep))
    if not os.path.exists(src):
        print("  MISS:", src_rel)
        return 0
    dst = os.path.join(OUT, (dst_rel or src_rel).replace("/", os.sep))
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(src, dst)
    sz = os.path.getsize(dst)
    print("  %-58s %8.1f KB" % (dst_rel or src_rel, sz / 1024))
    return sz

total = 0

# ===== 1. MCP 层 =====
print("=== 1. MCP server ===")
total += cp("out/main/mcp/server.js", "01-MCP/server.js")

# ===== 2. ACP 层 =====
print("\n=== 2. ACP 层 ===")
total += cp("out/main/chunks/acp-agent-ClvGTpNx.js", "02-ACP/acp-agent.js")
total += cp("out/main/chunks/mcp-policy-BplqF5iP.js", "02-ACP/mcp-policy.js")
total += cp("out/main/pi-agent.js", "02-ACP/pi-agent.js")

# ===== 3. preload 桥 =====
print("\n=== 3. preload 桥 ===")
for fn in os.listdir(os.path.join(RAW, "out", "preload")):
    total += cp("out/preload/" + fn, "03-preload/" + fn)

# ===== 4. 工具注册与执行 =====
print("\n=== 4. 工具注册 ===")
total += cp("out/main/chunks/file-ref-args-DuLev8h5.js", "04-工具/file-ref-args.js")
total += cp("out/main/chunks/desktop-tool-prerequisites-CxeLAA5a.js", "04-工具/desktop-tool-prerequisites.js")

# ===== 5. 主进程入口与 dispatch =====
print("\n=== 5. 主进程 ===")
total += cp("out/main/index.js", "05-主进程/index.js")
total += cp("out/main/application-Buoe_VPC.js", "05-主进程/application.js")
total += cp("out/main/application-Ba_S_iUr.js", "05-主进程/application-2.js")
total += cp("out/main/native-browser.js", "05-主进程/native-browser.js")
total += cp("out/main/native-client.js", "05-主进程/native-client.js")
total += cp("out/main/video-remake-people.js", "05-主进程/video-remake-people.js")

# ===== 6. 项目运行时（含 ACP 会话管理）=====
print("\n=== 6. 项目运行时 ===")
total += cp("out/main/chunks/project-runtime-BCRzPl9n.js", "06-运行时/project-runtime.js")
total += cp("out/main/chunks/project-file-session-YVvaO2NT.js", "06-运行时/project-file-session.js")
total += cp("out/main/chunks/skill-DDj7cNYA.js", "06-运行时/skill.js")
total += cp("out/main/chunks/headless-tools-CM5TASC_.js", "06-运行时/headless-tools.js")

print("\n合计: %.1f MB" % (total / 1048576))
