# ChatCut IPC 面（REA 静态提取）

来源：REA `analyze_javascript_application` 证据包

总计 **415** 条记录，**413** 个唯一通道。

方向分布：main.handle 309 / renderer.on 84 / main.on 22

## ipc (66)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `IPC_CHANNEL.appShell.applicationMenuChanged` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.checkoutReturn` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.closeWindow` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.focusApplicationMenu` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.getAppVersion` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.getApplicationMenu` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.getPreferredSystemLanguages` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.newProject` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.newProjectReady` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.openCheckout` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.openPricing` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.openSettings` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.openSkill` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.popupApplicationMenu` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.prepareRendererGone` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.prepareRendererGoneReady` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.quit` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.reload` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.requestHistory` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.requestReload` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.appShell.restart` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.setWindowContent` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.setWindowMinimumContentWidth` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.appShell.windowVisibilityChanged` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.audioProcessing.scope` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.fonts.add` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.fonts.changed` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.fonts.directory` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.fonts.findUnavailableFamilies` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.fonts.list` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.fonts.listSystemFamilies` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.fonts.refresh` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.fonts.remove` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.generationGuard.cancelled` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.generationGuard.request` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.installationHealth.event` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.installationHealth.getStatus` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.installationHealth.openManualDownload` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.installationHealth.repair` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.luts.add` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.luts.changed` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.luts.directory` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.luts.ensure` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.luts.list` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.luts.refresh` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.luts.remove` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.mediaPermissions.getStatus` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.mediaPermissions.openSystemSettings` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.mediaPermissions.requestAccess` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.screenCapture.getPermissionStatus` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.screenCapture.openSystemSettings` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.screenCapture.replySourceRequest` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.screenCapture.sourceRequest` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.screenCapture.sourceRequestExpired` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.exportSlow` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.fluxWarning` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.getSystemTelemetry` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.telemetry.gpuProcessGone` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.log` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.telemetry.mainEntry` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.mainEntryInactive` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.telemetry.mainEntryReady` | 1 | 0 | application-Buoe_VPC.js |
| `IPC_CHANNEL.telemetry.nativeHostFailure` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.playbackSessionFailure` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.rendererLifecycle` | 0 | 1 | index.mjs |
| `IPC_CHANNEL.telemetry.timelineMutationFailure` | 0 | 1 | index.mjs |

## assets (39)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `assets:add-file-to-fonts` | 1 | 0 | application-Buoe_VPC.js |
| `assets:bind-file-publication-bases` | 1 | 0 | application-Buoe_VPC.js |
| `assets:clone-local-sources` | 1 | 0 | application-Buoe_VPC.js |
| `assets:complete-prepared-file` | 1 | 0 | application-Buoe_VPC.js |
| `assets:delete-local-asset` | 1 | 0 | application-Buoe_VPC.js |
| `assets:describe-local-paths` | 1 | 0 | application-Buoe_VPC.js |
| `assets:ensure-local-source` | 1 | 0 | application-Buoe_VPC.js |
| `assets:file-copy-progress` | 0 | 1 | index.mjs |
| `assets:get-local-content-sha256` | 1 | 0 | application-Buoe_VPC.js |
| `assets:get-local-preview-url` | 1 | 0 | application-Buoe_VPC.js |
| `assets:hash-local-file` | 1 | 0 | application-Buoe_VPC.js |
| `assets:inspect-file-source` | 1 | 0 | application-Buoe_VPC.js |
| `assets:list-local-sources` | 1 | 0 | application-Buoe_VPC.js |
| `assets:list-materializing` | 1 | 0 | application-Buoe_VPC.js |
| `assets:local-read-error` | 0 | 1 | index.mjs |
| `assets:locator-changed` | 0 | 1 | index.mjs |
| `assets:materialization-progress` | 0 | 1 | index.mjs |
| `assets:persist-bytes` | 1 | 0 | application-Buoe_VPC.js |
| `assets:pick-local-file` | 1 | 0 | application-Buoe_VPC.js |
| `assets:pick-local-files` | 1 | 0 | application-Buoe_VPC.js |
| `assets:pick-local-paths` | 1 | 0 | application-Buoe_VPC.js |
| `assets:pin-file-source-history` | 1 | 0 | application-Buoe_VPC.js |
| `assets:probe-local-file` | 1 | 0 | application-Buoe_VPC.js |
| `assets:probe-local-media` | 1 | 0 | application-Buoe_VPC.js |
| `assets:purge-deletion` | 1 | 0 | application-Buoe_VPC.js |
| `assets:read-clipboard-local-paths` | 1 | 0 | application-Buoe_VPC.js |
| `assets:read-file-window` | 1 | 0 | application-Buoe_VPC.js |
| `assets:read-native-file-drag-metadata` | 1 | 0 | application-Buoe_VPC.js |
| `assets:release-file-source-history` | 1 | 0 | application-Buoe_VPC.js |
| `assets:resolve-local-source` | 1 | 0 | application-Buoe_VPC.js |
| `assets:restore-deletion` | 1 | 0 | application-Buoe_VPC.js |
| `assets:retain-file` | 1 | 0 | application-Buoe_VPC.js |
| `assets:retain-file-revision` | 1 | 0 | application-Buoe_VPC.js |
| `assets:save-file-copy` | 1 | 0 | application-Buoe_VPC.js |
| `assets:set-local-source-watch` | 1 | 0 | application-Buoe_VPC.js |
| `assets:stage-deletion` | 1 | 0 | application-Buoe_VPC.js |
| `assets:synchronize-project-files` | 1 | 0 | application-Buoe_VPC.js |
| `assets:validate-current-file` | 1 | 0 | application-Buoe_VPC.js |
| `assets:validate-prepared-file` | 1 | 0 | application-Buoe_VPC.js |

## file (26)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `file:abort-binary-write` | 1 | 0 | application-Buoe_VPC.js |
| `file:begin-binary-write` | 1 | 0 | application-Buoe_VPC.js |
| `file:chat-media-url` | 1 | 0 | application-Buoe_VPC.js |
| `file:collect-desktop-template` | 1 | 0 | application-Buoe_VPC.js |
| `file:copy-caption-template` | 1 | 0 | application-Buoe_VPC.js |
| `file:describe-chat-attachment` | 1 | 0 | application-Buoe_VPC.js |
| `file:describe-chat-path` | 1 | 0 | application-Buoe_VPC.js |
| `file:discard-desktop-template` | 1 | 0 | application-Buoe_VPC.js |
| `file:finish-binary-write` | 1 | 0 | application-Buoe_VPC.js |
| `file:install-desktop-template` | 1 | 0 | application-Buoe_VPC.js |
| `file:list-chat-folder` | 1 | 0 | application-Buoe_VPC.js |
| `file:materialize-code-asset-source` | 1 | 0 | application-Buoe_VPC.js |
| `file:materialize-motion-graphic-preview-source` | 1 | 0 | application-Buoe_VPC.js |
| `file:materialize-motion-graphic-source` | 1 | 0 | application-Buoe_VPC.js |
| `file:materialize-special-effects-motion-graphic` | 1 | 0 | application-Buoe_VPC.js |
| `file:materialize-spring-zoom-source` | 1 | 0 | application-Buoe_VPC.js |
| `file:open-path` | 1 | 0 | application-Buoe_VPC.js |
| `file:read-code-asset-source` | 1 | 0 | application-Buoe_VPC.js |
| `file:read-document` | 1 | 0 | application-Buoe_VPC.js |
| `file:resolve-chat-path` | 1 | 0 | application-Buoe_VPC.js |
| `file:reveal-in-folder` | 1 | 0 | application-Buoe_VPC.js |
| `file:save-url` | 1 | 0 | application-Buoe_VPC.js |
| `file:save-url-progress` | 0 | 1 | index.mjs |
| `file:validate-motion-graphic-edit` | 1 | 0 | application-Buoe_VPC.js |
| `file:write-binary-chunk` | 1 | 0 | application-Buoe_VPC.js |
| `file:write-text` | 1 | 0 | application-Buoe_VPC.js |

## mcp (24)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `mcp:auto-register-completed` | 0 | 1 | index.mjs |
| `mcp:connect-chatgpt` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:connect-claude-code` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:connect-hermes` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:connect-workbuddy` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:detect-installed-agents` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:disconnect-hermes` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:export-request` | 0 | 1 | index.mjs |
| `mcp:get-auto-register-result` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:get-chatgpt-connection` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:get-claude-code-connection` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:get-hermes-connection` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:get-workbuddy-connection` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:inspect-asset-capture-request` | 0 | 1 | index.mjs |
| `mcp:leave-project` | 0 | 1 | index.mjs |
| `mcp:list-integrations` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:local-tool-call-tracked` | 0 | 1 | index.mjs |
| `mcp:navigate-to-project` | 0 | 1 | index.mjs |
| `mcp:open-agent-chat` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:open-chatgpt-chat` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:open-workbuddy-connector` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:preview-timeline-frames-request` | 0 | 1 | index.mjs |
| `mcp:project-navigation-ready` | 1 | 0 | application-Buoe_VPC.js |
| `mcp:set-active-project` | 1 | 0 | application-Buoe_VPC.js |

## acp-agents (16)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `acp-agents:authenticate` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:close-home` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:detect-presence` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:elicitation-response` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:error` | 0 | 1 | index.mjs |
| `acp-agents:get-catalog` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:get-state` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:goal-control` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:magpie-models` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:open-elicitation-url` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:reopen-authentication` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:select` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:set-config-option` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:state` | 0 | 1 | index.mjs |
| `acp-agents:steer` | 1 | 0 | application-Buoe_VPC.js |
| `acp-agents:verify-authentication` | 1 | 0 | application-Buoe_VPC.js |

## auth (12)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `auth:desktop-login-mint` | 1 | 0 | application-Buoe_VPC.js |
| `auth:desktop-login-verify` | 1 | 0 | application-Buoe_VPC.js |
| `auth:dev-login` | 1 | 0 | application-Buoe_VPC.js |
| `auth:get-partnershare-dashboard` | 1 | 0 | application-Buoe_VPC.js |
| `auth:get-partnershare-portal` | 1 | 0 | application-Buoe_VPC.js |
| `auth:get-session` | 1 | 0 | application-Buoe_VPC.js |
| `auth:open-partnershare-portal` | 1 | 0 | application-Buoe_VPC.js |
| `auth:probe-google` | 1 | 0 | application-Buoe_VPC.js |
| `auth:refresh-jwt` | 1 | 0 | application-Buoe_VPC.js |
| `auth:session-changed` | 0 | 1 | index.mjs |
| `auth:sign-in` | 1 | 0 | application-Buoe_VPC.js |
| `auth:sign-out` | 1 | 0 | application-Buoe_VPC.js |

## project (11)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `project:chat:append` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:context` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:create` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:delete` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:execution-target:read` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:execution-target:set` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:list` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:read` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:reserve` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:select` | 1 | 0 | application-Buoe_VPC.js |
| `project:chat:update` | 1 | 0 | application-Buoe_VPC.js |

## renderer_timeline (11)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `RENDERER_TIMELINE_CHANNEL.assertProject` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.cacheAcquire` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.cacheRelease` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.cacheWritten` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.configuration` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.effectProgress` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.modelFilesCancel` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.modelFilesEnsure` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.mutationFailure` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.resolveAssetSource` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_TIMELINE_CHANNEL.visibility` | 0 | 1 | index.mjs |

## url-import (11)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `url-import:cancel` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:cancel-probe` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:changed` | 0 | 1 | index.mjs |
| `url-import:default-directory` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:dismiss` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:list` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:probe` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:retry` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:select-directory` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:start` | 1 | 0 | application-Buoe_VPC.js |
| `url-import:tracked` | 0 | 1 | index.mjs |

## (other) (10)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `PLUGIN_AGENTS_EVENT` | 0 | 1 | index.mjs |
| `PROJECT_PLUGINS_CHANGED` | 0 | 1 | index.mjs |
| `VOICE_WINDOW_POINTER_CHANGED` | 0 | 1 | index.mjs |
| `channel2` | 1 | 0 | application-Buoe_VPC.js |
| `lifecycle.queuedChannel` | 1 | 0 | application-Buoe_VPC.js |
| `lifecycle.shownChannel` | 1 | 0 | application-Buoe_VPC.js |
| `options.progressChannel` | 1 | 0 | application-Buoe_VPC.js |
| `options.replyChannel` | 2 | 0 | application-Buoe_VPC.js |
| `resetChannel` | 0 | 1 | index.mjs |
| `route.channel` | 1 | 0 | application-Buoe_VPC.js |

## jianying (10)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `JIANYING_CHANNELS.detect` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.detectRefresh` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.export` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.importDraft` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.importDraftFromFolder` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.listDrafts` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.open` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.scratchCreate` | 1 | 0 | application-Buoe_VPC.js |
| `JIANYING_CHANNELS.scratchDispose` | 1 | 0 | application-Buoe_VPC.js |
| `jianying:export-progress` | 0 | 1 | index.mjs |

## updater (10)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `updater:check-now` | 1 | 0 | application-Buoe_VPC.js |
| `updater:download-now` | 1 | 0 | application-Buoe_VPC.js |
| `updater:event` | 0 | 1 | index.mjs |
| `updater:install-now` | 1 | 0 | application-Buoe_VPC.js |
| `updater:install-on-quit` | 1 | 0 | application-Buoe_VPC.js |
| `updater:installation-guide` | 1 | 0 | application-Buoe_VPC.js |
| `updater:installation-location` | 1 | 0 | application-Buoe_VPC.js |
| `updater:move-to-applications` | 1 | 0 | application-Buoe_VPC.js |
| `updater:open-download-page` | 1 | 0 | application-Buoe_VPC.js |
| `updater:refresh` | 1 | 0 | application-Buoe_VPC.js |

## renderer_render (9)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `RENDERER_RENDER_CHANNEL.begin` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.cancel` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.configuration` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.end` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.publish` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.record` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.release` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.slowExport` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_RENDER_CHANNEL.telemetry` | 1 | 0 | application-Buoe_VPC.js |

## chatcut (8)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `chatcut:project:focus-open` | 1 | 0 | application-Buoe_VPC.js |
| `chatcut:project:open-in-window` | 1 | 0 | application-Buoe_VPC.js |
| `chatcut:project:prepare-open` | 1 | 0 | application-Buoe_VPC.js |
| `chatcut:schedule` | 1 | 0 | application-Buoe_VPC.js |
| `chatcut:schedule-claim-chat-run` | 1 | 0 | application-Buoe_VPC.js |
| `chatcut:schedule-prepare-open` | 1 | 0 | application-Buoe_VPC.js |
| `chatcut:schedule-run` | 1 | 0 | application-Buoe_VPC.js |
| `chatcut:skill-app:cancel` | 1 | 0 | application-Buoe_VPC.js |

## brand_kit (7)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `BRAND_KIT_CHANNELS.changed` | 0 | 1 | index.mjs |
| `BRAND_KIT_CHANNELS.get` | 1 | 0 | application-Buoe_VPC.js |
| `BRAND_KIT_CHANNELS.importFile` | 1 | 0 | application-Buoe_VPC.js |
| `BRAND_KIT_CHANNELS.list` | 1 | 0 | application-Buoe_VPC.js |
| `BRAND_KIT_CHANNELS.previewResource` | 1 | 0 | application-Buoe_VPC.js |
| `BRAND_KIT_CHANNELS.remove` | 1 | 0 | application-Buoe_VPC.js |
| `BRAND_KIT_CHANNELS.save` | 1 | 0 | application-Buoe_VPC.js |

## storage (7)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `storage:clear-token` | 1 | 0 | application-Buoe_VPC.js |
| `storage:get-auth-session` | 1 | 0 | application-Buoe_VPC.js |
| `storage:get-auth-tokens` | 1 | 0 | application-Buoe_VPC.js |
| `storage:get-token` | 1 | 0 | application-Buoe_VPC.js |
| `storage:set-auth-tokens` | 1 | 0 | application-Buoe_VPC.js |
| `storage:set-auth-user` | 1 | 0 | application-Buoe_VPC.js |
| `storage:set-token` | 1 | 0 | application-Buoe_VPC.js |

## window (7)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `window:close-canceled` | 0 | 1 | index.mjs |
| `window:full-screen-changed` | 0 | 1 | index.mjs |
| `window:is-full-screen` | 1 | 0 | application-Buoe_VPC.js |
| `window:minimized-changed` | 0 | 1 | index.mjs |
| `window:set-background-color` | 1 | 0 | application-Buoe_VPC.js |
| `window:set-full-screen` | 1 | 0 | application-Buoe_VPC.js |
| `window:set-locale` | 1 | 0 | application-Buoe_VPC.js |

## acquisition (6)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `acquisition:acknowledge` | 1 | 0 | application-Buoe_VPC.js |
| `acquisition:defer` | 1 | 0 | application-Buoe_VPC.js |
| `acquisition:discard` | 1 | 0 | application-Buoe_VPC.js |
| `acquisition:identity` | 1 | 0 | application-Buoe_VPC.js |
| `acquisition:installer-flush` | 1 | 0 | application-Buoe_VPC.js |
| `acquisition:pending` | 1 | 0 | application-Buoe_VPC.js |

## agent (6)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `agent:chat-history-updated` | 0 | 1 | index.mjs |
| `agent:event` | 0 | 1 | index.mjs |
| `agent:isolate-voice-request` | 0 | 1 | index.mjs |
| `agent:progress-wake-ready` | 0 | 1 | index.mjs |
| `agent:state` | 0 | 1 | index.mjs |
| `agent:terminated` | 0 | 1 | index.mjs |

## general_preferences (5)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `GENERAL_PREFERENCES_CHANNELS.boot` | 1 | 0 | application-Buoe_VPC.js |
| `GENERAL_PREFERENCES_CHANNELS.changed` | 0 | 1 | index.mjs |
| `GENERAL_PREFERENCES_CHANNELS.initialize` | 1 | 0 | application-Buoe_VPC.js |
| `GENERAL_PREFERENCES_CHANNELS.read` | 1 | 0 | application-Buoe_VPC.js |
| `GENERAL_PREFERENCES_CHANNELS.update` | 1 | 0 | application-Buoe_VPC.js |

## workspace_layout (5)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `WORKSPACE_LAYOUT_CHANNELS.changed` | 0 | 1 | index.mjs |
| `WORKSPACE_LAYOUT_CHANNELS.initialize` | 1 | 0 | application-Buoe_VPC.js |
| `WORKSPACE_LAYOUT_CHANNELS.listPresets` | 1 | 0 | application-Buoe_VPC.js |
| `WORKSPACE_LAYOUT_CHANNELS.read` | 1 | 0 | application-Buoe_VPC.js |
| `WORKSPACE_LAYOUT_CHANNELS.write` | 1 | 0 | application-Buoe_VPC.js |

## project_package (4)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `PROJECT_PACKAGE_CHANNELS.cancelEstimate` | 1 | 0 | application-Buoe_VPC.js |
| `PROJECT_PACKAGE_CHANNELS.estimate` | 1 | 0 | application-Buoe_VPC.js |
| `PROJECT_PACKAGE_CHANNELS.export` | 1 | 0 | application-Buoe_VPC.js |
| `PROJECT_PACKAGE_CHANNELS.import` | 1 | 0 | application-Buoe_VPC.js |

## shortcut_preferences (4)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SHORTCUT_PREFERENCES_CHANNELS.changed` | 0 | 1 | index.mjs |
| `SHORTCUT_PREFERENCES_CHANNELS.initialize` | 1 | 0 | application-Buoe_VPC.js |
| `SHORTCUT_PREFERENCES_CHANNELS.read` | 1 | 0 | application-Buoe_VPC.js |
| `SHORTCUT_PREFERENCES_CHANNELS.update` | 1 | 0 | application-Buoe_VPC.js |

## appearance (3)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `APPEARANCE_CHANNELS.boot` | 1 | 0 | application-Buoe_VPC.js |
| `APPEARANCE_CHANNELS.changed` | 0 | 1 | index.mjs |
| `APPEARANCE_CHANNELS.read` | 1 | 0 | application-Buoe_VPC.js |

## backend_connectivity (3)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `BACKEND_CONNECTIVITY_CHANNELS.getStatus` | 1 | 0 | application-Buoe_VPC.js |
| `BACKEND_CONNECTIVITY_CHANNELS.retry` | 1 | 0 | application-Buoe_VPC.js |
| `BACKEND_CONNECTIVITY_CHANNELS.status` | 0 | 1 | index.mjs |

## connectors (3)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| ``connectors:${channel2}`` | 1 | 0 | application-Buoe_VPC.js |
| ``connectors:media:${name}`` | 1 | 0 | application-Buoe_VPC.js |
| `connectors:authorization-changed` | 0 | 1 | index.mjs |

## desktop_compatibility (3)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_COMPATIBILITY_CHANNEL.checkNow` | 1 | 0 | application-Buoe_VPC.js |
| `DESKTOP_COMPATIBILITY_CHANNEL.event` | 0 | 1 | index.mjs |
| `DESKTOP_COMPATIBILITY_CHANNEL.getState` | 1 | 0 | application-Buoe_VPC.js |

## local_design_style (3)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_DESIGN_STYLE_CHANNELS.changed` | 0 | 1 | index.mjs |
| `LOCAL_DESIGN_STYLE_CHANNELS.get` | 1 | 0 | application-Buoe_VPC.js |
| `LOCAL_DESIGN_STYLE_CHANNELS.set` | 1 | 0 | application-Buoe_VPC.js |

## voice-tools (3)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `voice-tools:call` | 1 | 0 | application-Buoe_VPC.js |
| `voice-tools:close` | 1 | 0 | application-Buoe_VPC.js |
| `voice-tools:open` | 1 | 0 | application-Buoe_VPC.js |

## clip_tracking (2)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `CLIP_TRACKING_CHANNELS.finishPlanarAsset` | 1 | 0 | application-Buoe_VPC.js |
| `CLIP_TRACKING_CHANNELS.stagePlanarAsset` | 1 | 0 | application-Buoe_VPC.js |

## font (2)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `font:resolve` | 1 | 0 | application-Buoe_VPC.js |
| `font:resolve-preview` | 1 | 0 | application-Buoe_VPC.js |

## inference_preparation (2)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `INFERENCE_PREPARATION_CHANNELS.changed` | 0 | 1 | index.mjs |
| `INFERENCE_PREPARATION_CHANNELS.getState` | 1 | 0 | application-Buoe_VPC.js |

## render (2)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `render:check-disk-space` | 1 | 0 | application-Buoe_VPC.js |
| `render:reference-still` | 1 | 0 | application-Buoe_VPC.js |

## renderer_asset (2)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `RENDERER_ASSET_CHANNEL.closeMedia` | 0 | 1 | index.mjs |
| `RENDERER_ASSET_CHANNEL.retire` | 0 | 1 | index.mjs |

## renderer_native (2)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `RENDERER_NATIVE_CHANNEL.closeServices` | 1 | 0 | application-Buoe_VPC.js |
| `RENDERER_NATIVE_CHANNEL.initialization` | 1 | 0 | application-Buoe_VPC.js |

## scene_detection (2)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SCENE_DETECTION_CHANNELS.cancel` | 1 | 0 | application-Buoe_VPC.js |
| `SCENE_DETECTION_CHANNELS.detect` | 1 | 0 | application-Buoe_VPC.js |

## agent-skills (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `agent-skills:tracked` | 0 | 1 | index.mjs |

## asset-library (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `asset-library:tracked` | 0 | 1 | index.mjs |

## cancel_cloud_project_import (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `CANCEL_CLOUD_PROJECT_IMPORT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## cancel_local_project_deletion (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `CANCEL_LOCAL_PROJECT_DELETION_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## close_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `CLOSE_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## cloud_project_backup_snapshot (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `CLOUD_PROJECT_BACKUP_SNAPSHOT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## cloud_project_import_progress (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `CLOUD_PROJECT_IMPORT_PROGRESS_CHANNEL` | 0 | 1 | index.mjs |

## delete_local_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DELETE_LOCAL_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_generation_read (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_GENERATION_READ_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_generation_resume (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_GENERATION_RESUME_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_generation_save (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_GENERATION_SAVE_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_startup_monitor (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_STARTUP_MONITOR_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_transcription_cancel (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_TRANSCRIPTION_CANCEL_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_transcription_event (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_TRANSCRIPTION_EVENT_CHANNEL` | 0 | 1 | index.mjs |

## desktop_transcription_resume (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_TRANSCRIPTION_RESUME_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_transcription_start (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_TRANSCRIPTION_START_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## desktop_transcription_tracked (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_TRANSCRIPTION_TRACKED_CHANNEL` | 0 | 1 | index.mjs |

## desktop_user_files (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DESKTOP_USER_FILES_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## dialog (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `dialog:save` | 1 | 0 | application-Buoe_VPC.js |

## doctor_availability (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DOCTOR_AVAILABILITY_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## doctor_cancel (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DOCTOR_CANCEL_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## doctor_progress (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DOCTOR_PROGRESS_CHANNEL` | 1 | 1 | application-Buoe_VPC.js, index.mjs |

## doctor_recommendation (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DOCTOR_RECOMMENDATION_CHANNEL` | 0 | 1 | index.mjs |

## document (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `document:export` | 1 | 0 | application-Buoe_VPC.js |

## download_project_cover (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DOWNLOAD_PROJECT_COVER_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## duplicate_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `DUPLICATE_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## feedback_capture (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `FEEDBACK_CAPTURE_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## feedback_diagnostics (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `FEEDBACK_DIAGNOSTICS_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## forget_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `FORGET_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## get_project_path (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `GET_PROJECT_PATH_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## list_cloud_project_media (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LIST_CLOUD_PROJECT_MEDIA_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## local_project_backup_create (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_PROJECT_BACKUP_CREATE_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## local_project_backup_delete (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_PROJECT_BACKUP_DELETE_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## local_project_backup_list (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_PROJECT_BACKUP_LIST_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## local_project_backup_read (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_PROJECT_BACKUP_READ_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## local_project_backup_rename (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_PROJECT_BACKUP_RENAME_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## local_project_backup_restore (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_PROJECT_BACKUP_RESTORE_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## local_project_deletion_state (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCAL_PROJECT_DELETION_STATE_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## locate_project_path (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `LOCATE_PROJECT_PATH_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## materialize_cloud_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `MATERIALIZE_CLOUD_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## memory_project_tool_begin (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `MEMORY_PROJECT_TOOL_BEGIN_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## memory_project_tool_cancel (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `MEMORY_PROJECT_TOOL_CANCEL_CHANNEL` | 0 | 1 | index.mjs |

## memory_project_tool_ready (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `MEMORY_PROJECT_TOOL_READY_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## memory_project_tool_reply (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `MEMORY_PROJECT_TOOL_REPLY_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## memory_project_tool_request (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `MEMORY_PROJECT_TOOL_REQUEST_CHANNEL` | 0 | 1 | index.mjs |

## open_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `OPEN_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## plugin_agents (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `PLUGIN_AGENTS_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## plugin_native_tools (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `PLUGIN_NATIVE_TOOLS_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## project_cover_changed (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `PROJECT_COVER_CHANGED_CHANNEL` | 0 | 1 | index.mjs |

## project_plugins (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `PROJECT_PLUGINS_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## read_bundled_film_lut (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `READ_BUNDLED_FILM_LUT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## read_local_project_metadata (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `READ_LOCAL_PROJECT_METADATA_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## read_marked_frame (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `READ_MARKED_FRAME_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## register_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `REGISTER_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## rename_local_project (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `RENAME_LOCAL_PROJECT_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## resolve_project_path (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `RESOLVE_PROJECT_PATH_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## retry_cloud_project_media (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `RETRY_CLOUD_PROJECT_MEDIA_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## save_project_cover (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SAVE_PROJECT_COVER_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## schedule_changed (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SCHEDULE_CHANGED_CHANNEL` | 0 | 1 | index.mjs |

## schedule_chat_run (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SCHEDULE_CHAT_RUN_CHANNEL` | 0 | 1 | index.mjs |

## schedule_tracked (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SCHEDULE_TRACKED_CHANNEL` | 0 | 1 | index.mjs |

## schedule_tracking_ready (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SCHEDULE_TRACKING_READY_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## schedule_tracking_stop (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SCHEDULE_TRACKING_STOP_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## skill_app (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SKILL_APP_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## skill_workflow (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `SKILL_WORKFLOW_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## write_marked_frame (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `WRITE_MARKED_FRAME_CHANNEL` | 1 | 0 | application-Buoe_VPC.js |

## xml-export (1)

| 通道 | main | renderer | 文件 |
|---|---|---|---|
| `xml-export:convert-media` | 1 | 0 | application-Buoe_VPC.js |
