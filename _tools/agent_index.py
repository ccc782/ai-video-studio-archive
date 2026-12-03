"""给 Agent 接入源码生成精确索引：每个关键函数/常量在哪个文件哪一行。"""
import json, os, re

SRC = r"C:\AI Video Studio工程参考\chatcut_agent_src"
OUT = r"C:\AI Video Studio工程参考\chatcut_agent_src"

# 要定位的符号
TARGETS = {
    "01-MCP/server.js": [
        "class IpcClient", "server.setRequestHandler", "CallToolRequestSchema",
        "ListToolsRequestSchema", "StdioServerTransport", "callIpcTool",
        "requiredEnvironment", "runToolRequest", "MCP_INVOCATION_CAPABILITY_ENV",
        "CHATCUT_MCP_SOCKET", "formatMissingContextError",
    ],
    "02-ACP/acp-agent.js": ["*"],
    "02-ACP/mcp-policy.js": [
        "loadAcpMcpPolicy", "DESKTOP_MCP_SERVER_NAME", "selectDesktopMcpServerName",
        "claudeDisallowedMcpTools", "isExternalChatCutMcp", "collectBlockedServerNames",
    ],
    "02-ACP/pi-agent.js": ["*"],
    "03-preload/index.mjs": [
        "IPC_CHANNEL", "contextBridge.exposeInMainWorld", "exposeToRenderer",
        "window.chatcut", "injectedConfig", "runtimeEndpoints", "startupMetadata",
    ],
    "04-工具/file-ref-args.js": [
        "DESKTOP_LOCAL_TOOL_DEFINITIONS", "inspectAssetTool", "desktopExportTool",
        "createDesktopExportContract", "withDesktopToolScope", "PINNED_SCOPE_ESCAPE_TOOLS",
        "assertGenerationEnabled", "desktopGenerationConfirmationMode",
        "isToolSurfaceAllowed", "buildDesktopToolCatalog",
    ],
    "04-工具/desktop-tool-prerequisites.js": [
        "withDesktopToolScopes", "forwardToolCall", "fetchToolManifest",
        "parseMcpInvocationContext", "sameMcpInvocationContext",
        "requiresDesktopProjectId", "assertDesktopToolAvailable",
        "createSignInAttempt", "SignInRequiredError", "modelVisibleToolResult",
        "getBackendJson", "postBackendJson", "beginUpdateBlockingWork",
    ],
    "05-主进程/application.js": [
        "createDispatcher", "desktopAcpMcpDescriptor", "getMcpServerLaunch",
        "ensureMcpLauncher", "ensureMcpInvocationCapability", "startMcpIpcServer",
        "handleConnection", "processLine", "verifyMcpInvocationCapability",
        "getMcpSocketPath", "MCP_INVOCATION_CAPABILITY_PATTERN",
        "detectAcpAgentPresence", "CLI_BY_AGENT_ID", "applyAcpSessionUpdate",
        "writeCachedTools", "sanitizeCachedTools",
    ],
    "06-运行时/project-runtime.js": [
        "CLI_BY_AGENT_ID", "detectAcpAgentPresence", "applyAcpSessionUpdate",
        "agentSystemPromptText", "readFeatureEntitlements", "hasFeatureAccess",
        "prepareTranscriptionAudio2", "createTranscriptionAudioPreparer",
        "TRANSCRIPTION_ADMISSION_BATCH_SIZE", "require4KExportAccess",
        "requireProResExportAccess",
    ],
    "06-运行时/skill.js": [
        "createAgentSkillDeps", "runWithGenerationPaywallOutput",
        "assertGenerationAccess2", "createGenerationSkillDeps",
    ],
}

index = {}
for rel, symbols in TARGETS.items():
    p = os.path.join(SRC, rel.replace("/", os.sep))
    if not os.path.exists(p):
        print("MISS:", rel)
        continue
    lines = open(p, encoding="utf-8", errors="replace").read().split("\n")
    found = {}
    if symbols == ["*"]:
        # 全文索引：所有 function / const / class
        for i, line in enumerate(lines, 1):
            for m in re.finditer(r'^(?:export\s+)?(?:async\s+)?(?:function|class|const|let)\s+([A-Za-z_$][\w$]*)', line):
                found.setdefault(m.group(1), []).append(i)
    else:
        for sym in symbols:
            for i, line in enumerate(lines, 1):
                if sym in line:
                    found.setdefault(sym, []).append(i)
    index[rel] = {"lines": len(lines), "symbols": found}
    print("\n=== %s (%d 行) ===" % (rel, len(lines)))
    for sym, ln in sorted(found.items(), key=lambda x: x[1][0]):
        print("  %-46s L%s" % (sym, ", ".join(str(x) for x in ln[:4])))

json.dump(index, open(os.path.join(OUT, "SYMBOL-INDEX.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote SYMBOL-INDEX.json")
