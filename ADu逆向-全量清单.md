# ADu Director 全量符号清单

- Python 模块 **577** 个
- 渲染引擎 ESM 模块 **164** 个
- HTTP 路由 **303** 条
- 类 **1125** 个，公开函数 **1381** 个

## 1. 后端路由总表

### `_routes/motion.py` — 63 条

| 方法 | 路径 |
|---|---|
| POST | `/align-words` |
| POST | `/assets/import` |
| POST | `/assets/import-library-sfx` |
| POST | `/audio/asset-info` |
| POST | `/audio/sfx` |
| POST | `/audio/sfx-review` |
| POST | `/bindings/collection` |
| POST | `/bindings/fonts` |
| POST | `/bindings/set` |
| POST | `/bindings/source-audio` |
| POST | `/bindings/video-edit` |
| POST | `/build` |
| POST | `/cancel` |
| GET | `/catalog` |
| POST | `/director` |
| POST | `/director/adopt` |
| POST | `/director/conversation/retry` |
| POST | `/director/undo` |
| POST | `/duplicate` |
| POST | `/edit-map/review` |
| POST | `/init-empty` |
| POST | `/media/video-info` |
| GET | `/media/{project_id}/{asset_id}` |
| POST | `/plan-draft` |
| POST | `/prepare-master` |
| POST | `/prepare-preview` |
| POST | `/presenter/adopt` |
| POST | `/presenter/prepare` |
| GET | `/presenter/providers` |
| POST | `/presenter/quote` |
| POST | `/preview/open` |
| GET | `/preview/{ticket}/{relative:path}` |
| POST | `/project/update` |
| GET | `/project/{project_id}` |
| POST | `/references/adopt` |
| POST | `/references/edit` |
| POST | `/references/intents` |
| POST | `/references/read` |
| POST | `/script` |
| POST | `/source/import` |
| POST | `/speech/adopt` |
| POST | `/speech/prepare` |
| POST | `/speech/quote` |
| GET | `/speech/voices` |
| POST | `/subtitles/import` |
| POST | `/takes/compare` |
| POST | `/takes/restore` |
| GET | `/takes/{project_id}/{run_id}/media` |
| POST | `/template-director/look` |
| POST | `/template-director/plan` |
| GET | `/template-director/prompts` |
| GET | `/template-director/rules` |
| POST | `/template-director/visual-review` |
| POST | `/template-director/voiceover` |
| POST | `/template-director/voiceover/quote` |
| POST | `/tracking/review` |
| POST | `/tracking/save` |
| POST | `/tracking/undo` |
| POST | `/transcribe` |
| POST | `/transcripts/adopt` |
| POST | `/validate` |
| GET | `/validate/{project_id}` |
| POST | `/word-alignments/adopt` |

### `_routes/popcut.py` — 56 条

| 方法 | 路径 |
|---|---|
| GET | `/autopolish/progress/{task_id}` |
| POST | `/autopolish/start` |
| POST | `/chat` |
| POST | `/chat` |
| POST | `/detect-aliases` |
| POST | `/detect-face` |
| POST | `/dubbing/auto-cast` |
| POST | `/dubbing/condense` |
| POST | `/dubbing/delete-audio` |
| POST | `/dubbing/extract` |
| POST | `/dubbing/extract-ambient` |
| GET | `/dubbing/pricing` |
| POST | `/dubbing/prune` |
| POST | `/dubbing/synthesize` |
| POST | `/dubbing/translate` |
| GET | `/dubbing/voice-preview` |
| GET | `/dubbing/voices` |
| POST | `/enhance-asset-description` |
| POST | `/extract-video` |
| POST | `/generate-asset-prompts` |
| POST | `/generate-shot-cards` |
| POST | `/image-gen` |
| POST | `/image-gen/redownload` |
| POST | `/image-save` |
| POST | `/lint-shots` |
| POST | `/optimize-prompt` |
| POST | `/parse-shot-list` |
| POST | `/pick-consistent-frame` |
| POST | `/production-check` |
| GET | `/prompt-presets` |
| POST | `/purge-project` |
| POST | `/purge-project/staged/discard` |
| POST | `/purge-project/staged/restore` |
| POST | `/readiness-shots` |
| POST | `/reference-video-v2/analyze` |
| POST | `/reference-video-v2/extract-frames` |
| POST | `/reference-video-v2/plan-shots` |
| POST | `/reference-video-v4/cancel/{task_id}` |
| POST | `/reference-video-v4/process` |
| GET | `/reference-video-v4/progress/{task_id}` |
| POST | `/reference-video-v4/start` |
| POST | `/reference-video/caption` |
| POST | `/reference-video/extract-bgm` |
| POST | `/reference-video/register-by-path` |
| POST | `/reference-video/segment` |
| POST | `/reference-video/upload` |
| POST | `/refine-asset-state-prompt` |
| POST | `/reset-project-assets` |
| POST | `/review` |
| POST | `/score-shots` |
| POST | `/validate-video-options` |
| POST | `/video-gen` |
| POST | `/video-gen/repair-downloads` |
| GET | `/video-gen/service-status` |
| GET | `/video-gen/status/{job_id}` |
| GET | `/voice-sample/{preset_id}` |

### `_routes/vlog.py` — 48 条

| 方法 | 路径 |
|---|---|
| POST | `/alt-cuts` |
| POST | `/analyze` |
| GET | `/asr-engines` |
| POST | `/audit` |
| POST | `/cancel-planning` |
| POST | `/cleanup` |
| GET | `/disk-projects` |
| POST | `/evaluation` |
| GET | `/evaluations` |
| POST | `/expert/digest` |
| POST | `/expert/plan` |
| POST | `/expert/plan-undo` |
| POST | `/expert/see-plan` |
| POST | `/expert/see-sheets` |
| POST | `/expert/visuals` |
| POST | `/export-markdown` |
| POST | `/film` |
| POST | `/get` |
| POST | `/get-or-create` |
| POST | `/music/clear` |
| POST | `/music/import` |
| POST | `/override-phrase` |
| POST | `/plan` |
| POST | `/regenerate-scene` |
| POST | `/register-clip` |
| POST | `/register-directory` |
| POST | `/remove-clip` |
| POST | `/replan-with-audit-feedback` |
| POST | `/retry-transcribe-clip` |
| POST | `/revoke-share` |
| GET | `/series` |
| POST | `/series` |
| DELETE | `/series/{series_id}` |
| POST | `/series/{series_id}` |
| POST | `/series/{series_id}/attach` |
| POST | `/series/{series_id}/detach` |
| POST | `/set-goal` |
| POST | `/share-script` |
| GET | `/styles` |
| GET | `/technique-library` |
| GET | `/template-library` |
| POST | `/transcribe-all` |
| POST | `/triage/decide` |
| POST | `/triage/run` |
| POST | `/update-scene` |
| GET | `/{project_id}/cover` |
| GET | `/{project_id}/plan-history` |
| GET | `/{project_id}/plan-history/{version_n}` |

### `_routes/subtitle.py` — 22 条

| 方法 | 路径 |
|---|---|
| POST | `/cancel` |
| POST | `/export` |
| GET | `/export/file` |
| POST | `/get` |
| POST | `/get-or-create` |
| POST | `/glossary/update` |
| POST | `/segment/delete` |
| POST | `/segment/lock` |
| POST | `/segment/merge` |
| POST | `/segment/restore` |
| POST | `/segment/source-review` |
| POST | `/segment/split` |
| POST | `/segment/update` |
| POST | `/set-primary-language` |
| POST | `/style/update` |
| POST | `/timing/shift` |
| POST | `/transcribe` |
| POST | `/transcribe/estimate` |
| POST | `/translate` |
| POST | `/translate/estimate` |
| POST | `/upload-source` |
| GET | `/{project_id}/cover` |

### `_routes/creation_sessions.py` — 18 条

| 方法 | 路径 |
|---|---|
| GET | `/by-project/{project_id}` |
| GET | `/by-project/{project_id}/conversation-archive` |
| POST | `/by-project/{project_id}/conversation-archive` |
| POST | `/by-project/{project_id}/ensure` |
| POST | `/by-project/{project_id}/exchanges` |
| POST | `/by-project/{project_id}/message-artifacts` |
| POST | `/execution-policy` |
| GET | `/search` |
| GET | `/{session_id}` |
| POST | `/{session_id}/discussion` |
| POST | `/{session_id}/discussion/confirm` |
| GET | `/{session_id}/history` |
| POST | `/{session_id}/home-intent` |
| POST | `/{session_id}/motion/launch` |
| POST | `/{session_id}/motion/prepare` |
| POST | `/{session_id}/translation/launch` |
| POST | `/{session_id}/translation/materialize` |
| POST | `/{session_id}/translation/prepare` |

### `_routes/assistant_gateway.py` — 14 条

| 方法 | 路径 |
|---|---|
| POST | `/agent/hello` |
| POST | `/agent/jobs` |
| POST | `/agent/jobs/{job_id}/report` |
| POST | `/agent/ops` |
| GET | `/agent/ops/{op_id}` |
| POST | `/manage/decide` |
| POST | `/manage/forget` |
| POST | `/manage/jobs/{job_id}/close` |
| GET | `/manage/overview` |
| POST | `/manage/paste/jobs` |
| POST | `/manage/paste/jobs/{job_id}/report` |
| POST | `/manage/paste/ops` |
| GET | `/manage/paste/ops/{op_id}` |
| GET | `/manage/pending` |

### `_routes/bgm_library.py` — 13 条

| 方法 | 路径 |
|---|---|
| DELETE | `/entry/{entry_id}` |
| PATCH | `/entry/{entry_id}` |
| GET | `/file/{entry_id}` |
| POST | `/import-folder` |
| POST | `/import-online` |
| POST | `/import-pack` |
| GET | `/list` |
| GET | `/prepare/{entry_id}` |
| POST | `/prepare/{entry_id}` |
| POST | `/rebuild` |
| GET | `/resolve/{entry_id}` |
| GET | `/seed-packs` |
| POST | `/upload` |

### `_routes/timeline_ai.py` — 12 条

| 方法 | 路径 |
|---|---|
| GET | `/asr-route` |
| POST | `/cancel-subtitles` |
| POST | `/compute-duck` |
| POST | `/detect-bpm` |
| POST | `/finishing-plan` |
| POST | `/finishing/loudness-scan` |
| POST | `/finishing/near-dup-scan` |
| POST | `/finishing/silence-scan` |
| POST | `/generate-subtitles` |
| POST | `/recommend-bgm` |
| POST | `/recommend-sfx` |
| POST | `/scan-quality` |

### `_routes/sfx_library.py` — 11 条

| 方法 | 路径 |
|---|---|
| POST | `/auto-cues` |
| DELETE | `/entry/{entry_id}` |
| PATCH | `/entry/{entry_id}` |
| GET | `/file/{entry_id}` |
| GET | `/list` |
| GET | `/packs` |
| POST | `/packs/{pack_id}/cancel` |
| POST | `/packs/{pack_id}/download` |
| GET | `/resolve/{entry_id}` |
| POST | `/search` |
| POST | `/upload` |

### `_routes/project_bridge.py` — 7 条

| 方法 | 路径 |
|---|---|
| POST | `/apply` |
| POST | `/lint` |
| POST | `/ops` |
| GET | `/ops/pending` |
| GET | `/ops/{op_id}` |
| GET | `/ops/{op_id}/media-import-source` |
| POST | `/ops/{op_id}/result` |

### `_routes/agent_session.py` — 5 条

| 方法 | 路径 |
|---|---|
| POST | `/begin` |
| GET | `/current` |
| POST | `/end` |
| POST | `/force-release` |
| POST | `/progress` |

### `_routes/production_runs.py` — 5 条

| 方法 | 路径 |
|---|---|
| POST | `/screenplay-assets/start` |
| POST | `/screenplay-video/start` |
| POST | `/timeline-subtitles/{run_id}/complete` |
| POST | `/timeline-subtitles/{run_id}/fail` |
| GET | `/{run_id}` |

### `_routes/reference_video.py` — 5 条

| 方法 | 路径 |
|---|---|
| GET | `/extension` |
| GET | `/jobs` |
| POST | `/jobs` |
| GET | `/jobs/{run_id}` |
| POST | `/jobs/{run_id}/cancel` |

### `_routes/beauty.py` — 3 条

| 方法 | 路径 |
|---|---|
| GET | `/jobs/{job_id}` |
| POST | `/jobs/{job_id}/cancel` |
| POST | `/start` |

### `_routes/health.py` — 3 条

| 方法 | 路径 |
|---|---|
| POST | `/api/system/opened-project-folders` |
| POST | `/api/system/shutdown` |
| GET | `/health` |

### `_routes/llm.py` — 3 条

| 方法 | 路径 |
|---|---|
| GET | `/connection` |
| POST | `/connection/test` |
| GET | `/models` |

### `_routes/motion_director_runs.py` — 3 条

| 方法 | 路径 |
|---|---|
| POST | `/recover` |
| POST | `/start` |
| POST | `/{run_id}/record` |

### `generate_api_docs.py` — 2 条

| 方法 | 路径 |
|---|---|
| GET | `/path` |
| POST | `/path` |

### `_routes/project_status.py` — 2 条

| 方法 | 路径 |
|---|---|
| POST | `/batch` |
| GET | `/disk-manifests` |

### `_routes/settings.py` — 2 条

| 方法 | 路径 |
|---|---|
| GET | `/settings` |
| POST | `/settings` |

### `_routes/tasks.py` — 2 条

| 方法 | 路径 |
|---|---|
| GET | `/tasks/active` |
| GET | `/tasks/recent` |

### `_routes/auth.py` — 1 条

| 方法 | 路径 |
|---|---|
| POST | `/set-user-token` |

### `_routes/covers.py` — 1 条

| 方法 | 路径 |
|---|---|
| POST | `/batch` |

### `_routes/prompt_optimize.py` — 1 条

| 方法 | 路径 |
|---|---|
| POST | `/prompt/optimize` |

### `_routes/tts_preview.py` — 1 条

| 方法 | 路径 |
|---|---|
| POST | `/tts-preview` |

## 2. 模块索引（按目录）

### `(root)` — 16 模块 / 4,454 行

- **`adudir_server.py`** (201 行) — FastAPI composition root for the ADuDir backend server.
- **`api_types.py`** (261 行) — Pydantic request/response models for adudir_server.
  - 类：CloudCapabilityError、CloudCapabilitiesHealth、HealthResponse、OptimizePromptRequest、OptimizePromptResponse、AgentSessionEntry、AgentSessionBeginRequest、AgentSessionBeginResponse …共28
- **`app_factory.py`** (316 行) — FastAPI app factory decoupled from runtime bootstrap side effects.
- **`app_handler.py`** (2142 行) — Application state composition root and dependency wiring.
  - 类：AppHandler、ServiceBundle
- **`desktop_cors.py`** (30 行) — Trusted desktop launcher origin, independent of request input.
- **`desktop_lifetime.py`** (146 行) — 后端的生命期跟随启动它的桌面主进程。 桌面主进程启动后端时把自己的 PID 放在 ADUDIR_PARENT_PID 里。主进程崩溃或被强杀（任务管理器、覆盖安装）时来不及 结束后端，后端和它启动的 ffmpeg、git、辅助 Python 就会一直留着，占着安装目录里的程序，下次覆盖安装也关不掉它们。 所以后端自己： - 开一个守护线程等主进程退出，等到就立即退出。Windows 上用 OpenProcess + WaitForSin
- **`file_urls.py`** (54 行) — Windows-adapt 11-15: a file:// URL as a local path, on Windows as well. The POSIX ways this backend has always used (`unquote(urlparse(u).path)`, `u.removeprefix("file://")` …) give `\C:\x.png` or keep the drive as a URL
- **`gemini_client_factory.py`** (47 行) — 统一的 Gemini (google-genai) 客户端构造入口。 全后端所有 ``genai.Client(...)`` 都应经此工厂构造，收口原先散落 12 处的重复构造 （见 docs/TECH_STACK_STANDARDS.md §2.4 / docs/TECH_STACK_UNIFICATION_PLAN.md Phase 1）。 一处改动（超时 / base_url 处理 / 重试包装）即全后端生效。 冷启动优化：``g
- **`gemini_endpoint.py`** (74 行) — Centralized Gemini API endpoint configuration. All Gemini-bound HTTP calls in the backend route through ``BASE_URL`` defined here, so a single env var (``GEMINI_BASE_URL``) can swap the upstream — e.g. point at a self-ho
- **`generate_api_docs.py`** (603 行) — Scan FastAPI route files and generate an HTML API endpoint reference. Usage: python generate_api_docs.py Outputs: generated/api_docs_<commit-sha>_<timestamp>.html
- **`generate_voice_samples.py`** (299 行) — Generate voice sample MP3 files via Volcengine 大模型 TTS 2.0 (V3). Why Volcengine instead of edge-tts: the app synthesizes narration via Volcengine at runtime. Generating previews with a *different* engine (edge-tts) meant
- **`logging_policy.py`** (78 行) — Centralized logging policy for request and background exception paths.
  - 类：QuerySecretFilter
- **`runtime_identity.py`** (23 行) — Boot-scoped identities for the local desktop/backend runtime. These values are diagnostic and routing identifiers only. They are not credentials and must never be used as authorization tokens.
- **`user_token.py`** (88 行) — Current end-user JWT for Gemini relay auth. The Cloudflare Gemini relay (relay.openaicut.com) requires a valid ``user_access`` JWT issued by admin-panel for every request. The Worker verifies the JWT, identifies the user
  - 类：NotAuthenticatedError、SessionChangedError
- **`vendor_wording.py`** (51 行) — D1 (02 11-12): what the person reads never names the company or model behind our own services. The services keep their own wording in logs (``logging_policy``); what goes back to the app as an error is said by what it do
- **`windows_console.py`** (41 行) — Windows-adapt 11-15: the backend's own child processes open no console window. Electron starts the backend hidden and without a console (windowsHide), so on Windows every console program the backend starts (ffmpeg, ffpro

### `_routes` — 29 模块 / 10,595 行

- **`_routes/__init__.py`** (0 行) — （无说明）
- **`_routes/_admin_guard.py`** (17 行) — Admin token guard for privileged settings mutations.
- **`_routes/_errors.py`** (27 行) — Typed HTTP error for route functions.
  - 类：HTTPError
- **`_routes/_tier1_gate.py`** (44 行) — Shared dependency: gate tier-1 routes on background-init completion. Tier-1 handlers (popcut / voiceover / subtitle / vlog / director) are constructed by a daemon thread spawned at AppHandler boot — Electron sees "Server
- **`_routes/agent_session.py`** (63 行) — Routes for /api/agent-session —— Agent 驾驶模式(CLI 接管 + 界面实时可视化)。 agent 侧:POST begin(上锁)→ 逐步 POST progress(上报+心跳)→ POST end(交还)。 renderer 侧:GET current 轮询(接管遮罩的数据源);POST force-release 用户逃生舱。 状态机与安全闸(心跳超时自动解锁/单会话)见 handlers/
- **`_routes/assistant_gateway.py`** (155 行) — Routes for /api/assistant-gateway —— 阿杜接活入口。 agent/* 外部助手(持接活令牌；中间件只放行此前缀)：hello / ops / jobs。 manage/* App 自己(主令牌)：查看已连接助手、移除授权；manage/paste/* 粘贴派活(App 代聊天助手投递)。 业务实现见 handlers/assistant_gateway_handler.py。
  - 类：AssistantHelloRequest、AssistantOpRequest、AssistantJobStartRequest、AssistantJobReportRequest、AssistantForgetRequest、AssistantDecideRequest、PasteJobStartRequest、PasteOpRequest
- **`_routes/auth.py`** (63 行) — Auth state plumbing — receives the current end-user JWT from Electron. Electron main calls ``POST /auth/set-user-token`` whenever the frontend ``AuthContext`` reports a login / logout / token refresh. Python stores the t
  - 类：SetUserTokenRequest
- **`_routes/beauty.py`** (60 行) — 美颜 routes (用户 11-12): a clip's picture retouched into a new file, as a job the desktop asks after. POST /api/beauty/start — {input_path, output_path, smooth, white, slim, eyes} → {job} GET /api/beauty/jobs/{id} — {state,
  - 类：BeautyStart
- **`_routes/bgm_library.py`** (629 行) — BGM 音乐库管理路由 — list / upload / patch / delete / file stream. 跟 timeline_ai 路由是分开的: • timeline_ai 关心"算法和推荐",输入是字幕/上下文,输出是推荐排序 • 本文件关心"库的 CRUD",输入是 mp3 文件/元数据,输出是 catalog entries 前端 BGM 库管理 UI 调本路由,推荐路由(timeline_ai)从库 servi
  - 类：BgmLibraryEntryDto、ListLibraryResponse、LocalBgmPathResponse、UpdateEntryRequest、RebuildLibraryResponse、BgmPrepareState、ImportPackRequest、ImportTrackResult …共12
- **`_routes/covers.py`** (70 行) — Batch project-cover lookup. Home loads up to ~50 project tiles in one page. Pre-batch, each tile fired its own ``GET /api/{voiceover|subtitle|vlog}/{id}/cover`` request — N round trips, all serialized behind the browser'
  - 类：CoverRequestEntry、CoversBatchRequest、CoversBatchResponse
- **`_routes/creation_sessions.py`** (575 行) — Thin HTTP boundary for durable AI-native creation sessions.
  - 类：PrepareMotionSessionRequest、LaunchMotionSessionRequest、CreateCreationSessionRequest、CreationSessionResponse、CreationSessionListResponse、ProjectConversationArchive、CaptureHomeIntentRequest、DiscussHomeCreationRequest …共19
- **`_routes/health.py`** (49 行) — Route handlers for /health and the desktop's system calls.
  - 类：OpenedProjectFoldersRequest
- **`_routes/humanize.py`** (98 行) — v2.1 §D-1 — Humanizer HTTP 路由 (字幕 / 文案 通用)。 后端 humanizer service 已 ship（v2.1 §B-6），voiceover.plan() 内部直调。 本路由把 service 暴露 HTTP 让 SubtitleGenerationModal / 翻译助手 / 任意 modal 都能从前端直接调，不依赖具体 handler。 单 endpoint: POST /api/hum
  - 类：HumanizeRequest、HumanizeResult、HumanizeResponse
- **`_routes/llm.py`** (111 行) — ``GET /api/llm/models`` — list LLM models the backend can actually serve. The frontend uses this to render the unified ``<LLMModelPicker>`` without hard-coding a second copy of the catalog. Each entry includes routing in
  - 类：LLMModelEntry、LLMModelsResponse、TestGPTConnectionRequest
- **`_routes/motion.py`** (828 行) — Thin authenticated HTTP boundary for independent Motion projects.
  - 类：Request、InitRequest、RevisionRequest、UpdateRequest、PlanRequest、ImportRequest、BindingRequest、CollectionBindingRequest …共41
- **`_routes/motion_director_runs.py`** (46 行) — Desktop-authenticated Motion director receipts; no model or render execution.
- **`_routes/popcut.py`** (3537 行) — PopCut API routes – thin plumbing only.
  - 类：PopcutChatMessagePayload、PopcutWorkspaceContextPayload、PopcutChatRequest、PopcutChatResponse、PopcutImageGenRequest、PopcutImageGenResponse、PopcutAssetEntry、PopcutGenerateAssetPromptsRequest …共136
- **`_routes/production_runs.py`** (197 行) — v2.1 §8 — ProductionRun 读端路由（追踪 / 历史 / artifact 浏览）+ 短剧 / 时间线字幕任务账本。 读：前端 Artifact Center 抽屉 GET 这里拉数据，按 project_id 过滤本工程的 run + artifact。 注意：production_runs 持久化已接（state/production_run_state.py:persist_run）。
  - 类：ProductionRunListResponse、StartScreenplayVideoRunRequest、StartScreenplayVideoRunResponse、ScreenplayAssetRunTarget、StartScreenplayAssetRunRequest、StartScreenplayAssetRunResponse、CompleteTimelineSubtitleRunRequest、FailTimelineSubtitleRunRequest …共9
- **`_routes/project_bridge.py`** (105 行) — Routes for /api/project-bridge —— 阿杜导演 live bridge(agent ⇄ app 打磨信箱)。 agent 侧:POST ops 投递(dump/plan)→ GET ops/{id} 轮询结果。 renderer 侧:GET ops/pending 轮询取活 → 本地执行 → POST ops/{id}/result 回填; apply/lint 是无状态计算(popcut 由 render
- **`_routes/project_status.py`** (140 行) — Batch project-status badges for Home tiles (S1 · 项目列表进度徽章). Home renders up to ~50 tiles; screenplay/video-editing progress is computed client-side from the frontend-held project JSON, but voiceover / translation / vlog 
  - 类：StatusRequestEntry、StatusBatchRequest、ProjectBadge、StatusBatchResponse、ManifestMediaRefResponse、ProjectManifestResponse、ProjectDiscoveryIssueResponse、ProjectManifestDiscoveryResponse
- **`_routes/prompt_optimize.py`** (19 行) — Route handler for /api/prompt/optimize — rewrite a prompt per an instruction.
- **`_routes/reference_video.py`** (62 行) — Optional reference-video extension and preparation endpoints.
  - 类：ReferenceStart
- **`_routes/settings.py`** (61 行) — Route handlers for GET/POST /api/settings.
- **`_routes/sfx_library.py`** (439 行) — SFX 音效库管理路由 — list / upload / patch / delete / file stream。 镜像 bgm_library.py 结构，差异： • mood_tags / style → category + tags • bpm 字段去掉（SFX 无 BPM 概念） • 单独 prefix ``/api/sfx-library`` — 跟 BGM 库独立 CRUD 前端 SfxLibraryModal 调本路
  - 类：SfxLibraryEntryDto、ListLibraryResponse、LocalSfxPathResponse、UpdateEntryRequest、SearchSfxRequest、SfxSearchHit、SearchSfxResponse、AutoCuesRequest …共12
- **`_routes/subtitle.py`** (710 行) — Subtitle Studio (翻译助手) API routes — upload / transcribe / translate / edit / export.
  - 类：SubtitleProjectIdRequest、SubtitleGlossaryRequest、SubtitleTranscribeRequest、SubtitleSetPrimaryRequest、SubtitleTranslateRequest、SubtitleTranslateEstimateRequest、SubtitleSegmentRestoreRequest、SubtitleSegmentEditRequest …共16
- **`_routes/tasks.py`** (116 行) — Route for the global 「进行中」panel — GET /api/tasks/active.
- **`_routes/timeline_ai.py`** (1126 行) — Routes for FinishingStudio AI capabilities (Phase 2+).
  - 类：TimelineClipPayload、GenerateSubtitlesRequest、SubtitleWordDto、SubtitleEntryDto、ClipSubtitlesDto、GenerateSubtitlesResponse、CancelSubtitlesRequest、BgmCatalogEntryDto …共44
- **`_routes/tts_preview.py`** (100 行) — TTS preview for the AI 实验室 and the voice pickers (``/api/voiceover/tts-preview``). The only route kept from the removed 口播 (voiceover) module on 11-14; the path is unchanged so the renderer callers (PromptVoiceGenerator,
  - 类：VoiceoverTtsPreviewRequest
- **`_routes/vlog.py`** (1148 行) — VLOG 工坊 API routes — thin plumbing over ``VlogHandler``. Endpoint shape mirrors ``_routes/subtitle.py``: every mutation returns the full ``VlogProject`` as a dict (asdict) so the frontend has one authoritative snapshot p
  - 类：VlogProjectIdRequest、VlogRegisterClipRequest、VlogRegisterDirectoryRequest、VlogRemoveClipRequest、VlogGoalUpdateRequest、VlogAltCutsRequest、VlogPlanningCancelRequest、VlogUpdateSceneRequest …共25

### `cli` — 16 模块 / 4,508 行

- **`cli/__init__.py`** (11 行) — 阿杜导演 CLI —— GUI 之外的第二个前端。 后端 246 个 HTTP 端点早已是完整 API；本包是一个**薄客户端**：解析参数 → 经 transport 打端点 → 渲染结果。业务逻辑全在后端，CLI 不含业务逻辑。 两种 transport(见 cli/transport.py）： - --server <url> 连运行中的后端(干活/生产/远程) - --embedded 内嵌起一个 app，用完即拆(测试/CI/
- **`cli/__main__.py`** (347 行) — ``adudir`` CLI 入口 —— 薄客户端：解析参数 → 经 transport 打端点 → 渲染。 用法： # 列全部能力(自发现，不用背端点) python -m cli --embedded endpoints # 干活:连运行中的后端 python -m cli --server http://127.0.0.1:8000 --token $TOK call POST /api/timeline-ai/detect-bp
- **`cli/agent_session.py`** (95 行) — Agent 驾驶模式的 CLI 侧 —— 会话生命周期。 adudir --server … session begin --note "给你的工程做 5 处优化" adudir --server … session note "第 2 步" # 逐步上报进度 adudir --server … session end --summary "完成" 整个过程界面持续锁定、进度流持续滚动,结束才交还控制权。 心跳:后端 25s 无上报自动
- **`cli/assistant_contract.py`** (181 行) — 阿杜接活合同(给外部助手读的工程操作说明)。 本文件由 frontend/lib/assistant-gateway/contract.vtest.ts 从 contracts/adu-jobs/contract.md 与时间线操作注册表生成，请勿手改。 安装包与热更新只打包 backend 的 *.py，所以合同以 Python 模块分发。
- **`cli/assistant_job.py`** (245 行) — 阿杜接活 · 命令行：``adu-motion job <动作> …``。 给能跑命令、不方便接 MCP 的助手(终端里的写代码助手、脚本)。与 MCP 走**同一套工具**：本模块在进程内 建好 build_assistant_mcp 的服务，再按动作调用对应工具，所以合同、校验、授权、工单盖章与 MCP 完全一致。 · 身份：``--as <名字>`` 或环境变量 ADUDIR_MCP_CLIENT(只用于显示与记住授权)，默认「命
  - 类：_Usage
- **`cli/assistant_mcp.py`** (731 行) — 阿杜接活 MCP —— 让 Claude Desktop / Claude Code / Codex / Cursor 等外部助手给阿杜派活。 和 cli/mcp_server.py 的区别： · 不持 App 主令牌。每次调用读取 App 写在私有目录的 runtime.json(本机地址 + 接活令牌)， App 重启换了端口和令牌也能接上；App 没开时工具直接说「阿杜没在运行」。 · 只能走 /api/assistant-gat
  - 类：_Reply、GatewayClient、_ToolError
- **`cli/commands.py`** (62 行) — 高频路径友好子命令 —— `call` 的糖衣。 `call` 已能打任意端点；这里只为最常用的诊断/概览动作提供更短的入口。新增友好命令往 ``FRIENDLY`` 加一条即可。长尾端点继续用 `call` + `endpoints`(见 __main__.py)。
- **`cli/mcp_server.py`** (491 行) — ADuDir MCP server —— 把整个 app 暴露给外部 agent(Claude Code / Cursor / Codex)。 同一套能力层(HTTP 端点 + 时间线 op 信箱)同时喂内置 copilot 与外部 coding agent,零重复实现。本模块只是 cli transport 之上的薄壳 —— MCP 工具 ≈ CLI 动词的 stdio 化。 启动(注册进 Claude Code): # 令牌通过 A
- **`cli/motion_edit_origin.py`** (40 行) — Local ACP provenance, added by the MCP process rather than model tool arguments.
- **`cli/project.py`** (342 行) — ``adudir project`` 动词族 —— 外部 agent 深度打磨 .adudir 工程的文件路径。 与 live bridge(/api/project-bridge)共用同一套引擎(popcut.polish_plan + popcut.seedance_lint),语义零分叉;区别只在数据通路:这里离线读写 .adudir 文件, bridge 在线作用于运行中 app 的工程。 adudir project dump
- **`cli/schema_digest.py`** (117 行) — 模板合同 JSON Schema → 给助手读的字段摘要(阿杜接活)。 模板的公开 schema 往往几十万字符(motion-kit 约 20 万)，助手按 12000 字一页翻要十几次， 既费额度又慢。这里把它压成缩进的字段清单：路径、类型/可选值、必填、范围、一句话说明。 · oneOf/anyOf 的各分支(如 segments 的每种 control)共有的字段只列一次(「每种都有」)； · 重复的说明只在第一次出现时写； ·
  - 类：_Digest
- **`cli/screenplay_video_bridge.py`** (93 行) — ``adudir screenplay-video``：经 live bridge 描述/提交一个短剧镜头。 逐镜生产刻意不提供 batch：agent 必须 ``describe → generate-one --wait-complete``， 检查本镜成片后才提交下一镜。renderer 复用 ScreenplayVideoGen 的真实提示词、素材、 音色、计费和 ProjectContext 回写通路，CLI 不复制业务逻辑。
- **`cli/timeline_bridge.py`** (174 行) — P3 — `adudir timeline`:agent 直驱剪辑时间线(经 project-bridge 信箱)。 流程:POST /api/project-bridge/ops 投递 → 轮询 GET /ops/{id} 到 done/error。 执行端是 FinishingStudio 注册的 dispatchOp 管道(白名单/undo/revision 全生效), 所以需要 app 正在运行且打开了成片工坊;离线只读分析请用
- **`cli/transport.py`** (72 行) — 统一 transport —— 让同一套 CLI 命令既能连真服务器，又能内嵌起 app。 地基事实(实测)：starlette 的 ``TestClient`` 是 ``httpx.Client`` 的子类，二者 ``.get/.post/.request(path, json=) → .status_code/.json()`` 完全同构。所以命令代码 对一个 httpx 同构 client 编程即可，与后端在哪无关。 with t
- **`cli/verify.py`** (1433 行) — ``adudir verify <feature>`` —— 把"打端点"升级成"打端点 + 断言契约 + exit code"。 这是 docs/LLM_FEATURE_CLI_VERIFICATION.md 的 CLI 入口：每个 verifier 是一个轻量 spec (端点 + demo 入参 + 契约断言)，agent/CI 一条命令就能回归任意 LLM 功能。 python -m cli verify --list # 列全
  - 类：Verifier
- **`cli/wait.py`** (74 行) — 轮询异步 pipeline 到完成 —— 让 CLI 能"跟完"长任务而非只发起。 阿杜导演的生成/渲染/转录是异步的：发起端点立刻返回，真正进度在某个状态端点上轮询 (``/api/vlog/{id}/status`` 等)。这里提供一个**通用** 轮询器：盯一个状态端点的某个字段，直到它进入"完成态"或"错误态"。 设计参考 ``scripts/vlog_real_e2e._wait_idle``，抽成不绑定具体 handler 

### `handlers` — 24 模块 / 19,703 行

- **`handlers/__init__.py`** (19 行) — State handler exports.
- **`handlers/_settings_utils.py`** (75 行) — Utilities for settings patch/load workflows.
- **`handlers/agent_session_handler.py`** (145 行) — Agent 驾驶模式 —— CLI 接管期间界面上锁 + 实时进度可视化的会话状态机。 交互契约(与 DirectorBridge 同款轮询架构): · CLI ``begin`` 开会话 → renderer 轮询 ``current`` 发现 active → 界面进接管态 (全屏透明遮罩:看得见、点不了,底部实时进度流)。 · CLI 每步 ``progress`` 上报(同时是心跳);renderer 每轮把新 entry 播报
  - 类：_Session、AgentSessionHandler
- **`handlers/assistant_gateway_handler.py`** (845 行) — 阿杜接活入口 —— 外部助手(Claude Desktop / Claude Code / Codex / Cursor …)给阿杜派活。 外部助手在它自己那边思考、花它自己的额度；阿杜这边只开一扇窄门： · 外部助手持**接活令牌**(与 App 主令牌不同，见 app_factory 中间件)，只能访问 ``/api/assistant-gateway/agent/*``；碰不到通用后端、计费或文件接口。 · 每个新助手第一次连接，
  - 类：_Connection、_Step、_Job、_Queued、AssistantGatewayHandler
- **`handlers/base.py`** (49 行) — Shared base types for state handlers.
  - 类：StateHandlerBase
- **`handlers/creation_discussion_handler.py`** (218 行) — Conversational intake for creation sessions that do not have a project yet.
  - 类：HomeDiscussionResult、CreationDiscussionHandler
- **`handlers/creation_motion_handler.py`** (93 行) — Idempotent shared CreationSession handoff into the independent Motion store.
  - 类：CreationMotionHandler
- **`handlers/creation_session_handler.py`** (1024 行) — Application service for durable pre-project creation sessions.
  - 类：CreationSessionHandler
- **`handlers/creation_translation_handler.py`** (180 行) — Coordinator for the Translation CreationAdapter vertical sample.
  - 类：CreationTranslationHandler
- **`handlers/health_handler.py`** (42 行) — Health handler (总指挥 11-17: the old local-video-engine GPU detection is gone).
  - 类：HealthHandler
- **`handlers/motion_handler.py`** (2215 行) — Independent Motion content owner, using shared task and production services. Every long operation reads a detached snapshot and applies only against its original content fingerprint. Imported executable assets are never 
  - 类：MotionConflictError、MotionHandler
- **`handlers/motion_presenter_jobs.py`** (211 行) — Presenter candidates on Motion's existing task, account and adoption ledger.
- **`handlers/motion_speech_jobs.py`** (233 行) — Motion speech preparation on the shared ProductionRun and billing lifecycle.
- **`handlers/popcut_handler.py`** (5019 行) — ADu Director domain handler – LLM chat, image generation, and video generation.
  - 类：ScreenplayVideoRunProjector、ScreenplayAssetRunProjector、PopcutHandler
- **`handlers/project_bridge_handler.py`** (460 行) — 阿杜导演 live bridge —— 外部 agent ⇄ 运行中 app 的打磨信箱。 短剧工程数据 100% 活在 renderer(ProjectContext/localStorage),后端无状态。 所以 bridge 不"操纵"工程,只做两件事: 1. **信箱中转**:agent 投递操作(dump=要工程快照 / plan=要应用改动清单), renderer 轮询取走、本地执行、回填结果;agent 再轮询拿结果。 
  - 类：_RendererIdentity、_Op、ProjectBridgeHandler
- **`handlers/prompt_optimize_common.py`** (139 行) — 提示词优化的共享纯函数 —— 占位符保护 / 还原、语言判定、结构校验。 两处优化入口共用这套逻辑,避免再次各写一份、各踩一遍坑: · ``handlers/popcut_handler.py::optimize_video_prompt``(分镜单镜优化,走 LLMService) · ``handlers/prompt_optimize_handler.py::optimize``(通用 PromptAIOptimize 按钮,走裸
- **`handlers/prompt_optimize_handler.py`** (211 行) — Prompt optimizer handler — rewrites a user's prompt per an instruction. 通用 PromptAIOptimize 按钮(图像/视频/配音/分镜各处)的后端。走裸 Gemini ``generateContent`` HTTP。 **根因(2026-06 修复)**: 之前用户反复遇到"优化结果半句截断 + 被翻成英文"。实测同一条 prompt 连打 6 次,4 次坏
  - 类：_GeminiPart、_GeminiContent、_GeminiCandidate、_GeminiResponsePayload、PromptOptimizeHandler
- **`handlers/prompt_presets.py`** (454 行) — Prompt preset registry. Presets let the app ship multiple coherent "schools" of agent+skill prompts, selectable at runtime per project / per call. The benefit is twofold: • A/B testing — multiple presets run side-by-side
  - 类：PromptPreset
- **`handlers/reference_video_handler.py`** (187 行) — Reference preparation uses ProductionRun for persistence, progress and artifacts.
  - 类：ReferenceVideoHandler
- **`handlers/settings_handler.py`** (90 行) — Settings state mutations and persistence.
  - 类：SettingsHandler
- **`handlers/speech_tools_handler.py`** (321 行) — Speech tools Motion and the clip editor share: the TTS preview and timeline subtitles. Extracted unchanged from the removed 口播 (voiceover) handler on 11-14: Motion's AI 配音 (``/api/motion/template-director/voiceover``), t
  - 类：SpeechToolsHandler、_MotionGitClipAsr
- **`handlers/subtitle_cover.py`** (332 行) — Audio-source subtitle project cover generator. Renders a 480×270 designer-minimal tile so audio-only translation projects show something visually distinguishable on the Home page instead of the generic folder fallback. V
- **`handlers/subtitle_handler.py`** (2623 行) — Subtitle Studio (翻译助手) handler — owns ``SubtitleProject`` state. Pipeline: 1. ``upload_source`` — write file to disk, probe metadata, demux audio for video sources; status: empty → transcribed-ready. 2. ``transcribe`` — 
  - 类：SubtitleBadgePayload、SubtitleTranscribeEstimatePayload、SubtitleTranslateEstimatePayload、SubtitleHandler
- **`handlers/vlog_handler.py`** (4518 行) — VLOG 工坊 handler — owns ``VlogProject`` state + agent orchestration. State machine (see docs/VLOG_ASSISTANT_PLAN.md): idle → transcribing → analyzing → planning → ready ↘ auditing → ready (re-entrant) ↘ alt_cutting → read
  - 类：VlogBadgePayload、VlogHandler、_SpendTrackingLLM

### `motion` — 26 模块 / 4,178 行

- **`motion/__init__.py`** (1 行) — Independent Motion V2 domain; never loads or mutates voiceover state.
- **`motion/build.py`** (132 行) — Seal actual inputs before executing a Motion build, independent of upstream hashes.
- **`motion/catalog_labels.py`** (102 行) — Human-readable catalog labels, independent of frozen build identities. Only reviewed input roles or a manifest's explicit label describe a field. Historic source text is never a label or a default for a new user's projec
- **`motion/choreography_proposal.py`** (93 行) — Propose unverified cue frames by distributing only authored hold intervals. This is draft authoring, not another animation clock or a speech aligner. The frozen SDK remains the authority for timing and sound-tail validat
  - 类：DraftCueClock
- **`motion/contracts.py`** (554 行) — Versioned Motion contracts and fail-closed build validation. This module validates preparation state; it does not certify visual quality or turn upstream release status into App release readiness.
  - 类：MotionValidationError
- **`motion/demo_response.py`** (29 行) — Byte-range delivery of already verified, small viewing exports.
- **`motion/director.py`** (457 行) — Semantic proposals with server-owned clocks, identities and template policy. The model selects meanings and registered IDs. It cannot supply frame times, paths, code, audio events or confirmation. Proposals are never bui
  - 类：StrictDTO、TextChoice、AnchorChoice、MaterialChoice、NumberChoice、BlockChoice、HandoffChoice、DirectorReply …共9
- **`motion/editmap.py`** (118 行) — Exact source-frame selection, ordering and conservative semantic remapping.
- **`motion/fonts.py`** (129 行) — Owner-supplied fonts referenced by asset ID and the frozen pack contract.
  - 类：FontBinding
- **`motion/layout_review.py`** (124 行) — Safe director facts from the current, locally published layout inspection.
- **`motion/media_collections.py`** (147 行) — Named collection inputs; source selection stays separate from animation time.
  - 类：SequenceBinding、WallWork、WallBinding
- **`motion/media_edit.py`** (124 行) — Typed display-video selection, independent of narration and template clocks.
  - 类：DisplayCrop、VideoEdit、SourceAudioOptions、MediaBindingValue
- **`motion/person_tracking.py`** (17 行) — 总指挥 11-15: person tracking needs macOS's Vision; the original sound does not. Where there is no Vision (Windows) the narration master is published without tracking, marked with `tracking_status: platform-unsupported` (se
- **`motion/planner.py`** (177 行) — Non-paid, reviewable whole-film draft using confirmed output-clock speech. This is a capacity/coverage proposal, not semantic or word-alignment approval. It never uses demo copy, a model call, or an implicit media fallba
- **`motion/preview.py`** (322 行) — Read-only access to a sealed, locally generated browser composition.
- **`motion/references.py`** (235 行) — Sealed reference text, explicit selection and shared Motion task projection.
  - 类：ReferenceInput、ReferenceDocument
- **`motion/runtime_identity.py`** (243 行) — App-trusted runtime profiles shared by readiness and isolated workers. Only code-reviewed profiles can execute. A release label, project selection or self-attested runtime lock cannot register another engine or package v
  - 类：RuntimeIdentityError、RuntimeProfile
- **`motion/script_preparation.py`** (69 行) — Verbatim copy preparation, separate from timed speech and template plans.
  - 类：ScriptEdit、ScriptOrigin、ScriptDirectorReply
- **`motion/selection.py`** (64 行) — Project intent and persisted plan identity, independent of build readiness.
- **`motion/sfx.py`** (77 行) — Explicit edits of stable authored sound instances; no automatic matching.
  - 类：SfxOptions、SfxOverride
- **`motion/slot_values.py`** (56 行) — Typed scalar input boundary; never coerce numbers from display text.
  - 类：SlotValueError
- **`motion/subtitles.py`** (116 行) — Lossless, diagnostic-first SRT intake. Sentence timing is not word timing.
- **`motion/takes.py`** (427 行) — Compare and explicitly reuse sealed whole-film builds, never a second history store.
  - 类：TakeIntegrityError
- **`motion/timebase.py`** (66 行) — Single 60fps quantization boundary and explicit source-to-output edit mapping.
- **`motion/tracking_review.py`** (95 行) — Human tracking review on the exact narration-master frame clock.
  - 类：TrackingPoint
- **`motion/word_timing.py`** (204 行) — Server-owned source words; no text-proportional timing or subtitle rewrites.

### `popcut` — 33 模块 / 5,531 行

- **`popcut/__init__.py`** (6 行) — Popcut (短剧助手) — 业务编排层。 handler / route 之外的纯算法 / 编排模块。当前只有「参考视频翻拍」 pipeline；后续短剧相关的非状态逻辑（剧本拆分、人物档案、镜头建议 等）也可以放这里，保持 handler 文件不臃肿。
- **`popcut/_json_typing.py`** (36 行) — Raw-JSON → typed boundary helpers (pyright strict 友好). lint/plan 引擎吃的是前端工程 JSON(manifest.popcut),字段天然是 ``Any``。 这里集中做"宽进严出"的强制收型,引擎主体代码保持 strict 零错误。
- **`popcut/_json_utils.py`** (140 行) — LLM 文本 → JSON 的五层渐进容错解析(pyright strict 友好)。 Gemini / GPT 产出"应该是 JSON"的文本时常见脏污:套 markdown 代码块、尾逗号、 全角引号「""」、单引号 dict、Python 字面量(True/False/None)、前后裹解说文字。 默认 ``json.loads`` 对这些一律 500。本模块把容错收口成一个 ``loads_json_loose``, 取代各处散
- **`popcut/action_beats.py`** (125 行) — 镜头动作拍点的轻量阶段推断 —— trigger / peak / aftermath。 把一镜内部的动作节拍结构化成三阶段,供首尾帧生成策略与连续性判断使用: · trigger 触发 / 起始反应 → 首帧倾向取它(建立) · peak 动作峰值 / 张力最高 → 中间帧 · aftermath 结果态 / 收束 → 尾帧倾向取它(承接下一镜) 移植自 Forget-C/Jellyfish ``services/studio/act
  - 类：ActionBeatPhaseItem
- **`popcut/alias_detect.py`** (174 行) — 别名/重复实体检测 —— 出片率头号杀手「别名炸库」的数据侧根因检测器。 痛点(两 agent 交叉验证):LLM 把「陈总 / 陈副总 / 老陈」当不同角色 → 前端自动建多个 AssetEntry → 各生各的参考图 → 同一角色跨镜引用不同图 → 外观漂移。长剧本发生率 20-30%。 #2(全集自检 prompt)在生成侧堵;本模块在**数据侧**扫已落库工程,产出两类提示: · alias_clusters —— 疑似指同一实
  - 类：AliasCluster、AliasReport
- **`popcut/asset_description_enhancer.py`** (108 行) — 资产描述质量分析 + 补全 —— 生图前把残缺描述「打实」,给 best-of-N 一个锚点。 痛点:Art Designer 把「中年男性,西装」这种残缺描述直接喂图像模型 → 每次生图随机性极大 → best-of-N 没有锚点 → 用户挑到的图下次重生又漂移。借鉴 Forget-C/Jellyfish 的 character/scene/prop/costume_info_analysis_agent:生图前先分析「缺哪些维度」,
- **`popcut/at_refs.py`** (34 行) — ``@图N（名称）`` 引用标签的单一真源(语法 + 提取)。 此前这条正则在 seedance_lint / alias_detect / shot_readiness / action_beats 各抄一份 ``@图\d+（([^）]*)）``,且都有同一个**嵌套全角括号 bug**:资产/外观名本身带 `（）` (如「陈建国（成年）」)时,``[^）]*`` 在第一个 `）` 处截断,捕获成「陈建国（成年」。 集中到这里,并把内
- **`popcut/craft/__init__.py`** (63 行) — 短剧编剧方法论 craft 模块 —— 单一真源(本目录下的 markdown 文件)。 与"风格预设"(prompt_presets,**替换型**人格底盘)正交:craft 是**叠加型** 能力模块,按场景追加注入,任何风格预设下都生效。 知识本体只存这一份,三个消费端: 1. **app 内置 LLM**:``popcut_handler.chat()`` 在分镜打磨/深化模式下叠加注入; 2. **外部 agent(Claud
- **`popcut/dubbing/__init__.py`** (39 行) — 短剧多语言翻译配音 (translation + dubbing) pipeline. The screenplay/popcut backend is **stateless** w.r.t. project data — the full ``PopcutData`` lives in the frontend. These modules therefore expose pure functions that take the 
- **`popcut/dubbing/_json.py`** (57 行) — Tolerant JSON-object extraction for LLM replies — dubbing pipeline shared. extract / profile / translate 以前各自复制一份「剥 ``` 围栏 + json.loads」，且只认 「回复**以**围栏开头」——真模型常在围栏前加一句话（"好的，以下是结果："），那三份 都会直接解析失败。这里统一成一个更宽容的提取器： 1. 找**任意位
- **`popcut/dubbing/asr_timing.py`** (140 行) — Anchor dialogue lines to real speech onset by running ASR per shot clip. The extract stage time-anchors each dialogue line inside its shot. Without ASR it **even-splits** the whole shot duration, so the first line of eve
- **`popcut/dubbing/casting.py`** (101 行) — Stage 3a — resolve which Volcengine stock voice each character speaks. No cloning (every voice is paid stock). Resolution for a (speaker, lang): 1. explicit user casting (``AssetEntry.voiceCasting[lang]``) — manual pick 
  - 类：VoiceChoice、ResolvedVoice
- **`popcut/dubbing/extract.py`** (384 行) — Stage 1 — turn shots into attributed, time-anchored dialogue lines. Decision (locked with product): the **text** source of truth is ``ShotCard.dialogue`` (the script, already per-shot). ASR is used **only** to calibrate 
- **`popcut/dubbing/mix.py`** (55 行) — Stage 4 — separate each shot clip into vocals + environment, keep env. Decision (locked with product): keep the original ambient/BGM, drop the original (Seedance-generated) dialogue. So for each shot clip we run ``AudioS
- **`popcut/dubbing/onset_detect.py`** (120 行) — Detect speech onset per clip with ffmpeg ``silencedetect`` (free, local, no model). Why not ASR? The dubbing extract stage only needs *timing* — where speech starts inside each shot — to anchor the first dubbed line at t
- **`popcut/dubbing/profile.py`** (187 行) — Stage 3a (smart) — infer each character's vocal profile from dialogue, then auto-cast the best-fitting catalog voice per language. Signals (per product decision): the character's **gender** + an LLM read of their **dialo
  - 类：CharacterDialogue
- **`popcut/dubbing/synthesize.py`** (305 行) — Stage 3b — synthesize dubbed audio for each line at natural speed. Each line is voiced with its character's resolved voice (see casting.py). Short-drama clips are fixed length, but we **do not time-stretch** to fit: spee
  - 类：DubbingBusyError、TtsV1Like、BillingLike
- **`popcut/dubbing/translate.py`** (284 行) — Stage 2 — batch-translate dialogue lines into a target language. Mirrors ``handlers/voiceover_translation._llm_translate_batch``: one LLM call per language with a stable sequential id map (so the model isn't biased by li
- **`popcut/dubbing/types.py`** (101 行) — Dataclasses shared across the dubbing pipeline stages. These mirror the frontend ``PopcutData.dubbing`` shape (see ``frontend/types/project.ts``) but the backend only ever materializes them transiently inside a single re
  - 类：SpeakerRef、DubbingAudio、DialogueLine、AsrSegment、ShotInput
- **`popcut/dubbing/voice_catalog.py`** (203 行) — Volcengine 大模型 TTS (``_bigtts``) voice catalog + matcher. No cloning — every voice here is a paid Volcengine stock voice. The dubbing pipeline picks the best-fitting one per character per language from this catalog, driv
  - 类：CatalogVoice、VoiceProfile
- **`popcut/polish_plan.py`** (484 行) — 改动清单(polish plan)引擎 —— 外部 agent 深度打磨的结构化编辑契约。 设计原则:**agent 出创意,代码保正确**。agent 只提交本模块定义的改动清单 JSON; schema 校验/锚点插入/order 重排/id 唯一化/打标/时长钳/台词剥前缀/音色校验, 全部由这里的确定性代码完成,应用前自动跑 ``seedance_lint``(error 即拒绝)。 同一引擎两个出口(P0/P1 共用,语义零分
  - 类：PlanError、ApplyResult、_EpBucket
- **`popcut/production_stats.py`** (161 行) — 短剧工程「生产进度 + 数据分析」—— 控制台对接就绪的统计核心。 与 ``seedance_lint`` 同样是**可复用引擎**:CLI ``adudir project stats`` 现在用, 控制台 §9.4 仪表盘 HTTP 端点(未来)也用同一个 ``compute_production_stats``,语义零分叉。 只读 popcut(.adudir manifest 或 live dump),算出**控制台自己算不出*
- **`popcut/reference_v2/__init__.py`** (24 行) — Reference video V2 — 多阶段翻拍 pipeline。 V0 (popcut/reference_video.py) 留作 fallback 不动;V2 是新分支: Stage 1 analysis.py 全局理解(整段抽帧 + ASR → Gemini Pro) Stage 2 shot_plan.py (next commit)镜头拆解 + 关联角色/场景 Stage 3 apply.py (next commit
- **`popcut/reference_v2/analysis.py`** (172 行) — Stage 1 编排:跑 ASR + 全局视觉分析,合并成 ``ReferenceAnalysis``。 无状态纯函数 + 显式 service 注入。把所有可替换的边界(VLM / ASR / 抽帧 / 抽音轨)都做成参数,handler/route 层负责把真实 service 注进来,测试用 fake 替换。 ASR 失败不阻断:旁白/台词缺失只是降级到"纯视觉理解",VLM 仍然能给出 故事线/角色清单,质量稍打折但流程跑通。V
- **`popcut/reference_v2/shot_plan.py`** (390 行) — Stage 2 编排:逐镜头反推 + 关联到 Stage 1 的角色/场景/道具。 输入:已经跑过 Stage 1 的 ``ReferenceAnalysis``(全局上下文)+ 用户编辑/ 默认 scenedetect 出的 ``boundaries``(每段镜头的时间区间)。 输出:``ReferenceShotPlan[]`` —— 每段挂 description / shot_type / camera_movement / l
  - 类：ReferenceShotPlan、ReferenceShotPlanError
- **`popcut/reference_v4/__init__.py`** (35 行) — 参考视频翻拍 V4 — top-down 故事理解 → 叙事级分镜规划。 跟 V3 (``popcut/reference_v3/``) 的根本不同： • V3: bottom-up — PySceneDetect 物理切镜 → 每段独立 VLM → 频次聚合实体 问题：单段独立分析，丢失叙事；同一角色被多次独立命名；场景不区分 recurring vs oneshot；prompt 信息密度低 • V4: top-down — Gem
- **`popcut/reference_v4/process.py`** (602 行) — V4 端到端编排：Stage A 故事理解 → Stage B 分镜规划 → Stage C 切片+ASR+BGM → Stage D 聚合。 无状态纯函数 + 显式 service 注入。失败容错策略： • Stage A 必须成功 — 没有故事理解 V4 整体没法走 • Stage B 必须成功 — 没有分镜规划没东西可切 • Stage C 切片必须成功（boundaries 来自 Stage B 必定合法） • ASR 失败 →
  - 类：ProcessV4Shot、V4ReferenceFrame、ProcessV4Result、ProcessV4Cancelled
- **`popcut/reference_video.py`** (141 行) — 参考视频翻拍 pipeline — 编排镜头切分 + VLM 反推提示词 + BGM 分离。 无状态纯函数集合，方便单测： • ``segment_reference_video`` scenedetect 切镜头 + 抽中间帧作缩略图 • ``caption_reference_shots`` 逐镜头跑 VideoCaptionService（VLM） • BGM 提取直接调 AudioSeparationService.separa
  - 类：ReferenceShot、CaptionedShot
- **`popcut/seedance_guide.py`** (142 行) — Single source of truth for Seedance 2.0 video-prompt rules. Why this module exists ---------------------- Seedance prompt rules used to be duplicated across ≥4 places (the storyboard ``_SB_*`` tables, the V4 ``shot_plan_
- **`popcut/seedance_lint.py`** (256 行) — Seedance 2.0 规范的**机器校验**形态(与 seedance_guide 同源,确定性兜底)。 ``seedance_guide.SEEDANCE_PROMPT_GUIDE`` 以提示词形态求模型遵守规范;本模块把同一套规则 派生成纯函数检查,在三处共用兜底强制: · CLI ``adudir project lint``(离线 .adudir 打磨) · HTTP ``POST /api/popcut/lint-shot
  - 类：LintIssue、LintReport
- **`popcut/shot_card_normalizer.py`** (178 行) — Deterministic safety pass for LLM-generated screenplay shot cards. The storyboard prompt asks for one speaker and at most 68 Chinese characters per card, but real models occasionally keep a listener in ``characters`` wit
- **`popcut/shot_readiness.py`** (157 行) — 出片就绪度判定 —— 出片前「素材齐不齐能不能生成」的确定性预检。 与 ``seedance_lint`` 互补:lint 查**写法规范**(时长枚举/台词前缀/@图N 引用名), readiness 查**生产前置素材是否齐备**(提示词在不在/静帧出了没/角色有没有资产/模型配了没)。 借鉴 Forget-C/Jellyfish ``shot_video_readiness.py`` 的「逐项 check 返回 {key,ok,m
  - 类：ReadinessCheck、ShotReadiness、ReadinessReport
- **`popcut/video_caps.py`** (127 行) — 视频模型能力契约(后端侧)—— 提交前参数校验 + ratio→size 解析。 现状:各 ``*_video_gen_service`` 自己硬编码 ratio/resolution 映射(jimeng ``_resolution_from_height``/``_ratio_from_wh``),没有统一契约;非法比例/时长要到 Ark/Veo 返 400 才发现(已扣费/已排队)。本模块把"每个模型支持什么"集中成确定性注册表,提
  - 类：VideoCapability

### `runtime_config` — 2 模块 / 17 行

- **`runtime_config/__init__.py`** (5 行) — Runtime config package.
- **`runtime_config/runtime_config.py`** (12 行) — Runtime configuration model.
  - 类：RuntimeConfig

### `scripts` — 45 模块 / 9,882 行

- **`scripts/__init__.py`** (0 行) — （无说明）
- **`scripts/annotate_lotties.py`** (435 行) — Annotate 1,626 Lotties — extract semantic metadata for AI matching. For each JSON in resources/lottie/, this script extracts: 1. **Text layers** (layer type 5) - If present: the Lottie has REPLACEABLE TEXT slots — picker
- **`scripts/bgm_mirror.py`** (150 行) — The music library's mirror on Cloudflare R2 (总负责 11-14: archive.org is slow or blocked in China; the songs live beside the sound-effect pack, at media.openaicut.com). stage every song of the catalog put in one folder by 
- **`scripts/copilot_gpt_live_verify.py`** (103 行) — One authorized GPT timeline request through the existing authenticated route. No credentials are discovered from files/keychains, no quota gate is replaced, and no provider is called directly. ADUDIR_AUTH_TOKEN is used o
- **`scripts/credential_loader.py`** (189 行) — Memory-only credential bootstrap for trusted ADuDir maintenance scripts. Desktop builds no longer persist ``startup-config.json`` because it contained raw provider credentials. Standalone verification/production scripts 
- **`scripts/cull_broken_image_lotties.py`** (113 行) — Physically delete the lotties flagged as render-fail by scan_lottie_image_health.py. Cleans 3 places: 1. `resources/lottie/<preset>.json` — the actual file 2. `resources/lottie/_annotations.json` — drops the entry 3. `fr
- **`scripts/cull_image_heavy_lotties.py`** (85 行) — One-shot cull: move Lotties with all/mostly image-only layers. Lottie-web's canvas + svg renderers have well-known issues with image layers (asset loading order, base64 quirks, CORS in some contexts). The result is "blac
- **`scripts/cull_opaque_bg_lotties.py`** (102 行) — One-shot cull: move Lottie presets that have an opaque background. Detection: any layer of type 1 (Solid) whose dimensions cover ≥95% of the canvas and whose opacity isn't ~0. Catches the common pattern of a full-canvas 
- **`scripts/deepen_adudir.py`** (279 行) — 深化重写 .adudir 分镜，但**保留原镜头**(及其已生成图/视频素材)。 与 generate_screenplay(整本重生成、丢素材)不同：让 LLM 输出一个有序分镜， 每项要么 {"reuse":"<原镜id>"}(原样保留那张卡，连同 imageHistory/videoUrl/ customVideoPrompt 等已生成素材)，要么是一张全新镜(materialize 成 pending 卡)。 这样既能按抖音打法
- **`scripts/enrich_lottie_color_meta.py`** (206 行) — P0a · 给 _annotations.json 补色彩元数据. 读 resources/lottie/_annotations.json，扫每个 entry 的 ``colors_rgb``， 按 RGB→HSL 公式算下面字段并写回： colors_hsl [[h(0..360), s(0..1), l(0..1)], ...] dominant_hue 加权平均 hue（° 0..360；圆周平均，避免 350° + 10° 平
- **`scripts/fetch_freesound_seeds.py`** (211 行) — 从 Freesound 抓 CC0 音效 + BGM,生成 curated 种子清单(一次性,带 token)。 为什么这样做(对标其它开源剪辑软件的音源做法): • Kdenlive/Shotcut 自身不内置音乐,靠用户导入;CapCut 等内置库走自家 CDN。 • 开源可复制的合法海量免费源:Freesound(CC0/CC-BY,API)、OpenGameArt(CC0,直链)、 Jamendo(CC,API,需 client
- **`scripts/gen_admin_agent_prompts.py`** (75 行) — Generate the admin-panel agent-prompt seed from the Electron backend's in-code system-prompt constants (the single source of truth). Why this exists --------------- admin-panel 的 Agent.system_prompt 会经 ``/api/app/agents`
- **`scripts/gen_character_voice_demos.py`** (318 行) — Build the short-drama character voice library: ~90 real distinct Volcengine 大模型 voices covering every age / gender / identity bucket. Single source of truth: ``CATALOG`` below. Running this script: 1. synthesizes a demo 
- **`scripts/gen_dubbing_voice_demos.py`** (113 行) — Generate 试听 demos for the **dubbing** voice catalog (per target language). The character-voice library (gen_character_voice_demos.py) covers zh voices by slug. The dubbing catalog (popcut/dubbing/voice_catalog.py) adds e
- **`scripts/gen_gemini_voice_demos.py`** (118 行) — Generate bundled 试听 demos for the **Gemini** dubbing voices. 火山音色用 gen_dubbing_voice_demos.py（走火山 V3）。Gemini 音色（Kore/Orus…）官方 没有公开 demo，且合成需要**账号登录态**（relay 用账号 JWT），所以这里**驱动正在运行 的 app 后端**（它已登录）来合成：对每个 Gemini 音色打 ``/api
- **`scripts/generate_screenplay.py`** (279 行) — 基于现有 .adudir 大纲深化重写成一个完整的戏剧性分镜剧本(≥N 镜)。 与 polish_adudir(增量补 beat)不同，这是**整本重写**：读现有分镜+资产+新剧情 要点 → 复用线上方法论常量调真 LLM → 生成 ≥N 镜的完整分镜 JSON → 为新场景/道具 自动建资产 → 替换 popcut.shotCards → 写回新 .adudir。 用法(backend/ 下，凭据见 docs/LLM_FEATURE
- **`scripts/ingest_sfx_seeds.py`** (106 行) — P2b — 把一目录音频批量 ingest 进**共享音效库**(带 per-clip license 元数据)。 用途:一次性把 Sonniss GDC / Kenney / OpenGameArt(CC0)等**免署名可商用**种子素材并入 共享 catalog,时间线 + 视觉模版共用。内容指纹去重(`add_file._mint_id`),重复跑安全。 真·GB 级下载是运维一次性任务,下载解压后跑本脚本 ingest 即可。 
- **`scripts/polish_adudir.py`** (313 行) — 对一个真实 .adudir 工程包跑分镜打磨(调用线上同款 LLM 逻辑)。 读 .adudir → 按真实 popcut ShotCard schema 构造 storyboard_context → 复用 handlers.popcut_handler 的真实指令常量(与 /api/popcut/chat 的 chat() 逐字一致)调真 LLM → 解析 storyboard-diff → 校验。 这是"用 in-app 打磨功能
- **`scripts/popcut_autopolish.py`** (214 行) — 分镜自动打磨闭环 (autopolish) —— score → 改最弱维 → apply → 重评 → 取最优。 设计见 docs/STORYBOARD_AUTOPOLISH_DESIGN.md。闭合短剧评分体系的最后一环: 评分已能判"需打磨"+ 指出最弱维,本模块据此让 LLM 产**针对最弱维的 bridge-plan** (apply_plan 格式,非 storyboard-diff),应用后重评,只在分数提升时接受,有界 
  - 类：AutopolishRound、AutopolishResult
- **`scripts/popcut_score.py`** (197 行) — 短剧分镜评分引擎(Phase 1 · 批量生产升级的"打分机制"本体)。 对一个 .adudir 工程的分镜跑 LLM 评委,按 craft 的 5 维 50 分 rubric(节奏/钩子/ 爽感/台词人物/视听)打分,输出逐维分数 + 理由 + 最弱维 + 是否达标。是批量生产里 "AI 初筛"的那一层,也是自动打磨闭环(popcut_autopolish)的判据来源。 防偏差(依据 2026 LLM-as-judge 研究,见桌面方
  - 类：DimScore、ScoreVerdict
- **`scripts/publish_sfx_pack.py`** (126 行) — 把「全部音效」下载包发布到 Cloudflare R2，并把公开下载地址写回随安装包的 packs.json。 默认只校验（不上传）；加 --execute 才上传。只发布音效数据，不改服务器、不推 Git。 以 SHA256 命名、已存在则不覆盖（不可变对象）；上传后经公开地址 HEAD 核对大小。 凭据只从环境变量读取（不要写进仓库）： R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_
- **`scripts/refresh_bgm_catalog.py`** (127 行) — CLI: 刷新 curated BGM catalog。 用法: cd backend uv run python -m scripts.refresh_bgm_catalog [--target 400] [--no-validate] 产物落 ``services/bgm_library_service/curated_catalog.json``,被服务启动 时自动 ingest 到用户 catalog。 刷库时机: • 新发版前
- **`scripts/render_screenplay_director_cut.py`** (564 行) — Render a screenplay director-cut EDL into one reviewable MP4 + SRT. The app timeline remains the editable source of truth. This script is the headless export verifier: it resolves the exact selected ShotCards, enforces r
  - 类：Segment、Cue、BgmCue
- **`scripts/runninghub_avatar_verify.py`** (197 行) — 照片 + 音频 → 数字人(RunningHub Wan)POC 验证器。 实测 RunningHub 数字人能力的成本/耗时/质量,决定是否正式接 voiceover 的 `photo_avatar` source_kind。复用晓文交付包里已发布的数字人 workflow(任意 key 可跑): workflow 2001277763602575362,image 节点 180,audio 节点 6(见其 .env.example)
- **`scripts/runninghub_infinitetalk_verify.py`** (196 行) — 视频驱动对口型(RunningHub InfiniteTalk)POC 验证器。 InfiniteTalk = WanVideo2.1 + MultiTalk 的**视频驱动**版:喂**一段视频**+**一条音频**, 重驱动视频里人物的嘴(**保留真实 footage**,不像 I2V 从一帧重生)。比对口型(Vidu)强在 保真+多人;比照片数字人(photo_avatar I2V)强在保留真人画面。双人口播主路候选。 与照片数字
- **`scripts/scan_lottie_image_health.py`** (141 行) — Scan all .json lottie files for broken image assets. Identifies two failure modes that cause Electron preview + Remotion render to display garbage: 1. **broken embedded images**: `assets[].e == 1` (claims embedded) but `
- **`scripts/seed_bgm_library.py`** (166 行) — v2.1 BGM library 批量 seed 脚本 — JSON 驱动。 为什么不直接抓 Pixabay： • Pixabay /api/music/ 早已废弃（2022 年下线） • Freesound 主要是 SFX 不是 BGM 轨；YouTube Audio Library 无公共 API • → 唯一可靠路径：人工挑曲 → 写 JSON → 本脚本批量录入 catalog JSON 形态（在仓库 bundled 一份 ba
- **`scripts/sfx_build_bundle.py`** (263 行) — 组装内置音效库：测量结果 + 语义标注 + 许可元数据 → resources/sfx-library/。 输入来自 sfx_measure.py（可测量字段）与标注文件（语义字段，规范见 `/Volumes/2T 02/sfx-sources/_build/ANNOTATION_SPEC.md`，副本在 docs/SFX_BUNDLED_LIBRARY.md）。 只做本地文件处理：wav/aif 无损转 FLAC，ogg/flac 原
- **`scripts/sfx_catalog_verify.py`** (65 行) — P0 SFX 统一共享层 — 契约验收(无头平替 GUI / 回归基线)。 目标:确认「视觉模版 SFX」和「时间线音效库」共用同一份 catalog —— ① 视觉模版的 24 个 custom wav 已注册进共享 catalog(source=custom_wav),文件可服务; ② 来源/license 元数据齐全(source / commercial_ok / redistribution_standalone_ok)。 复
- **`scripts/sfx_measure.py`** (200 行) — 音效客观测量：给内置音效库每条算出 AI 选用/放置需要的可测量字段。 只做本地确定性计算（ffmpeg 解码 + numpy/scipy），不调用任何模型或云服务。 口径对齐 sfx-kit（github.com/wyzowl/sfx-kit）的 sounds.json： - level.lufs = K 加权（ITU-R BS.1770）最响 150 ms 窗口的响度 - timing.* = 可闻起点 / 起音 / 峰值 / 主体
- **`scripts/sfx_split_packs.py`** (143 行) — 把完整音效库拆成「基本音效」（随安装包）与「全部音效」（服务器下载包）。 输入：sfx_build_bundle.py 产出的完整库目录（catalog.json + audio/）。 输出： --basic-out 基本音效目录（进仓库 resources/sfx-library）：catalog.json + audio 子集 + packs.json --pack-out 全部音效下载包目录：sfx-full-<sha256>.z
- **`scripts/storyboard_polish.py`** (492 行) — 分镜打磨 (Storyboard Polish) — 命令行端到端验证工具。 阿杜导演的「分镜打磨」能力平时活在 Electron 对话框里（ScriptStudio 的 screenplay agent）。GUI 没法从无头环境驱动，所以这个 CLI 把同一条链路搬到 命令行：它复用**真实的** ``_STORYBOARD_POLISH_DIRECTIVE`` / ``_DIRECTOR_SYSTEM_PROMPT``，按 ``Po
  - 类：SbCard、SbProject
- **`scripts/subtitle_produce.py`** (472 行) — subtitle_produce.py — 翻译助手(Subtitle Studio)端到端 CLI 宏 + 进度数据分析 + 批量。 对标短剧 storyboard:翻译助手是 三大助手里唯一缺 CLI 宏动词的,本模块补齐,让控制台派的翻译任务能**一条命令**跑完 ``(上传?)→转录→选主语言→翻译→导出``,并给控制台**对接口径**的进度数据分析。 设计原则(遵 docs/LLM_FEATURE_CLI_VERIFICATI
  - 类：Report
- **`scripts/tag_lottie_library_with_llm.py`** (447 行) — P0b · LLM 给 Lottie 库打编导级语义标签. 对 resources/lottie/_annotations.json 里每个未打标的 Lottie，调一次 LLM（默认 GPT-5 via ADuDir API，跟 backend/app_handler 同源）拿到 6 维 编导语义标签写回。 输出字段（每个 entry 新增）： semantic_tags list[str] 3-5 个核心概念词 imagery_ty
- **`scripts/test_storyboard_prompts.py`** (223 行) — 离线打样脚本 — 同一 ShotCard 用 3 种 prompt 风格喂 gpt-image-2,生成对比图。 设计意图: 短剧助手要做"先 image-2 出故事板 → 再 seedance 2.0 出视频"的两段式生成。 image-2 prompt 风格直接决定故事板质量,需要先离线对比挑出最稳的一种,再 集成到 popcut handler 的 video_gen 链路里。 3 种 prompt 风格 (基于业界常见模式 + 
  - 类：TestShot
- **`scripts/timeline_chat_verify.py`** (247 行) — P1.4/1.5 — Timeline Copilot 真模型端到端验证器(仓库 LLM 功能硬约定)。 无头复刻「用户在剪辑页说人话 → Copilot 产 op → 应用 → 体检」全链路: 1. `node timeline-ops-verify.mjs --dump-json` 拿埋雷夹具的 {state, description, lint, ops_catalog}(apply/lint 逻辑不移植 Python —— 单一
- **`scripts/v4_replication_poc.py`** (533 行) — V4 翻拍 PoC — Stage A 故事理解 + Stage B 叙事级分镜规划。 不动生产代码，独立验证 V4 思路是否成立。两次 Gemini 2.5 Pro 调用： 1. Stage A：整段视频 → StoryUnderstanding JSON (logline / protagonists / supporting_cast / recurring_scenes / oneshot_scenes / narrative_
  - 类：StageResult
- **`scripts/veo_smoke_test.py`** (220 行) — Veo 烟测 — 验证账号 + key + 网络代理能跑通（默认走 relay → Vertex AI）。 3 步流程： 1. POST {base}/v1beta/models/{model}:predictLongRunning → 拿 operation name 2. POST {base}/v1beta/models/{model}:fetchPredictOperation body {"operationName": ".
- **`scripts/vlog_auto_polish.py`** (310 行) — Auto-polish loop CLI — drives the *judge → re-plan with feedback → judge* cycle until the cut scores ≥ 90 from a director's perspective. This is the closed-loop quality automation: 1. Run DirectorJudge against the curren
- **`scripts/vlog_compile_film.py`** (72 行) — 把一个 VLOG 工程的剪辑方案按风格模板编译成片子(build.json),交给引擎写成 Motion 工程。 uv run python scripts/vlog_compile_film.py --project <工程目录或 project.json> --style travel --out build.json [--title 映秀·古尔沟 --kicker "川西旅行 · 第 1 集" --sub ... --endin
- **`scripts/vlog_director_score.py`** (226 行) — Director-judge CLI — runs a senior-director LLM judge against one project's EDL and prints a 9-dimension score (max 100) plus the single biggest gap. Pure scoring; no mutations. Usage: cd backend uv run python -m scripts
  - 类：_PinnedModelLLM
- **`scripts/vlog_quality_score.py`** (368 行) — VLOG assistant quality scoring — 100-point rubric. Reads one project's persisted state (project.json + transcripts/*.json + optional ASS export round-trip) and computes a per-dimension score totaling 100. A run is "produ
  - 类：DimensionScore
- **`scripts/vlog_real_e2e.py`** (283 行) — Real end-to-end driver for the VLOG pipeline — runs an *actual* project through 听写 → analyze → plan → director_judge (→ optional auto_polish) using real funded providers, no fakes: • ASR : ElevenLabs Scribe (``scribe_v1`
- **`scripts/vlog_replan_score.py`** (115 行) — VLOG 编导 A/B 台 —— 对一份已分析工程**重跑 plan 管线 + 真编导打分**,无需素材在线。 只吃转写+分析文本(clips[].phrases + gem_score),复刻 handler._plan_worker 的 四段编排(insight→techniques→narrative→edl/逐场→跨场去重),再用 director_judge 真模型打分。用来在改 narrative/edl agent 提示词
- **`scripts/vlog_style_music.py`** (80 行) — 制作风格模板时,给模板自带的固定配乐算拍点网格,写进 ``vlog/styles/<id>/music.json``。 模板的配乐是固定的几首(曲库 id),所以拍点在做模板时一次算好、人工校过再入库,运行时不再测节拍: 编译器直接读这份网格把剪辑点吸到拍上。 每首给出:BPM、每一拍(文件秒)、强拍(4/4 的第一拍)、每拍的能量(0–1)、建议入点(第一个够响的强拍)、 循环区间(两个强拍之间,片段比曲子长时在这里接回去)。 用法:

### `server_utils` — 1 模块 / 135 行

- **`server_utils/media_validation.py`** (135 行) — Media validation helpers for filesystem path inputs. These helpers are intentionally handler-oriented (raise HTTPError) so endpoints return HTTP 400 for invalid user-supplied paths instead of leaking exceptions.

### `services` — 34 模块 / 4,940 行

- **`services/__init__.py`** (15 行) — State service package exports (interface-first, import-safe).
- **`services/_http_retry.py`** (85 行) — Reusable transient-retry wrapper for ``requests`` calls. Most service modules call ``requests.get/post`` directly (the shared ``HTTPClient`` Protocol is too narrow — no proxies / streaming / query params — to migrate the
- **`services/_llm_json.py`** (70 行) — Shared LLM-JSON repair used by the Gemini ASR services. Long ASR replies from Gemini occasionally contain structural-comma syntax errors that make ``json.loads`` reject the whole transcript: • Double-or-more commas: ``"t
- **`services/_media_cache.py`** (78 行) — Shared byte-budget LRU eviction for stock-media download caches. Pexels and Pixabay both download files into a per-provider directory and cap it at a byte budget. The eviction logic — sort by mtime (LRU proxy), delete ol
- **`services/_proxy_bypass.py`** (78 行) — CN-only 服务的代理旁路 opener(RunningHub / 国内站点统一直连)。 国内站点(www.runninghub.cn 等)永远不该走海外代理。backend 进程常带 ``HTTPS_PROXY``(v2rayN 等),而 urllib 默认吃环境代理 → CN 站被路由到海外节点 → ``Connection refused``(用户实报:双人口播 RunningHub 驱动连不上)。直连实测秒通。 ``DIRE
- **`services/_public_upload.py`** (76 行) — 本地文件 → 公网 URL 暂存(给「只收公网 URL 输入」的数字人服务用)。 火山 OmniHuman / WaveSpeed 等不接受 base64 / 本地文件直传,只收**公网可访问 URL** (不像 RunningHub 能 multipart 直传二进制)。这里复用 lipsync(Vidu)已验证的 **东京 GCP VM uploader**(adudir-uploader):POST multipart + ``X
  - 类：PublicUploadError
- **`services/_runninghub_shared.py`** (77 行) — RunningHub 跨服务共用小件 —— 任务失败分类。 RunningHub 任务中途 FAILED(errorCode 805「工作流运行失败」)时,``failedReason`` 带 ComfyUI 节点异常详情。其中 **GPU 显存溢出**(``torch.OutOfMemoryError`` @ WanVideoSampler 等)是平台侧机器抽签问题:默认档跑在 24G 共享卡上,同机负载高就 炸,与我们的输入无关、*
  - 类：_ResponseLike、_OpenerLike
- **`services/ai_lab_library.py`** (43 行) — AI 工坊素材库 — playground 产物统一落到用户素材目录,分类存放。 产品约定(2026-06 方案 A 重定位):工坊生成的素材不再散落在 ``app_data_root()/videos|images`` 和 ``cache/<provider>/``(用户找不到的 应用数据目录),而是统一进用户设置的「工程素材保存目录」(projects_root, 默认 ``~/Movies/ADu Director Assets`
- **`services/app_paths.py`** (271 行) — Centralized app data root resolution for ADu Director backend. Two distinct roots — keep them straight: 1. **app_data_root** — internal program state. Logs, cache, model weights, cookies, runtime config. Owned by the app
  - 类：PersonProjectsProtectedError
- **`services/beauty_service.py`** (338 行) — 美颜（用户 11-12「用最小路径跑通……尽量复用第三方代码，要求不用太高」）. A clip's picture retouched into a new file beside it: OpenCV only (already a dependency), faces found by OpenCV's own YuNet detector (opencv_zoo face_detection_yunet_2023mar.onnx,
  - 类：BeautyError、Strengths、_Faces、Job、BeautyService
- **`services/chatgpt_proxy_url.py`** (35 行) — Utilities for the ADuDir Codex ChatGPT proxy endpoint.
- **`services/cv_io.py`** (48 行) — OpenCV 读写图片文件的统一入口。 Windows 上 OpenCV 用窄字符 API 打开文件，路径里有中文（用户的素材文件夹、中文用户名）时 `cv2.imread` 返回 None、`cv2.imwrite` 返回 False。这里改由 Python 读写文件字节，OpenCV 只负责 编解码（`cv2.imdecode` / `cv2.imencode`），任何系统上路径都不再经过 OpenCV。 返回值与 `cv2.imr
- **`services/event_hub.py`** (80 行) — PERF-1 P0 — 进程内事件枢纽(线程 → 事件循环桥)。 后台状态变更发生在**任意线程**:同步路由跑在 anyio 线程池、长任务跑在 daemon 线程; 但 WebSocket 下发必须在 **asyncio 事件循环**上。本枢纽做那座桥:``emit`` 可从任意线程 调用,经 ``loop.call_soon_threadsafe`` 把事件投进各客户端的 ``asyncio.Queue``,``/ws/event
  - 类：EventHub
- **`services/fs_utils.py`** (85 行) — Atomic file-write helpers — write to a unique sibling tmp, then os.replace. Why a shared helper (not per-handler copies): the codebase had several hand-rolled ``write_text`` persist sites with NO atomicity (a crash mid-w
- **`services/home_http.py`** (305 行) — 后端连「自家服务」（MotionGit、adudir）的出站：先直连，连不上再走系统代理，走代理成功后这个地址就一直走代理。 用户反馈 B261121-02（Windows 1.3.33）：识别字幕时后端经系统代理连 motiongit.com，代理把连接重置（WinError 10054）， 「上传口播音轨失败：连不上 MotionGit」；同一时刻应用主进程（motiongit-race.ts：先直连，都不通才走系统代理）一切正常。
  - 类：_Sticky、_Requester、HomeHttp、_Preferred
- **`services/interfaces.py`** (16 行) — Compatibility re-exports for service interfaces.
- **`services/local_whisper_scribe_service.py`** (459 行) — Local whisper.cpp ASR — Tier-0 prescan + offline transcription. Implements the :class:`ScribeService` Protocol so it is a drop-in for the cloud ElevenLabs / Gemini-multilang path. Shells out to a ``whisper-cli`` (whisper
  - 类：LocalWhisperScribeService
- **`services/motion_demo_service.py`** (92 行) — Read-only, owner-authorized viewing exports, separate from production assets. The source-only runtime does not bundle these videos. A local install is usable only when its bytes match the App-owned, frozen source manifes
  - 类：DemoMedia、MotionDemoService
- **`services/motion_director_run_service.py`** (305 行) — Durable receipts for the desktop template director, in existing ProductionRun. These are observations, never permission to execute/adopt a template. Recovery returns only a plan/media descriptions for revalidation by the
  - 类：LedgerConflictError、Payload、RunIdentity、StepObservation、Measurement、MaterialCard、Checkpoint、ExecutionBudget …共11
- **`services/motion_director_service.py`** (91 行) — Stateless Motion director using the existing centralized LLM policy/router.
  - 类：MotionDirectorService
- **`services/motion_director_voiceover_service.py`** (135 行) — AI director voiceover: copy text → one narration WAV for a Motion project that has no voice yet. The copy is split at sentence boundaries into requests the existing TTS preview path accepts (≤ 500 chars, billed per call)
- **`services/motion_presenter_service.py`** (184 行) — Real presenter adapters with exact-channel quotes and verified local media. Production registration includes only configured real services. Test providers are injected explicitly; no fake or alternate provider is selecte
  - 类：PresenterOptions、PresenterProvider、PresenterLease、MotionPresenterService
- **`services/motion_speech_service.py`** (309 行) — Shared real TTS providers, explicit choice and decoded audio evidence. This is preparation only. Utterance boundaries are not word timestamps or evidence that a presenter said the script. No silent/dev provider fallback.
  - 类：SpeechOptions、SpeechLease、MotionSpeechService
- **`services/motion_template_director_service.py`** (395 行) — AI director for protected Motion templates: one structured model call that plans shots from real captions. The desktop app compacts the template's public control catalogue and sends real subtitle cues; the reply is only 
  - 类：DirectorShot、DirectorOverlay、TemplateDirectorReply、DirectorRepairShot、DirectorShotReplacement、DirectorRepairFields、TemplateDirectorPatch、DirectorRepairContextShot …共16
- **`services/motion_visual_review_service.py`** (96 行) — Optional review of generated, hash-bound stills. Never edits a project.
  - 类：ReviewPayload、VisualReviewFrame、VisualReviewIssue、VisualReviewReply、VisualReviewRecord、VisualReviewRequest
- **`services/numba_guard.py`** (70 行) — numba 能不能用，先在子进程里试一次（B261117-10）。 签名发布版的随包 Python 是 hardened runtime、且没有 JIT 权限（entitlements 为空）：``import numba``（llvmlite 申请 可执行内存）时系统直接 SIGKILL（"Code Signature Invalid"）整个进程，没有 Python 异常可接。librosa 依赖 numba，所以 任何 ``impo
  - 类：NumbaUnavailable、_LazyLibrosa
- **`services/project_manifest_discovery.py`** (358 行) — Read-only ProjectManifest view over the existing per-module stores. The renderer project list is still the write owner. This module deliberately does not migrate or rewrite any module ``project.json``; it only discovers 
  - 类：ManifestMediaRef、DiscoveredProjectManifest、ProjectDiscoveryIssue、ProjectDiscoveryResult、_Candidate
- **`services/project_purge.py`** (73 行) — Move a purged project aside so the desktop app can put it in the system trash. 「彻底删除」不再由后端直接 ``rmtree``：后端先把工程目录原子地改名到同一磁盘上的 ``<projects_root>/.adudir-purge/<project_id>``（暂存），再由 Electron 主进程用 ``shell.trashItem`` 移到 macO
  - 类：ProjectPurgeConflict
- **`services/public_media.py`** (59 行) — Our own public media (media.openaicut.com: the music library's mirror, sound-effect packs, demo projects) fetched straight, past the computer's proxy, and through the proxy only when the straight way cannot connect. 总指挥 
- **`services/reference_video_service.py`** (268 行) — Optional, isolated ReShot runtime. Importing this module never downloads/imports Torch.
  - 类：ReferenceCancelled、ReferenceVideoService、LocalReferenceVideoService
- **`services/reference_video_worker.py`** (29 行) — Launched only by an explicit extension job, never imported by the application.
- **`services/services_utils.py`** (11 行) — Shared types for backend service modules.
- **`services/timeline_attachments.py`** (155 行) — Bounded inline USER data from the existing main-process attachment importer. No filesystem or URL resolution is granted by an attachment payload. Even a forged renderer payload is only user-supplied text/pixels, never a 
  - 类：TimelineAttachmentError、InlineImage、InlineText、InlineVideoFrame、PreparedCopilotAttachment、AttachmentContext
- **`services/voice_profiles_client.py`** (151 行) — （无说明）

### `services/audio_separation_service` — 3 模块 / 368 行

- **`services/audio_separation_service/__init__.py`** (20 行) — Audio separation service — 人声 / 伴奏分离。 Powers the BgmAutoMix "去除原 BGM" toggle: extracts pure vocals from a source clip so a new BGM can be mixed in without colliding with the original background music.
- **`services/audio_separation_service/audio_separation_service.py`** (289 行) — 人声/伴奏分离 — 智能配乐场景下"去除原素材 BGM"的底层能力。 封装 ``demucs-onnx``(HT-Demucs 跑在 onnxruntime + numpy 上，**不依赖 torch**）。 2026-06 从 ``audio-separator``(bs_roformer，硬依赖 torch + ~2GB CUDA 栈）迁移到 demucs-onnx：目标用户是普通内容创作者(无 GPU)，移除 torch 让默认安
  - 类：AudioDecodeError、AudioSeparationError、SeparationResult、AudioSeparationService、AudioSeparationServiceImpl
- **`services/audio_separation_service/fake_audio_separation_service.py`** (59 行) — Deterministic stub for tests — no model load, no inference. Returns canned ``SeparationResult`` paths (writes empty placeholder WAVs on demand) so route + handler tests don't need real audio files or audio-separator inst
  - 类：FakeAudioSeparationService

### `services/beat_detection_service` — 2 模块 / 167 行

- **`services/beat_detection_service/__init__.py`** (23 行) — 节拍检测 service — librosa.beat（v2.1 B-1f · Q6=完整三件事）。 用途（Q6 决策"完整三件事"）： ① 自动 BPM 检测 — admin panel 上传 BGM 时自动填 BgmLibraryEntry.bpm ② 节拍时间点列表 — 时间线 ruler 上画节拍 lane ③ "对齐到节拍"操作 — 用户选 cut 后微调到最近节拍 ±100ms 依赖：librosa>=0.10.0（pypr
- **`services/beat_detection_service/beat_detection_service.py`** (144 行) — librosa 节拍检测 — BPM + 节拍时间点 + cut 对齐。 性能：librosa.beat.beat_track 对 1 分钟 mp3 约 2-3 秒（CPU），可接受。 对 3 分钟以上音轨建议异步任务化（v2.1 §4 主线 A-2 Jobs 任务层）。 精度：beat_track 对节拍稳定的音乐准确率 > 90%；电子/重击乐 95%+； 古典/atonal 较差。本 service 返回 ``confidence
  - 类：BeatAnalysis、BeatDetectionService、BeatDetectionServiceImpl

### `services/bgm_library_service` — 11 模块 / 2,759 行

- **`services/bgm_library_service/__init__.py`** (26 行) — 跨工程 BGM 音乐库 service — catalog 持久化 + 上传/管理。 跟 ``timeline_ai.bgm_engine`` 的关系:本 service 管"有哪些音乐"(catalog state + 文件),engine 管"用 LLM 选哪首"(无状态算法)。route 层把两个 拼起来:库内 entries → engine 推荐 → 用户选 → 时间线落地。
- **`services/bgm_library_service/admin_catalog_client.py`** (227 行) — adudir.com BGM catalog 客户端 — 拉服务端维护的音乐库元数据。 架构: • 服务端真相:adudir.com /api/bgm-catalog/list 返当前 catalog • 客户端缓存:app_data_root() / cache / bgm-catalog.json,24h TTL • 启动时 sync-or-cache:有缓存且未过期 → 直接用;否则后台拉一次 • 在线失败:用 stale cac
  - 类：CatalogEntryRemote
- **`services/bgm_library_service/archive_org_fetcher.py`** (366 行) — Archive.org netlabels catalog fetcher — 无需鉴权,批量拉 300+ 首在线 mp3 URL 录入 BGM 库 catalog(不下载文件,选中应用时按需缓存)。 Archive.org 数据组织: • ``advancedsearch.php`` — Solr 搜索,返 identifiers + 一些 metadata(title/subject) • ``metadata/<identifie
  - 类：ArchiveOrgTrack
- **`services/bgm_library_service/bgm_library_service.py`** (1079 行) — 跨工程的 BGM 音乐库 — 用户/管理员收集 royalty-free mp3 后,所有短剧 工程共享。本服务是 catalog.json + 音频文件的薄包装。 为啥单独建 service 而不是塞 bgm_engine.py: • bgm_engine 是无状态的"读 catalog → 出推荐"算法,不关心 catalog 怎么 持久化。把 IO 拆出来让算法路径继续 pure(测试不需要碰磁盘)。 • catalog 是跨工程
  - 类：BgmLibraryEntry、_CatalogPayload、BgmLibraryError、_TransientDownloadError、BgmLibraryService、BgmLibraryServiceImpl
- **`services/bgm_library_service/catalog_refresher.py`** (239 行) — 多源 catalog 采集 + 校验 + 整合 — 由管理员侧 CLI 跑,产出 ``curated_catalog.json``,客户端启动时自动 ingest。 来源策略(多源冗余,单源 down 不影响整体): 1. Archive.org netlabels — 78k+ CC 授权专辑,无鉴权,海量但需筛选 2. OpenGameArt CC0 collections — 200+ 影视/游戏 BGM,质量较稳 3. (后续可
  - 类：CuratedEntry
- **`services/bgm_library_service/categories.py`** (65 行) — Music categories the app ships beside its library (02 / 用户 11-12: 「流行 Vlog」 background music). The catalog's own tags come and go with the curated / remote sync (each entry's ``mood_tags`` are rewritten there), so a cate
- **`services/bgm_library_service/fake_bgm_library.py`** (170 行) — Fake BgmLibraryService for tests — in-memory, no disk IO.
  - 类：FakeBgmLibraryService
- **`services/bgm_library_service/jamendo_source.py`** (222 行) — Jamendo API client — 抓 CC BY / CC0 音乐入 BGM 库。 Jamendo 是开源音乐平台，公开 API 免费用（需注册 client_id）。 Free Music 区里 CC BY / CC BY-SA / CC0 协议的曲子可以商业用（部分协议 需署名）。本 client 专挑可商用部分用作 ADuDir BGM 库的曲源。 API 文档：https://developer.jamendo.com/
- **`services/bgm_library_service/mirror.py`** (64 行) — The music library's mirror (总负责 11-14: archive.org is slow or blocked in China): each song of the catalog also on Cloudflare R2 at media.openaicut.com, by its SHA-256. ``mirror.json`` (written by scripts/bgm_mirror.py st
- **`services/bgm_library_service/seed_packs.py`** (162 行) — 一键导入预设音乐包 — 内置 OpenGameArt CC0 直链清单 + 元数据。 为啥不把 mp3 文件直接打进 git: • 单文件 1-30MB,几十首加起来几百 MB,污染 repo 历史 • 不同用户兴趣不同,有人要古装风有人要都市风,固定 bundle 不灵活 • CC0 文件本就公开,从源站现下载更新就行 为啥不全用 Pixabay: • Pixabay 不提供稳定 CDN 直链,要先抓 HTML 找 ``<source
  - 类：SeedPackTrack
- **`services/bgm_library_service/url_validator.py`** (139 行) — URL 有效性校验 — 跑 catalog 生成时刷一遍,把失效链接剔掉。 为啥不在运行时 / 用户请求时校验: • 用户开 modal → 300 个 HEAD 请求 → 至少 3-5s 才能展示首页,体验灾难 • 链接失效是少数案例(Archive.org 文件极少 404),离线一次刷过滤就够 策略: • HEAD 请求拿 Content-Type + Content-Length • 不支持 HEAD(Archive.org 偶
  - 类：UrlCheckResult

### `services/bgm_mood_tag_service` — 3 模块 / 193 行

- **`services/bgm_mood_tag_service/__init__.py`** (20 行) — 自动 mood-tag:让 Gemini 听一段 BGM 样本,产出 mood/style/bpm 标签。 入库时若用户没填 mood_tags(SP2),BgmLibraryServiceImpl.add_file 会 lazy 调本服务 推断标签——和"缺 BPM 时用 librosa 自动检测"是同一类侧效应(纯增益、失败静默回退)。 标签强约束在 ``MOOD_VOCAB`` / ``STYLE_VOCAB`` 内,避免碎片化近
- **`services/bgm_mood_tag_service/bgm_mood_tag_service.py`** (150 行) — Gemini 多模态听 BGM → 推断 mood/style/bpm 标签(SP2)。 复用 ``gemini_multilang_asr_service`` 同套音频喂法(Part.from_bytes + generate_content), 但产出结构化标签而非转录。标签强约束在 BGM 库的 MOOD_VOCAB / STYLE_VOCAB,模型只能选 词表里的词,避免"开心/嗨/happy"这种碎片。失败抛 ``BgmMoo
  - 类：BgmMoodTag、BgmMoodTagError、BgmMoodTagService、BgmMoodTagServiceImpl
- **`services/bgm_mood_tag_service/fake_bgm_mood_tag_service.py`** (23 行) — Test fake for BgmMoodTagService — returns a configured result without Gemini.
  - 类：FakeBgmMoodTagService

### `services/billing_client` — 2 模块 / 618 行

- **`services/billing_client/__init__.py`** (25 行) — （无说明）
- **`services/billing_client/billing_client.py`** (593 行) — BillingClient — thin HTTP wrapper around admin-panel /credits/{hold,settle,release}. Every backend service that consumes paid resources (LLM, video gen, image gen, TTS, ASR, voice clone, etc.) goes through this client to
  - 类：BillingError、InsufficientCreditsError、HoldHandle、BillingClient、_AccountBillingClient、BillingContext

### `services/creation_runtime` — 16 模块 / 4,855 行

- **`services/creation_runtime/__init__.py`** (17 行) — AI-native creation intake adapters and deterministic launch contracts.
- **`services/creation_runtime/conversation_context.py`** (23 行) — Bound model context without discarding the durable conversation history.
- **`services/creation_runtime/creation_discussion.py`** (112 行) — Deterministic projection for the pre-project creative discussion.
  - 类：CreationDiscussionProjection
- **`services/creation_runtime/creation_intent_router.py`** (138 行) — Deterministic homepage intent routing for the three official products. This layer only recommends a product. It never launches work, authorizes paid operations or silently enters a Beta product. Strong, product-specific 
- **`services/creation_runtime/execution_policy.py`** (152 行) — Authoritative execution policy for project conversation actions.
  - 类：ActionExecutionPolicy
- **`services/creation_runtime/motion_adapter.py`** (110 行) — Explicit Motion intake roles; entering a workspace never starts model work.
  - 类：MotionLaunchPlan、MotionCreationAdapter
- **`services/creation_runtime/screenplay_asset_projector.py`** (450 行) — Project screenplay asset-image batches into ProductionRun and WorkEvents.
  - 类：ScreenplayAssetProductionProjector
- **`services/creation_runtime/screenplay_video_projector.py`** (446 行) — Project screenplay video jobs into ProductionRun and transient WorkEvents.
  - 类：ScreenplayVideoProductionProjector
- **`services/creation_runtime/subtitle_input_workspace.py`** (143 行) — Private ASR snapshots: remove only directories with matching ownership proof.
- **`services/creation_runtime/subtitle_process_lock.py`** (96 行) — Kernel-owned subtitle execution claims and short ledger transactions. The files are stable synchronization objects, never completion records. They are not unlinked on release: replacing a locked inode could admit two own
  - 类：SubtitleProcessBusy
- **`services/creation_runtime/timeline_conversation_turn.py`** (41 行) — Durable timeline model request; proposals never imply applied edits.
- **`services/creation_runtime/timeline_subtitle_generation.py`** (638 行) — Content-bound subtitle reuse and clip checkpoints around the billed executor. The ProductionRun remains the only result ledger. Media is opened only after the route's authorizer accepts it, and network work never holds i
  - 类：BilledGenerator、SubtitleGenerationError、SubtitleGenerationResult、SubtitleMedia、_TranslationReceipts、_CheckCancel
- **`services/creation_runtime/timeline_subtitle_projector.py`** (897 行) — Durable ownership for conversational timeline subtitle generation. The existing timeline subtitle endpoint continues to own ASR/translation and the renderer continues to own the final timeline write. This projector keeps
  - 类：TimelineSubtitleStart、TimelineSubtitleProductionProjector
- **`services/creation_runtime/translation_adapter.py`** (463 行) — Deterministic intake and launch adapter for Translation projects. The adapter is intentionally model-free. An LLM may later extract a brief or choose this registered route, but file truth, readiness and executable action
  - 类：AttachmentFacts、AttachmentInspector、VideoMetadataProbe、LocalAttachmentInspector、TranslationLaunchPlan、TranslationLaunchPort、SubtitleTranslationLaunchPort、TranslationCreationAdapter
- **`services/creation_runtime/translation_projector.py`** (362 行) — Project SubtitleProject truth into the cross-module production ledger.
  - 类：TranslationProductionProjector
- **`services/creation_runtime/vlog_planning_projector.py`** (767 行) — Project conversational VLOG planning attempts into ProductionRun events.
  - 类：VlogPlanningStart、VlogPlanningProductionProjector

### `services/director_production` — 8 模块 / 1,194 行

- **`services/director_production/__init__.py`** (1 行) — App-owned director productions.
- **`services/director_production/catalog_sync.py`** (100 行) — Catalog handoff owned by the existing native edit journal. The renderer owns ProjectContext persistence. Native changes and the exact catalog before/after images commit together; further production is held until that ren
- **`services/director_production/demo_conversation.py`** (117 行) — Read-only imported Studio discussion; promotion reuses the normal session store.
- **`services/director_production/edit_requests.py`** (54 行) — Stable native-edit identity, committed in the existing edit journal/state. Missing receipts mean unconfirmed, never proof that a concurrent call did not run. A committed receipt describes a historical operation, not that
- **`services/director_production/edits.py`** (259 行) — Recoverable native-source transactions owned by the existing Adu project. The journal is outside the production's working tree. A crash before journal removal rolls back on the next project read; unrelated external write
- **`services/director_production/file_resources.py`** (77 行) — Binary payloads for the existing native edit journal and template artifacts. JSON records keep byte identities; immutable bytes travel inside the same .adudir.
- **`services/director_production/template_accumulation.py`** (148 行) — Metadata outbox committed with the existing project state/edit journal. Collection does no network IO or generation and never copies private prose or media. The event stream is an observation of existing task/Build facts
- **`services/director_production/workspace.py`** (438 行) — Managed working files inside one existing Adu project, not a second project DB. Users open .adudir. Source/Recipe/Run are implementation files in director/work. Creating a project never requires a pre-existing Run or sta
  - 类：DirectorWorkspaceError、DirectorWorkspace

### `services/elevenlabs_scribe_service` — 5 模块 / 644 行

- **`services/elevenlabs_scribe_service/__init__.py`** (39 行) — ElevenLabs Scribe ASR service — word-level transcription with speaker diarization and audio-event tagging. Powers the VLOG 工坊 ASR pipeline. Scribe is used because: - Per-word timestamps (not just per-segment) → can word-
- **`services/elevenlabs_scribe_service/fake_scribe_service.py`** (78 行) — Deterministic fake Scribe — wired in tests via ServiceBundle. Returns a small canned phrase set whose timing only depends on the source file's name (not its bytes), so tests stay reproducible across machines.
  - 类：FakeScribeService
- **`services/elevenlabs_scribe_service/gemini_adapter.py`** (109 行) — Gemini multilang ASR → ScribeService adapter. VlogHandler depends on the ``ScribeService`` Protocol. ElevenLabs Scribe is the original implementation (word-level + diarization), but Gemini's multilang ASR — already used 
  - 类：GeminiScribeAdapter
- **`services/elevenlabs_scribe_service/real_scribe_service.py`** (341 行) — Real ElevenLabs Scribe implementation. Uses the ``/v1/speech-to-text`` endpoint with the ``scribe_v1`` model. Response shape (relevant fields only): { "language_code": "zh", "language_probability": 0.99, "text": "...", "
  - 类：RealElevenLabsScribeService
- **`services/elevenlabs_scribe_service/scribe_service.py`** (77 行) — Scribe service Protocol — word-level ASR + diarization + audio events.
  - 类：ScribeServiceError、ScribeWord、ScribePhrase、ScribeResult、ScribeService

### `services/face_detection_service` — 3 模块 / 234 行

- **`services/face_detection_service/__init__.py`** (26 行) — Face detection service — detects the speaker's face bounding box in a keyframe so Remotion overlays can be placed in the empty region and not cover their face. Thin wrapper around OpenCV's Haar cascade. Pure-Python consu
- **`services/face_detection_service/face_detection_service.py`** (172 行) — Face detection on a single keyframe image. Used by the uploaded-video pipeline: after transcript confirm, the handler runs one keyframe per shot through here to get a face bounding box ratio. Remotion's overlay-safe-zone
  - 类：FaceDetectionError、FaceRegionRatio、FaceDetectionService、FaceDetectionServiceImpl
- **`services/face_detection_service/fake_face_detection_service.py`** (36 行) — Deterministic fake — no OpenCV dependency, no image I/O. Handler tests need a face-detection plug that produces predictable output without running a real detector; this returns the configured result for every call. Track
  - 类：FakeFaceDetectionService

### `services/gating_client` — 2 模块 / 271 行

- **`services/gating_client/__init__.py`** (17 行) — （无说明）
- **`services/gating_client/gating_client.py`** (254 行) — GatingClient — thin HTTP wrapper around admin-panel /gating/{check,consume}. 会员配额门控:在「用量计费(credits hold/settle)」之外,另一类不直接花钱、但要 按会员档限流的功能(对话次数、功能性 LLM 试用),走这个 client。 两类门控: • **每日对话上限**(``feature_key="daily_chat"``):免费用户每
  - 类：GatingError、QuotaExceededError、GatingUnavailableError、GatingClient

### `services/http_client` — 3 模块 / 121 行

- **`services/http_client/__init__.py`** (3 行) — （无说明）
- **`services/http_client/http_client.py`** (62 行) — HTTP client service protocol definitions.
  - 类：HttpTimeoutError、HttpResponseLike、HTTPClient
- **`services/http_client/http_client_impl.py`** (56 行) — HTTP client wrapper service.
  - 类：HTTPClientImpl

### `services/humanizer_service` — 3 模块 / 286 行

- **`services/humanizer_service/__init__.py`** (39 行) — Humanizer service — 去 AI 味脚本润色（v2.1 B6 · 主线 B 横向）。 定位：跨工程共用的"AI 文本润色"层，让 LLM 生成的旁白/解说/分镜描述 听起来不那么"模板感"。 调用方： • 视编助手 plan → script 阶段 • 短剧助手 旁白生成 • VLOG 助手 narration 润色 核心思想： • per-project 风格锁（首次润色后冻结 style_seed，保证一致性） • 
- **`services/humanizer_service/fake_humanizer.py`** (45 行) — Fake Humanizer — 测试用，按规则简单替换不调 LLM。
  - 类：FakeHumanizerService
- **`services/humanizer_service/humanizer_service.py`** (202 行) — Humanizer 实现 — 用 LLM 重写 AI 生成的脚本，去掉模板腔调。 提示词工程要点（基于实测）： 1. 不要说"重写"——LLM 会觉得任务太大，输出长度膨胀 用"按当前节奏轻微调整"反而效果好 2. 显式列出"AI 腔特征"：开头模板词（让我们/首先）、并列三件套、 被动语态、抽象副词（深入地/全面地）、首尾呼应套话 3. 给出 style_seed（同一 project 第一次 humanize 时随机选并固化） 保证
  - 类：HumanizerRequest、HumanizerResult、HumanizerService、HumanizerServiceImpl

### `services/image_gen_service` — 6 模块 / 1,392 行

- **`services/image_gen_service/ark_image_gen_service.py`** (258 行) — 火山引擎 Ark API 图片生成服务（Seedream 系列）。 使用 Bearer Token 认证，与视频生成共用同一个 JIMENG_API_KEY。 Endpoint: POST https://ark.cn-beijing.volces.com/api/v3/images/generations Model: doubao-seedream-4-5-251128
  - 类：ImageDownloadFailedError、ArkImageGenService
- **`services/image_gen_service/chatgpt_image_gen_service.py`** (584 行) — GPT 图片生成 — 通过 ADuDir API 通路的 OpenAI 兼容接口。 上游提供 ``POST /api/v1/images/{generations,edits}`` 端点,调用形态与官方 OpenAI Images API 一致;默认模型为 ``gpt-image-2``。 完整的端点契约、配置 / 重试 / 错误码矩阵 / curl 速查见 ``docs/CODEX_PROXY_IMAGE_GEN.md``。本文件只是
  - 类：ChatGPTImageGenError、ChatGPTImageGenUncertainError、_RetryableUpstreamError、ChatGPTImageGenService
- **`services/image_gen_service/gemini_image_gen_service.py`** (263 行) — Google Gemini image generation — REST client. Default model: ``gemini-3-pro-image-preview`` — the Gemini 3 Pro Image model (branded "Gemini 3 Pro × Nano Banana"). Supports text→image, multi-image fusion / edit, and multi
  - 类：GeminiImageGenError、GeminiImageGenService
- **`services/image_gen_service/image_gen_service.py`** (29 行) — Image generation service Protocol.
  - 类：ImageGenService
- **`services/image_gen_service/jimeng_image_gen_service.py`** (131 行) — 即梦 (Jimeng / Volcengine visual) image generation service.
  - 类：JimengImageGenService
- **`services/image_gen_service/siliconflow_image_gen_service.py`** (127 行) — 硅基流动 (SiliconFlow) 图片生成服务。 支持 Kolors、FLUX.1、Stable Diffusion 等多种模型。 认证: Bearer Token (SILICONFLOW_API_KEY) Endpoint: POST https://api.siliconflow.cn/v1/images/generations 文档: https://docs.siliconflow.cn/api-reference/ima
  - 类：SiliconFlowImageGenService

### `services/lipsync_service` — 5 模块 / 958 行

- **`services/lipsync_service/__init__.py`** (42 行) — Lipsync service: (audio, reference video) → mp4 of the reference speaker mouthing the audio. The voiceover module uses this to "finish" pieces where the tech-blogger only shot the opening 5-30s + wrote the rest of the na
- **`services/lipsync_service/fake_lipsync_service.py`** (112 行) — FakeLipsyncService — used in tests AND when the user hasn't configured a real lipsync provider yet. Behaviour: • Copies the reference video to the output path (so the rendered timeline shows the reference speaker, just n
  - 类：FakeLipsyncService
- **`services/lipsync_service/lipsync_service.py`** (113 行) — Lipsync service Protocol — (audio_path, reference_video_path) → lipsync mp4 of the reference speaker mouthing the audio. Used by the voiceover module to fabricate "speaker continuing to talk" shots from a short reference
  - 类：LipsyncResult、LipsyncError、LipsyncService
- **`services/lipsync_service/runninghub_infinitetalk_service.py`** (259 行) — RunningHubInfiniteTalkService — 视频驱动对口型 via RunningHub InfiniteTalk。 实现与 ViduLipsyncService 相同的 ``LipsyncService`` 协议(音频 + 参考视频 → 驱动后 视频),但走 **RunningHub InfiniteTalk**(WanVideo2.1 + MultiTalk 视频驱动版):保留真实 footage、只重驱动嘴。是
  - 类：RunningHubInfiniteTalkService
- **`services/lipsync_service/vidu_lipsync_service.py`** (432 行) — ViduLipsyncService — calls Vidu (https://platform.vidu.cn) /ent/v2/lip-sync. Provider docs: • Lip-sync submit: https://platform.vidu.cn/docs/lip-sync • Task query: https://platform.vidu.cn/docs/search-task-api Auth & key
  - 类：ViduLipsyncService

### `services/llm_service` — 12 模块 / 2,471 行

- **`services/llm_service/_error_classify.py`** (153 行) — Shared network-error classification + retry backoff for the LLM services. Gemini / ChatGPT / Claude each independently string-matched exceptions into coarse categories (auth / rate_limit / timeout / …) and computed their
- **`services/llm_service/chatgpt_llm_service.py`** (405 行) — ChatGPT LLM service — 通过 ADuDir Codex 代理的 OpenAI 兼容接口调 GPT。 Codex 代理把 GPT/Codex 模型包装成 ``POST /api/v1/chat/completions`` 端点。 当前对话默认模型为 ``gpt-6-luna``；其它模型以服务实时目录为准。 新增调用点前先看 ``docs/CODEX_PROXY_IMAGE_GEN.md`` — 那里有完整的端点契约、
  - 类：ChatGPTLLMError、ChatGPTLLMService
- **`services/llm_service/claude_llm_service.py`** (328 行) — Anthropic Claude LLM service. ⚠️ DORMANT 2026-05 起：服务不再运行时 import。原因：api.anthropic.com 在 CN 被墙， 未挂自有 relay（CF Worker /anthropic/* 路径尚未上线）。app_handler.py 的 LLMRouter 把 "anthropic" provider 注册为 _ClaudeDisabledStub，调用即清晰报错。
  - 类：ClaudeLLMError、ClaudeLLMService
- **`services/llm_service/connection_diagnostics.py`** (43 行) — Explicit tiny GPT probe: no project data and no provider/model fallback.
- **`services/llm_service/gemini_llm_service.py`** (498 行) — Gemini LLM service implementation.
  - 类：GeminiLLMService
- **`services/llm_service/llm_router.py`** (244 行) — LLMRouter — single dispatch point for all LLM chat calls. Why this exists --------------- Before the router, every handler that called an LLM had its own ad-hoc plumbing: • ``PopcutHandler`` carried ``self._llm`` (defaul
  - 类：ChatResult、LLMRouter
- **`services/llm_service/llm_service.py`** (60 行) — LLM service Protocol – chat with a large language model.
  - 类：LLMTruncatedError、ChatMessagePayload、LLMService
- **`services/llm_service/model_policy.py`** (12 行) — Desktop-owned roles; changing catalog order never changes task routing.
- **`services/llm_service/model_registry.py`** (409 行) — Central registry of LLM models supported by the backend. Single source of truth for: • model id → provider mapping (used by LLMRouter for prefix-based routing) • display metadata (name, family, speed tier) — surfaced via
  - 类：LLMModelInfo
- **`services/llm_service/motiongit_chat_llm.py`** (246 行) — MotionGit 账户的 Aripu 大模型（``/chat/completions``，模型 ``aripu-1``），按 LLMService 的 ``chat`` 调用。 总指挥 11-15（免登录：「填入 API 直接调用」）：关联了 MotionGit Key 时，字幕翻译（任意语种）、字幕「AI 润色」、 智能配乐的情绪选择都走它，不需要阿杜账号；照常静默扣 MotionGit 积分。没关联时仍用原来的模型路由 （``Mo
  - 类：MotionGitChatError、MotionGitModelRefused、_Http、MotionGitChatLLM、_Busy、MotionGitPreferredLLM
- **`services/llm_service/request_limits.py`** (47 行) — Task-local limits for a caller that already owns the whole production budget. Do not mutate shared provider instances: unrelated requests keep their own retry policy.
- **`services/llm_service/request_progress.py`** (26 行) — Thread/task-local request notices; never carry prompts, URLs or credentials.

### `services/loudness_measure_service` — 3 模块 / 160 行

- **`services/loudness_measure_service/__init__.py`** (15 行) — 响度测量 service — ffmpeg loudnorm 实测 LUFS + 真峰(最后一公里·统一响度)。
- **`services/loudness_measure_service/fake_loudness_measure_service.py`** (26 行) — FakeLoudnessMeasureService — 测试/embedded 用,不 spawn ffmpeg。 按路径返回预置实测值,缺省返回一个固定 fallback,便于断言 plan 流穿。
  - 类：FakeLoudnessMeasureService
- **`services/loudness_measure_service/loudness_measure_service.py`** (119 行) — 响度测量 service — ffmpeg loudnorm 实测 LUFS + 真峰(纯 DSP,无 AI)。 最后一公里「统一响度」的测量端:给一条音轨/音频文件,用 ffmpeg 的 ``loudnorm`` filter(ITU-R BS.1770)单 pass print 出 measured_I(综合响度 LUFS)和 measured_TP(真峰 dBTP)。其上的归一决策在 ``timeline_ai.finishing
  - 类：MeasuredLoudness、LoudnessMeasureService、LoudnessMeasureServiceImpl

### `services/motion_template_service` — 29 模块 / 4,455 行

- **`services/motion_template_service/__init__.py`** (4 行) — Frozen official Motion runtime integration boundary.
- **`services/motion_template_service/adapter.py`** (549 行) — Service-owned one-pack execution plan; paths never come from client commands.
- **`services/motion_template_service/audio_reuse.py`** (187 行) — Reuse a locally attested visual project only for whole-film gain changes. This is not a render cache: content must match exactly apart from audio_settings, all consumed inputs are sealed again, and the new attempt owns i
  - 类：AudioReuseError、AudioReuse
- **`services/motion_template_service/bridges.py`** (66 行) — Data-only bridges from immutable App artifacts into the frozen renderer.
- **`services/motion_template_service/collections.py`** (118 行) — Prepare actual collection media from sealed files; never loop or pad input.
- **`services/motion_template_service/display_media.py`** (68 行) — Materialize explicit display edits from sealed inputs, before official sampling.
- **`services/motion_template_service/longpath.py`** (33 行) — Windows 长路径的文件读写入口。 制作尝试目录位于用户数据目录深处，冻结的引擎副本（runtime/packs、runtime/node_modules） 再叠加七八十个字符的相对路径，整条路径会超过 Windows 默认的 260 字符上限（MAX_PATH）。 系统未开启 LongPathsEnabled 时，普通路径的 mkdir/open/stat 会报 WinError 3 或 206； 加上 \\?\ 前缀的扩展路径不
- **`services/motion_template_service/master.py`** (340 行) — Normalize one accepted narration clip and prepare real local Vision tracking.
- **`services/motion_template_service/media_timing.py`** (51 行) — Registered display-video capacity; no files, user text or code are read.
- **`services/motion_template_service/mixer.py`** (66 行) — Exactly one final mixer with finite numeric App gain controls.
- **`services/motion_template_service/music.py`** (88 行) — Bind explicitly registered music to the frozen engine's own track decoder. No implicit loop, stretch, pad or copied old score; the macro synthesis keeps its own score envelope and action-SFX normalization.
- **`services/motion_template_service/process.py`** (339 行) — Argument-vector-only child execution with bounded logs and process-group cancellation.
  - 类：MotionProcessError
- **`services/motion_template_service/process_lease.py`** (141 行) — Native-process fences for private Motion work directories. Disk records never authorize signalling a PID. An inherited kernel lock keeps recovery from reclaiming bytes until the live supervisor has stopped writing.
- **`services/motion_template_service/process_ownership.py`** (62 行) — Native ownership proof for trusted commands that detach between snapshots. The per-execution nonce is inherited by the frozen toolchain's child processes. Only an exact environment entry is compared; native environment b
- **`services/motion_template_service/process_supervisor.py`** (85 行) — App-owned process guardian; only the fixed parent entry point invokes it.
- **`services/motion_template_service/process_windows.py`** (268 行) — Windows: a Motion command's whole process tree in one Job Object (Windows-adapt 11-15). POSIX keeps its independent guardian (process_supervisor.py): a lease fence, process groups and signals. Windows has no process grou
  - 类：JobApi、_KernelJobs
- **`services/motion_template_service/service.py`** (403 行) — Read-only runtime readiness and a fail-closed App-to-official-engine boundary. The upstream runtime (3.13.0-rc.2, the only registered engine) is real and byte-for-byte frozen. Its public macro CLI is wrapped by explicit 
  - 类：MotionRuntimeError、MotionTemplateService
- **`services/motion_template_service/sfx.py`** (91 行) — Sealed single-event sound preparation using the frozen collector identity.
- **`services/motion_template_service/sfx_worker.py`** (179 行) — Observe one official synthesis, then alter explicitly selected wet events. The shared generator RNG and track normalizer run exactly once, unmodified. Sparse event stems reuse that same reverb impulse. Default WAV bytes 
- **`services/motion_template_service/shot_thumbnails.py`** (65 行) — Small, content-addressed covers from the attested compiled-page inspection.
- **`services/motion_template_service/source_audio.py`** (143 行) — Explicit evidence audio on compiled video clocks; no per-group mastering.
- **`services/motion_template_service/storage.py`** (117 行) — Attempt-local free-space preflight, not a renderer size or disk-quota claim.
  - 类：StorageBudget
- **`services/motion_template_service/tests/test_runtime.py`** (294 行) — No providers, paid APIs, private media or unittest.mock in these checks.
  - 类：MotionBridgeTests
- **`services/motion_template_service/text_layout.py`** (148 行) — Bounded App-owned inspection of actual compiled text, before video encoding.
- **`services/motion_template_service/timing.py`** (112 行) — Official choreography preflight before sealing media or preparing frames.
- **`services/motion_template_service/timing_worker.py`** (75 行) — Read-only timing check in an isolated child; no media or project code is read.
- **`services/motion_template_service/toolchain.py`** (199 行) — Closed, offline dependencies supplied by the trusted desktop installer. This manifest is App configuration, never project/request input. Its hashes detect changed installation bytes; the installer/App signature establish
  - 类：ToolchainError、VerifiedToolchain
- **`services/motion_template_service/worker.py`** (73 行) — App-owned subprocess entry: frozen tracking hook, unmodified upstream builder. Only service-generated paths inside one attempt are accepted. This script is not an API and never evaluates client-supplied Python/JS or load
- **`services/motion_template_service/yunet_face_track.py`** (91 行) — Person tracking without Vision (总指挥 11-15): OpenCV's YuNet face detector, the same contract as face_track.swift. python -I -B yunet_face_track.py <dir> <step> <model.onnx> -> per sampled .jpg (sorted; every <step>-th), "

### `services/pexels_service` — 3 模块 / 423 行

- **`services/pexels_service/__init__.py`** (34 行) — 跨工程视觉素材 service — Pexels API 接入（v2.1 B-1b）。 用于： • BGM 自动配图 • VLOG 空镜补足 • 视编 storyboard shot.visual_spec 为空时的自动找图 • 短剧 ShotCard B-roll fallback API：https://www.pexels.com/api/ - 免费层 200 req/hr · 20 000 req/月 - 邮箱秒批，admin 
- **`services/pexels_service/fake_pexels.py`** (56 行) — Fake Pexels service — 测试用，不发网络请求。
  - 类：FakePexelsService
- **`services/pexels_service/pexels_service.py`** (333 行) — Pexels API service — 视觉素材搜索 + 下载 + LRU 缓存。 设计目标： • API key 缺失时不抛错，返回空结果（admin 未配 → UI 显示"未启用"） • 同 query 5 分钟内复用响应（避免撞免费层 200 req/hr） • 下载文件落到 ``app_data_root()/pexels-cache/``，LRU 200 MB 上限 • Protocol + Real + Fake 三件套（
  - 类：PexelsMedia、PexelsSearchResult、PexelsError、PexelsService、PexelsServiceImpl

### `services/photo_avatar_service` — 6 模块 / 894 行

- **`services/photo_avatar_service/__init__.py`** (42 行) — Photo-avatar service: (photo, audio) → 数字人口播 mp4。 口播助手的 ``photo_avatar`` source_kind 用它:一张人像 + 一段配音 → 会说话的 talking-head。区别于对口型 lipsync(驱动已有视频的嘴)—— 这里只有静态图,模型 要自己生成头部/口型/手势。 多实现,app_handler 按 env/admin key 选(``PHOTO_AVATA
- **`services/photo_avatar_service/fake_photo_avatar_service.py`** (103 行) — FakePhotoAvatarService — 测试用 + 用户未配置 RunningHub key 时的降级路径。 行为:把照片定格成一段视频(时长 = 配音时长)+ mux 配音。若 ffmpeg 不可用, 退化成只复制一张图占位,保证管线端到端能跑完。 这是优雅降级路径 —— UI 会提示"未配置数字人 key,产物为照片占位",而不是 预览时直接 HTTP 500。
  - 类：FakePhotoAvatarService
- **`services/photo_avatar_service/omnihuman_photo_avatar_service.py`** (209 行) — OmniHumanPhotoAvatarService — 照片+音频 → 数字人口播,经**火山引擎 OmniHuman1.5**。 国内直连无代理 + 中文口型强。**鉴权 = 火山 AK/SK 的 V4 HMAC-SHA256 签名**(智能视觉服务/CV, 非方舟 Ark 的单 API Key —— 是两套独立密钥体系)。契约按官方文档(docs/85621/1829013 + 公共参数 docs/6369/67268,2025
  - 类：OmniHumanPhotoAvatarService
- **`services/photo_avatar_service/photo_avatar_service.py`** (74 行) — Photo-avatar service Protocol — (photo, audio) → talking-head mp4 of the person in the photo mouthing the audio. 口播助手的 `photo_avatar` source_kind 用它:从**一张静态人像 + 一段配音**直接 生成会说话的数字人视频。这跟对口型 lipsync(驱动**已有视频**的嘴,见 ``lipsync
  - 类：PhotoAvatarResult、PhotoAvatarError、PhotoAvatarService
- **`services/photo_avatar_service/runninghub_photo_avatar_service.py`** (303 行) — RunningHubPhotoAvatarService — 照片+音频 → 数字人口播,经 RunningHub 云 ComfyUI。 跑已发布的 WanVideo2.1 multitalk workflow:上传图(节点 180)+ 音(节点 6)→ 提交 workflow → 轮询 → 下载产物(节点 151)。实测验证见 ``scripts/runninghub_avatar_verify.py`` 与记忆 [[xiaowen-
  - 类：RunningHubPhotoAvatarService
- **`services/photo_avatar_service/wavespeed_photo_avatar_service.py`** (163 行) — WaveSpeedPhotoAvatarService — 照片+音频 → 数字人口播,经 WaveSpeedAI。 跑**和 RunningHub 同款模型**(InfiniteTalk / MultiTalk,即 WanVideo2.1+MultiTalk),但 WaveSpeed 是专业推理加速平台:端到端 ~2 分钟(InfiniteTalk ~113s / MultiTalk ~152s), 比 RunningHub 的 15
  - 类：WaveSpeedPhotoAvatarService

### `services/pixabay_service` — 3 模块 / 349 行

- **`services/pixabay_service/__init__.py`** (26 行) — Pixabay API service — Pexels 备用，图片/插画/音乐分类更全（v2.1 B-1c）。 API：https://pixabay.com/api/docs/ - 免费层 100 req/min（软上限） - 邮箱秒批，admin panel `provider_credentials.pixabay` 录入 api_key - CC0 免署名商用 - **国内有时被墙，走东京代理通路**
- **`services/pixabay_service/fake_pixabay.py`** (51 行) — Fake Pixabay service — 测试用。
  - 类：FakePixabayService
- **`services/pixabay_service/pixabay_service.py`** (272 行) — Pixabay API service — Pexels fallback。 Pixabay 与 Pexels 主要差异： • api_key 走 query string 不走 header • photo / video 用 ``image_type=photo`` / 独立 /videos 子路径 • 响应根 ``hits`` 数组（不是 photos/videos） • 商用许可需检查 ``pixabay_license`` 字
  - 类：PixabayMedia、PixabaySearchResult、PixabayError、PixabayService、PixabayServiceImpl

### `services/pricing_client` — 2 模块 / 531 行

- **`services/pricing_client/__init__.py`** (11 行) — （无说明）
- **`services/pricing_client/pricing_client.py`** (520 行) — PricingClient — single source of truth for vendor cost (RMB) in the backend. Why this exists --------------- Before this module, every paid service hard-coded its vendor RMB rate inline (``duration_min * 0.30`` for ASR, 
  - 类：PricingClient

### `services/reference_read_service` — 1 模块 / 247 行

- **`services/reference_read_service/__init__.py`** (247 行) — Bounded, unauthenticated public-page reading; never invokes a model/provider.
  - 类：ReferenceReadError、PageResponse、ReferenceTransport、PublicPageTransport、_Text、ReferenceReadService

### `services/reference_video_analysis_service` — 3 模块 / 552 行

- **`services/reference_video_analysis_service/__init__.py`** (29 行) — Reference video V2 — Stage 1 全局理解 service。 Re-exports the Protocol + dataclasses from the impl module so callers (``backend/popcut/reference_v2/``) can ``from services.reference_video_analysis_service import ...`` withou
- **`services/reference_video_analysis_service/fake_reference_video_analysis_service.py`** (93 行) — Fake ``ReferenceVideoAnalysisService`` for tests — no Gemini, no network, no ffmpeg. Returns a deterministic ``ReferenceAnalysis`` derived from the input file path so tests can assert on the wiring without paying real LL
  - 类：FakeReferenceVideoAnalysisService
- **`services/reference_video_analysis_service/reference_video_analysis_service.py`** (430 行) — 参考视频翻拍 V2 — Stage 1 全局理解 service。 跟原 ``video_caption_service``(逐镜头碎片分析)不同,这个 service 一次性 看整段视频的稀疏关键帧 + ASR 全文,让 Gemini Pro 给出**贯穿性的故事/角 色/场景/道具结构**,作为后续 Stage 2(镜头拆解 + 关联)和 Stage 3(用 户改写种子)的数据源。 为啥不用现有的 ``video_caption_s
  - 类：ReferenceVideoAnalysisError、ReferenceCharacter、ReferenceScene、ReferenceProp、NarrationSegment、ReferenceAnalysis、ReferenceVideoAnalysisService、GeminiReferenceVideoAnalysisService

### `services/script_reverse_service` — 3 模块 / 499 行

- **`services/script_reverse_service/__init__.py`** (17 行) — V3 Stage 2 — 全片级 Gemini 2.5 Pro 剧本反拆。对整段参考片调一次 Pro 模型,产出 logline / 角色弧线 / 风格基调,供下游 prompt 拼装合入 每个 shot 的生成 prompt。
- **`services/script_reverse_service/fake_script_reverse_service.py`** (52 行) — Fake ``ScriptReverseService`` — 测试用,不调网络。 支持三种模式: • 默认:返回固定的"古装权谋"反拆,字段都填上,够下游 prompt 拼装用 • ``override=...`` 注入特定 fixture • ``should_raise=True`` 模拟服务失败(测降级路径) 记录调用细节(``last_input``, ``call_count``)便于断言。
  - 类：FakeScriptReverseService
- **`services/script_reverse_service/script_reverse_service.py`** (430 行) — 全片级 Gemini 2.5 Pro 剧本反拆 — V3 翻拍的"导演意图"上下文。 跟 ShotInsight 的关系: • ShotInsight 看**单段切片** → 每段镜头的画面/动作/情绪 • ScriptReverse 看**整部参考片** → 全片的 logline / 角色弧线 / 风格基调 • 两者产物在 Stage 2 拼装 prompt 阶段合并:每个 shot prompt = 全片基调(本服务)+ 本段细节
  - 类：ScriptReverse、ScriptReverseError、ScriptReverseService、GeminiScriptReverseService

### `services/sfx_library_service` — 3 模块 / 1,501 行

- **`services/sfx_library_service/__init__.py`** (24 行) — 跨工程 SFX 音效库 — 短促音效，按 category（动作类型）+ tags（关键词） 管理。架构跟 ``BgmLibraryService`` 对照，但语义不同（SFX 是点睛瞬间，BGM 是铺底氛围）。
- **`services/sfx_library_service/sfx_library_service.py`** (1004 行) — 跨工程的 SFX 音效库 — 短促音效（破门 / 玻璃碎 / 转场 whoosh / 脚步 等）， 所有工程共享。架构跟 ``BgmLibraryService`` 对照，差异： • 时长域：0.1-5s（vs BGM 30s-5min） • 分类轴：``category``（动作类型）+ ``tags``（关键词，如 "door"/"glass"/"metal"） 替代 BGM 的 ``mood_tags`` + ``style`` 
  - 类：SfxLibraryEntry、_CatalogPayload、SfxLibraryError、SfxLibraryService、SfxLibraryServiceImpl
- **`services/sfx_library_service/sfx_pack_installer.py`** (473 行) — 「全部音效」下载包安装器：按随安装包的 packs.json 下载、校验、解包到应用数据目录。 安全边界（与首页 demo 资源下载同口径，见 docs/HOME_DEMO_DISTRIBUTION_2026-10-21.md）： · 下载地址只来自随安装包的 packs.json（https），前端只传固定包名 "full"，不传 URL/路径； · 禁止重定向、超时、按清单字节数封顶，SHA256 必须与清单一致； · zip 成员
  - 类：SfxPackError、_BadSize、PackFetcher、NoResume、_Throttle、PackStatus、SfxPackInstaller、_Cancelled

### `services/share_service` — 2 模块 / 161 行

- **`services/share_service/__init__.py`** (16 行) — Public HTML share hosting (分享剪辑脚本链接).
- **`services/share_service/share_service.py`** (145 行) — ShareService — host a generated HTML page at a public, persistent URL. The desktop app has no public webserver of its own, so a "share this as a link" feature uploads the HTML to the admin panel (adudir.com), which store
  - 类：ShareError、ShareResult、ShareService、RealShareService、FakeShareService

### `services/shot_plan_service` — 3 模块 / 821 行

- **`services/shot_plan_service/__init__.py`** (21 行) — V4 Stage B — 叙事级分镜规划 service。 依赖 Stage A 的 ``StoryUnderstanding``；不直接调用 Stage A 服务 — V4 编排 （``popcut/reference_v4/process.py``）负责把 A 的产物喂给 B。
- **`services/shot_plan_service/fake_shot_plan_service.py`** (89 行) — Fake ShotPlanService — 测试用，不调网络。 支持三种模式（跟 FakeStoryUnderstandingService 同模式）： • 默认：返回 fixture shot list，引用 FakeStoryUnderstandingService 默认 fixture 的 id（p1/p2/s1/os1/kp1） • ``override=...`` 注入特定 fixture • ``should_raise=
  - 类：FakeShotPlanService
- **`services/shot_plan_service/shot_plan_service.py`** (711 行) — V4 Stage B — 叙事级分镜规划（Gemini 2.5 Pro 第二次调用）。 跟 Stage A ``StoryUnderstandingService`` 的关系： • Stage A 看整片输出 StoryUnderstanding（剧本 + 主角 + 场景实体 + 节拍） • Stage B **依赖 Stage A 的产物**，把 StoryUnderstanding JSON 作为 prompt 一部分输入，跟视频一
  - 类：PlannedShot、ShotPlan、ShotPlanError、ShotPlanService、GeminiShotPlanService

### `services/silence_detect_service` — 3 模块 / 84 行

- **`services/silence_detect_service/__init__.py`** (6 行) — 静音检测 service — ffmpeg silencedetect(内容感知去废话的测量侧)。
- **`services/silence_detect_service/fake_silence_detect_service.py`** (23 行) — FakeSilenceDetectService — 测试/embedded 用,不 spawn ffmpeg;按路径返回预置静音区间。
  - 类：FakeSilenceDetectService
- **`services/silence_detect_service/silence_detect_service.py`** (55 行) — 静音检测 service — spawn ffmpeg -af silencedetect(纯阈值 DSP,无 AI)。 重副作用(spawn ffmpeg 解码音轨),按仓库约定封成 Protocol + real + Fake;测试/embedded 注 Fake。 区间解析在 ``timeline_ai.finishing_silencecut``(纯函数、可单测);本 service 只管跑 ffmpeg。 形态与 freeze
  - 类：SilenceDetectService、SilenceDetectServiceImpl

### `services/story_understanding_service` — 3 模块 / 957 行

- **`services/story_understanding_service/__init__.py`** (27 行) — V4 Stage A — 整片故事理解 service。 跟 V3 ScriptReverseService 的关系：超集（多出主角识别、场景一致性、节拍、 推断剧本.md）。V4 上线 30 天稳定后 V3 service 可清理。
- **`services/story_understanding_service/fake_story_understanding_service.py`** (127 行) — Fake StoryUnderstandingService — 测试用，不调网络。 支持三种模式（跟 FakeScriptReverseService 同模式）： • 默认：返回固定的"古装权谋"理解，3 主角 + 2 配角 + 2 recurring + 2 oneshot + 2 prop + 3 beats，够 V4 编排测试用 • ``override=...`` 注入特定 fixture • ``should_raise=T
  - 类：FakeStoryUnderstandingService
- **`services/story_understanding_service/story_understanding_service.py`** (803 行) — V4 Stage A — 整片故事理解（Gemini 2.5 Pro 一次性输出）。 跟 V3 ``ScriptReverseService`` 的关系： • ScriptReverse 只产 7 个全片级字段（logline / genre / tone / ...） • StoryUnderstanding 是它的**超集**，多出主角识别 / 配角 / recurring vs oneshot 场景区分 / 关键道具 / 叙事节拍
  - 类：StoryProtagonist、StoryScene、StoryProp、NarrativeBeat、StoryUnderstanding、StoryUnderstandingError、StoryUnderstandingService、GeminiStoryUnderstandingService

### `services/storyboard_service` — 3 模块 / 266 行

- **`services/storyboard_service/__init__.py`** (8 行) — Storyboard draft service — decomposes a reference video into per-shot cards.
- **`services/storyboard_service/storyboard_service.py`** (79 行) — Storyboard segmentation — reference video → list of Shot cards. This service is pure logic: given a video path and/or a transcript, produce the time-sliced Shot list. It does NOT do transcription (see TranscriptionServic
  - 类：Shot、StoryboardService
- **`services/storyboard_service/storyboard_service_impl.py`** (179 行) — PySceneDetect-backed StoryboardService implementation.
  - 类：StoryboardServiceImpl

### `services/subtitle_service` — 11 模块 / 3,164 行

- **`services/subtitle_service/__init__.py`** (81 行) — Subtitle service — multilingual ASR + translation + SRT/VTT/TXT export. The 翻译助手 (Translation Assistant) project type uses this service for its core pipeline: upload → transcribe_multilang (per-segment language tagged) →
- **`services/subtitle_service/asr_diagnostics.py`** (51 行) — Local, project-scoped diagnostics for subtitle ASR runs.
- **`services/subtitle_service/asr_timing.py`** (214 行) — Deterministic ASR timestamp validation and speech-coverage helpers. Model timestamps are advisory. This module is the single boundary that turns them into timeline-safe values: each provider response is validated against
  - 类：TimingAdjustment、TimingNormalizationResult
- **`services/subtitle_service/audio_chunking.py`** (704 行) — Long-audio chunked ASR — VAD-guided. Why chunking: Gemini's output token cap (~65 K for Flash) silently truncates word-level transcripts of long files, and timestamp accuracy degrades as audio length grows. Chunking side
  - 类：VadChunkSnapshot、TranscribeEvent、_Transcriber
- **`services/subtitle_service/audio_compression.py`** (204 行) — Auto-shrink audio to fit Gemini's 18 MB inline-blob ceiling. Calculates the highest mono-AAC bitrate that fits the target byte budget across the audio's actual duration, then re-encodes with ffmpeg. Caps at 96 kbps (abov
  - 类：AudioCompressionError
- **`services/subtitle_service/audio_vad.py`** (308 行) — Voice Activity Detection (VAD) for chunk boundary discovery. Uses ffmpeg's built-in ``silencedetect`` filter — no new dependencies. The filter scans the audio for sustained silence and prints the ``silence_start`` / ``si
  - 类：SpeechChunk
- **`services/subtitle_service/fake_multilang_asr_service.py`** (85 行) — Deterministic multilingual ASR stub for tests. Returns a canned 6-segment 3-language transcript (zh / en / ru), so handler + route tests can exercise upload → transcribe → translate → export without hitting Gemini. Segme
  - 类：FakeMultilangAsrService
- **`services/subtitle_service/gemini_multilang_asr_service.py`** (632 行) — Gemini-backed multilingual ASR — strict-JSON per-segment language tag. Verified working against ru/zh-CN/en mixed audio in May 2026 (see ``/tmp/asr-test/test_multilang_asr.py`` proof-of-concept). The prompt asks Gemini t
  - 类：GeminiMultilangAsrService
- **`services/subtitle_service/multilang_asr_service.py`** (64 行) — Multilingual ASR Protocol — used by SubtitleHandler + cross-module callers. Distinct from ``services.voiceover_asr_service.VoiceoverAsrService`` because: • Result returns a ranked ``detected_languages`` list (voiceover g
  - 类：MultilangAsrError、MultilangAsrWord、MultilangAsrSegment、MultilangAsrResult、MultilangAsrService
- **`services/subtitle_service/subtitle_export.py`** (211 行) — SRT / VTT / TXT / JSON serialization for ``SubtitleSegment`` lists. All serializers are pure functions — no I/O, no project state. Caller decides the destination (write to disk, return as HTTP body, send to ffmpeg stdin)
- **`services/subtitle_service/translation_pipeline.py`** (610 行) — Batch-translate ``SubtitleSegment``s into a target language. Pattern lifted from ``backend/timeline_ai/subtitle_engine.py`` — LLM batch with stable per-segment ids ("s0" / "s1" / ...) so the model can't drop or reorder. 
  - 类：TranslationError、TranslationCancelled、_TranslationRequestGate

### `services/task_runner` — 3 模块 / 55 行

- **`services/task_runner/__init__.py`** (3 行) — （无说明）
- **`services/task_runner/task_runner.py`** (18 行) — Task runner service protocol definitions.
  - 类：TaskRunner
- **`services/task_runner/threading_runner.py`** (34 行) — Background task runner service.
  - 类：ThreadingRunner

### `services/telemetry_client` — 2 模块 / 316 行

- **`services/telemetry_client/__init__.py`** (11 行) — （无说明）
- **`services/telemetry_client/telemetry_client.py`** (305 行) — TelemetryClient — app → admin-panel 运营遥测上报(best-effort,绝不阻塞主流程)。 admin-panel 早已建好接收表 + /client/* 端点(installations / heartbeat / health-snapshots / jobs / usage-events / error-events),但 app 从来没上报过, 所以后台「作业中心」「安装运维」是空的。本模块
  - 类：TelemetryClient

### `services/template_library` — 6 模块 / 674 行

- **`services/template_library/__init__.py`** (1 行) — Portable platform template contracts. No desktop, provider or task authority.
- **`services/template_library/contracts.py`** (108 行) — Single source for template-exchange/v1 wire schemas and canonical digests. Events are restricted provenance metadata, not public template payloads. An authenticated receiver supplies the owner; callers cannot assert an o
  - 类：Contract、Observation、AccumulationEvent、AccumulationReceipt、DesktopIdentity
- **`services/template_library/launch.py`** (34 行) — When template statistics count: from their official launch on, never before. 2026-11-09 (the person, via c5): 「统计只针对正式上线后的，还没有正式上线」. Until the launch, the desktop records no template statistics at all: no observation in 
- **`services/template_library/outbox.py`** (130 行) — Local metadata delivery ledger, separate from tasks and exported projects. Project state stages observations atomically with native edits. Only after that commit is final are they inserted here. Insert-before-prune and i
  - 类：MetadataOutbox
- **`services/template_library/sync.py`** (293 行) — Automatic desktop metadata synchronization; no generation or extraction IO.
  - 类：TemplateSync
- **`services/template_library/transport.py`** (108 行) — Desktop transport. A JWT payload is only an offline routing hint. Every delivery batch first resolves the SAME token through the authenticated platform identity endpoint. The server remains the sole ownership authority. 
  - 类：TemplateTransportError、DesktopTransport

### `services/transcription_service` — 2 模块 / 44 行

- **`services/transcription_service/__init__.py`** (8 行) — Speech-to-text service used by the storyboard draft module (and later popcut).
- **`services/transcription_service/transcription_service.py`** (36 行) — Audio → timestamped transcript service. Used by the storyboard module to produce ASR segments it can segment on. Exists as its own service so the segmentation logic stays Gemini-agnostic and fakes can feed canned transcr
  - 类：TranscriptSegment、TranscriptionError、TranscriptionService

### `services/tts_service` — 10 模块 / 1,385 行

- **`services/tts_service/__init__.py`** (10 行) — Text-to-speech service: narration → audio file + caption file.
- **`services/tts_service/fake_tts_service.py`** (67 行) — Deterministic in-process TTS used by handler integration tests. Writes a silent WAV header (44-byte RIFF) and a one-line SRT covering the whole utterance. Duration is derived from text length so tests can assert on Revie
  - 类：FakeTtsService
- **`services/tts_service/gemini_dubbing_tts_service.py`** (160 行) — Gemini TTS adapter for short-drama dubbing (``TtsV1Like`` contract). 短剧配音流水线（popcut/dubbing/synthesize.py）按语言选 TTS：火山没有的 **俄语 / 韩语** 走这里的 Gemini TTS。Gemini 的预置音色（Kore/Puck/Charon…） 本身就是多语种，文本是什么语言就说什么语言，覆盖 ru/ko。 与 dubbi
  - 类：GeminiDubbingTtsService
- **`services/tts_service/gemini_tts_service.py`** (259 行) — Gemini 3.1 Flash TTS — REST client for the voiceover pipeline. API doc: https://ai.google.dev/gemini-api/docs/speech-generation Endpoint: ``POST v1beta/models/<model>:generateContent``. Auth: ``x-goog-api-key: <gemini-ap
  - 类：GeminiTtsService
- **`services/tts_service/piper_tts_service.py`** (36 行) — Piper neural TTS service — local CPU fallback (no network, no quota). Real implementation deferred to v0.2 — Piper ships as a single binary + ``.onnx`` voice model file. Wiring will subprocess.run the piper CLI then gene
  - 类：PiperTtsService
- **`services/tts_service/say_tts_service.py`** (92 行) — 本地 macOS ``say`` TTS —— 离线零成本、免鉴权,支持中文男女声(双人账号逐镜切音色)。 定位:当云端 TTS(Volcengine/Gemini)无凭据/未登录时的**真音轨**回退,取代静音 Fake。 - `say -v <voice>` 合成 → aiff → ffmpeg 转 16k mono wav,再按真时长写一行 SRT。 - ``voice`` 既接受 VoicePreset(zh_male_warm
  - 类：SayTtsService
- **`services/tts_service/tts_service.py`** (58 行) — TTS service Protocol — narration text → (audio_path, caption_path, real_duration_ms). Used by the voiceover module. Two real implementations live alongside: • VolcengineTtsService — Volcengine 大模型 TTS（默认中文，自然停顿好） • Piper
  - 类：TtsResult、TtsError、TtsService
- **`services/tts_service/volcengine_dubbing_tts_service.py`** (49 行) — Volcengine TTS adapter for short-drama dubbing (``TtsV1Like`` contract). 短剧配音原先走 V1 ``/api/v1/tts``（cluster volcano_icl，复刻音色用），但很多账号 没开通该 V1 资源（``tts.sync.level1`` → HTTP 403 code 3001 "resource not granted"）。 而**库存 bigt
  - 类：VolcengineDubbingTtsService
- **`services/tts_service/volcengine_tts_service.py`** (374 行) — Volcengine 大模型语音合成 2.0 — REST client (V3 HTTP Chunked). API doc: https://www.volcengine.com/docs/6561/1598757 Auth (new console — preferred, single API Key): X-Api-Key: <api-key> ← maps to admin ``volcengine-tts-api-key`
  - 类：VolcengineTtsService
- **`services/tts_service/volcengine_tts_v1_service.py`** (280 行) — Volcengine V1 HTTP TTS for 声音复刻 (cloned voices). The V3 unidirectional endpoint (``/api/v3/tts/unidirectional``) bills under resource ids like ``seed-icl-2.0`` — some accounts don't have that resource provisioned, but do
  - 类：_RetryableHttpError、VolcengineTtsV1Service

### `services/video_caption_service` — 3 模块 / 309 行

- **`services/video_caption_service/__init__.py`** (20 行) — Video caption service — VLM-driven shot description for "参考视频翻拍". Drives the screenplay assistant's "import reference video" feature: given a video segment, returns the AIGC prompt fields that fill in a popcut shot card.
- **`services/video_caption_service/fake_video_caption_service.py`** (49 行) — Deterministic stub for tests — no Gemini, no I/O.
  - 类：FakeVideoCaptionService
- **`services/video_caption_service/video_caption_service.py`** (240 行) — Video caption — 看视频镜头关键帧反推 AIGC 视频生成提示词。 用 Gemini Flash 看 N 张关键帧 + 镜头时长，输出适合 Sora / Kling / Seedance 等 AIGC 视频模型的标准化提示词字段，对应 popcut.shotCard 的关键字段（description / shot_type / camera_movement / lighting / mood / dialogue），让
  - 类：VideoCaptionError、ShotCaption、VideoCaptionService、VideoCaptionServiceImpl

### `services/video_gen_service` — 8 模块 / 2,527 行

- **`services/video_gen_service/__init__.py`** (0 行) — （无说明）
- **`services/video_gen_service/dreamina_cli_video_gen_service.py`** (285 行) — 即梦 video generation via the official dreamina CLI binary. Wraps `dreamina text2video`, `dreamina multimodal2video`, and `dreamina query_result` commands to provide Seedance 2.0 video generation without needing web sessio
  - 类：DreaminaCliVideoGenService
- **`services/video_gen_service/grok_video_gen_service.py`** (309 行) — xAI Grok Imagine video generation — REST client. API docs: https://docs.x.ai/developers/model-capabilities/video/generation Async pattern (matches Ark Seedance): 1. POST /v1/videos/generations → returns {request_id} 2. P
  - 类：GrokVideoGenError、GrokVideoGenService
- **`services/video_gen_service/jimeng_video_gen_service.py`** (835 行) — 即梦 video generation service via VolcEngine Ark API. Supports text-to-video and image-to-video using Seedance 1.0 lite models. Auth: Bearer token (single API key, not HMAC signing).
  - 类：JimengVideoGenService
- **`services/video_gen_service/kling_video_gen_service.py`** (176 行) — 可灵 (Kling) 视频生成服务（快手 AI）。 支持文生视频 (T2V) 和图生视频 (I2V)。 认证: API Key（通过 Authorization: Bearer 传递） Endpoint: https://api.klingai.com/v1/videos/text2video 等 文档: https://kwai-kolors.github.io/kling-ai/docs/api/
  - 类：KlingVideoGenService
- **`services/video_gen_service/submission_error.py`** (13 行) — A definitive refusal to create a video task, distinct from a lost receipt.
  - 类：VideoSubmissionRejected
- **`services/video_gen_service/veo_video_gen_service.py`** (866 行) — Google Veo video generation — REST client. API doc: https://ai.google.dev/gemini-api/docs/video Async pattern (operation-based): 1. POST /v1beta/models/<model>:predictLongRunning → returns {"name": "models/.../operations
  - 类：VeoVideoGenError、VeoVideoGenService、_VideoSample
- **`services/video_gen_service/video_gen_service.py`** (43 行) — Protocol for video generation services.
  - 类：VideoGenService

### `services/video_ingest_service` — 39 模块 / 7,265 行

- **`services/video_ingest_service/__init__.py`** (21 行) — Video ingest service – download source videos for the Director Assistant.
- **`services/video_ingest_service/evil0ctal_bridge.py`** (195 行) — Runtime bridge between ADuDir and the vendored Evil0ctal crawlers. Responsibilities: - Ensure the vendored package is registered as ``crawlers`` in sys.modules so upstream ``from crawlers.xxx`` imports resolve. - Apply r
- **`services/video_ingest_service/tikhub_client.py`** (93 行) — TikHub paid API — reliable Douyin parse route (ingest ``fallback_b``). Douyin's web ``aweme/detail`` API rejects unsigned / stale-cookie requests with 403, which breaks the vendored Evil0ctal crawler (``fallback_a``) whe
  - 类：TikHubError
- **`services/video_ingest_service/vendored_evil0ctal/__init__.py`** (19 行) — Vendored copy of Evil0ctal/Douyin_TikTok_Download_API crawlers. Source: https://github.com/Evil0ctal/Douyin_TikTok_Download_API License: Apache-2.0 (see individual file headers) The upstream code uses absolute imports li
- **`services/video_ingest_service/vendored_evil0ctal/base_crawler.py`** (348 行) — （无说明）
  - 类：BaseCrawler
- **`services/video_ingest_service/vendored_evil0ctal/bilibili/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/bilibili/web/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/bilibili/web/endpoints.py`** (62 行) — （无说明）
  - 类：BilibiliAPIEndpoints
- **`services/video_ingest_service/vendored_evil0ctal/bilibili/web/models.py`** (39 行) — （无说明）
  - 类：BaseRequestsModel、UserPostVideos、UserProfile、UserDynamic、ComPopular、PlayUrl
- **`services/video_ingest_service/vendored_evil0ctal/bilibili/web/utils.py`** (104 行) — （无说明）
  - 类：EndpointGenerator、WridManager、ResponseAnalyzer
- **`services/video_ingest_service/vendored_evil0ctal/bilibili/web/web_crawler.py`** (435 行) — （无说明）
  - 类：BilibiliWebCrawler
- **`services/video_ingest_service/vendored_evil0ctal/bilibili/web/wrid.py`** (186 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/douyin/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/douyin/web/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/douyin/web/abogus.py`** (635 行) — Original Author: This file is from https://github.com/JoeanAmier/TikTokDownloader And is licensed under the GNU General Public License v3.0 If you use this code, please keep this license and the original author informati
  - 类：ABogus
- **`services/video_ingest_service/vendored_evil0ctal/douyin/web/endpoints.py`** (152 行) — （无说明）
  - 类：DouyinAPIEndpoints
- **`services/video_ingest_service/vendored_evil0ctal/douyin/web/models.py`** (296 行) — （无说明）
  - 类：BaseRequestModel、BaseLiveModel、BaseLiveModel2、BaseLoginModel、UserProfile、UserPost、PostDanmaku、UserLike …共31
- **`services/video_ingest_service/vendored_evil0ctal/douyin/web/utils.py`** (787 行) — （无说明）
  - 类：TokenManager、VerifyFpManager、BogusManager、SecUserIdFetcher、AwemeIdFetcher、MixIdFetcher、WebCastIdFetcher
- **`services/video_ingest_service/vendored_evil0ctal/douyin/web/web_crawler.py`** (547 行) — （无说明）
  - 类：DouyinWebCrawler
- **`services/video_ingest_service/vendored_evil0ctal/douyin/web/xbogus.py`** (248 行) — （无说明）
  - 类：XBogus
- **`services/video_ingest_service/vendored_evil0ctal/hybrid/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/hybrid/hybrid_crawler.py`** (320 行) — （无说明）
  - 类：HybridCrawler
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/app/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/app/app_crawler.py`** (125 行) — （无说明）
  - 类：TikTokAPPCrawler
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/app/endpoints.py`** (10 行) — （无说明）
  - 类：TikTokAPIEndpoints
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/app/models.py`** (27 行) — （无说明）
  - 类：BaseRequestModel、FeedVideoDetail
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/web/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/web/endpoints.py`** (52 行) — （无说明）
  - 类：TikTokAPIEndpoints
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/web/models.py`** (158 行) — （无说明）
  - 类：BaseRequestModel、UserProfile、UserPost、UserLike、UserCollect、UserPlayList、UserMix、PostDetail …共12
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/web/utils.py`** (679 行) — （无说明）
  - 类：TokenManager、BogusManager、SecUserIdFetcher、AwemeIdFetcher
- **`services/video_ingest_service/vendored_evil0ctal/tiktok/web/web_crawler.py`** (491 行) — （无说明）
  - 类：TikTokWebCrawler
- **`services/video_ingest_service/vendored_evil0ctal/utils/__init__.py`** (0 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/utils/api_exceptions.py`** (105 行) — （无说明）
  - 类：APIError、APIConnectionError、APIUnavailableError、APINotFoundError、APIResponseError、APIRateLimitError、APITimeoutError、APIUnauthorizedError …共9
- **`services/video_ingest_service/vendored_evil0ctal/utils/deprecated.py`** (18 行) — （无说明）
- **`services/video_ingest_service/vendored_evil0ctal/utils/logger.py`** (169 行) — （无说明）
  - 类：Singleton、LogManager
- **`services/video_ingest_service/vendored_evil0ctal/utils/utils.py`** (394 行) — （无说明）
- **`services/video_ingest_service/video_ingest_service.py`** (66 行) — Video ingest service protocol — downloads Douyin/TikTok videos for the Director Assistant. Phase 1 of the 导演助手工程 pipeline: ingest a source URL (or local path) into a project directory and produce metadata needed by downs
  - 类：IngestMetadata、IngestProgress、IngestResult、VideoIngestError、VideoIngestService
- **`services/video_ingest_service/video_ingest_service_impl.py`** (484 行) — Real VideoIngestService — yt-dlp primary, two fallback routes. Routes: yt-dlp (generic sites), fallback_a (vendored Evil0ctal crawler, free but needs a fresh Douyin cookie), fallback_b (TikHub paid API, Douyin only; need
  - 类：VideoIngestServiceImpl

### `services/video_probe_service` — 3 模块 / 930 行

- **`services/video_probe_service/__init__.py`** (26 行) — Video probe service — thin ffmpeg/ffprobe wrappers for the voiceover ``uploaded_video`` pipeline. Responsibilities: • Probe uploaded video metadata (duration, dimensions, fps, audio tracks) • Extract keyframes at specifi
- **`services/video_probe_service/fake_video_probe_service.py`** (129 行) — Deterministic stub for handler tests — no subprocess, no ffmpeg install.
  - 类：FakeVideoProbeService
- **`services/video_probe_service/video_probe_service.py`** (775 行) — ffprobe + ffmpeg wrappers for the voiceover uploaded-video pipeline. Philosophy: • Keep this layer dumb — pure subprocess calls, no state. • Let callers decide where to put outputs (pass ``out_dir``). • Surface errors as
  - 类：VideoProbeError、VideoProbeCancelled、VideoProbeResult、VideoProbeService、CancellableVideoProbeService、VideoProbeServiceImpl

### `services/video_quality_service` — 3 模块 / 365 行

- **`services/video_quality_service/__init__.py`** (23 行) — Video quality service — opencv-based per-frame metrics. Powers ``timeline_ai.quality_detector`` for the AI 精剪 feature: detects black frames, blur/defocus, and frozen segments.
- **`services/video_quality_service/fake_video_quality_service.py`** (40 行) — Deterministic stub for tests — no opencv, no I/O.
  - 类：FakeVideoQualityService
- **`services/video_quality_service/video_quality_service.py`** (302 行) — Video quality analysis — opencv-based per-frame metrics for AI 精剪。 为 ``timeline_ai.quality_detector`` 提供逐帧的画面质量信号： • luminance 平均灰度 (0-255)，过低 → 黑屏/曝光不足 • laplacian 拉普拉斯方差，过低 → 模糊/失焦 • frame_diff 相邻帧 MSE，过低 → 画面静止 设计要点： 
  - 类：VideoQualityError、QualitySegment、VideoQualityReport、QualityThresholds、_FrameMetrics、VideoQualityService、VideoQualityServiceImpl

### `services/visual_similarity_service` — 2 模块 / 188 行

- **`services/visual_similarity_service/__init__.py`** (25 行) — 视觉相似度 service — 相邻帧对比（v2.1 B-1e）。 用途：智能去无聊检测 — 相邻关键帧 dHash 距离 < 5（或 SSIM > 0.95）→ 视觉无变化，候选裁剪片段。 依赖：opencv-python-headless 已装（无需新增）。dHash 自己实现 20 行。
- **`services/visual_similarity_service/visual_similarity_service.py`** (163 行) — 视觉相似度算法 — dHash 感知哈希 + 帧采样。 为什么是 dHash 而不是 SSIM： • dHash 算一次 = 64-bit int，比较 = Hamming 距离（一行 popcount） • SSIM 需要逐像素卷积，对 1080p 视频每秒 30 帧实时跑慢 • 视觉去无聊只需"大致相同"判定，dHash 距离 ≤ 5 ≈ 视觉无变化 • 远超 SSIM > 0.95 的精度需求 返回 ``FrameHash`` 列
  - 类：FrameHash、SimilarityResult、VisualSimilarityService、VisualSimilarityServiceImpl

### `services/voice_clone_service` — 4 模块 / 470 行

- **`services/voice_clone_service/__init__.py`** (19 行) — （无说明）
- **`services/voice_clone_service/fake_runninghub_voice_clone_service.py`** (69 行) — FakeRunningHubVoiceCloneService — 测试 + "未配置 key" 降级用的零样本克隆假实现。 写一段确定性静音 wav(时长按文本长度估)+ 一条整段 SRT,返回与真实现同形的 ``VoiceCloneSynthResult``。记录每次调用的 (text, reference_audio_path) 到 ``calls``, 测试可断言"逐镜确实路由到了克隆服务、用对了参考音频"。NEVER 触网。
  - 类：FakeRunningHubVoiceCloneService
- **`services/voice_clone_service/runninghub_voice_clone_service.py`** (316 行) — RunningHubVoiceCloneService — (文本 + 参考音频) → 克隆音色配音,经 RunningHub 云 ComfyUI。 跑已发布的 IndexTTS2 零样本克隆 workflow(``1965717630348886018``):上传参考音频 → 覆盖音色参考节点 + 文本节点 → 跑 workflow → 轮询 → 下载**中性**输出。实测验证见 本会话(记忆 [[account_bound_voic
  - 类：RunningHubVoiceCloneService
- **`services/voice_clone_service/voice_clone_synth_service.py`** (66 行) — Zero-shot 声音克隆合成 Protocol — (文本 + 参考音频) → 克隆音色的配音。 跟 ``VolcengineMegaTtsService``(火山复刻:先训练拿持久 ``S_xxx`` speaker_id,再用 火山 TTS 合成)不同:这条是**零样本**——每次给一段 5–15s 参考音频 + 文本,云端 当场克隆音色念出来,没有持久 speaker_id。用于"用户上传自己的声音 → 数字人用它说话"。 两
  - 类：VoiceCloneSynthResult、VoiceCloneSynthError、VoiceCloneSynthService

### `services/voiceover_asr_service` — 7 模块 / 2,155 行

- **`services/voiceover_asr_service/__init__.py`** (35 行) — Voiceover ASR service — uploaded video → word-timestamped transcript. Used exclusively by the voiceover ``uploaded_video`` pipeline. Unlike the existing ``transcription_service`` (which returns sentence-level Whisper out
- **`services/voiceover_asr_service/fake_voiceover_asr_service.py`** (69 行) — Deterministic ASR stub — returns a canned transcript derived from the video file size. Lets handler/route tests exercise the full uploaded-video pipeline without hitting Gemini.
  - 类：FakeVoiceoverAsrService
- **`services/voiceover_asr_service/gemini_voiceover_asr_service.py`** (597 行) — Gemini multimodal ASR — uploads a media file (audio preferred, video accepted) to the Gemini File API, asks the model for a strict-JSON word- level transcript. The voiceover pipeline now demuxes audio out of uploaded vid
  - 类：GeminiVoiceoverAsrService
- **`services/voiceover_asr_service/media_clock.py`** (42 行) — Anchor ASR audio to the source clock used by the video timeline.
- **`services/voiceover_asr_service/motiongit_asr_service.py`** (976 行) — MotionGit 口播识别（C10 `asr.transcribe`，模型 `mg-asr`）。 用户关联了 MotionGit Key 时，时间线字幕生成改走这里：只扣 MotionGit 积分（每分钟 5 积分）， 阿杜账号不再为识别扣费。流程见 AduVideoSys contracts/C10-asr.md §1–§3、§6： 抽出口播音轨（m4a） → 申请上传 → PUT 音轨 → 报价 → 提交（Idempotency-
  - 类：_Http、MotionGitAsrCancelled、_AsrBillingRefusal、MotionGitAsrService、MotionGitSubtitleTranslator、_OrderJournal、_IdempotencyConflict、_Transient
- **`services/voiceover_asr_service/voiceover_asr_service.py`** (46 行) — Voiceover ASR protocol — shared by Gemini impl and tests' Fake impl.
  - 类：VoiceoverAsrError、VoiceoverAsrWord、VoiceoverAsrSegment、VoiceoverAsrResult、VoiceoverAsrService
- **`services/voiceover_asr_service/volcengine_voiceover_asr_service.py`** (390 行) — Volcengine 豆包 Seed-ASR 2.0 大模型录音文件识别 — REST client. Volcengine offers a fast async ASR API that beats Gemini multimodal on Chinese speech: typical 2-3 minute m4a finishes in 3-8 seconds vs Gemini's 30-60 seconds. This is
  - 类：VolcengineVoiceoverAsrService

### `sfx` — 2 模块 / 269 行

- **`sfx/__init__.py`** (1 行) — 共享 SFX 编排层(时间线 + 视觉模版共用)。Auto-Foley 自动配音效见 auto_foley.py。
- **`sfx/auto_foley.py`** (268 行) — Auto-Foley P3a —— 给一个 shot 的描述 + 时长,**自动**产 SFX cue 时间表 (「动画事件 → 音效」桥的确定性首版,零 LLM)。时间线 + 视觉模版共用。 设计(clean-room 自 Soundify 的「检索 tagged 库 + 时序放置」思路,不抄代码): · 复用 P1 的共享检索(`recommend_sfx_by_query`)在**统一库**(custom + freesound 
  - 类：SfxCue、LlmSfxScheduler

### `state` — 11 模块 / 3,014 行

- **`state/__init__.py`** (43 行) — State package exports. 2026-05-26: ``AppHandler`` / ``build_initial_state`` 改成 lazy 导出 (__getattr__),解决 ``app_handler.py`` 顶层 ``from state.app_settings`` 触发 state/__init__.py → ``from app_handler import AppHandler`` 的循环。
- **`state/app_settings.py`** (148 行) — Canonical app settings schema and patch models.
  - 类：SettingsBaseModel、SettingsPatchModel、AppSettings、SettingsResponse
- **`state/app_state_types.py`** (23 行) — Canonical state model for backend runtime state.
  - 类：AppState
- **`state/conversation_database.py`** (266 行) — Local conversation authority: snapshots, indexed messages and durable turns. SQLite transactions are short; no connection or DB lock crosses a model/tool call. Existing CreationSession IDs and ProductionRun IDs remain au
  - 类：ConversationConflict、ConversationDatabase
- **`state/creation_session_state.py`** (529 行) — Persistent state for an AI-native creation intake session. Creation sessions exist before a project does. The desktop runtime persists them in ``app_data_root()/conversations.sqlite3``; the JSON adapter below is retained
  - 类：CreationMessageArtifact、CreationMessage、ProjectTypeCandidate、IntakeAttachmentRef、CreationBrief、ReadinessIssue、ReadinessReport、LaunchReceipt …共12
- **`state/deps.py`** (30 行) — Dependency wiring helpers for AppState singleton. 2026-05-26: ``AppHandler`` 改成 TYPE_CHECKING 引用,不在运行时 import, 配合 state/__init__.py 的 lazy 导出彻底断开 state ↔ app_handler 的 循环依赖。之前任何裸 ``import app_handler`` 都会崩,因为 state/__ini
- **`state/motion_state.py`** (126 行) — Motion V2 disk contract. Legacy VoiceoverProject is deliberately untouched.
  - 类：MotionAsset、MotionProject
- **`state/production_run_state.py`** (524 行) — v2.1 §8 — ProductionRun cross-project state model. 跨工程产品架构层（Codex 提取自 bilibili/carocut 的 Multi-Agent 工作流 思想并入）。**不**引入 OpenCode SDK 运行时，只复制其"协议和分工"：把 "AI 视频制作"做成一套可追踪、可恢复、可增量修改的统一协议。 适用范围：所有 ProjectType（voiceover / scree
  - 类：ProductionArtifact、ProductionStep、UserDecision、AmendmentAction、Amendment、RevisionRequest、ProductionRun
- **`state/subtitle_state.py`** (329 行) — State model for the 翻译助手 (Translation Assistant / Subtitle Studio) module. Each ``SubtitleProject`` lives inside its parent Project's on-disk directory (``$ADUDIR_APP_DATA_DIR/projects/<project_id>/subtitle/``). The hand
  - 类：TranscribeProgress、TranscribeFailure、TranscribeChunkReceipt、SubtitleWord、SubtitleSegment、SubtitleStyle、SubtitleExportRecord、SubtitleProject
- **`state/vlog_state.py`** (924 行) — State model for the VLOG 工坊 module. Mirrors ``backend/state/subtitle_state.py`` shape: one ``VlogProject`` per parent project, stored under ``<projects_root>/<project_id>/vlog/`` with a ``project.json`` blob (asdict-dump
  - 类：VlogPhrase、VlogWord、VlogVisualProfile、VlogTriage、VlogClip、VlogRange、VlogOverlay、VlogMusicCue …共29
- **`state/work_event_state.py`** (72 行) — Typed transient events emitted from persisted production truth. WorkEvent is a delivery envelope, not a second state store. Consumers must reload CreationSession, ProductionRun or module state after reconnecting.
  - 类：WorkEvent

### `timeline_ai` — 16 模块 / 2,578 行

- **`timeline_ai/__init__.py`** (20 行) — Timeline AI services for the Finishing Studio (V0.4.0+). 把"AI 内容感知"的能力集中到这一层，避免散落到 voiceover_handler / popcut_handler / 时间线 service。所有 timeline AI 入口走这里： • subtitle_engine — 自动多语种字幕 • bgm_engine — 自动 BGM + duck envelope 
- **`timeline_ai/asset_sync.py`** (26 行) — Phase 1 — 关联工程素材同步。 当 FinishingStudio 打开一个 voiceover / screenplay project 时，自动 拉取它的 sister 工程已生成的 shot mp4 + 元数据，让用户的素材箱不需 要手动 import。 核心 API（计划中，未实施）： list_related_assets(project_id) -> list[RelatedAsset] 遍历 project.jso
- **`timeline_ai/bgm_engine.py`** (600 行) — Phase 3 — 自动 BGM 推荐 + 智能 Duck。 两块功能合在这个模块里： 1. recommend_bgm_for_subtitles — 用 LLM 读字幕情绪 → 给 BGM 候选打分排序 2. compute_duck_segments — 根据字幕时间轴算 duck 切片 第二个完全离线（无 LLM 依赖），所以即使 LLM 没配置也能用「自带 BGM + 自动避让人声」这条链路。 设计说明： • Remotion
  - 类：_MoodSchema、BgmCatalogEntry、BgmRecommendation、MoodAnalysis、DuckSegment
- **`timeline_ai/bgm_format.py`** (51 行) — BGM 格式支持判定(纯函数)。 修"音乐库里有格式不支持的音乐,自动配乐选到它就失败"的根因: 预览/合成只支持浏览器(Electron Chromium)<audio> 能解的格式。本模块把 "某条 BGM 能不能用"判成确定性纯函数,供 recommend-bgm 过滤推荐 + 标记目录, 让自动配乐永远只落到能播的曲子上。 支持集 = 浏览器原生可播 ∩ 库允许上传的格式。其余(.aiff/.wma/.opus 裸流/ 非 PC
- **`timeline_ai/finishing_loudness.py`** (124 行) — 最后一公里 · 声音「统一响度(Loudness Match)」确定性核心。 升级方案能力地图 · 配乐与声音收口:把各片段响度归一到统一目标 + 真峰限制防爆音。 实际响度测量是纯 DSP(ffmpeg loudnorm 双 pass measured_I,不挂 AI),本模块做 其上的**确定性决策**:按音轨角色选目标 LUFS、算增益、判真峰是否超限。 D2 机械闸门明确澄清:**按 clip 自身音轨角色分档是合法的**(对白
  - 类：GainPlan、TrackLoudnessInput、TrackGainPlan
- **`timeline_ai/finishing_neardup.py`** (86 行) — 最后一公里 · 「跨片段近重复检测(Near-Duplicate Clips)」确定性核心。 现状:dHash 视觉相似度只用在**单条视频内相邻帧**的"去无聊静态段"检测 (/analyze-similarity)。本模块补的是另一根轴 —— **跨 clip**:把时间线上每个 clip 取一个代表帧 dHash,按 Hamming 距离聚类,找出"明明是两个不同 clipId、画面却近乎 一样"的重复镜头(误拖两次的素材、反复用
  - 类：ClipHash、DupCluster
- **`timeline_ai/finishing_pass.py`** (89 行) — 最后一公里 · 招牌「一键收尾(One-Tap Finish)」确定性编排骨架。 升级方案命门:一键收尾是**写死安全顺序的确定性流水线,不是 AI agent**。 顺序与去重叠确定性,AI 只在每个子步内部做内容无关判断;每个**改 clip 的子步** 落地前过机械闸门一(check_tighten_only)自检 —— 任一子步越界(重排/换源/拉长) 整步拒绝,绝不让一键收尾改叙事顺序。 本骨架编排已落地的确定性核心(Tidy
  - 类：StepResult、FinishingPlan
- **`timeline_ai/finishing_silencecut.py`** (79 行) — 内容感知 · 静音去废话(silence auto-cut)确定性核心 —— 解析 ffmpeg silencedetect 的 stderr + 规划可剪除的死气段(纯函数,可单测)。 灵感来自 auto-editor 的「按响度阈值判该留 vs 该切」,但把它的一个决定成片质感的细节 落进核心:**margin 余量** —— 每段静音在两端各内缩 margin 秒再剪,给说话人留呼吸口, 避免切得太贴导致听感突兀(词头/尾被吃)。
  - 类：Interval
- **`timeline_ai/finishing_tidy.py`** (118 行) — 最后一公里 · 招牌「整理一下(Tidy & Fix)」确定性核心。 升级方案(docs/TIMELINE_LLM_UPGRADE_PLAN_2026-06.html)能力地图 · 基础操作自动化: 「整理一下」一次清掉杂活——合拢非故意空隙、报告意外重叠、修复失链/孤儿/错轨。 本模块先落**确定性、近乎不会错**的两块: • plan_close_gaps:把每条轨道上片段间的空隙合拢(后段顺次左移贴齐前段尾), 保持首片位置、保持
  - 类：GapFinding、OverlapFinding、TidyPlan
- **`timeline_ai/finishing_transition.py`** (44 行) — 最后一公里 · 卡点「统一过场(Transition Normalizer)」确定性核心。 升级方案能力地图:把整片散落的硬切/各种时长叠化一键归一成统一风格 (全硬切 or 统一 N 帧叠化)。剪辑师收尾最高频、最确定、近乎零成本的一招。 changes 拓扑只动转场属性,不改 clip 序列 —— 过机械闸门一。纯确定性,无 AI。
  - 类：ClipTransition、TransitionChange
- **`timeline_ai/lastmile_gates.py`** (132 行) — 最后一公里 · 机械闸门一:收紧不重排(D1)的拓扑校验器。 升级方案(docs/TIMELINE_LLM_UPGRADE_PLAN_2026-06.html)拍板 D1: 闸门按 op 的**实际 changes 拓扑**校验,不按 op kind 名——因为同一个 ``removeTimeRanges`` 既能安全去废料、也能越界删句改叙事(timeline-ops.ts:1082 注册为"内容级删句"),op-kind 名白名单是
  - 类：ClipSnapshot
- **`timeline_ai/pacing_detector.py`** (169 行) — AI 体检 · 节奏(rhythm/pacing)维度 —— 纯 timeline 元数据,零媒体访问。 补 quality_detector 的空白维度(空白/碎片/孤立)之外的「节奏」信号: • choppy_run 主轨上连续 N+ 个亚阈值微切堆叠(机关枪剪 / 疲劳剪) • marathon_clip 远超时间线中位时长的超长未切镜(节奏拖沓 / 死气独白) 两者都是纯几何 / 中位数判定(内容无关,过 D2 闸门),与 fl
  - 类：PacingThresholds
- **`timeline_ai/quality_detector.py`** (341 行) — AI 精剪 — 素材基本质量 / 清晰度 / 重复检测（V0.5+）。 设计原则：纯逻辑层。读视频文件这件事在 ``services.video_quality_service`` 里做（opencv），这里只负责把 ``VideoQualityReport`` + clip 元数据 → 用户可见的 ``QualityMark`` 列表，外加跨 clip 的重复素材检测。 四个维度： • black_frame 黑屏 / 曝光过低（开头
  - 类：TimelineClipForQuality、QualityMark、MetadataThresholds
- **`timeline_ai/sfx_recommender.py`** (211 行) — SFX 关键词匹配推荐 — 简单 token 重合度评分，不调 LLM。 为什么不用 LLM： • SFX 匹配本质是"动作描述里的名词 → 库里 tag/title 命中" • 关键词匹配在中英文混合场景里都能跑（库里 tag 多用英文，title 中文） • 延迟近 0，LLM 调用反而是瓶颈 算法： 1. 提取 query 里的有意义 token（去停用词，长度 ≥ 2） 2. 对每个 catalog entry 算重合度：tit
  - 类：SfxRecommendation
- **`timeline_ai/subtitle_engine.py`** (429 行) — Phase 2 — 自动多语种字幕轨。 针对 FinishingStudio 时间线上的视频/音频 clip： 1. 用 ASR (Volcengine / Gemini) 转写音频 → 时间戳 + 文本（segments） 2. LLM 翻译 → 多语种文本数组 3. 返回 per-lang 字幕条目，前端按 lang 写入独立字幕轨 复用 voiceover 现有积木： • VoiceoverAsrService (Gemini /
  - 类：SubtitleWord、SubtitleEntry、SubtitleTranslationCache、GeneratedSubtitles、SubtitleTranslator
- **`timeline_ai/subtitle_transcript.py`** (59 行) — Bounded, lossless receipts for original ASR results, before translation.

### `video_reverse` — 27 模块 / 5,318 行

- **`video_reverse/__init__.py`** (13 行) — Video → template reverse engineering (prototype, adudir-83 11-11). A reference video is measured into a blueprint (shots, cut cadence, overlays such as titles and their font changes, letterbox masks, camera moves, music 
- **`video_reverse/__main__.py`** (42 行) — （无说明）
- **`video_reverse/analyze.py`** (224 行) — Reference video → blueprint (JSON). `python -m video_reverse analyze <video> --out <dir>`.
- **`video_reverse/build.py`** (577 行) — Blueprint + the person's footage and words → an ADuDir engine project (composition.html + pages/overlay.html). `python -m video_reverse build <blueprint.json> --assets <dir> --text "Welcome to" --text "SICHUAN" --out <pr
- **`video_reverse/camera_motion.py`** (288 行) — How the camera moves inside a shot, measured with ReelMimic's tracker and ease fitter (third_party/reelmimic, MIT). Per frame: ReelMimic `camera.estimate` (Shi–Tomasi corners → pyramidal LK → forward–backward check → RAN
  - 类：_Fitters
- **`video_reverse/content.py`** (464 行) — What a picture shows, coarsely, so a template's slots can say what footage they want and the build can pick it. Per frame: brightness, the share of sky (smooth, light or blue, in the top part), faces (OpenCV's bundled Ha
  - 类：Scan
- **`video_reverse/fit_worker.py`** (54 行) — A worker process for camera_motion.shot_cameras: one shot's ease fits (ReelMimic `curves.describe_shot`, plain Python and SciPy, which keep one interpreter busy) per line of JSON in, one line of JSON out. Started on its 
- **`video_reverse/frames.py`** (104 行) — Decoding a reference video once into small frames every stage measures on.
  - 类：Probe
- **`video_reverse/generator.py`** (146 行) — A video → template's generator (adudir.generator/1; 总负责 11-14, P3): the blueprint measured from a reference (reverse-blueprint/1, kept in the template as generator/blueprint.json) and the person's footage as their footag
- **`video_reverse/measure.py`** (490 行) — The measurements a blueprint is made of, each on the decoded frames (frames.py). Times are seconds of the reference (frame / fps); boxes are fractions of the picture (x0, y0, x1, y1). What the third-party analyzers we co
  - 类：MaskMove、_Int16、Overlay
- **`video_reverse/music.py`** (101 行) — The reference's music as a beat map: tempo (with the octave folded the way vvv does it), beats, bar starts, accents, per-beat loudness and phrase starts. librosa supplies the onset envelopes and beat tracking; the octave
- **`video_reverse/shot_vote.py`** (143 行) — Shot boundaries by vote, every judge looking only at the picture that is still visible. measure.cuts (8×8-cell change share inside the bars) is the authority: what it finds stays, whatever the others say — it is the one 
- **`video_reverse/slots.py`** (238 行) — A blueprint's slots: what a person fills to make the template theirs, and what stays with the template. The idea of describing a template by its slots, checking it against a schema and printing one compact record of ever
- **`video_reverse/template.py`** (178 行) — A video → template saved as a template (总负责 11-14, P3): the blueprint of a reference and what its slots ask for, written as a generator template (adudir.generator/1, the same kind as September) under <out>/: motion.json 
- **`video_reverse/text.py`** (642 行) — Words drawn over the picture, found without reading them: titles, captions, corner marks. What sets drawn words apart from the picture under them, whatever the footage does: their edges stay exactly where they are from f
  - 类：Track
- **`video_reverse/third_party/__init__.py`** (5 行) — Code taken from open-source projects, each in its own folder with its license (and NOTICE where it has one). reelmimic (MIT), rea_video (Apache-2.0), vvv (MIT). Every file says where it came from and whether it was chang
- **`video_reverse/third_party/rea_video/__init__.py`** (1 行) — rea-video modules (Apache-2.0, Copyright 2026 JuneYaooo): shot detection, palette. See LICENSE and NOTICE.
- **`video_reverse/third_party/rea_video/palette.py`** (36 行) — Main colours of a picture and its background colour (rea-video).
- **`video_reverse/third_party/rea_video/shots.py`** (472 行) — Shot boundary detection: hard cuts, fades through black/white, dissolves, wipes. Works on tiny thumbnails of every frame (cheap) and combines a colour-histogram distance with a pixel difference so lighting flicker and fa
  - 类：FrameTrack、Shot
- **`video_reverse/third_party/reelmimic/__init__.py`** (1 行) — ReelMimic perception modules (MIT, Copyright (c) 2026 ReelMimic contributors): camera, curves, look. See LICENSE.
- **`video_reverse/third_party/reelmimic/camera.py`** (181 行) — Global camera motion between consecutive frames, and the motion that is left once the camera is accounted for. Model: the image of frame k+1 is a similarity transform of frame k about the frame centre, p' = s · R(θ) · p 
  - 类：Step
- **`video_reverse/third_party/reelmimic/curves.py`** (336 行) — The shape of a camera move: when it starts and stops, how far it goes, and the easing curve it follows. The whole shot trajectory x(t) of the dominant axis is fitted with a *timed* ease model x(t) = B + A · E( clip((t − 
- **`video_reverse/third_party/reelmimic/look.py`** (52 行) — Colour: per-frame CIELAB means (the colour arc of the film) and per-shot Lab histograms. Histograms are compared with the 1-D Wasserstein (earth mover's) distance per channel: unlike bin-by-bin distances it knows that a 
- **`video_reverse/third_party/vvv/__init__.py`** (2 行) — Vibe Vision Video modules (MIT, Copyright (c) 2026 Vibe Vision Video contributors): schema checker, music tempo fold and downbeat phase (ported from JavaScript). See LICENSE.
- **`video_reverse/third_party/vvv/beats.py`** (97 行) — Tempo octave check, downbeat phase, per-beat loudness, accents and phrases on a beat grid (after vvv).
- **`video_reverse/third_party/vvv/schema.py`** (162 行) — A small, data-only JSON Schema validator shared by manifests and template inputs. It implements the subset used by the bundled manifest schema and by the props schemas that zod generates for templates, instead of importi
- **`video_reverse/transitions.py`** (269 行) — Gradual shot changes: dissolves and fades, which measure.cuts (a cut is one frame) cannot see. A dissolve from picture A to picture B is, frame by frame, (1 − a)·A + a·B with a going from 0 to 1; a fade is the same with 

### `vlog` — 38 模块 / 12,378 行

- **`vlog/__init__.py`** (64 行) — VLOG 工坊 agent layer. 5 agents share a thin design: each takes structured input + an LLM callable (injected from ``services.llm_service``) and returns a dataclass-compatible dict for direct insertion into ``VlogProject``/
- **`vlog/_llm_utils.py`** (203 行) — Shared helpers for VLOG agents — JSON extraction, retry, brief building.
  - 类：VlogAgentError
- **`vlog/alt_cuts_agent.py`** (306 行) — AltCutsAgent — generate alt-cut versions of the same source pool. After the main EDL is ready, this agent produces 3-4 alternative cuts from the same clips for different platforms / lengths: 30s hook for douyin, 60s emot
- **`vlog/audit_agent.py`** (355 行) — AuditAgent — cleanup log + character arcs. Mirrors the reference HTML's "内容审计修订" + "角色弧线修正" blocks. Reads the finalized EDL + all clip phrases (with gems / beat hints / pre-scan notes) and produces: • ``cleanup_log``: wh
- **`vlog/blueprint_quality.py`** (132 行) — 蓝图质量闸门 —— 把"旁白纪律 + 情绪弧形状"从 prompt 里的劝说变成可执行校验。 背景(2026-06 重构):v7"完全不可用"的根因之一是旁白差——generic 编导式空话 ("这一刻真美好")。上一批把纪律写进了蓝图 prompt,但那只是**劝**;大师级做法是 **闸门**:模型写了空话就当场打回重写(经 `call_llm_with_retry` 的 validate 回路), 情绪弧偏离该类型的形状就报出来。
- **`vlog/clip_analysis_agent.py`** (339 行) — ClipAnalysisAgent — per-clip phrase enrichment. Input: one clip's phrases + project brief (theme, cast, must-keep/cut hints). Output: same phrase list with these fields filled: - ``language`` — auto-detected from text (B
- **`vlog/conflict_check.py`** (119 行) — 全局冲突消解(B4)—— 把装配好的时间线当**整体**把关,治"逐场局部最优拼起来散架"。 来源:GLANCE(arXiv 2604.05076)—— AI 剪辑不可用的一大根因是每段独立优化,局部最优 拼起来必然冲突;真剪辑师是"迭代修全局时间线消解跨段冲突"。它把冲突形式化为 4 维: **节奏错位 / 情绪不一致 / 角色不连续 / 叙事不连贯**。 本模块是**启发式版**(纯逻辑、无 LLM、可测):拿装配好的场次序列 + 
- **`vlog/demo_preview.py`** (58 行) — Resolve only main-created Vlog demo leases; never accept a renderer path.
- **`vlog/director_judge.py`** (495 行) — Director-perspective quality judge for VLOG EDLs (V3.5+). The structural ``vlog_quality_score`` rubric measures *did the pipeline produce well-formed JSON*. This module measures *would a senior vlog director accept this 
  - 类：DirectorDimensionScore、DirectorVerdict
- **`vlog/disfluency.py`** (100 行) — 句内去口水 / 词边界吸附(G7 + G2)—— 纯数据变换,无副作用,易单测。 VLOG 剪辑知识库 §3: - **G7 去口水**:句首/句尾的 嗯/啊/那个/这个/um/uh… 是"水词",剪掉让对话更紧、更像真剪辑师。 - **G2 词边界吸附 + padding**:切点吸到词边界,前留 ~30-200ms / 后留 ~50-100ms 呼吸,绝不切在词中间。 放在 EDL 构建期(`edl_agent._word_snap
- **`vlog/editorial_blueprint_agent.py`** (284 行) — EditorialBlueprintAgent — "先想后剪" 的推理优先编导蓝图(P0-3)。 2026-06 OSS 调研(四视角收敛)一致结论:AI 剪辑"不可用"的根因不在技术管线, 而在缺**编导判断层**——全局叙事状态 + 情绪优先级 + 跨段冲突消解。Crayotter / Prompt-Driven Agentic(arXiv 2509.16811)的解法:在选镜/产结构化时间轴**之前**, 先跑一个「不调工具、纯
  - 类：EmotionBeat、EditorialBlueprint
- **`vlog/edl_agent.py`** (724 行) — EDLAgent — per-scene take selection with word-snapped ranges. Takes a skeleton + scene list (from NarrativeAgent) + all clips' phrases, and fills in each scene's ``ranges[]`` — the actual source segments that play in the
- **`vlog/expert_plan.py`** (595 行) — 专家 VLOG 剪辑:给模型看的「素材逐句稿」与模型交回的「意图层方案」(``vlogplan/1``)。 做法沿用 C12 口播粗剪:模型不看时间、不写时间,只看逐句稿、按编号指话: 哪几段素材留、每一段节奏谱(开场 / 对白 / 高能 / 结尾)用哪几句、哪句是金句、哪个词砸大字。阿杜这里: 1. ``footage_digest``:VLOG 工程 → 逐句稿。每段素材一个短编号(``c07``),每句一个行号(``c07.3``
  - 类：Line、Digest、PlanCheck
- **`vlog/film_compiler.py`** (1478 行) — VLOG 方案 → 片子文档(composition.html 的数据)。 一份 VLOG 的剪辑方案(VlogEDL:场景 → 素材区间)加一套风格模板(``vlog/styles/<id>/style.json`` 与组件页面), 编译成 Motion 引擎的片子值(film-doc 的 FilmDoc:``{stage, tracks:[{clips:[...]}]}``),外加写工程要做的事: 哪些素材链接进 ``assets/
  - 类：StylePack、LibraryTrack、LibrarySound、FilmResolvers、FilmBuild、FilmTitles、_Shot、LocalLibraries
- **`vlog/footage_analysis.py`** (482 行) — Footage → analysis (adudir.footage-analysis/1): what a generator template needs to know about a folder of clips, as plain numbers and words — never pictures or sound. Runs on the person's machine (阿杜导演's own backend: vid
- **`vlog/footage_speech.py`** (183 行) — What is said in the footage, heard by MotionGit's recognition (用户 11-13：转写走 MotionGit 的节奏，正常扣积分). The voice screen (`voice_activity`) has already picked what to hear: nothing of a clip without a voice, the whole of a sho
  - 类：_Batch
- **`vlog/markdown_exporter.py`** (302 行) — Convert a VlogEDL into a human-readable markdown script. Output shape is intentionally close to the reference HTML the user pointed us at (薇拉爸妈4·乐山一日 — 剪辑脚本):: SCENE 02 教爸爸拜佛 温情 笑点 1:30 – 2:20 · 50" # | 原素材 · 时码 | 内容 / 镜
- **`vlog/material_triage.py`** (313 行) — 素材筛选 (material triage) — pure decision logic. Screens a registered clip pool BEFORE the expensive pipeline stages: · 近似重复画面 — perceptual-hash (dHash) grouping, keep the best take · 重复口播 — cross-clip transcript similarity
- **`vlog/media_meta.py`** (140 行) — 素材自带的拍摄事实:什么时候拍的(当地时间)、在哪拍的(纬度、经度、海拔)。 旅行风格把它们做成「DAY 1」卡片和「海拔 2690m」地点标签,逐句稿也按天分组给专家看。只读文件自己的元数据,不联网: - 视频(iPhone / 大疆等 QuickTime 容器):``com.apple.quicktime.creationdate``(带时区,取当地时间)、 ``com.apple.quicktime.location.ISO670
  - 类：CaptureMeta
- **`vlog/murch_score.py`** (142 行) — Murch Rule of Six —— 把奥斯卡剪辑师 Walter Murch 的"好剪辑点"六项加权 做成一个可复用的评分函数,给 VLOG 的编导判断一把**情绪优先**的尺。 来源(2026-06 调研):Murch《In the Blink of an Eye》的 Rule of Six —— 一个剪辑 点/一个镜头取舍好不好,按六个维度加权,且**牺牲顺序**是硬约束:宁可牺牲空间 连续也别牺牲视线,宁可牺牲节奏也别牺牲故
  - 类：MurchScore
- **`vlog/music_grid.py`** (115 行) — 配乐的拍点网格:BPM、每一拍(文件秒)、强拍、每拍能量、建议入点、循环区间。 风格模板自带的配乐在做模板时算好写进 ``music.json``(``scripts/vlog_style_music.py``);用户换成自己的一首歌时, 导入那一刻在本机算一次、跟歌放在一起(``<应用数据>/bgm-library/user/<id>.grid.json``)。librosa 在这里才加载。
- **`vlog/narrative_agent.py`** (508 行) — NarrativeAgent — pick the 5-act skeleton + scene list. Reads all clips' scored phrases + project goal, then decides: - How long each act gets (HOOK / SETUP / DISCOVERY / PAYOFF / REFLECTION) - Which scenes belong in each
- **`vlog/narrative_insight_agent.py`** (348 行) — NarrativeInsightAgent — cross-scene story-level insight. Runs AFTER ClipAnalysisAgent (per-phrase enrichment) and BEFORE EDLAgent (per-scene cut). Reads ALL phrases across ALL clips with their gem_score / narrative_role 
  - 类：VlogKeyThread、VlogPhraseRef、VlogNarrativeInsight
- **`vlog/pack_transcripts.py`** (91 行) — Phrase packer. Takes a ``ScribeResult`` and emits the phrase list that goes into ``VlogClip.phrases`` plus a ``takes_packed.md`` snippet for the LLM brief. The phrase view is the *primary reading surface* for downstream 
- **`vlog/rhythm.py`** (619 行) — 节奏编译:风格模板自带的固定配乐(拍点网格) + 节奏谱(每一段怎么剪) → 剪辑点落在拍上。 参考片实测(驴驴《先说承诺的人总是先离开》,2026-11-07):配乐铺满 93% 的时长、比人声低约 13 dB,约 4 首各撑一大段; 开场段 94% 的剪辑点落在拍上(随机 18%),对白段「换镜头」的剪辑点 52–66% 落拍(按半拍 66–82%,随机 14–16%), 删停顿的小跳切跟着话走、不卡拍。所以节奏分两级: - 卡点段
  - 类：MusicTrack、MusicPiece、Grid、ShotLike、Section、Arrangement
- **`vlog/rhythm_build.py`** (565 行) — The 阿杜导演 side of a generator template (September): the footage, and the media jobs. A generator template's plan and prepare run where its generator is (MotionGit's server, for a template used only in 阿杜导演); the clips nev
  - 类：Clip
- **`vlog/see_sheets.py`** (153 行) — 看画面（C14 motion.vlogsee）的拼图：素材分单、分张，再把每段的 1–3 帧拼成联系表。 - 一行一段素材（从上到下按顺序）；一行里从左到右是这段的第 1–3 帧，视频取在时长的 15% / 50% / 85%，照片 1 帧。 - 每格左上角印「编号·帧序」（如 ``C0012·2``），模型按它回编号和最好看的一帧。 - 每张 ≤8 段；JPEG ≤120 KB、长边 ≤1600 px、≤1.15 MP（看图模型超过就
  - 类：SeeClip
- **`vlog/share_html_exporter.py`** (690 行) — Render a VlogEDL into a standalone, self-contained HTML "剪辑脚本" page. Design upgraded (2026-06-14) to the reference at ``adudir.com/cut/claude/cx01-yingxiu-guergou/script-claude.html``: warm-paper layout with a sticky sid
- **`vlog/style_templates.py`** (221 行) — VLOG 模版风格体系 —— 把不同 VLOG 风格刻画成一组可被渲染器/编导 agent 消费的参数。 来源:`docs/VLOG_EDITING_KNOWLEDGE.md` + 研究 R5 的 9 张风格配方卡。每个模版定义节奏 (镜头时长档/L剪强度)、配乐(mood/BPM/ducking)、字幕花字样式、开/结尾范式、转场偏好。 用法: from vlog.style_templates import get_template
  - 类：VlogStyleTemplate
- **`vlog/subtitle_timing.py`** (104 行) — 广播级字幕时序规则(Netflix / BBC / DCMP 标准)—— 纯逻辑,给 renderer/qc 共用。 来源:2026-06 VLOG 剪辑技法调研 TIER 0(最硬、最没争议的一批数字): - 阅读速度上限:成人 **17 CPS**(每秒字符),超了观众读不完 → 掉人。 - 单条最短停留 **≥0.833s**(Netflix 20帧@24;即使音频更短也拉到地板)、最长 **≤7s**。 - 相邻字幕最小间隔 *
- **`vlog/take_detection.py`** (96 行) — TakeDetectionAgent — identify "same phrase, multiple takes" groups. When the host repeats the same line 2-5 times during shooting (different delivery, tone, energy), the ASR pipeline emits N near-identical phrases. Witho
- **`vlog/technique_library.py`** (457 行) — Canonical VLOG editing technique library. These are the named patterns a senior editor reaches for when cutting a family-travel / day-in-the-life vlog (Casey Neistat, Peter McKinnon, 影视 飓风, 拉宏桑 idiom). The bundled set is
- **`vlog/technique_selector.py`** (441 行) — TechniqueSelectorAgent — picks 4-7 editing patterns for this cut. Sits between NarrativeInsightAgent and NarrativeAgent in the plan pipeline: insight (narrative_strategy, gems, arcs) │ ▼ select_techniques ← THIS module │
- **`vlog/template_library.py`** (549 行) — Canonical VLOG craft-template library — V3. Each entry is a complete "VLOG-type SOP" encoded as data: scene skeleton, rhythm rules, narration mode, subtitle style, locked-in techniques, BGM mood, color grading, reference
- **`vlog/user_profile.py`** (196 行) — F14 — VLOG user preference profile. Cross-project memory that accumulates the editor's choices over time: which techniques they always pin / ban, what gem_score overrides they make, what narration style they prefer. The 
  - 类：VlogUserProfile
- **`vlog/visual_analysis_agent.py`** (195 行) — Visual Analysis Agent — P0-V of the V4 upgrade (2026-06). Gives the VLOG pipeline EYES. Before this agent, every downstream decision (EDL range picking, visual_note, the judge's 视听 axis) ran on transcript text alone — si
- **`vlog/visual_score.py`** (72 行) — 视觉信号打分(B6)—— 给选材提供"画面维度"的分,治"无对白片只能看转录→掉 0→流水账"。 方向(2026-06 调研 M2 根因):EDL 选材若只看 gem_score(转录/语义),无对白旅行素材 转录≈空就选不出来。解法=选材看画面:视觉显著性/美学 + **运动**。本模块提供**现在就能 跑、无 torch、无需真素材**的运动信号(ffmpeg signalstats YDIF = 帧间亮度差 = 运动量), 喂给 
  - 类：VisualSignals
- **`vlog/voice_activity.py`** (144 行) — Where someone speaks in a clip, fast and on the person's machine: Silero VAD v5 (ONNX, MIT, 2.3 MB, in `voice_model/`) on onnxruntime — no torch, no whisper, no network. It only says *whether* and *where* a voice is; wha

## 3. 渲染引擎模块

### `adudir-asr-context.mjs` — 106 行 / 5,365 B
导出：`ASR_CONTEXT_LIMIT`、`asrContext`、`correctHeard`、`normalizeAsrTerms`、`parseTemplateGlossary`

### `adudir-assistant-name.mjs` — 17 行 / 990 B
导出：`outsideAssistant`

### `adudir-audit.mjs` — 789 行 / 55,724 B
导出：`AUDIT_HELP`、`GLYPH_WORDS`、`INTAKE_FILE`、`INTAKE_KINDS`、`RANGE_MARGIN`、`audit`、`blurCopy`、`filmTimesOf`、`glyphHits`、`intakeCheck`、`intakeOn`、`ownerFaces`、`playedRanges`、`sampleTimes`、`shownText`、`styleDiffs`
依赖：adudir-dissolve.mjs, adudir-media-captions.mjs, adudir-rules.mjs, adudir-speed-ramp.mjs, film-doc.mjs, shared.mjs

### `adudir-beat-fx.mjs` — 109 行 / 5,983 B
导出：`BEATFX_ATTR`、`BEATFX_DECAY`、`BEATFX_HOLD`、`BEATFX_KINDS`、`BEATFX_LEAD`、`BEATFX_STRENGTH`、`BEATS_ATTR`、`beatEnvelope`、`beatFxPose`、`beatFxProblems`、`beatFxValue`、`clipBeatFx`、`filmBeatTimes`
依赖：adudir-clip-motion.mjs

### `adudir-beats.mjs` — 412 行 / 24,127 B
导出：`BEATS_HELP`、`BEATS_VERSION`、`analyzeBeats`、`analyzeSamples`、`attackShift`、`beatsCommand`、`beatsSummary`、`decodeMono`、`frameFeatures`、`sectionsOf`

### `adudir-beta-copy.mjs` — 33 行 / 1,778 B
导出：`BETA_ACCESS_MESSAGE`、`BETA_CALL_TO_ACTION`、`BETA_CODE_LABEL`、`BETA_CORNER_NOTICE`、`BETA_GET_LABEL`、`BETA_GET_URL`、`BETA_NOTICE_LEAD`、`BETA_NOTICE_REASON`、`BETA_NOTICE_TITLE`、`BETA_REFUSAL_OPENINGS`、`BETA_SITE_LANGS`、`BETA_WHY`、`betaPageUrl`、`isBetaRefusalText`

### `adudir-beta.mjs` — 205 行 / 13,363 B
导出：`BETA_FILE`、`BETA_PUBLIC_KEYS`、`appDataDir`、`betaAllowedFor`、`betaAllowedHere`、`betaOpens`、`canonicalDataDir`、`computeDeviceId`、`evaluateBeta`、`insideInstalledApp`、`isOwnDataDir`、`readKept`、`readSigned`
依赖：adudir-beta-copy.mjs

### `adudir-board.mjs` — 206 行 / 12,973 B
导出：`boardCommand`、`boardFiles`、`boardItems`、`boardLines`、`commitPlaces`、`itemState`、`readTables`、`stateOf`

### `adudir-box-keys.mjs` — 169 行 / 11,168 B
导出：`BOX_KEY_ATTR`、`BOX_KEY_CHANNELS`、`BOX_KEY_LIMITS`、`BOX_KEY_NAMES`、`boxAt`、`boxKeyCount`、`boxKeyProblems`、`boxKeysFrom`、`clipBoxKeys`、`splitBoxKeys`
依赖：adudir-keyframes.mjs

### `adudir-brandsee.mjs` — 151 行 / 11,766 B
导出：`BRANDSEE`、`brandseeJpeg`、`lookAt`

### `adudir-bt709-curve.mjs` — 22 行 / 2,090 B
导出：`SRGB_TO_BT709`、`SRGB_TO_BT709_YUV`、`bt709Level`

### `adudir-canvas-fill.mjs` — 83 行 / 5,043 B
导出：`FILL_ATTR`、`FILL_SCALE`、`FILL_STRENGTH`、`canvasFillProblems`、`clipFill`、`coverRect`、`fillBlur`、`fillCanvasBox`、`fillValue`、`paintFill`

### `adudir-caption-edit.mjs` — 219 行 / 15,359 B
导出：`filmLines`、`filmLinesText`、`lineEdit`
依赖：adudir-mcp/captions-lines.mjs, film-doc.mjs

### `adudir-caption-ids.mjs` — 12 行 / 681 B
导出：`captionCueIdentity`、`validCaptionId`

### `adudir-caption-window.mjs` — 36 行 / 2,877 B
导出：`CAPTION_SLACK_MS`、`MIN_CAPTION_MS`、`STRADDLE_MS`、`captionWindow`、`wordInSpan`、`wordOwner`

### `adudir-captions-cli.mjs` — 240 行 / 18,411 B
导出：`CAPTIONS_HELP`、`captionsCommand`、`mergeCaptionStyle`

### `adudir-chroma-key.mjs` — 81 行 / 5,117 B
导出：`KEY_ATTR`、`KEY_COLORS`、`KEY_STRENGTH`、`chromaKeyProblems`、`clipKey`、`keyDefs`、`keyId`、`keyMatrices`、`keyedCss`

### `adudir-cli-features.mjs` — 38 行 / 2,053 B
导出：`commandAllowed`、`commandFeatures`

### `adudir-clip-motion.mjs` — 272 行 / 16,810 B
导出：`CLIP_IN`、`CLIP_LOOP`、`CLIP_OUT`、`DRIFT_KINDS`、`DRIFT_SCALE`、`IDENTITY`、`IN_KINDS`、`LOOP_KINDS`、`LOOP_SECONDS`、`MOTION_SECONDS`、`OUT_KINDS`、`TRANSITION_KIND`、`TRANSITION_KINDS`、`animationPose`、`clipAnimation`、`clipMotionProblems`、`clipTransition`、`composePose`、`crossFades`、`driftPose`、`ease`、`fittedAnimation`、`hasAnimation`、`isDrift` …共 28 个导出

### `adudir-code-identity.mjs` — 76 行 / 3,717 B
导出：`PACKAGE_DIR`、`codeDigest`、`gitCommit`、`loadedCode`
依赖：adudir-git.mjs

### `adudir-compare.mjs` — 137 行 / 8,979 B
> ADuDir AD-19 (deep production, C16): `adu-motion compare` — the film now against the film as it was marked, the same moments drawn both ways and compared, so an assistant that changed one thing sees what else it changed.
导出：`COMPARE_HELP`、`compare`、`compareTimes`、`filmShape`、`markName`
依赖：project-format.mjs, shared.mjs

### `adudir-cues-cli.mjs` — 125 行 / 8,392 B
导出：`CUES_HELP`、`cueWarnings`、`cuesCommand`
依赖：adudir-cues.mjs, film-doc.mjs, shared.mjs

### `adudir-cues-time.mjs` — 31 行 / 1,847 B
导出：`cueFilmTime`、`cueRound`、`rowPlace`

### `adudir-cues.mjs` — 200 行 / 12,513 B
导出：`CUES_FILE`、`barAt`、`checkCue`、`cueFacts`、`parseCues`、`readCueFacts`、`retimeCues`、`vttChars`、`wordAt`
依赖：adudir-cues-time.mjs, adudir-media-captions.mjs, adudir-retime.mjs

### `adudir-delivery-report.mjs` — 191 行 / 14,816 B
导出：`deliveryReport`、`lanesSaid`
依赖：adudir-code-identity.mjs, adudir-font-license.mjs

### `adudir-desktop-recent.mjs` — 134 行 / 8,214 B
导出：`INBOX`、`REGISTER_FLAG`、`desktopRecentInbox`、`inAppSource`、`inTestPlace`、`registerDesktopRecent`、`runAsTest`

### `adudir-disk-space.mjs` — 205 行 / 11,564 B
导出：`CACHE_PARTS`、`HEADROOM`、`HIGH_BPP`、`LOW_BPP`、`cacheParts`、`cacheUsers`、`cleanCache`、`cleanHint`、`diskOf`、`freeBytes`、`gb`、`outOfSpace`、`renderBytes`、`roomFor`
依赖：adudir-machine-queue.mjs, project-format.mjs, remove-tree.mjs

### `adudir-dissolve.mjs` — 70 行 / 5,174 B
导出：`DISSOLVE_DURATION`、`DISSOLVE_FROM`、`clipDissolve`、`dissolvePairs`、`dissolvePresentation`、`dissolveProblems`
依赖：adudir-clip-motion.mjs

### `adudir-duck-cli.mjs` — 82 行 / 5,884 B
导出：`DUCK_HELP`、`duckCommand`
依赖：adudir-duck.mjs, adudir-volume-envelope.mjs, film-doc.mjs, shared.mjs

### `adudir-duck-curve.mjs` — 21 行 / 1,408 B
导出：`DUCK_RATE`、`duckCurve`

### `adudir-duck-follow.mjs` — 50 行 / 2,695 B
导出：`ducksFollowingMoves`
依赖：adudir-duck-spec.mjs

### `adudir-duck-spec.mjs` — 67 行 / 4,106 B
导出：`DUCK`、`DUCK_DEFAULTS`、`duckAttrs`、`duckWith`、`followed`、`parseDuck`

### `adudir-duck.mjs` — 248 行 / 14,205 B
导出：`DUCK_MARGIN`、`GAIN_FILE_RATE`、`bakeEnvelope`、`contentIdentity`、`duckGains`、`duckLookback`、`duckReport`、`filePower`、`placedLevel`、`writeGainFile`
依赖：adudir-duck-curve.mjs, adudir-duck-spec.mjs

### `adudir-edit-copy-guide.mjs` — 59 行 / 4,149 B
导出：`editCopyGuide`、`selectedPersonalTemplate`
依赖：adudir-template-production.mjs

### `adudir-edit.mjs` — 1268 行 / 92,979 B
导出：`EDIT_HELP`、`applyEdits`、`attrBrief`、`editCommand`、`editDelta`、`editDiff`、`editFilm`、`editLog`、`liveParamDecls`、`recordFileChanges`、`recordMedia`、`recordSealedSteps`、`undoEdit`、`undoLines`、`writeFiles`、`writeFilm`
依赖：adudir-assistant-name.mjs, adudir-box-keys.mjs, adudir-cues.mjs, adudir-duck-spec.mjs, adudir-mcp/upgrade-hint.mjs, adudir-music-fit.mjs, adudir-page-params.mjs, adudir-plain-path.mjs, adudir-ref-folders.mjs, adudir-retime.mjs

### `adudir-element-frame.mjs` — 27 行 / 1,909 B
导出：`elementFrameRegion`、`elementFrameTarget`

### `adudir-engine-pin.mjs` — 174 行 / 10,472 B
导出：`compareFilms`、`engineBin`、`engineNow`、`fullCommit`、`readPin`、`renders`、`runEngine`、`shotsOf`、`writePin`
依赖：adudir-code-identity.mjs, adudir-git.mjs, adudir-machine-queue.mjs, film-doc.mjs, remove-tree.mjs

### `adudir-film-brief.mjs` — 164 行 / 11,290 B
导出：`briefLines`、`changeLines`、`filmState`、`localPackageLines`、`templateEntryLines`
依赖：adudir-edit-copy-guide.mjs, adudir-film-motion.mjs, adudir-project-kind.mjs, adudir-ref-folders.mjs, adudir-sealed.mjs, adudir-template-first.mjs, adudir-template-production.mjs, adudir-track-map.mjs, film-doc.mjs, guidance/route.mjs

### `adudir-film-checks.mjs` — 1123 行 / 65,106 B
导出：`BIG_TEXT`、`BLEND_DIFF`、`BLEND_FIT`、`BLEND_FRAMES`、`BLEND_GONE`、`BLEND_K`、`BLEND_MIX`、`BLEND_OWN`、`BLEND_REACH`、`BLEND_REPLACED`、`BLEND_STRUCT`、`BLEND_TILE`、`BLEND_TILES`、`BLEND_TILE_FIT`、`BREATH_SHIFT`、`CHECK_FPS`、`CHECK_NAMES`、`COLOUR_LONG`、`CREEP_NET`、`CUT_STEP`、`DEAD_SHARE`、`DENSE_BOXES`、`DRIFT_MIN`、`DRIFT_NET` …共 83 个导出

### `adudir-film-fps.mjs` — 108 行 / 5,165 B
导出：`COMMON_FPS`、`DEFAULT_FPS`、`autoFps`、`commonFps`、`defaultFps`、`describeFps`、`filmFps`、`fpsSaidFor`、`legacyFps`、`videoFps`
依赖：film-doc.mjs, shared.mjs

### `adudir-film-motion.mjs` — 79 行 / 4,030 B
导出：`FILM_MOTION`、`FILM_MOTION_PROFILE`、`FILM_MOTION_TIERS`、`cutsIn`、`filmMotionTier`、`projectFilmMotion`、`setProjectFilmMotion`

### `adudir-film-writer.mjs` — 101 行 / 6,563 B
导出：`emptyFolder`、`linkFootage`、`writeCompiledFilm`
依赖：film-doc.mjs, media-links.mjs, project-format.mjs

### `adudir-flip.mjs` — 27 行 / 1,353 B
导出：`FLIP_ATTR`、`clipFlip`、`flipProblems`、`flipValue`

### `adudir-font-license.mjs` — 83 行 / 4,463 B
导出：`fontLicense`

### `adudir-frame-grid.mjs` — 56 行 / 2,822 B
导出：`frameGrid`、`frameGrids`、`gridOf`

### `adudir-frame-shape.mjs` — 111 行 / 6,922 B
导出：`OFF_GRID_FRAMES`、`frameShape`、`shapeOf`

### `adudir-frame-video.mjs` — 363 行 / 19,577 B
导出：`BUDGETS`、`FRAME_EPS`、`covers`、`createFrameVideos`、`distance`、`frameBytes`、`frameFor`、`frameVideoSupport`、`showsAny`、`toEvict`

### `adudir-frame-worker.mjs` — 236 行 / 12,703 B
依赖：adudir-frame-video.mjs

### `adudir-git.mjs` — 70 行 / 3,992 B
导出：`NO_GIT`、`gitProgram`、`hasGit`、`macDeveloperGit`、`noGitMessage`

### `adudir-grade.mjs` — 101 行 / 7,123 B
导出：`GRADE_ATTR`、`GRADE_KEYS`、`clipGrade`、`gradeDefs`、`gradeId`、`gradeProblems`、`gradeTables`、`gradeValue`、`gradedCss`、`vignetteImage`

### `adudir-hlg-chrome.mjs` — 348 行 / 42,433 B
导出：`HLG_CHROME_SIZE`、`hlgChromeCube`

### `adudir-keyframes.mjs` — 50 行 / 3,477 B
导出：`KEYFRAME_CHANNELS`、`KEYFRAME_EASES`、`KEYFRAME_LIMITS`、`keyframeCount`、`keyframeProblems`、`keyframeProgress`、`sampleKeyframe`、`sampleKeyframes`

### `adudir-layered-plan.mjs` — 807 行 / 52,000 B
导出：`APPLE_709_GAMMA`、`PREVIOUS_PASS`、`assumedColour`、`bandsOf`、`chunkGraph`、`chunksOf`、`clipChain`、`colourConversion`、`displayCube`、`displayed`、`driftCorners`、`escapeFilterPath`、`frameSpans`、`gradeCube`、`hlgToned`、`isHdr`、`nativeReason`、`placement`、`planLayers`、`readPosition`、`shownPicture`、`shownSize`、`srgbToHlgCube`、`stillRuns` …共 26 个导出
依赖：adudir-bt709-curve.mjs, adudir-clip-motion.mjs, adudir-grade.mjs, film-doc.mjs, frame-rate.mjs

### `adudir-layered-render.mjs` — 609 行 / 39,878 B
导出：`FFMPEG_STALL_MS`、`bandFilm`、`encoderArgs`、`ffmpegAbilities`、`probeSource`、`renderLayered`、`runFfmpeg`
依赖：adudir-beat-fx.mjs, adudir-film-fps.mjs, adudir-hlg-chrome.mjs, adudir-layered-plan.mjs, adudir-sealed.mjs, artifact-publication.mjs, film-doc.mjs, frame-rate.mjs, host.mjs, loudness.mjs

### `adudir-libs.mjs` — 188 行 / 12,023 B
导出：`LIBS_RECORD`、`LIB_HELP`、`bundledLibs`、`ensureVendored`、`libCommand`、`libFile`、`libsUsed`、`vendorLib`
依赖：__film/lib/film-motion/0.1.0.mjs, __film/lib/motion-primitives/0.1.1.mjs

### `adudir-linked-identity.mjs` — 29 行 / 1,560 B
导出：`LINKED_MEDIA`、`LINKED_SAMPLE_BYTES`、`linkedSample`

### `adudir-lint-libs.mjs` — 67 行 / 4,295 B
导出：`libsElsewhere`、`libsElsewhereLines`
依赖：adudir-libs.mjs, adudir-lint-paths.mjs

### `adudir-lint-paths.mjs` — 65 行 / 3,659 B
导出：`awkwardPathLines`、`awkwardPaths`、`pageFiles`

### `adudir-look-checks.mjs` — 439 行 / 31,417 B
导出：`PAGE_PRESENTERS`、`PRESENTER`、`graphicsOnlyDoc`、`lookChecks`、`lookSeams`、`renderedFilm`、`seamsOf`
依赖：adudir-film-checks.mjs, adudir-film-motion.mjs, adudir-media-captions.mjs, adudir-project-kind.mjs, adudir-vision.mjs, film-doc.mjs, host.mjs, remove-tree.mjs

### `adudir-machine-queue.mjs` — 403 行 / 27,520 B
导出：`BUSY_LOAD`、`HEAVY_KINDS`、`RANKS`、`WAIT_SAID_MS`、`acquire`、`ancestors`、`capacity`、`countedFor`、`heavyOthers`、`history`、`hold`、`holder`、`leases`、`limitNow`、`machineBusy`、`machineDir`、`noteEnded`、`pauseBelow`、`priorityOf`、`queueLines`、`rankOf`、`resumeOrphans`、`resumePaused`、`setLimit`
依赖：adudir-resource-budget.mjs, remove-tree.mjs

### `adudir-mcp/captions-lines.mjs` — 393 行 / 24,672 B
导出：`alignTimes`、`captionLines`、`captionLinesText`、`captionTextChanges`、`missedSpeech`、`missedSpeechText`、`phraseLookups`、`playedIn`、`retimed`、`tlTimingChange`

### `adudir-mcp/ffmpeg.mjs` — 134 行 / 9,945 B
导出：`FfmpegRefused`、`ffmpegArgs`、`runFfmpeg`、`sandboxProfile`
依赖：paths.mjs

### `adudir-mcp/locate.mjs` — 420 行 / 28,557 B
导出：`liveFiles`、`locate`、`locateText`、`pageParams`、`projectMap`、`rgbOf`、`withFiles`
依赖：upgrade-hint.mjs

### `adudir-mcp/look-limits.mjs` — 8 行 / 722 B
导出：`IMAGES_MAX`、`IMAGE_SIDE`、`LOOK_DENSE`

### `adudir-mcp/paths.mjs` — 77 行 / 4,234 B
导出：`OutsideProject`、`inside`、`projectPath`、`projectRoot`、`readable`、`readablePath`

### `adudir-mcp/server.mjs` — 317 行 / 25,194 B
导出：`BETA_FREE_TOOLS`、`DEEP_ONLY`、`DEFAULT_TOOLS`、`SOURCE`、`TOOLS_VERSION`、`WHO`、`createServer`、`refusingServer`、`runCli`、`scrubEnv`、`serveStdio`、`skillsDueAsk`、`writesPage`
依赖：look-limits.mjs, paths.mjs, tool-features.mjs, tool-sets.mjs, tools-expert.mjs, tools-film.mjs, tools-get.mjs, tools-media.mjs, tools-reverse.mjs, tools-run.mjs

### `adudir-mcp/template-app-run.mjs` — 107 行 / 6,609 B
导出：`APP_RUN_OPERATIONS`、`WORKFLOW_NAME`、`appRunArgs`

### `adudir-mcp/tool-features.mjs` — 54 行 / 3,727 B
导出：`TOOL_FEATURES`、`toolAllowed`、`toolFeatures`

### `adudir-mcp/tool-sets.mjs` — 51 行 / 3,917 B
导出：`SMALL_TOOLS`、`SMALL_TOOLS_CLOSED`、`TIER_AGENTS`、`offered`、`tierAllows`、`tierPermission`

### `adudir-mcp/tools-expert.mjs` — 322 行 / 18,415 B
导出：`askHost`、`hostThere`、`keepHostTarget`、`tools`

### `adudir-mcp/tools-film.mjs` — 582 行 / 43,837 B
导出：`nearestLines`、`printedPictures`、`subtitleFileHint`、`tools`
依赖：locate.mjs, look-limits.mjs, tools-sealed.mjs, upgrade-hint.mjs

### `adudir-mcp/tools-get.mjs` — 215 行 / 16,383 B
导出：`tools`
依赖：captions-lines.mjs, tools-expert.mjs

### `adudir-mcp/tools-media.mjs` — 174 行 / 11,309 B
导出：`tools`
依赖：ffmpeg.mjs

### `adudir-mcp/tools-reverse.mjs` — 462 行 / 33,324 B
导出：`REFERENCE_MAX_SECONDS`、`REVERSE_DIR`、`REVERSE_TOOLS`、`analyzeSummary`、`describeSummary`、`slugOf`、`tools`

### `adudir-mcp/tools-run.mjs` — 205 行 / 13,401 B
导出：`knownPrograms`、`runEnv`、`sandboxProfile`、`tools`
依赖：tools-expert.mjs

### `adudir-mcp/tools-sealed.mjs` — 165 行 / 13,834 B
导出：`SEALED_TOOL_NAMES`、`sealedText`、`sealedTexts`、`tools`、`writeSealed`

### `adudir-mcp/tools-shot.mjs` — 110 行 / 6,400 B
导出：`shotOutcome`、`tools`

### `adudir-mcp/tools-template-author.mjs` — 205 行 / 14,377 B
导出：`TEMPLATE_AUTHOR_TOOLS`、`tools`、`whileLocked`
依赖：tools-expert.mjs

### `adudir-mcp/tools-template.mjs` — 1018 行 / 73,107 B
导出：`CACHE_NOT_SET_UP`、`RUN_OPERATIONS`、`STEPS_NEEDING_SETUP`、`TEMPLATE_TOOLS_PROFILE`、`VERIFIED_HELPERS`、`classifyHelper`、`depsCacheFor`、`depsMissing`、`depsVersionKey`、`describePackage`、`forgetSetUpCaches`、`helperCommand`、`helperError`、`helperTail`、`listTemplates`、`mapArgs`、`openByNumber`、`proTemplateRedirect`、`proTemplatesOf`、`protectedStepNotRun`、`readZipEntries`、`recheckIncompleteSetup`、`removeWorkspace`、`renderOut` …共 28 个导出
依赖：paths.mjs, template-app-run.mjs, tools-expert.mjs

### `adudir-mcp/upgrade-hint.mjs` — 165 行 / 11,648 B
导出：`BAKED_TELL`、`DISK_IO`、`SOUND_LINE`、`bakedMixFor`、`bakedMixWarning`、`changedPieces`、`derivedColorHint`、`sameFileSwapWarning`、`soundChanges`、`timingChanges`、`timingWarning`、`upgradeHint`、`withoutUpgradeHint`

### `adudir-media-captions.mjs` — 69 行 / 6,146 B
导出：`REF_CAPTIONS`、`captionBase`、`captionNotice`、`captionPath`、`captionSourceKey`、`captionSourceLocked`、`captionSourcesOverlap`、`planReplacementCaptions`、`sameCaptionReview`、`sameCaptionSet`、`validCaptionSet`
依赖：film-doc.mjs

### `adudir-media-replacement.mjs` — 80 行 / 5,620 B
导出：`MEDIA_INFO_FIELDS`、`MEDIA_ORIGIN`、`mediaSourcePath`、`originalMedia`、`planMediaReplacement`
依赖：adudir-media-captions.mjs, film-doc.mjs

### `adudir-mix-parts.mjs` — 62 行 / 4,135 B
导出：`MIX_PART`、`mixInParts`、`partsMixer`
依赖：shared.mjs

### `adudir-mosaic.mjs` — 350 行 / 22,356 B
导出：`OWN_FACE`、`OWN_UI`、`atName`、`busyAt`、`commentName`、`ownName`、`ownUi`、`partBox`、`placeOf`、`planCover`、`platformUi`、`roundShapes`、`shapeBox`
依赖：adudir-vision.mjs

### `adudir-movie-clock.mjs` — 58 行 / 3,094 B
导出：`isIsoMovieFile`、`isoMovieStart`、`movieClockOf`、`positiveMovieClock`

### `adudir-music-fit.mjs` — 70 行 / 5,343 B
导出：`planMusic`

### `adudir-music-library.mjs` — 436 行 / 27,670 B
导出：`DIRECT_CONNECT_MS`、`FOLDER`、`LIBRARY_EMPTY`、`STALL_MS`、`VLOG_POP`、`addFolder`、`downloadWhole`、`fetchBuiltIn`、`isPublicMedia`、`libraryTracks`、`mediaRoutes`、`musicFolders`、`pick`、`search`、`songFetcher`
依赖：adudir-beats.mjs

### `adudir-page-params.mjs` — 152 行 / 8,582 B
导出：`livePageParams`、`pageParamDecl`
依赖：adudir-template-scaffold.mjs, core.js, film-params.mjs

### `adudir-page-sfx.mjs` — 104 行 / 6,084 B
导出：`LIBRARY_SFX_DIR`、`MAX_PAGE_SFX`、`librarySfxId`、`placePageSfx`、`readPageSfx`
依赖：adudir-speed-ramp.mjs

### `adudir-picture-overlap.mjs` — 220 行 / 15,656 B
导出：`FAINT`、`PIXEL_STEP`、`boxContrast`、`footageLevel`、`lineLike`、`pictureHits`、`pictureLine`、`readFrames`、`whatIsAt`
依赖：adudir-vision.mjs

### `adudir-plain-path.mjs` — 38 行 / 2,375 B
导出：`LinkedPath`、`plainProjectFile`

### `adudir-preview-check.mjs` — 387 行 / 24,423 B
导出：`PREVIEW_CHECK_HELP`、`overLimits`、`parsePreviewCheck`、`previewCheck`、`runNumbers`
依赖：adudir-machine-queue.mjs, adudir-sealed.mjs, film-doc.mjs, host.mjs, shared.mjs

### `adudir-process-group.mjs` — 41 行 / 2,662 B
导出：`closeProcessGroup`、`processGroupAlive`

### `adudir-progress-events.mjs` — 93 行 / 5,990 B
导出：`PROGRESS_PROFILE`、`isJobId`、`newJobId`、`progressEvents`、`saidSeconds`

### `adudir-project-cli.mjs` — 52 行 / 3,222 B
导出：`projectCommand`
依赖：adudir-film-fps.mjs, film-doc.mjs, shared.mjs

### `adudir-project-kind.mjs` — 43 行 / 2,316 B
导出：`PROJECT_KINDS`、`projectKind`、`setProjectKind`

### `adudir-project-origin.mjs` — 97 行 / 6,276 B
导出：`FROM_TEMPLATE_MESSAGE`、`markProjectOrigin`、`projectOrigin`

### `adudir-redact.mjs` — 32 行 / 2,271 B
导出：`redactSecrets`

### `adudir-ref-folders.mjs` — 364 行 / 20,773 B
导出：`BROWSE_MAX`、`REF_DIR`、`addReference`、`browseReference`、`isRefPath`、`readReferences`、`refCount`、`refKind`、`refLink`、`refPath`、`refSource`、`refState`、`referenceLines`、`relinkReferences`、`relocateReference`、`removeReference`、`sourceProblem`、`unregisteredRefLines`、`updateReference`、`usedReferenceFiles`
依赖：guidance/route.mjs, media-links.mjs, project-format.mjs, remove-tree.mjs

### `adudir-render-status.mjs` — 95 行 / 7,272 B
导出：`renderStatus`
依赖：render-resume.mjs, shared.mjs

### `adudir-render-verify.mjs` — 282 行 / 19,330 B
导出：`CUT_APART`、`FATAL_CHECKS`、`LONG_BLACK_S`、`apart`、`blackStretches`、`blended`、`brightInside`、`cutFrames`、`framePick`、`isDip`、`longBlackSaid`、`longBlacks`、`scanLongBlack`、`verifyLines`、`verifyRender`
依赖：adudir-bt709-curve.mjs, frame-rate.mjs, remove-tree.mjs

### `adudir-resource-budget.mjs` — 304 行 / 19,640 B
导出：`RESOURCE_BUDGET_PROFILE`、`attachMotionResourceBudget`、`connectParentMotionResources`、`createCpuLoad`、`createMotionResourceBudget`、`currentMotionResourceUnits`、`darwinMemory`、`memoryNow`、`motionResourceBudget`、`motionResourcePolicy`、`withMotionResources`

### `adudir-retime.mjs` — 34 行 / 1,799 B
导出：`retimeCue`、`retimeMoment`

### `adudir-reverse.mjs` — 224 行 / 15,851 B
导出：`PACKAGE_DIR`、`REVERSE_HELP`、`parseReverseArgs`、`pythonArgs`、`resolveReverseRuntime`、`reverseCommand`

### `adudir-rules.mjs` — 175 行 / 9,753 B
导出：`PROJECT_RULES`、`accountRulesFile`、`compileRules`、`describeRules`、`mergeRules`、`projectGuides`、`readRules`、`safeFrameFor`、`textHits`

### `adudir-sample-stack.mjs` — 158 行 / 9,642 B
导出：`HEAVY_FOOTAGE`、`STACK_PAGE`、`footageIn`、`footageOf`、`pageFootage`、`stackFor`、`stackStep`、`videoSpans`
依赖：film-doc.mjs

### `adudir-scene-bindings.mjs` — 20 行 / 1,761 B
导出：`SCENE_TRACK_BINDINGS`、`clearSceneTrackBindings`、`hasSceneTrackBinding`、`sceneTrackBindings`、`setSceneTrackBinding`

### `adudir-scene-history.mjs` — 125 行 / 12,011 B
导出：`applySceneHistory`、`planSceneHistory`
依赖：adudir-scene-bindings.mjs, adudir-track-identity.mjs, film-doc.mjs

### `adudir-scene-sequence.mjs` — 210 行 / 17,187 B
导出：`applySceneSequence`、`captureSceneLibrary`、`checkSceneSequenceOp`、`sceneGroups`、`sceneSequenceView`
依赖：adudir-scene-history.mjs, adudir-track-identity.mjs, film-doc.mjs

### `adudir-script-syntax.mjs` — 91 行 / 4,814 B
导出：`scriptProblems`、`scriptsOf`

### `adudir-sealed.mjs` — 358 行 / 19,965 B
导出：`CLIENTS_URL`、`CLOSED_REFUSAL`、`PENDING_FILE`、`PENDING_PROFILE`、`REFS_PROFILE`、`SEALED_DIR`、`SEALED_GATE_HEADER`、`SEALED_ID`、`SEALED_INDEX`、`SEALED_PROFILE`、`SEALED_REFS`、`activateInstance`、`activeInstances`、`blobPath`、`clearPendingTemplate`、`closedProjectAt`、`envAccess`、`hostAccess`、`isClosedProject`、`madeNow`、`newBlobName`、`pointSealedFile`、`projectRelative`、`readPendingTemplate` …共 40 个导出

### `adudir-sfx-library.mjs` — 448 行 / 26,044 B
导出：`FOLDER`、`bundledCandidates`、`entries`、`libraryDirs`、`libraryFile`、`libraryMissing`、`packDownloading`、`pick`、`search`、`suggest`

### `adudir-shot-cache.mjs` — 237 行 / 15,105 B
导出：`KEEP_BYTES`、`closure`、`contentSignature`、`fileSha256`、`mixCache`、`shotCache`、`shotChunks`、`sweepShots`
依赖：adudir-sealed.mjs, render-resume.mjs

### `adudir-shown-size-cache.mjs` — 157 行 / 8,682 B
导出：`KEEP_BYTES`、`KEEP_DAYS`、`KEEP_FILES`、`layoutSignature`、`openShownSizeCache`、`shownSizeCacheDir`、`sweep`
依赖：adudir-code-identity.mjs, film-doc.mjs

### `adudir-source-clock.mjs` — 23 行 / 1,676 B
导出：`sourceClockAt`、`sourceShiftRange`

### `adudir-speech-tail.mjs` — 72 行 / 3,754 B
导出：`TAIL_AFTER_SOUND`、`TAIL_AFTER_WORD`、`monoSamples`、`speechEndIn`、`speechTail`

### `adudir-speed-ramp.mjs` — 84 行 / 3,981 B
导出：`RAMP_ATTR`、`RAMP_KINDS`、`clipRamp`、`rampPoints`、`rampRate`、`rampShare`、`rampUnshare`、`speedRampProblems`

### `adudir-still-frame.mjs` — 39 行 / 1,992 B
导出：`stillFrame`
依赖：shared.mjs

### `adudir-subtitle-overlap.mjs` — 378 行 / 21,755 B
导出：`BAND_ABOVE`、`SUBTITLE_LAYER`、`canvasDetail`、`overlapBoxesHtml`、`overlapLevel`、`overlapLine`、`overlapsNow`、`pageTextBoxes`、`repeats`、`sayable`、`subtitleRects`、`subtitleZone`、`textBoxesNow`、`wordsNow`
依赖：shared.mjs

### `adudir-template-author.mjs` — 343 行 / 24,027 B
导出：`AUTHORING_TOOL`、`PAGE_PROFILE`、`PREVIEW_PAGE`、`PREVIEW_VIDEO`、`SHIM_FILE`、`TEMPLATE_DIR`、`checkTemplate`、`isFile`、`packTemplate`、`packageName`、`plainWords`、`previewManifest`、`previewPage`、`problemLine`、`sizeText`、`sourceProblems`、`templateDir`、`templateFiles`、`templateState`
依赖：adudir-project-origin.mjs, adudir-sealed.mjs, adudir-template-generator.mjs, motiongit-motion-spec.mjs, remove-tree.mjs

### `adudir-template-cli.mjs` — 146 行 / 9,916 B
导出：`TEMPLATE_HELP`、`templateCommand`
依赖：adudir-project-origin.mjs, adudir-template-author.mjs, adudir-template-publish.mjs, remove-tree.mjs

### `adudir-template-first.mjs` — 78 行 / 5,511 B
导出：`isNewPage`、`templateBlockedReason`、`templateFirstRefusal`、`templateFirstRefusalOutside`、`templateOwed`
依赖：adudir-edit-copy-guide.mjs, adudir-project-origin.mjs, adudir-sealed.mjs

### `adudir-template-generator.mjs` — 427 行 / 28,738 B
导出：`ANALYZER`、`DEMO_ANALYSIS`、`GENERATOR_PROFILE`、`generatorProblems`、`generatorRuns`、`isGenerator`、`templateStep`、`unbounded`、`validate`、`withheldMedia`
依赖：remove-tree.mjs

### `adudir-template-production.mjs` — 153 行 / 10,122 B
导出：`NATIVE_SENTENCE_HINT`、`NATIVE_TEMPLATE_HINT`、`NATIVE_TEMPLATE_PROMPT`、`desktopProductionGuide`、`expertProductionBrief`、`hasExpertComposeWorkflow`、`nativeUnitGuide`、`publicProductionGuide`、`snapshotGuide`、`templateParameterSummary`、`templateProductionGuidance`、`templateProductionRoute`、`usesNativeSentenceCaptions`
依赖：guidance/route.mjs

### `adudir-template-publish.mjs` — 272 行 / 18,234 B
导出：`COVER_MAX_BYTES`、`PRICE_MAX_CNY`、`TEMPLATE_CATEGORIES`、`TITLE_MAX`、`TemplateApiError`、`guideText`、`metadataOf`、`motionGitOrigin`、`paidTemplatesAvailable`、`pricingOf`、`publishTemplate`、`remoteProblemLine`、`statusText`、`templateApi`
依赖：adudir-template-author.mjs

### `adudir-template-scaffold.mjs` — 316 行 / 18,283 B
导出：`TEXT_FILE`、`filmLiterals`、`fpsRatio`、`inlineScripts`、`paramsSchema`、`references`、`scaffoldTemplate`
依赖：adudir-project-origin.mjs, adudir-sealed.mjs, adudir-template-author.mjs, film-doc.mjs, film-params.mjs, motiongit-motion-spec.mjs

### `adudir-track-identity.mjs` — 24 行 / 2,039 B
导出：`MOTION_TRACK_ID`、`bindSceneTrackIdentities`、`checkedTrackIdentities`、`joinedTrackIdentities`、`sceneTrackIdentities`、`trackIdentity`
依赖：adudir-scene-bindings.mjs

### `adudir-track-map.mjs` — 37 行 / 2,240 B
导出：`trackMap`、`tracksStayed`

### `adudir-uncovered-speech.mjs` — 74 行 / 3,567 B
导出：`MIN_GAP_S`、`SILENCE_DB`、`WORD_S`、`soundStretches`、`uncovered`、`wordCover`

### `adudir-video-display.mjs` — 262 行 / 15,863 B
导出：`LARGE_VIDEO`、`MARGIN`、`SHOWN_SIZES_BUDGET_MS`、`SHRINK_FOR_QUALITY`、`closedCopyOf`、`copyPlan`、`copySize`、`listClosedCopy`、`listShownCopy`、`shownCopyOf`、`shownDimensions`、`shownSizes`、`shrinkLines`、`shrinkOf`、`videosOnScreen`
依赖：adudir-shot-cache.mjs, project-format.mjs

### `adudir-vision.mjs` — 192 行 / 11,626 B
导出：`READ_AGAIN`、`faceTiles`、`overlap`、`printDistance`、`readFacesClosely`、`readPictures`、`visionAvailable`

### `adudir-voice-script.mjs` — 247 行 / 16,728 B
导出：`SCRIPT_FILE`、`SCRIPT_PROFILE`、`SOURCE_FILE`、`lineHash`、`planScript`、`readScriptLines`、`setScriptLine`、`speakScript`、`takeName`、`voiceScriptStatus`
依赖：film-doc.mjs

### `adudir-volume-envelope.mjs` — 60 行 / 3,024 B
导出：`MAX_VOLUME_POINTS`、`VOLUME_ENVELOPE`、`checkVolumeEnvelope`、`clipVolumeEnvelope`、`volumeAt`、`volumeEnvelopeAttrs`、`volumeEnvelopeFilter`、`volumeSteps`

### `adudir-windows-hide.mjs` — 104 行 / 5,468 B
导出：`hideChildWindows`、`withWindowsHide`

### `alpha-composite.mjs` — 9 行 / 553 B
导出：`alphaCompositeFilter`

### `artifact-publication.mjs` — 245 行 / 17,489 B
导出：`ArtifactError`、`PUBLICATION_RETRY_MS`、`artifactDigest`、`createArtifactPublication`、`ensureFolder`、`inspectProcess`、`publicationFailedMessage`、`publicationRetryable`、`publishArtifactFile`、`syncBestEffort`、`validateVideoArtifact`

### `browser-memory.mjs` — 116 行 / 6,013 B
导出：`BrowserMemoryError`、`MEMORY_MAX_MB`、`footprints`、`guard`、`memoryError`、`memoryExceeded`、`processesOf`

### `expert-code/playwright-driver.mjs` — 136 行 / 9,206 B
> ADuDir 专家代码模式：评测台和测试用的页面驱动（Playwright 无头 Chromium）。桌面端不用它，用应用自己的沙箱预览视图。  页面通过 127.0.0.1 上的临时静态服务打开（工程里的符号链接照常读取，例如链接进来的帧序列和素材），工程外的网络请求一律拦下。 时间协议按页面自己暴露的接口：   window.renderAt(秒)                adu-motion-video / AduNext 
导出：`openPageDriver`
依赖：render-check.mjs

### `expert-code/render-check.mjs` — 457 行 / 28,358 B
> ADuDir 专家代码模式（C11 code/1）：渲染检查与看帧。  和浏览器无关：调用方给一个 driver（评测台用 Playwright：playwright-driver.mjs；桌面端用应用自己的沙箱预览视图）， driver 只需要三件事：   seek(t)                       把页面画到第 t 秒（按页面协议：renderAt / renderFrame / seek / film.frame）
导出：`COMPARE_FRAME_EDGE`、`DRAW_RECORDER_SOURCE`、`PROBE_SOURCE`、`captureFrames`、`decodePng`、`edgeBusy`、`edgeChange`、`layoutDelta`、`layoutFacts`、`layoutIssues`、`lumaStats`、`meanDiff`、`motionSweep`、`renderCheck`

### `expert-code/tools.mjs` — 251 行 / 17,580 B
> ADuDir 专家代码模式（C11 code/1）：工具定义（OpenAI function 格式）和本机执行。  模型在云端，工具在这里执行。每个工具结果的文字 ≤ 8KB；看帧（adudir_render_frames）另外返回 images，由客户端按 C11 第 5 节放进紧跟其后的帧消息（role:user，`frames for <tool_call_id>`）。路径一律是工程内相对路径。
导出：`CODE_TOOLS`、`X`、`createCodeTools`、`matchingBracket`、`toolDefinitions`
依赖：render-check.mjs, workspace.mjs

### `expert-code/workspace.mjs` — 316 行 / 16,439 B
> ADuDir 专家代码模式（C11 code/1）：一个代码工程的本机工作区。  只认工程根目录里的普通文件：路径一律是工程内相对路径（不出现本机绝对路径），符号链接和根目录外的东西只读、不进清单。 每个文件分三层：content（文案、内容表、preset、数据）可改；work（场景代码、样式）可改；core（引擎、宿主、运行时、 第三方库、符号链接进来的共享目录、压缩过的代码）只读。工程根目录的 `.adudir-code.json
导出：`CodeError`、`READ_LIMIT`、`STATE_DIR`、`globToRegExp`、`openWorkspace`、`relinkInSnapshot`、`removeSnapshot`、`sha16`、`snapshotBaseline`

### `film-doc.mjs` — 1232 行 / 72,230 B
导出：`DEFAULT_STAGE`、`FILM_FPS`、`MEDIA_RATE_MAX`、`MEDIA_RATE_MIN`、`SPEED_MAX`、`SPEED_MIN`、`TRIM_END_SLACK`、`clipFade`、`clipIdFor`、`clipKind`、`clipSpan`、`clipSpeed`、`clipTag`、`declarations`、`fadeGain`、`filmFileProblems`、`filmFpsOf`、`filmHead`、`filmHtml`、`fittedFade`、`freshlyHeld`、`hasPicture`、`heldClipsNote`、`isPage` …共 33 个导出
依赖：adudir-beat-fx.mjs, adudir-box-keys.mjs, adudir-canvas-fill.mjs, adudir-chroma-key.mjs, adudir-clip-motion.mjs, adudir-dissolve.mjs, adudir-flip.mjs, adudir-grade.mjs, adudir-keyframes.mjs, adudir-speed-ramp.mjs

### `film-params.mjs` — 269 行 / 14,898 B
导出：`PARAM_MAX`、`PARAM_TYPES`、`decodeParam`、`describeParams`、`encodeParam`、`paramEdit`、`paramProperty`、`paramStyle`、`paramValues`、`readParamDecl`、`useParams`、`withParams`

### `frame-rate.mjs` — 38 行 / 2,438 B
导出：`frameAt`、`frameRate`、`frameSeconds`、`sampleRate`、`sampleSeconds`

### `guidance/adu-external.mjs` — 268 行 / 18,544 B
导出：`ADU_EXTERNAL_CAPTION_RULE`、`ADU_EXTERNAL_CONTENT_RULE`、`ADU_EXTERNAL_PROJECT_REUSE`、`ADU_EXTERNAL_PRO_NEW_FOOTAGE`、`ADU_EXTERNAL_STANDARD`、`ADU_EXTERNAL_TEMPLATE_FIRST_RULE`、`aduExternalAppCannotRunStepYet`、`aduExternalCaptionIndices`、`aduExternalCaptionPublishSafe`、`aduExternalClipAbsolute`、`aduExternalClipFileAddress`、`aduExternalClipOutside`、`aduExternalControlsUnavailable`、`aduExternalEditMiss`、`aduExternalFilmMotion`、`aduExternalInstanceGone`、`aduExternalLocalPackageLines`、`aduExternalProTemplateRedirect`、`aduExternalProtectedStepRefused`、`aduExternalPublicDocMissing`、`aduExternalReadOutside`、`aduExternalScriptSyntax`、`aduExternalSealedPageUnseen`、`aduExternalTemplatePageMissing` …共 25 个导出

### `guidance/adudir-assistant.mjs` — 268 行 / 18,698 B
导出：`ADUDIR_ASSISTANT_CAPTION_RULE`、`ADUDIR_ASSISTANT_CONTENT_RULE`、`ADUDIR_ASSISTANT_PROJECT_REUSE`、`ADUDIR_ASSISTANT_PRO_NEW_FOOTAGE`、`ADUDIR_ASSISTANT_STANDARD`、`ADUDIR_ASSISTANT_TEMPLATE_FIRST_RULE`、`adudirAssistantAppCannotRunStepYet`、`adudirAssistantCaptionIndices`、`adudirAssistantCaptionPublishSafe`、`adudirAssistantClipAbsolute`、`adudirAssistantClipFileAddress`、`adudirAssistantClipOutside`、`adudirAssistantControlsUnavailable`、`adudirAssistantEditMiss`、`adudirAssistantFilmMotion`、`adudirAssistantInstanceGone`、`adudirAssistantLocalPackageLines`、`adudirAssistantProTemplateRedirect`、`adudirAssistantProtectedStepRefused`、`adudirAssistantPublicDocMissing`、`adudirAssistantReadOutside`、`adudirAssistantScriptSyntax`、`adudirAssistantSealedPageUnseen`、`adudirAssistantTemplatePageMissing` …共 25 个导出

### `guidance/route.mjs` — 73 行 / 6,406 B
导出：`ROUTE_ADUDIR_ASSISTANT`、`ROUTE_ADU_EXTERNAL`、`guidanceRoute`、`guidanceText`、`routeForServe`、`setGuidanceRoute`
依赖：adu-external.mjs, adudir-assistant.mjs

### `host.mjs` — 984 行 / 72,746 B
导出：`FILM_CLOCK`、`FILM_CUES`、`FilmPage`、`FrameError`、`HOST_FLAG`、`MEDIA_PIECE`、`RENDER_LAUNCH_ARGS`、`SEEK_INSIDE_FRAME`、`SOFTWARE_GL`、`abortedElsewhere`、`closeBrowsers`、`folderFiles`、`frameDuration`、`frameGaps`、`framesDropped`、`holdPages`、`injectFirst`、`isDirectAudioFile`、`launch`、`memoryPressure`、`problemSummary`、`serve`、`standingProblems`、`vulkanFirst` …共 25 个导出
依赖：adudir-cues.mjs, adudir-frame-shape.mjs, adudir-libs.mjs, adudir-movie-clock.mjs, adudir-page-sfx.mjs, adudir-sample-stack.mjs, adudir-sealed.mjs, adudir-sfx-library.mjs, adudir-still-frame.mjs, browser-memory.mjs

### `look.mjs` — 1019 行 / 70,915 B
导出：`look`、`missingSounds`、`quarterTurn`、`timingLine`
依赖：adudir-beats.mjs, adudir-cues-cli.mjs, adudir-duck.mjs, adudir-film-checks.mjs, adudir-film-fps.mjs, adudir-look-checks.mjs, adudir-machine-queue.mjs, adudir-mix-parts.mjs, adudir-picture-overlap.mjs, adudir-rules.mjs

### `loudness.mjs` — 117 行 / 7,360 B
导出：`LOUDNESS_RANGE`、`LOUDNESS_SLACK`、`TRUE_PEAK`、`isLoudness`、`loudnessLines`、`loudnessOf`、`loudnessText`、`mixAt`、`toLoudness`
依赖：shared.mjs

### `media-links.mjs` — 106 行 / 5,007 B
导出：`addLinkedPlaces`、`linkAllowed`、`linkAllowedIn`、`linkedPlaces`、`readableLink`

### `motiongit-motion-spec.mjs` — 3313 行 / 150,371 B

### `overrides.mjs` — 180 行 / 12,372 B
导出：`FRAME_STEP`、`beforeOverrideFrame`、`linesOf`、`override`、`overrideActive`、`queryAt`、`restore`、`unitSpans`、`wordUnits`
依赖：adudir-keyframes.mjs

### `project-files.mjs` — 22 行 / 1,382 B
导出：`readProjectFormat`、`rejectLegacyProject`
依赖：project-format.mjs

### `project-format.mjs` — 39 行 / 3,273 B
导出：`COMPOSITION_FILE`、`MANIFEST_FILE`、`PROJECT_FORMAT`、`PROJECT_PROFILE`、`ProjectFormatError`、`RUNTIME_PROFILE`、`TOOL_DIR`、`projectManifest`、`validateProjectFormat`

### `python-caches.mjs` — 55 行 / 1,947 B
> 清掉模板实例里的 Python 导入缓存（__pycache__ 文件夹、.pyc / .pyo 文件）。  模板的 helper 只把它列出的环境变量传给自己起的 Python，PYTHONDONTWRITEBYTECODE 到不了那里；模板自己装的 venv 也没有应用放的 .pth。Python 一旦在实例的 adapter/ 里写下 __pycache__，模板的完整性检查（MotionGit split-root） 之后每一步
导出：`clearPythonCaches`、`instanceOfArgs`
依赖：remove-tree.mjs

### `remove-tree.mjs` — 20 行 / 886 B
> 不跟进链接的目录删除（引擎这边的一份；应用主进程用 electron/remove-tree.mjs，两份同一个语义， electron/remove-tree.test.mjs 用同一组用例测两份）。  不能用 rmSync(dir, { recursive: true })：引擎在 Electron 45 自带的 Node 24.22.0 下运行，在 Windows 上做同步递归删除时 会顺着目录里的 junction 删掉链接目标
导出：`removeTree`

### `render-resume.mjs` — 338 行 / 17,921 B
导出：`CHUNK_NAME`、`CHUNK_SECONDS`、`KEPT_BYTES`、`KEPT_DAYS`、`RESUME_MANIFEST`、`chunkFolder`、`chunkFrames`、`chunkProblem`、`chunkStore`、`chunksOf`、`engineIdentity`、`ffmpegIdentity`、`openChunks`、`placeNames`、`renderingNow`、`settingsOf`、`signature`、`sweep`
依赖：adudir-sealed.mjs, remove-tree.mjs, shared.mjs

### `render.mjs` — 1014 行 / 74,834 B
导出：`RENDER_NICE`、`STACKED_GB`、`defaultWorkers`、`lanesShortText`、`render`
依赖：adudir-bt709-curve.mjs, adudir-code-identity.mjs, adudir-cues-cli.mjs, adudir-delivery-report.mjs, adudir-disk-space.mjs, adudir-film-fps.mjs, adudir-frame-grid.mjs, adudir-machine-queue.mjs, adudir-mix-parts.mjs, adudir-progress-events.mjs

### `samples.mjs` — 14 行 / 732 B
导出：`sheetTimes`

### `seekable.mjs` — 330 行 / 21,833 B
导出：`browserCopies`、`copyNeed`、`decodedAnywhere`、`deepColour`、`firstFrame`、`hasAlpha`、`leadingPictures`、`seekableCopies`、`slowSeeking`
依赖：adudir-frame-shape.mjs, adudir-video-display.mjs, artifact-publication.mjs, shared.mjs

### `shared.mjs` — 736 行 / 44,597 B
导出：`SAME_LIMIT`、`UsageError`、`audioClips`、`blockDiff`、`checkSound`、`cutText`、`diffBox`、`fadeFilter`、`ffmpeg`、`fileOf`、`filmSound`、`fmt`、`hasAudio`、`hash`、`homeFor`、`kill`、`locate`、`mix`、`movieStartOf`、`open`、`outDir`、`panFilter`、`parseTarget`、`probeKeep` …共 29 个导出
依赖：adudir-duck.mjs, adudir-movie-clock.mjs, adudir-page-sfx.mjs, adudir-sealed.mjs, adudir-sfx-library.mjs, adudir-volume-envelope.mjs, film-doc.mjs, host.mjs, media-links.mjs, project-files.mjs

### `timeline.mjs` — 2187 行 / 131,918 B
依赖：adudir-beat-fx.mjs, adudir-box-keys.mjs, adudir-canvas-fill.mjs, adudir-chroma-key.mjs, adudir-clip-motion.mjs, adudir-dissolve.mjs, adudir-flip.mjs, adudir-grade.mjs, adudir-page-sfx.mjs, adudir-speed-ramp.mjs

### `url-path.mjs` — 13 行 / 596 B
导出：`decodePath`
