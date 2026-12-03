const b = ["本功能暂未开放", "这是内测功能"];
function P(e, t = 18e5) {
  let n = [];
  const r = (l) => {
    const c = n;
    n = [];
    for (const p of c) p(l);
  }, s = (l) => {
    const c = String((l == null ? void 0 : l.message) ?? l);
    return b.some((p) => c.includes(p));
  };
  function m(l, c, ...p) {
    return e(c, ...p).catch(async (u) => {
      var v, h;
      if (!s(u)) throw u;
      (v = l.waiting) == null || v.call(l, !0);
      const L = await new Promise((y) => {
        var k;
        n.push(y);
        const f = setTimeout(() => y(!1), t);
        (k = f.unref) == null || k.call(f);
      });
      if ((h = l.waiting) == null || h.call(l, !1), !L) throw u;
      return e(c, ...p);
    });
  }
  return {
    /* plain functions, not methods: one passed on alone keeps working (主线集成 11-16) */
    invoke: (l, ...c) => m({}, l, ...c),
    invokeWatched: m,
    granted: () => r(!0),
    dismissed: () => r(!1)
  };
}
function F(e) {
  const t = /* @__PURE__ */ new Set();
  let n = !1;
  const r = (s) => {
    for (const m of [...t])
      if (t.has(m))
        try {
          m.cb(s);
        } catch (l) {
          console.error(l);
        }
  };
  return (s) => {
    n || (n = !0, e(r));
    const m = { cb: s };
    return t.add(m), () => {
      t.delete(m);
    };
  };
}
const x = process.platform === "darwin" ? "访达" : process.platform === "win32" ? "文件资源管理器" : "文件管理器", { contextBridge: C, ipcRenderer: i, webUtils: a } = require("electron"), d = /* @__PURE__ */ new Map();
let S = 0;
const g = P((e, ...t) => i.invoke(e, ...t));
i.on("beta:granted", () => g.granted());
const o = (e, ...t) => {
  const n = ++S, r = { channel: e, at: Date.now() };
  return d.set(n, r), g.invokeWatched({ waiting: (s) => {
    s ? d.delete(n) : d.set(n, r);
  } }, e, ...t).finally(() => {
    d.delete(n);
  });
};
function A() {
  if (typeof globalThis.crypto.randomUUID == "function") return globalThis.crypto.randomUUID();
  const e = globalThis.crypto.getRandomValues(new Uint8Array(16));
  e[6] = e[6] & 15 | 64, e[8] = e[8] & 63 | 128;
  const t = Array.from(e, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${t.slice(0, 8)}-${t.slice(8, 12)}-${t.slice(12, 16)}-${t.slice(16, 20)}-${t.slice(20)}`;
}
const w = `renderer-${A()}`, _ = F((e) => {
  i.on("motion-film:event", (t, n) => e(n));
});
C.exposeInMainWorld("electronAPI", {
  motionExpertOutcomePreference: (e, t) => o("motion-film:expert-outcome-preference", e, t),
  // ADuDir: local ACP executors in the existing main-window assistant.
  homeDemos: {
    open: (e) => o("home-demos:open", e),
    materialize: (e) => o("home-demos:materialize", e),
    discard: (e) => o("home-demos:discard", e),
    onProgress: (e) => {
      const t = (n, r) => e(r);
      return i.on("home-demos:progress", t), () => i.removeListener("home-demos:progress", t);
    }
  },
  // C19 phase 2: templates opened through the desktop client (their instance from MotionGit); main: motion-editor/closed-bridge.ts
  /** DECISIONS 48: 打赏支持 — whether a 打赏 was paid here, an order's Alipay code and how it went (adudir.com) */
  supporter: {
    state: (e) => o("supporter:state", e),
    thanks: () => o("supporter:thanks")
  },
  /** 用户 11-15 内测资格 (motion-editor/beta-access.ts): whether this computer may make videos and templates; a 抖音 id or nickname, or a 内测码 */
  /* 总指挥 11-16 (用户：一键提交 BUG): 「报告问题」 — what goes with it, a picture of the window, and sending it */
  bugReport: {
    context: () => i.invoke("bug-report:context"),
    capture: () => i.invoke("bug-report:capture"),
    previewConversation: (e) => i.invoke("bug-report:preview-conversation", e),
    previewLog: () => i.invoke("bug-report:preview-log"),
    submit: (e) => i.invoke("bug-report:submit", e),
    discard: () => i.invoke("bug-report:discard")
  },
  betaAccess: {
    state: () => o("beta:state"),
    refresh: () => o("beta:refresh"),
    douyin: (e) => o("beta:douyin", e),
    redeem: (e) => o("beta:redeem", e),
    creditOffer: () => o("beta:creditOffer"),
    claimCredit: (e) => o("beta:claimCredit", e),
    codeUsage: () => o("beta:codeUsage"),
    release: () => o("beta:release"),
    /** 「这是内测功能」 closed without 开通 (「先看看演示」): what was refused stays refused */
    dismissed: () => {
      g.dismissed();
    },
    /** 用户 11-21: what the app's own 兑换 of the 邀请码 at MotionGit has to say (motion-editor/beta-claim.ts) */
    onClaimSaid: (e) => {
      const t = (n, r) => {
        typeof r == "string" && e(r);
      };
      return i.on("beta:claim-said", t), () => i.removeListener("beta:claim-said", t);
    },
    /** the main process refused a making (motion-editor/beta-gate.ts): open 「这是内测功能」 */
    onRequired: (e) => {
      const t = () => e();
      return i.on("beta:required", t), () => i.removeListener("beta:required", t);
    }
  },
  closedTemplates: {
    detail: (e) => o("closed-template:detail", e),
    open: (e, t, n) => o("closed-template:open", e, t, n ?? {}),
    /** `resume`: 「接着做」 a making cut off before (the same footage folder, not asked again) */
    start: (e, t) => o("closed-template:start", e, t),
    /** 02 走查 11-13: a 专业版 making cut off by a quit or restart (the home page offers 「接着做」), or null */
    interrupted: () => o("closed-template:interrupted"),
    forgetInterrupted: () => o("closed-template:forget-interrupted"),
    /** 02 定 11-13: 「我的专业版模板」 — the 专业版模板 this MotionGit account may use */
    mine: (e) => o("closed-template:mine", e),
    /** 开放前清单 ⑨: 「用过阿杜导演的电脑」 — this account's computers, and removing one */
    devices: () => o("closed-template:devices"),
    removeDevice: (e) => o("closed-template:remove-device", e),
    /** 总指挥 11-17: this account's computers all taken (device_limit) as last heard, trying again now, and told when it changes */
    deviceLimit: () => o("closed-template:device-limit"),
    retryDevice: () => o("closed-template:device-retry"),
    onDeviceLimit: (e) => {
      const t = (n, r) => e(r);
      return i.on("closed-template:device-limit", t), () => {
        i.removeListener("closed-template:device-limit", t);
      };
    },
    /** 第 6 项: a start's stage (a generator template: analyzing → generating → preparing) */
    onProgress: (e) => {
      const t = (n, r) => e(r);
      return i.on("closed-template:progress", t), () => {
        i.removeListener("closed-template:progress", t);
      };
    },
    isClosed: (e) => o("closed-template:is-closed", e),
    /** 总指挥 11-16: the export's default delivery loudness for the project's 专业版模板 (September −14 LUFS), or null */
    delivery: (e) => o("closed-template:delivery", e),
    access: (e) => o("closed-template:access", e),
    adopt: (e, t) => o("closed-template:adopt", e, t),
    upgrade: (e, t) => o("closed-template:upgrade", e, t),
    /** 「对白」 (closed-dialogue.ts): what a 专业版 VLOG film's footage says, the person's draft, and the film made again from it */
    dialogue: {
      read: (e) => o("closed-template:dialogue", e),
      save: (e, t, n) => o("closed-template:dialogue-save", e, t, n),
      clip: (e, t) => o("closed-template:dialogue-clip", e, t),
      roughcut: (e, t) => o("closed-template:dialogue-roughcut", e, t),
      translate: (e, t) => o("closed-template:dialogue-translate", e, t),
      regenerate: (e, t) => o("closed-template:dialogue-regenerate", e, t)
    },
    // the effect comparison's seal / unseal of an eval case (development builds with ADUDIR_C19_EVAL=1 only; closed-eval.ts)
    evalSeal: (e) => o("closed-template:eval-seal", e),
    evalUnseal: (e) => o("closed-template:eval-unseal", e)
  },
  // 总指挥 11-17: 「和阿杜对话」's own window; main: electron/deep-chat-window.ts
  deepChat: {
    open: (e) => o("deep-chat:open", e),
    close: (e) => o("deep-chat:close", e),
    state: () => o("deep-chat:state"),
    setTarget: (e) => o("deep-chat:target", e),
    prefill: (e) => o("deep-chat:prefill", e),
    firstAsk: (e, t) => o("deep-chat:first-ask", e, t),
    copyCommand: (e) => o("deep-chat:copy-command", e),
    copyCommandResult: (e, t) => o("deep-chat:copy-command-result", e, t),
    onCopyCommand: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-chat:copy-command", t), () => i.removeListener("deep-chat:copy-command", t);
    },
    // 用户反馈 B261121-32: subtitle files dropped or attached in the window, imported by the editor as on its own panel
    captions: (e, t) => o("deep-chat:captions", e, t),
    captionsResult: (e, t) => o("deep-chat:captions-result", e, t),
    onCaptions: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-chat:captions", t), () => i.removeListener("deep-chat:captions", t);
    },
    onChanged: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-chat:changed", t), () => i.removeListener("deep-chat:changed", t);
    },
    onTarget: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-chat:target", t), () => i.removeListener("deep-chat:target", t);
    },
    onPrefill: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-chat:prefill", t), () => i.removeListener("deep-chat:prefill", t);
    },
    onFirstAsk: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-chat:first-ask", t), () => i.removeListener("deep-chat:first-ask", t);
    }
  },
  // C16 AD-14: the deep production agent (Aripu 深度制作); main: electron/deep-agent/bridge.ts
  deepAgent: {
    displayReportSession: (e, t) => i.invoke("deep-agent:display-report-session", e, t),
    reportConversation: (e, t) => i.invoke("deep-agent:report-conversation", e, t),
    available: () => o("deep-agent:available"),
    state: () => o("deep-agent:state"),
    start: (e) => o("deep-agent:start", e),
    stop: () => o("deep-agent:stop"),
    sessions: (e) => o("deep-agent:sessions", e),
    openSession: (e, t) => o("deep-agent:open-session", e, t),
    history: (e, t) => o("deep-agent:history", e, t),
    send: (e, t, n) => o("deep-agent:send", e, t, n),
    abort: (e, t) => o("deep-agent:abort", e, t),
    revert: (e, t, n) => o("deep-agent:revert", e, t, n),
    unrevert: (e, t) => o("deep-agent:unrevert", e, t),
    /** C6: one of its steps taken back in this Motion session's activity panel (told to 阿杜 with its next turn) */
    stepUndone: (e, t) => o("deep-agent:step-undone", e, t),
    reply: (e, t, n, r) => o("deep-agent:reply", e, t, n, r),
    usage: (e) => o("deep-agent:usage", e),
    onEvent: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-agent:event", t), () => i.removeListener("deep-agent:event", t);
    },
    // AD-15 (adudir-83): a server capability the agent asked for, run by the Motion editor that has its project open
    onToolRequest: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-agent:tool", t), () => i.removeListener("deep-agent:tool", t);
    },
    onToolCancel: (e) => {
      const t = (n, r) => {
        typeof (r == null ? void 0 : r.id) == "string" && e(r.id);
      };
      return i.on("deep-agent:tool-cancel", t), () => i.removeListener("deep-agent:tool-cancel", t);
    },
    // C16 §5 (83 ↔ 38): each task's tier, set by the panel just before it sends (owner 11-10: silent limits; c5 11-10
    // audit #2: `continue` keeps the task a follow-up belongs to)
    tiers: () => o("deep-agent:tiers"),
    setBudget: (e, t) => o("deep-agent:set-budget", e, t),
    budget: (e) => o("deep-agent:budget", e),
    judge: (e, t) => o("deep-agent:judge", e, t),
    onBudget: (e) => {
      const t = (n, r) => e(r);
      return i.on("deep-agent:budget", t), () => i.removeListener("deep-agent:budget", t);
    },
    toolProgress: (e, t) => o("deep-agent:tool-progress", e, t),
    toolResult: (e, t) => o("deep-agent:tool-result", e, t)
  },
  localAgents: {
    list: () => o("local-agents:invoke", "list"),
    connect: (e) => o("local-agents:invoke", "connect", { agent: e }),
    disconnect: (e) => o("local-agents:invoke", "disconnect", { agent: e }),
    configureDoubao: (e) => o("local-agents:invoke", "configureDoubao", { config: e }),
    // ADuDir M2b-2：只交用户 MotionGit 账户的 Key(空 = 沿用已保存的)；地址与版本由主进程定。
    configureMotiongit: (e) => o("local-agents:invoke", "configureMotiongit", { config: e }),
    // 清除已保存的 MotionGit Key(删掉保存的 Key 文件，回到未配置)；不带参数
    /** only from 设置 「清除 Key」 after its confirmation (agent-executor refuses a call without `confirmed`) */
    clearMotiongit: (e) => o("local-agents:invoke", "clearMotiongit", e),
    start: (e, t, n, r) => o("local-agents:invoke", "start", { agent: e, projectKey: t, cwd: n, resume: r }),
    options: (e) => o("local-agents:invoke", "options", { key: e }),
    setOptions: (e, t, n) => o("local-agents:invoke", "setOptions", { key: e, values: t, version: n }),
    attachments: (e, t) => o("local-agents:invoke", "attachments", { projectKey: e, paths: t }),
    dropAttachments: (e, t) => o("local-agents:invoke", "dropAttachments", {
      projectKey: e,
      paths: t.map((n) => {
        var r;
        return ((r = a == null ? void 0 : a.getPathForFile) == null ? void 0 : r.call(a, n)) || "";
      }).filter(Boolean)
    }),
    prepareAttachments: (e, t) => o("local-agents:invoke", "prepareAttachments", { projectKey: e, ids: t }),
    prompt: (e, t, n, r) => o("local-agents:invoke", "prompt", { key: e, text: t, attachmentIds: n, ...r ? { images: r } : {} }),
    undoTurn: (e, t) => o("local-agents:invoke", "undoTurn", { id: e, projectKey: t }),
    cancel: (e) => o("local-agents:invoke", "cancel", { key: e }),
    answerPermission: (e, t, n) => o("local-agents:invoke", "answerPermission", { key: e, requestId: t, optionId: n }),
    answerQuestion: (e, t, n) => o("local-agents:invoke", "answerQuestion", { key: e, requestId: t, answers: n }),
    close: (e) => o("local-agents:invoke", "close", { key: e }),
    closeProject: (e) => o("local-agents:invoke", "closeProject", { projectKey: e }),
    onEvent: (e) => {
      const t = (n, r) => e(r);
      return i.on("local-agents:event", t), () => i.removeListener("local-agents:event", t);
    }
  },
  // Get the backend URL and auth token
  getBackend: () => o("get-backend"),
  getBridgeRuntimeIdentity: async () => ({
    ...await o("get-desktop-runtime-identity"),
    rendererInstanceId: w
  }),
  // Push the current end-user JWT (or null on logout) to the Python
  // backend. Phase 2 — every Gemini call uses this token instead of
  // the raw Gemini API key. See cloudflare/gemini-relay for the auth
  // model and docs/GEMINI_RELAY_CLOUDFLARE.md §8.
  setUserToken: (e) => o("set-user-token", e),
  // 总负责 11-14: the account API (https://adudir.com/api) through the main process: the window's origin is not one it answers
  accountApi: (e) => o("account-api", e),
  // Read a local file and return as base64
  readLocalFile: (e) => o("read-local-file", e),
  // Get app info
  getAppInfo: () => o("get-app-info"),
  // Open specific app pages / folders
  openParentFolderOfFile: (e) => o("open-parent-folder-of-file", e),
  // Reveal a specific file in the OS file manager (Explorer/Finder)
  showItemInFolder: (e) => o("show-item-in-folder", e),
  // Open a local file in the OS default app (QuickTime etc.) — fast HW-decoded
  // playback for 4K/HEVC/HDR footage the in-app <video> struggles with.
  // Resolves to "" on success or an error string.
  openPathExternal: (e) => o("open-path-external", e),
  probeVideoDimensions: (e) => o("probe-video-dimensions", e),
  // Open a directory in Finder / Explorer (creates it if missing)
  openFolder: (e) => o("open-folder", e),
  // Open a project's local folder (<app_data>/projects/{projectId}) in Finder / Explorer
  openProjectFolder: (e) => o("open-project-folder", e),
  // Log viewer
  getLogs: () => o("get-logs"),
  openLogFolder: () => o("open-log-folder"),
  getLogLocation: () => o("get-log-location"),
  chooseLogLocation: () => o("choose-log-location"),
  resetLogLocation: () => o("reset-log-location"),
  // Get resources path (for video assets in production)
  getResourcePath: () => o("get-resource-path"),
  // Paths
  // Project assets
  // Resolve real dropped File objects to paths and grant read access to them.
  approveDroppedMediaFiles: (e) => o("approve-dropped-media", e.map((t) => {
    var n;
    return ((n = a == null ? void 0 : a.getPathForFile) == null ? void 0 : n.call(a, t)) || t.path || "";
  }).filter(Boolean)),
  // Electron 32+ removed File.path; renderer code resolves real File objects here ('' if none).
  getPathForFile: (e) => {
    var t;
    try {
      return ((t = a == null ? void 0 : a.getPathForFile) == null ? void 0 : t.call(a, e)) || "";
    } catch {
      return "";
    }
  },
  copyToProjectAssets: (e, t, n, r) => o("copy-to-project-assets", e, t, n, r ? { opId: r, rendererInstanceId: w } : void 0),
  // Resolve a bundled voice preset mp3 to a real filesystem path (cached in userData).
  getPresetVoicePath: (e) => o("get-preset-voice-path", e),
  // 回收站「彻底删除」:主进程把后端已暂存的工程移入系统废纸篓(只传工程 ID)
  trashStagedProject: (e) => o("trash-staged-project", e),
  getProjectAssetsPath: () => o("get-project-assets-path"),
  openProjectAssetsPathChangeDialog: () => o("open-project-assets-path-change-dialog"),
  // 导出位置 (export-location.ts)
  getCacheLocation: () => o("get-cache-location"),
  chooseCacheLocation: () => o("choose-cache-location"),
  resetCacheLocation: () => o("reset-cache-location"),
  getExportLocation: () => o("get-export-location"),
  chooseExportLocation: () => o("choose-export-location"),
  resetExportLocation: () => o("reset-export-location"),
  // File save/export
  showSaveDialog: (e) => o("show-save-dialog", e),
  saveFile: (e, t, n) => o("save-file", e, t, n),
  saveExistingFile: (e) => o("save-existing-file", e),
  showOpenDirectoryDialog: (e) => o("show-open-directory-dialog", e),
  // Check multiple files at once
  checkFilesExist: (e) => o("check-files-exist", e),
  // Show open file dialog
  showOpenFileDialog: (e) => o("show-open-file-dialog", e),
  stageCreationAttachment: (e, t) => o("stage-creation-attachment", e, t),
  // Import local image: file picker → validate resolution → copy to project dir
  importLocalImage: (e, t, n, r, s) => o("import-local-image", e, t, n, r, s),
  // Import local video: file picker → validate format/resolution → copy to project dir
  importLocalVideo: (e, t, n, r, s) => o("import-local-video", e, t, n, r, s),
  // Upload a storyboard image: shows file picker, copies to project dir, returns file:// URL
  uploadStoryboardImage: (e, t) => o("upload-storyboard-image", e, t),
  // 安装包自带的 Python 运行环境是否完整（缺了只能重新安装）
  checkPythonReady: () => o("check-python-ready"),
  startPythonBackend: () => o("start-python-backend"),
  // 等后端就绪：还没启动时可能一直等，不算进页面的「进行中调用」，否则会挡住空闲时的内存释放重载
  waitForBackend: (e) => i.invoke("wait-for-backend", e),
  getBackendHealthStatus: () => o("get-backend-health-status"),
  onBackendHealthStatus: (e) => {
    const t = (n, r) => e(r);
    return i.on("backend-health-status", t), () => {
      i.removeListener("backend-health-status", t);
    };
  },
  // 内存看门狗:渲染进程订阅"超阈值"提示,并上报"当时在干嘛"上下文。
  onMemoryWarning: (e) => {
    const t = (n, r) => e(r);
    return i.on("memory-warning", t), () => {
      i.removeListener("memory-warning", t);
    };
  },
  /** The app window hidden or minimized (false) or shown again (true); see frontend/lib/window-visibility.ts. */
  onWindowVisibility: (e) => {
    const t = (n, r) => e(r === !0);
    return i.on("window-visibility", t), () => {
      i.removeListener("window-visibility", t);
    };
  },
  reportMemoryContext: (e) => {
    i.send("memory:report-context", e);
  },
  /** 总负责 11-14: the main window's page is past its memory line (memory-watchdog.ts): reload when idle (memory-relief.ts) */
  onMemoryRelief: (e) => {
    const t = (n, r) => e(r);
    return i.on("memory-relief", t), () => {
      i.removeListener("memory-relief", t);
    };
  },
  noteMemoryRelief: (e) => {
    i.send("memory:relief-note", String(e).slice(0, 300));
  },
  /** the main-process calls still pending, started within `withinMs` (a reload would lose their answers) */
  pendingRequests: (e = 10 * 6e4) => {
    const t = Date.now() - e;
    return [...d.values()].filter((n) => n.at >= t).map((n) => n.channel);
  },
  // Write a log line to the session log file
  writeLog: (e, t) => o("write-log", e, t),
  // Analytics
  getAnalyticsState: () => o("get-analytics-state"),
  setAnalyticsEnabled: (e) => o("set-analytics-enabled", e),
  sendAnalyticsEvent: (e, t) => o("send-analytics-event", e, t),
  // Project archive export/import
  exportProjectArchive: (e, t, n) => o("export-project-archive", e, t, n),
  importProjectArchive: (e) => o("import-project-archive", e),
  // Projects 列表磁盘持久化(数据红线 P0①):localStorage 之外的耐久落点 + 灾备
  saveProjectsSnapshot: (e) => o("projects:save-snapshot", e),
  loadProjectsSnapshot: () => o("projects:load-snapshot"),
  // Lottie OTA resource manager (Phase 8 OTA)
  getLottiePreset: (e) => o("lottie:get-preset", e),
  getLottieLocalPresets: () => o("lottie:local-presets"),
  getLottieCacheStats: () => o("lottie:cache-stats"),
  clearLottieCache: () => o("lottie:clear-cache"),
  // 更新（updates.ts）：后台检查与下载，就绪后「重启以更新」。渲染层不再传清单、不决定下载什么。
  getEffectiveVersion: () => o("get-effective-version"),
  /** 用户 11-20：「更新记录」——在独立的小窗口里打开官网的更新记录页（electron/updates-page.ts） */
  openUpdatesPage: (e) => o("updates-page:open", e),
  /** 打开白名单内的 https 链接（名字是历史遗留，充值结账页等也用它）。 */
  openFullUpdateUrl: (e) => o("open-full-update-url", e),
  /** 总指挥 11-22: is the ReelPM site reachable with its own certificate now (electron/reelpm-reachable.ts) */
  reelpmReachable: (e, t) => o("reelpm:reachable", e, t === !0),
  getUpdateState: () => o("update:get-state"),
  checkForUpdates: () => o("update:check"),
  restartToUpdate: () => o("update:restart"),
  getUpdateChannel: () => o("update:get-channel"),
  setUpdateChannel: (e) => o("update:set-channel", e),
  openUpdateDownload: (e) => o("update:open-manual", e),
  /** 总指挥 11-18: the new installer's link onto the clipboard; returns it */
  copyUpdateLink: () => o("update:copy-link"),
  onUpdateState: (e) => {
    const t = (n, r) => e(r);
    return i.on("update:state", t), () => {
      i.removeListener("update:state", t);
    };
  },
  /** 用户 11-17: work the app does in the background (the templates' runtime download), for the window's corner */
  retryBackgroundTask: (e) => o("background-task:retry", e),
  getBackgroundTasks: () => o("background-task:list"),
  onBackgroundTask: (e) => {
    const t = (n, r) => e(r);
    return i.on("background-task:progress", t), () => {
      i.removeListener("background-task:progress", t);
    };
  },
  /** 主进程问「现在有没有重启会丢掉的事」：回答原因代码（'task-busy' 等）或 null。 */
  onUpdateBusyQuery: (e) => {
    const t = (n, r) => {
      e().catch(() => null).then((s) => i.send("update:busy-reply", r, s ?? null));
    };
    return i.on("update:busy-query", t), () => {
      i.removeListener("update:busy-query", t);
    };
  },
  /** 主进程要用户确认（外部助手请求的粗剪等）：界面弹应用内确认卡片，先回「已显示」，用户选完再回答案（electron/in-app-confirm.ts） */
  onAppConfirm: (e) => {
    const t = (n, r, s) => {
      i.send("app-confirm:shown", r), e(s).catch(() => !1).then((m) => i.send("app-confirm:reply", r, m === !0));
    };
    return i.on("app-confirm:ask", t), () => {
      i.removeListener("app-confirm:ask", t);
    };
  },
  /** 11-15：退出前主进程问「页面里有没有正在进行的重要操作」（付费 AI 生成、上传），回答列表。 */
  onQuitWorkQuery: (e) => {
    const t = (n, r) => {
      let s = [];
      try {
        s = e();
      } catch {
        s = [];
      }
      i.send("quit:work-reply", r, s);
    };
    return i.on("quit:work-query", t), () => {
      i.removeListener("quit:work-query", t);
    };
  },
  // 应用外壳：菜单动作、诊断包、完成通知
  onAppMenu: (e) => {
    const t = (n, r) => e(r);
    return i.on("app-menu", t), () => {
      i.removeListener("app-menu", t);
    };
  },
  exportDiagnostics: () => o("app:export-diagnostics"),
  getWorkNotices: () => o("work:get-notices"),
  setWorkNotices: (e) => o("work:set-notices", e),
  notifyWorkDone: (e) => o("work:notify-done", e),
  // Window-close confirmation. Main process intercepts the user's first
  // close attempt and emits 'window-close-requested'; the renderer runs
  // its leave-guard (e.g. the 任务进行中 modal) and replies with
  // confirmWindowClose() iff the user agreed to leave.
  onWindowCloseRequested: (e) => {
    const t = () => {
      i.send("window-close-received"), e();
    };
    return i.on("window-close-requested", t), () => {
      i.removeListener("window-close-requested", t);
    };
  },
  confirmWindowClose: () => o("confirm-window-close"),
  cancelWindowClose: () => o("cancel-window-close"),
  // Platform info
  platform: process.platform,
  // ADuDir: compatibility and recent-file utilities; product opens use motionFilm.
  motionEditor: {
    openDialog: () => o("motion:open-dialog"),
    openFile: (e) => o("motion:open-file", e),
    newProject: (e, t) => o("motion:new", e, t),
    recent: () => o("motion:recent"),
    /** 总指挥 11-16: project folders on the recent list still without a card in 项目, and telling which got one */
    recentFolders: () => o("motion:recent-folders"),
    recentFoldersListed: (e) => o("motion:recent-folders-listed", e),
    /** 用户 11-11: a template being brought up to date (MotionGit's free update) as it opens */
    onTemplateUpdate: (e) => {
      const t = (n, r) => e(r);
      return i.on("motion-template:update", t), () => i.removeListener("motion-template:update", t);
    },
    skipTemplateUpdate: () => o("motion-template:skip-update"),
    engineStatus: () => o("motion:engine-status"),
    pathForFile: (e) => {
      var t;
      try {
        return ((t = a == null ? void 0 : a.getPathForFile) == null ? void 0 : t.call(a, e)) || e.path || "";
      } catch {
        return "";
      }
    },
    registerDroppedFile: (e) => {
      var n;
      const t = ((n = a == null ? void 0 : a.getPathForFile) == null ? void 0 : n.call(a, e)) || "";
      return t ? o("motion:register-dropped-file", t) : Promise.reject(new Error(`请从${x}拖入本机 .motion 文件`));
    }
  },
  /* 用户 11-22: 模板中心 — MotionGit's whole public catalogue (electron/motion-editor/template-center-bridge.ts) */
  templateCenter: {
    catalog: () => o("template-center:catalog"),
    detail: (e) => o("template-center:detail", e),
    refresh: () => o("template-center:refresh"),
    clearCoverCache: () => o("template-center:clear-cover-cache"),
    onChanged: (e) => {
      const t = () => e();
      return i.on("template-center:changed", t), () => i.removeListener("template-center:changed", t);
    }
  },
  homeV2: {
    expert: (e, t, n) => o("home-v2:expert", e, t, n),
    roughcut: (e, t) => o("home-v2:roughcut", e, t),
    templates: () => o("home-v2:templates"),
    linkedTemplate: (e) => o("home-v2:linked-template", e),
    templateCommands: () => o("home-v2:template-commands"),
    onTemplatesChanged: (e) => {
      const t = () => e();
      return i.on("home-v2:templates-changed", t), () => i.removeListener("home-v2:templates-changed", t);
    },
    selectTemplate: (e) => o("home-v2:select-template", e),
    selectOpenedTemplate: (e) => o("home-v2:select-opened-template", e),
    startTemplate: (e, t, n) => o("home-v2:start-template", e, t, n ?? {}),
    /* 总指挥 11-16 (开始前选画幅): which shapes the chosen template offers, and how the footage brought from home stands */
    templateOrientations: (e, t) => o("home-v2:template-orientations", e, t),
    footageOrientation: (e) => o("home-v2:footage-orientation", e),
    // 首页「看 Demo」：打开这套模板的工程版 Demo（新建一份副本，时间线上直接播放）
    openDemo: (e) => o("home-v2:open-demo", e),
    onTemplateDownloadProgress: (e) => {
      const t = (n, r) => e(r);
      return i.on("home-v2:template-download-progress", t), () => i.removeListener("home-v2:template-download-progress", t);
    },
    onDemoProgress: (e) => {
      const t = (n, r) => e(r);
      return i.on("home-v2:demo-progress", t), () => i.removeListener("home-v2:demo-progress", t);
    },
    inspectDropped: async (e) => {
      var r;
      const t = ((r = a == null ? void 0 : a.getPathForFile) == null ? void 0 : r.call(a, e)) || "";
      if (!t) throw new Error(`请从${x}拖入本机 .motion 模板。`);
      const n = await o("motion:register-dropped-file", t);
      return o("home-v2:inspect-dropped", n.motionFile, n.motionRequestId);
    },
    activity: () => o("home-v2:activity"),
    collaborate: (e, t) => o("home-v2:collaborate", e, t),
    stop: (e) => o("home-v2:stop", e),
    undo: (e) => o("home-v2:undo", e),
    reorderExport: (e, t, n) => o("home-v2:export-reorder", e, t, n),
    onChanged: (e) => {
      const t = () => e();
      return i.on("home-v2:changed", t), () => i.removeListener("home-v2:changed", t);
    }
  },
  // .motion projects edited in the main window's editor (electron/motion-editor/film-bridge.ts)
  // c5 11-09: adu-motion app shot asks the page to get ready (a project's moment, nothing but the picture), then puts it back
  appShot: {
    onPrepare: (e) => {
      const t = (n, r) => e(r);
      return i.on("app-shot:prepare", t), () => {
        i.removeListener("app-shot:prepare", t);
      };
    },
    ready: (e, t) => o("app-shot:ready", e, t),
    // 23 11-14: the editor switched to another project while this shot was recorded
    switched: (e) => i.send("app-shot:switched", e),
    onDone: (e) => {
      const t = (n, r) => e(r);
      return i.on("app-shot:done", t), () => {
        i.removeListener("app-shot:done", t);
      };
    }
  },
  motionFilm: {
    aiBuild: (e, t) => o("motion-film:ai-build", e, t),
    privateAi: (e, t) => o("motion-film:private-ai", e, t),
    expertAccount: (e) => o("motion-film:expert-account", e),
    onExpertAccountChanged: (e) => {
      const t = (n, r) => e(r);
      return i.on("motion-film:expert-account-changed", t), () => i.removeListener("motion-film:expert-account-changed", t);
    },
    expertReviewFrames: (e, t) => o("motion-film:expert-review-frames", e, t),
    expertRoughCut: (e, t) => o("motion-film:expert-roughcut", e, t),
    // AD-08 G3 定制动效：第几段、确认积分、取消、恢复原段；段落代码只在主进程里
    customEffect: (e, t) => o("motion-film:custom-effect", e, t),
    expertChat: (e, t) => o("motion-film:expert-chat", e, t),
    // C11 code/1：模板专家改代码（工具在主进程执行；画面只在用户同意后随对话发给专家）
    expertCodeAvailable: (e) => o("motion-film:expert-code-available", e),
    expertCodeChat: (e, t) => o("motion-film:expert-code-chat", e, t),
    expertCodeTool: (e, t) => o("motion-film:expert-code-tool", e, t),
    expertCodeUndo: (e) => o("motion-film:expert-code-undo", e),
    expertCodeEnd: (e) => o("motion-film:expert-code-end", e),
    expertSettlements: (e, t) => o("motion-film:expert-settlements", e, t),
    expertOperation: (e, t) => o("motion-film:expert-operation", e, t),
    templateAssistant: (e, t) => o("motion-film:template-assistant", e, t),
    templateDirector: (e, t) => o("motion-film:template-director", e, t),
    /** 模板专家 (MotionGit, by the package's helper): status (free), a quote (free), then the plan for the agreed credits. */
    templateExpert: (e, t) => o("motion-film:template-expert", e, t),
    history: (e, t) => o("motion-film:history", e, t),
    undoHistory: (e, t, n) => o("motion-film:undo-history", e, t, n),
    referenceVersion: (e, t, n) => o("motion-film:version-reference", e, t, n),
    previewVersion: (e, t, n) => o("motion-film:preview-version", e, t, n),
    restoreVersion: (e, t, n = "restore") => o("motion-film:restore-version", e, t, n),
    versionFrames: (e, t, n) => o("motion-film:version-frames", e, t, n),
    versionText: (e, t, n) => o("motion-film:version-text", e, t, n),
    releaseVersion: (e, t) => o("motion-film:release-version", e, t),
    recordVersion: (e, t, n) => o("motion-film:record-version", e, t, n),
    // ADuDir: project-scoped media facts; no renderer-selected filesystem root.
    mediaReplacementInfo: (e, t, n, r) => o("motion-film:media-replacement-info", e, t, n, r),
    midFrame: (e, t, n) => o("motion-film:mid-frame", e, t, n),
    cancelMediaReplacementInfo: (e, t) => o("motion-film:media-replacement-cancel", e, t),
    matchingProject: (e, t) => o("motion-film:matching-project", e, t),
    captions: (e) => o("motion-film:captions", e),
    captionStyleSource: (e) => o("motion-film:caption-style-source", e),
    captionFonts: (e) => o("motion-film:caption-fonts", e),
    captionSource: (e, t) => o("motion-film:caption-source", e, t),
    voiced: (e, t) => o("motion-film:voiced", e, t),
    sourceControls: (e, t) => o("motion-film:source-controls", e, t),
    pageParams: (e, t) => o("motion-film:page-params", e, t),
    rules: (e) => o("motion-film:rules", e),
    answerAsk: (e, t, n) => o("motion-film:answer-ask", e, t, n),
    confirmExternalSpend: (e, t) => o("motion-film:confirm-external-spend", e, t),
    cues: (e) => o("motion-film:cues", e),
    assistantEdits: (e) => o("motion-film:assistant-edits", e),
    recordAssistantStep: (e, t) => o("motion-film:assistant-record", e, t),
    assistantEdit: (e, t) => o("motion-film:assistant-edit", e, t),
    assistantSealedUndo: (e, t) => o("motion-film:assistant-sealed-undo", e, t),
    pageSource: (e, t) => o("motion-film:page-source", e, t),
    pageScenes: (e, t) => o("motion-film:page-scenes", e, t),
    newTitle: (e, t, n) => o("motion-film:new-title", e, t, n),
    newEffect: (e, t, n) => o("motion-film:new-effect", e, t, n),
    // 用户 11-20: a web page that is not ours (an .html file or a folder with one) into the project as a page. The path is
    // the dropped or picked File's own (the page cannot name one); '' when it is not a real file of this computer.
    bringPage: (e, t, n) => o("motion-film:bring-page", e, (() => {
      var r;
      try {
        return ((r = a == null ? void 0 : a.getPathForFile) == null ? void 0 : r.call(a, t)) || "";
      } catch {
        return "";
      }
    })(), n === !0),
    newSticker: (e, t, n, r, s) => o("motion-film:new-sticker", e, t, n, r, s),
    newSound: (e, t, n, r) => o("motion-film:new-sound", e, t, n, r),
    freezeStill: (e, t, n) => o("motion-film:freeze-still", e, t, n),
    reverse: (e, t, n, r) => o("motion-film:reverse", e, t, n, r),
    voice: (e, t, n) => o("motion-film:voice", e, t, n),
    beauty: (e, t, n) => o("motion-film:beauty", e, t, n),
    onBeautyProgress: (e) => {
      const t = (n, r) => e(r);
      return i.on("motion-film:beauty-progress", t), () => {
        i.removeListener("motion-film:beauty-progress", t);
      };
    },
    fonts: (e, t) => o("motion-film:fonts", e, t),
    analysisInputs: (e) => o("motion-film:analysis-inputs", e),
    shots: (e, t) => o("motion-film:shots", e, t),
    // EP41 R3: ducking gains (data-adudir-duck) as the engine works them out
    ducks: (e, t) => o("motion-film:ducks", e, t),
    // ADuDir: renders of the stretches the preview plays late (the engine's preview-cache.mjs)
    previewRenders: (e, t) => o("motion-film:preview-renders", e, t),
    protectedRun: (e, t, n) => o("motion-film:protected-run", e, t, n),
    protectedInputs: (e) => o("motion-film:protected-inputs", e),
    /** The template's live preview page (helper preview session), shown over the monitor and driven per frame. */
    previewSession: (e, t) => o("motion-film:preview-session", e, t),
    protectedAdopt: (e) => o("motion-film:protected-adopt", e),
    protectedAdoptPage: (e, t) => o("motion-film:protected-adopt-page", e, t),
    exports: (e) => o("motion-film:exports", e),
    exportFolder: (e, t = !1) => o("motion-film:export-folder", e, t),
    exportStart: (e, t, n = !0, r) => o("motion-film:export-start", e, t, n, r ?? {}),
    exportOpen: (e, t) => o("motion-film:export-open", e, t),
    exportCancel: (e, t) => o("motion-film:export-cancel", e, t),
    exportReveal: (e, t) => o("motion-film:export-reveal", e, t),
    /** 用户 11-11: 导出时设计封面 (3:4 / 4:3) */
    coverAbilities: () => o("motion-film:cover-abilities"),
    /** 用户 11-16: MotionGit's prices (credits per unit), for 「约 N 积分」 */
    creditPrices: () => o("motion-film:credit-prices"),
    /** 总指挥 11-22（动效分档）: the default film motion tier for new projects */
    filmMotionDefault: () => o("motion-film:film-motion-default"),
    setFilmMotionDefault: (e) => o("motion-film:set-film-motion-default", e),
    coverDesign: (e, t) => o("motion-film:cover-design", e, t),
    coverPresenterFrames: (e, t) => o("motion-film:cover-presenter-frames", e, t),
    coverCancel: (e, t) => o("motion-film:cover-cancel", e, t),
    coverSave: (e, t) => o("motion-film:cover-save", e, t),
    coverReveal: (e) => o("motion-film:cover-reveal", e),
    /** C17 §5: 「保存为模板」 / 「上传到 MotionGit」 for a project with its own template/ */
    templateAuthor: {
      state: (e) => o("motion-film:template-author-state", e),
      features: () => o("motion-film:template-author-features"),
      save: (e) => o("motion-film:template-author-save", e),
      reveal: (e) => o("motion-film:template-author-reveal", e),
      pickCover: () => o("motion-film:template-author-pick-cover"),
      upload: (e, t) => o("motion-film:template-author-upload", e, t),
      cancel: (e) => o("motion-film:template-author-cancel", e),
      onProgress: (e) => {
        const t = (n, r) => e(r);
        return i.on("motion-film:template-author-progress", t), () => {
          i.removeListener("motion-film:template-author-progress", t);
        };
      }
    },
    exportCompatible: (e, t) => o("motion-film:export-compatible", e, t),
    pendingOpens: () => o("motion-film:open-requests"),
    ackOpen: (e) => o("motion-film:ack-open", e),
    onOpenRequest: (e) => {
      const t = (n, r) => e(r);
      return i.on("motion-film:open-request", t), () => i.removeListener("motion-film:open-request", t);
    },
    openSource: (e, t, n = "edit") => o("motion-film:open-source", e, t, n),
    openDialog: () => o("motion-film:open-dialog"),
    openFile: (e, t) => o("motion-film:open-file", e, t),
    /** 总指挥 11-22: a real copy of a film project (its own .motion) for 「复制项目」 */
    duplicateProject: (e) => o("motion-film:duplicate-project", e),
    /** the person's proper nouns for recognition, kept in the project too (.adudir-motion/asr-terms.txt) */
    setAsrTerms: (e, t) => o("motion-film:asr-terms", e, t),
    /** Put a personal template into the open project (no new project). Without a file, the main process asks for one. */
    attachTemplate: (e, t, n) => o("motion-film:attach-template", e, t, n),
    templateCover: (e) => o("motion-film:template-cover", e),
    /** 总指挥 11-20: whether the project's personal template has a newer version (MotionGit's free update, asked quietly) */
    templateUpdateCheck: (e) => o("motion-film:template-update-check", e),
    /** …and the project moved to it (timeline and materials kept; the unfinished plan and preview asked again) */
    updateTemplate: (e) => o("motion-film:update-template", e),
    /** 总指挥 11-20: the project's personal template removed (its production record kept aside), and put back */
    removeTemplate: (e) => o("motion-film:remove-template", e),
    undoRemoveTemplate: (e) => o("motion-film:undo-remove-template", e),
    /** C10：工程所用模板的名词表（terms 并进识别提示，heard 用于识别后纠错），没有为 null */
    templateGlossary: (e) => o("motion-film:template-glossary", e),
    /** AR-11：VLOG 工程里的专家对话（工具只有 adudir_vlog，在页面里执行） */
    vlogExpertChat: (e, t) => o("vlog:expert-chat", e, t),
    bindProject: (e, t, n) => o("motion-film:bind-project", e, t, n),
    newProject: (e, t) => o("motion-film:new", e, t),
    session: (e, t) => o("motion-film:session", e, t),
    reopenUnsaved: (e) => o("motion-film:reopen-unsaved", e),
    discardRecovered: (e) => o("motion-film:discard-recovered", e),
    unsavedWasProtected: (e) => o("motion-film:unsaved-was-protected", e),
    restartUnsaved: (e) => o("motion-film:restart-unsaved", e),
    keepCover: (e, t) => o("motion-film:keep-cover", e, t),
    coverPicture: (e) => o("motion-film:cover-picture", e),
    film: (e) => o("motion-film:film", e),
    edit: (e, t, n, r) => o("motion-film:edit", e, t, n, r),
    settings: (e) => o("motion-film:settings", e),
    setGuides: (e, t) => o("motion-film:set-guides", e, t),
    voiceScript: (e) => o("motion-film:voice-script", e),
    voiceScriptLine: (e, t) => o("motion-film:voice-script-line", e, t),
    voiceScriptSpeak: (e, t) => o("motion-film:voice-script-speak", e, t),
    files: (e) => o("motion-film:files", e),
    thumbnail: (e, t, n, r, s) => o("motion-film:thumbnail", e, t, n, r, s),
    bring: (e, t, n) => o("motion-film:bring", e, t, n),
    prepareMediaPath: (e, t) => o("motion-film:prepare-media-path", e, t),
    removeMedia: (e, t) => o("motion-film:remove-media", e, t),
    restoreMedia: (e, t) => o("motion-film:restore-media", e, t),
    watch: (e, t) => o("motion-film:watch", e, t),
    unwatch: (e, t) => o("motion-film:unwatch", e, t),
    save: (e, t, n) => o("motion-film:save", e, t === !0, n === !0),
    confirmLeave: (e) => o("motion-film:confirm-leave", e),
    confirmPreviewLeave: (e) => o("motion-film:confirm-preview-leave", e),
    close: (e, t) => o("motion-film:close", e, t),
    onEvent: (e) => _(e),
    /** ADuDir: a VLOG's plan made into a Motion film with a style template (the main process asks the backend for it). */
    newFromVlog: (e) => o("motion-film:new-from-vlog", e),
    /** ADuDir: a VLOG film's scene segments (null for any other film). */
    vlogScenes: (e) => o("motion-film:vlog-scenes", e),
    /** ADuDir C13: the expert's VLOG plan through MotionGit (status / quote / run / cancel). */
    vlogExpertPlan: (e) => o("vlog:expert-plan", e),
    vlogExpertSee: (e) => o("vlog:expert-see", e),
    /** ADuDir: footage a reopened project is missing: the person picks its folder; what was found is linked again. */
    relinkMedia: (e) => o("motion-film:relink-media", e),
    /* 用户 11-13: the project's reference folders (ref-folders-bridge.ts): ids and paths inside them only, never a path */
    refFolders: {
      list: (e) => o("motion-film:ref-list", e),
      add: (e) => o("motion-film:ref-add", e),
      update: (e, t, n) => o("motion-film:ref-update", e, t, n),
      remove: (e, t) => o("motion-film:ref-remove", e, t),
      relocate: (e, t) => o("motion-film:ref-relocate", e, t),
      browse: (e, t, n) => o("motion-film:ref-browse", e, t, n ?? ""),
      place: (e, t) => o("motion-film:ref-place", e, t)
    },
    /** ADuDir: the preview proxies every Motion project shares: { dir, files, bytes, limit }; emptied (+ cleared). */
    proxyStore: () => o("motion-film:proxy-store"),
    clearProxyStore: () => o("motion-film:proxy-store-clear"),
    /** ADuDir 阿杜接活：外部助手一键接入(先预览要改的行，确认后备份再写)与已连接助手管理。 */
    assistantGateway: (e, t) => o("assistant-gateway:invoke", e, t ?? {}),
    /** ADuDir 阿杜接活：当前 Motion 会话整片在某个节目时间的一帧(data:image，宽 ≤960)，给外部助手看画面。 */
    publicDemoText: (e, t, n) => o("motion-film:public-demo-text", e, t, n),
    lookFrame: (e, t) => o("motion-film:look-frame", e, t)
  }
});
//# sourceMappingURL=preload.js.map
