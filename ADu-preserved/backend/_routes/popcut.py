"""PopCut API routes – thin plumbing only."""

from __future__ import annotations

from file_urls import local_path_from_file_url
import functools
import json
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, model_validator

from _routes._errors import HTTPError
from _routes._tier1_gate import require_tier1_ready
from services.gating_client import (
    FEATURE_DAILY_CHAT,
    GatingClient,
    QuotaExceededError,
)
from fastapi import Depends as _Depends
from state import get_state_service
from typing import TYPE_CHECKING, Any, Literal, Self, cast
from app_handler import AppHandler
from handlers.popcut_handler import PopcutHandler
from popcut._json_typing import first_list
from services.billing_client import InsufficientCreditsError
from services.timeline_attachments import PreparedCopilotAttachment, TimelineAttachmentError, consume_attachments
from services.llm_service.model_policy import EXECUTION_MODEL
from services.llm_service.model_registry import provider_for_model
from state.conversation_database import ConversationConflict
from services.video_ingest_service.video_ingest_service import VideoIngestError
from vendor_wording import plain_vendor_text

if TYPE_CHECKING:
    from popcut.dubbing.types import DialogueLine

# 所有 popcut 路由进 dispatch 前等 tier-1 init 完成(daemon thread 后台跑).
# 启动窗口内首批请求阻塞 ~1-5s;之后 0 ms.
router = APIRouter(
    prefix="/api/popcut", tags=["popcut"],
    dependencies=[_Depends(require_tier1_ready)],
)


def _require_popcut(handler: AppHandler) -> PopcutHandler:
    """收窄 ``handler.popcut``(tier-1 deferred init,声明型 ``PopcutHandler | None``)。

    router 已挂 ``require_tier1_ready`` 网关,正常请求进到 route body 时 popcut
    必非 None;但 pyright 看不穿 FastAPI 依赖,这里显式收窄并兜底 503。与
    voiceover 路由的 ``_require_voiceover`` 同款模式。"""
    pc = getattr(handler, "popcut", None)
    if not isinstance(pc, PopcutHandler):
        raise HTTPError(503, "短剧模块尚未初始化")
    return pc


# ── 会员配额门控:每日对话上限(免费 30/天,PRO 无限)─────────────────────
# 短剧/视编/AI 项目 chat、timeline copilot、优化提示词共享同一个 daily_chat 日配额。
# 对话门控走 fail-open:admin 面板挂了不能把对话也堵死(UX 优先),只有服务端
# 明确 402(真超限)才拦。
_gating = GatingClient()


def _gate_daily_chat() -> None:
    """干活前查每日对话配额;超限 → 402("需 PRO 或明日再来")。

    NotAuthenticatedError 向上抛(由 app_factory 翻 401 + 前端静默刷新)。
    fail-open:配额服务不可达时放行,不阻塞对话。"""
    try:
        _gating.check(feature_key=FEATURE_DAILY_CHAT, fail_open=True)
    except QuotaExceededError as exc:
        raise HTTPError(
            402,
            str(exc) or "今日免费对话次数已用完 — 升级 PRO 解锁无限对话,或明日再来。",
        ) from exc


def _consume_daily_chat() -> None:
    """对话成功后计一次 daily_chat 用量(best-effort,失败静默)。"""
    _gating.consume(feature_key=FEATURE_DAILY_CHAT)


# ──────────────────────────────────────────────────────────────────────────────
# Request / Response models
# ──────────────────────────────────────────────────────────────────────────────

class PopcutChatMessagePayload(BaseModel):
    role: str          # "user" | "assistant"
    content: str


WorkspaceContextSchema = Literal[
    "adudir.screenplay.workspace-context.v1",
    "adudir.video-editing.workspace-context.v1",
]
WorkspacePage = Literal["script", "assets", "storyboard", "video-gen", "dubbing"]
WorkspaceLifecycle = Literal["loading", "empty", "ready", "running", "blocked", "failed"]


class PopcutWorkspaceContextPayload(BaseModel):
    schema_name: WorkspaceContextSchema = Field(alias="schema")
    page: WorkspacePage
    surfaceLabel: str = Field(min_length=1, max_length=24)
    lifecycle: WorkspaceLifecycle
    blockers: list[str] = Field(default_factory=list, max_length=12)
    facts: dict[str, int | bool | str | list[str]] = Field(default_factory=dict, max_length=16)
    revision: str = Field(default="legacy", min_length=1, max_length=240)
    availableCapabilityIds: list[str] = Field(default_factory=list, max_length=8)
    capabilityId: str | None = Field(default=None, min_length=1, max_length=80)

    @model_validator(mode="after")
    def validate_schema_page_pair(self) -> Self:
        allowed_pages = (
            {"script", "assets", "storyboard", "video-gen", "dubbing"}
            if self.schema_name == "adudir.screenplay.workspace-context.v1"
            else {"script", "storyboard"}
        )
        if self.page not in allowed_pages:
            raise ValueError("workspace context schema does not support this page")
        allowed_capabilities = _WORKSPACE_CAPABILITY_IDS[(self.schema_name, self.page)]
        if any(item not in allowed_capabilities for item in self.availableCapabilityIds):
            raise ValueError("workspace context contains unsupported capability")
        if self.capabilityId is not None and (
            self.capabilityId not in allowed_capabilities
            or self.capabilityId not in self.availableCapabilityIds
        ):
            raise ValueError("workspace context selected capability is unavailable")
        return self


class PopcutChatRequest(BaseModel):
    messages: list[PopcutChatMessagePayload] = Field(min_length=1)
    model: str = "gemini-flash-latest"
    project_type: str = "screenplay"  # "screenplay" | "video-editing" | "ai-project"
    agent: str = "chat"              # "chat" | "editor"
    # Selects the active prompt preset (default / cinematic-drama /
    # manhwa-quickcut / …). See handlers/prompt_presets.py.
    preset_id: str = "default"
    # Optional explicit LLM provider override. Empty → infer from model id
    # prefix (gpt-* / codex-* → chatgpt, else Gemini). Use "chatgpt" to force
    # the ADuDir Codex API path even if the model name doesn't match.
    llm_provider: str = ""
    # Current screenplay or video-editing page facts serialized by the
    # frontend. This is read-only grounding, never an operation payload.
    workspace_context: PopcutWorkspaceContextPayload | None = None
    # 分镜打磨 (Storyboard Polish): serialized current shot cards. When
    # non-empty (screenplay/director agent), the chat handler appends the
    # storyboard-polish directive + this context so the reply can carry a
    # ```storyboard-diff``` block. Empty → normal chat, unaffected.
    storyboard_context: str = ""
    # "polish"(增量 storyboard-diff) | "deepen"(整本重排深化,出 storyboard-deepen)
    storyboard_mode: str = "polish"

    @model_validator(mode="after")
    def validate_workspace_context_module(self) -> Self:
        if self.workspace_context is None:
            return self
        expected_schema = {
            "screenplay": "adudir.screenplay.workspace-context.v1",
            "video-editing": "adudir.video-editing.workspace-context.v1",
        }.get(self.project_type)
        if expected_schema is None or self.workspace_context.schema_name != expected_schema:
            raise ValueError("workspace context schema does not match project type")
        return self


class PopcutChatResponse(BaseModel):
    content: str
    role: str = "assistant"


_WORKSPACE_LABELS: dict[tuple[WorkspaceContextSchema, WorkspacePage], str] = {
    ("adudir.screenplay.workspace-context.v1", "script"): "灵感创作",
    ("adudir.screenplay.workspace-context.v1", "assets"): "角色场景",
    ("adudir.screenplay.workspace-context.v1", "storyboard"): "分镜脚本",
    ("adudir.screenplay.workspace-context.v1", "video-gen"): "分镜视频",
    ("adudir.screenplay.workspace-context.v1", "dubbing"): "翻译配音",
    ("adudir.video-editing.workspace-context.v1", "script"): "灵感创作",
    ("adudir.video-editing.workspace-context.v1", "storyboard"): "分镜工坊",
}
_WORKSPACE_FACT_KEYS: dict[tuple[WorkspaceContextSchema, WorkspacePage], frozenset[str]] = {
    ("adudir.screenplay.workspace-context.v1", "script"): frozenset({"scriptCharacters", "versionCount", "reviewCount", "confirmed"}),
    ("adudir.screenplay.workspace-context.v1", "assets"): frozenset({"characterCount", "sceneCount", "propCount", "missingVisualCount", "missingGeneratedImageCount", "missingCharacterAnchorCount", "hasScript", "scriptConfirmed"}),
    ("adudir.screenplay.workspace-context.v1", "storyboard"): frozenset({"shotCount", "imageDoneCount", "imageRunningCount", "imageFailedCount", "missingPromptCount", "missingAssetReferenceCount"}),
    ("adudir.screenplay.workspace-context.v1", "video-gen"): frozenset({"shotCount", "videoDoneCount", "videoRunningCount", "videoFailedCount", "imageNotReadyCount", "missingPromptCount"}),
    ("adudir.screenplay.workspace-context.v1", "dubbing"): frozenset({"shotCount", "videoDoneCount", "dubbingStatus", "lineCount", "targetLanguages", "expectedAudioCount", "missingTranslationCount", "missingAudioCount", "overflowAudioCount", "uncertainSpeakerCount"}),
    ("adudir.video-editing.workspace-context.v1", "script"): frozenset({"scriptCharacters", "scriptConfirmed", "rawAssetCount", "assignedAssetCount", "unassignedAssetCount", "shotCount", "pendingAnalysis"}),
    ("adudir.video-editing.workspace-context.v1", "storyboard"): frozenset({"draftVersion", "sourceVideoAvailable", "strategy", "transcriptSegmentCount", "hasHookInsight", "visibleShotCount", "hiddenShotCount", "filledShotCount", "missingShotCount", "missingDescriptionCount", "incompleteMetadataCount", "aiGeneratingCount", "aiFailedCount", "totalDurationMs"}),
}
_WORKSPACE_CAPABILITY_IDS: dict[tuple[WorkspaceContextSchema, WorkspacePage], frozenset[str]] = {
    ("adudir.screenplay.workspace-context.v1", "script"): frozenset({"screenplay-hook", "screenplay-motivation", "screenplay-director-plan"}),
    ("adudir.screenplay.workspace-context.v1", "assets"): frozenset({"screenplay-assets-generate-missing", "screenplay-assets-gap", "screenplay-character-anchor", "screenplay-assets-plan"}),
    ("adudir.screenplay.workspace-context.v1", "storyboard"): frozenset({"screenplay-board-rhythm", "screenplay-board-beats", "screenplay-board-prompts"}),
    ("adudir.screenplay.workspace-context.v1", "video-gen"): frozenset({"screenplay-video-ready", "screenplay-video-failed", "screenplay-video-batches"}),
    ("adudir.screenplay.workspace-context.v1", "dubbing"): frozenset({"screenplay-dubbing-cast", "screenplay-dubbing-missing", "screenplay-dubbing-language"}),
    ("adudir.video-editing.workspace-context.v1", "script"): frozenset({"editing-goal", "editing-structure", "editing-risks"}),
    ("adudir.video-editing.workspace-context.v1", "storyboard"): frozenset({"editing-board-draft", "editing-board-assets", "editing-board-handoff"}),
}
_WORKSPACE_BLOCKERS = frozenset({
    "script_required", "asset_visuals_missing", "shot_asset_reference_missing",
    "shot_image_generation_failed", "storyboard_required", "shot_images_required",
    "video_generation_failed", "generated_video_required", "target_language_required",
    "translation_missing", "dubbing_audio_missing",
    "editing_input_required", "editing_storyboard_required",
    "editing_shot_material_missing", "editing_storyboard_operation_failed",
})
_DUBBING_STATUSES = frozenset({"idle", "extracting", "translating", "casting", "dubbing", "mixing", "ready", "error"})
_TRACK_LANGUAGES = frozenset({"zh", "en", "ja", "ko", "es", "ru"})
_STORYBOARD_STRATEGIES = frozenset({"none", "asr", "scene"})


def _serialize_workspace_context(context: PopcutWorkspaceContextPayload | None) -> str:
    if context is None:
        return ""
    context_key = (context.schema_name, context.page)
    allowed_keys = _WORKSPACE_FACT_KEYS[context_key]
    facts: dict[str, int | bool | str | list[str]] = {}
    for key, value in context.facts.items():
        if key not in allowed_keys:
            continue
        if key == "dubbingStatus":
            facts[key] = value if isinstance(value, str) and value in _DUBBING_STATUSES else "idle"
        elif key == "strategy":
            facts[key] = value if isinstance(value, str) and value in _STORYBOARD_STRATEGIES else "none"
        elif key == "targetLanguages":
            facts[key] = [item for item in value if item in _TRACK_LANGUAGES][:6] if isinstance(value, list) else []
        elif isinstance(value, bool):
            facts[key] = value
        elif isinstance(value, int):
            facts[key] = max(0, min(value, 10_000_000))
    payload = {
        "schema": context.schema_name,
        "page": context.page,
        "surfaceLabel": _WORKSPACE_LABELS[context_key],
        "lifecycle": context.lifecycle,
        "blockers": [item for item in context.blockers if item in _WORKSPACE_BLOCKERS],
        "facts": facts,
        "revision": context.revision,
        "availableCapabilityIds": sorted(
            item for item in context.availableCapabilityIds
            if item in _WORKSPACE_CAPABILITY_IDS[context_key]
        ),
        "capabilityId": context.capabilityId,
    }
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


class PopcutImageGenRequest(BaseModel):
    prompt: str = Field(min_length=1)
    width: int = Field(default=512, ge=256, le=2048)
    height: int = Field(default=512, ge=256, le=2048)
    req_key: str = "high_aes_general_v20_L"
    model: str = ""
    provider: str = ""         # e.g. "siliconflow" — leave empty for default
    reference_image_urls: list[str] = Field(default_factory=list, max_length=16)
    project_id: str = ""       # routes image to <app_data>/projects/{id}/images/
    filename_hint: str = ""    # e.g. "char_林晓", "scene_咖啡馆", "storyboard_3"
    module: str = ""           # 计费归属模块(screenplay/finishing/ai_lab/vlog…);空=由钱包按 service_kind 兜底
    production_run_id: str = ""  # optional screenplay asset-batch ledger binding
    asset_id: str = ""
    asset_name: str = ""
    asset_category: str = ""


class PopcutImageGenResponse(BaseModel):
    url: str    # file:// URL for local display
    path: str   # absolute filesystem path for persistence/recovery


class PopcutAssetEntry(BaseModel):
    category: str   # "character" | "scene" | "prop"
    name: str
    description: str
    prompt: str
    # Optional — when multiple entries share the same underlying subject (e.g.
    # 栖霞苑（废弃）/ 栖霞苑（翻新）/ 栖霞苑（尾声）), the art designer sets
    # base_name = "栖霞苑" and state_description = "废弃"/"翻新"/... so the
    # frontend can group them into one AssetEntry with variants/appearances.
    base_name: str = ""
    state_description: str = ""


class PopcutGenerateAssetPromptsRequest(BaseModel):
    director_analysis: str = Field(min_length=1)
    visual_style: str = "真人写实"
    model: str = "gemini-flash-latest"
    locale: str = "zh"  # "zh" | "en" | "ru" — controls prompt output language
    preset_id: str = "default"
    llm_provider: str = ""


class PopcutGenerateAssetPromptsResponse(BaseModel):
    entries: list[PopcutAssetEntry]


# ──────────────────────────────────────────────────────────────────────────────
# Endpoints
# ──────────────────────────────────────────────────────────────────────────────

class PromptPresetInfo(BaseModel):
    id: str
    name: str
    description: str
    style_tags: list[str]


class PromptPresetListResponse(BaseModel):
    presets: list[PromptPresetInfo]


@router.get("/prompt-presets", response_model=PromptPresetListResponse)
def route_popcut_prompt_presets() -> PromptPresetListResponse:
    """Return the catalog of available agent-prompt presets for the
    frontend selector. No auth required — this is static metadata."""
    from handlers.prompt_presets import list_presets
    return PromptPresetListResponse(
        presets=[PromptPresetInfo(**p) for p in list_presets()]  # type: ignore[arg-type]
    )


@router.post("/chat", response_model=PopcutChatResponse)
def route_popcut_chat(
    request: PopcutChatRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutChatResponse:
    _gate_daily_chat()  # 每日对话上限门控(免费 30/天,PRO 无限)
    try:
        reply = _require_popcut(handler).chat(
            messages=[{"role": m.role, "content": m.content} for m in request.messages],
            model=request.model,
            project_type=request.project_type,
            agent=request.agent,
            preset_id=request.preset_id,
            llm_provider=request.llm_provider,
            workspace_context=_serialize_workspace_context(request.workspace_context),
            storyboard_context=request.storyboard_context,
            storyboard_mode=request.storyboard_mode,
        )
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"LLM call failed: {exc}") from exc
    _consume_daily_chat()  # 成功才计一次用量
    return PopcutChatResponse(content=reply)


@router.post("/image-gen", response_model=PopcutImageGenResponse)
def route_popcut_image_gen(
    request: PopcutImageGenRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutImageGenResponse:
    if request.production_run_id and (not request.project_id or not request.asset_id):
        raise HTTPError(400, "资产任务追踪需要 project_id 和 asset_id", quiet=True)
    try:
        url = _require_popcut(handler).generate_image(
            prompt=request.prompt,
            width=request.width,
            height=request.height,
            req_key=request.req_key,
            model=request.model,
            provider=request.provider,
            reference_image_urls=request.reference_image_urls or None,
            project_id=request.project_id,
            filename_hint=request.filename_hint,
            module=request.module,
            production_run_id=request.production_run_id,
            asset_id=request.asset_id,
            asset_name=request.asset_name,
            asset_category=request.asset_category,
        )
        # url is a file:// URI; derive the absolute path from it
        from urllib.parse import urlparse, unquote
        parsed = urlparse(url)
        path = unquote(parsed.path)  # decode %XX encoding so callers get the real filename
        return PopcutImageGenResponse(url=url, path=path)
    except Exception as exc:
        billing_error = exc if isinstance(exc, InsufficientCreditsError) else exc.__cause__
        if isinstance(billing_error, InsufficientCreditsError):
            raise HTTPError(402, str(billing_error), quiet=True) from exc
        # Download-only failure: expose remote_url so frontend can offer a
        # "retry download" action that skips regeneration.
        from services.image_gen_service.ark_image_gen_service import ImageDownloadFailedError
        if isinstance(exc, ImageDownloadFailedError):
            raise HTTPError(
                500,
                "图片已生成但下载失败（网络波动），点击重试将仅重新下载已生成的图片",
                extra={"remote_url": exc.remote_url},
            ) from exc
        msg = str(exc)
        # Classify error for user-friendly message
        if "content_risk" in msg or "risk" in msg.lower() or "blocked" in msg.lower() or "unsafe" in msg.lower():
            hint = "图片生成被内容安全策略拒绝，请修改提示词后重试"
        elif "rate" in msg.lower() or "429" in msg:
            hint = "请求过于频繁，请稍后重试"
        elif "SSL" in msg or "EOF" in msg or "Connection" in msg:
            hint = "网络连接失败，请重试"
        elif "timeout" in msg.lower() or "timed out" in msg.lower():
            hint = "图片生成超时，请重试"
        elif "未返回 URL" in msg:
            hint = "图片生成服务未返回结果，可能提示词触发了安全审核，请修改提示词"
        else:
            hint = f"图片生成失败：{msg}"
        raise HTTPError(500, hint) from exc


class PopcutImageRedownloadRequest(BaseModel):
    remote_url: str = Field(min_length=1)
    project_id: str = ""
    filename_hint: str = ""
    production_run_id: str = ""
    asset_id: str = ""
    asset_name: str = ""
    asset_category: str = ""
    model: str = ""


@router.post("/image-gen/redownload", response_model=PopcutImageGenResponse)
def route_popcut_image_redownload(
    request: PopcutImageRedownloadRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutImageGenResponse:
    """Re-download a previously-generated image from its remote URL. Use this
    when ``/image-gen`` failed at the download step (``remote_url`` is present
    in the error response) — cheaper than regeneration and keeps the image
    identity stable.
    """
    if request.production_run_id and (not request.project_id or not request.asset_id):
        raise HTTPError(400, "资产任务恢复需要 project_id 和 asset_id", quiet=True)
    try:
        url = _require_popcut(handler).redownload_image(
            remote_url=request.remote_url,
            project_id=request.project_id,
            filename_hint=request.filename_hint,
        )
        from urllib.parse import urlparse, unquote
        parsed = urlparse(url)
        path = unquote(parsed.path)
        if request.production_run_id and request.asset_id:
            projector = getattr(handler, "screenplay_asset_production_projector", None)
            if projector is not None:
                try:
                    projector.record_succeeded(
                        request.production_run_id,
                        asset_id=request.asset_id,
                        asset_name=request.asset_name,
                        asset_category=request.asset_category,
                        model=request.model,
                        path=path,
                        url=url,
                    )
                except Exception as tracking_exc:  # noqa: BLE001
                    # The file is already recovered. Returning an error here
                    # would encourage a second paid generation attempt.
                    logger.warning(
                        "[screenplay-assets] redownloaded %s/%s but ledger update failed: %s",
                        request.production_run_id,
                        request.asset_id,
                        tracking_exc,
                    )
        return PopcutImageGenResponse(url=url, path=path)
    except Exception as exc:
        from services.image_gen_service.ark_image_gen_service import ImageDownloadFailedError
        if isinstance(exc, ImageDownloadFailedError):
            # Still failing — remote URL may be expired, ask user to regenerate
            raise HTTPError(
                500,
                "仍然无法下载图片，远程链接可能已过期，请点击完整重试以重新生成",
                extra={"remote_url": exc.remote_url, "expired": "1"},
            ) from exc
        raise HTTPError(500, f"重新下载失败：{exc}") from exc


class PopcutPickConsistentRequest(BaseModel):
    # 参考图(角色/场景标准照)— 代表"正确身份与环境"的真值
    reference_image_urls: list[str] = Field(default_factory=list, max_length=16)
    # N 张候选分镜首帧(已由前端逐张正常计费生成)— 评审从中挑最一致的一张
    candidate_urls: list[str] = Field(min_length=1, max_length=8)
    judge_model: str = "gemini-flash-latest"


class PopcutPickConsistentResponse(BaseModel):
    best_index: int           # 最一致候选的下标(0 起)
    scores: list[dict[str, Any]] = []  # 逐张评分明细(可空;Pydantic v2 会拷贝默认值)
    reason: str = ""          # 评审一句话说明
    judged: bool = False      # 是否真的跑了 VLM 评审(False=降级用首张)


@router.post("/pick-consistent-frame", response_model=PopcutPickConsistentResponse)
def route_popcut_pick_consistent(
    request: PopcutPickConsistentRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutPickConsistentResponse:
    """#① 分镜首帧一致性评审:从 N 张候选里挑与参考图最一致的一张。

    一次 vision LLM 调用(配额制,与 chat 共享 daily_chat;不走积分 —— 候选图本身
    已逐张按 image_gen 计费)。评审绝不阻断出图:任何失败/未登录都降级返回首张
    (judged=False),让前端照常落第 0 张。
    """
    _gate_daily_chat()  # 与 chat 共享每日对话配额
    try:
        result = _require_popcut(handler).pick_consistent_frame(
            reference_image_urls=request.reference_image_urls,
            candidate_urls=request.candidate_urls,
            judge_model=request.judge_model,
        )
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"一致性评审失败：{exc}") from exc
    if result.get("judged"):
        _consume_daily_chat()  # 真跑了评审才计一次用量
    return PopcutPickConsistentResponse(
        best_index=int(result["best_index"]),
        scores=cast("list[dict[str, Any]]", result.get("scores") or []),
        reason=str(result.get("reason", "")),
        judged=bool(result.get("judged", False)),
    )


class PopcutImageSaveRequest(BaseModel):
    data_url: str = Field(min_length=1)   # "data:image/png;base64,...."
    project_id: str = ""
    filename_hint: str = ""


@router.post("/image-save", response_model=PopcutImageGenResponse)
def route_popcut_image_save(
    request: PopcutImageSaveRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutImageGenResponse:
    """Persist a client-produced base64 image (e.g. the face-grid overlay from
    人脸审核优化) to the project assets dir and return its file:// URL + path,
    so it can be used as a generation reference like any generated image."""
    try:
        url = _require_popcut(handler).save_image_data_url(
            data_url=request.data_url,
            project_id=request.project_id,
            filename_hint=request.filename_hint,
        )
        from urllib.parse import urlparse, unquote
        parsed = urlparse(url)
        path = unquote(parsed.path)
        return PopcutImageGenResponse(url=url, path=path)
    except Exception as exc:
        raise HTTPError(500, f"图片保存失败：{exc}") from exc


# ── 人脸检测(给「人脸审核优化 · 面部加网格」用,让网格只盖脸不盖全身)─────────
_face_detector: object | None = None


def _get_face_detector() -> object:
    global _face_detector
    if _face_detector is None:
        from services.face_detection_service import FaceDetectionServiceImpl
        _face_detector = FaceDetectionServiceImpl()
    return _face_detector


class PopcutDetectFaceRequest(BaseModel):
    data_url: str = Field(min_length=1)   # "data:image/...;base64,...."


class FaceBox(BaseModel):
    x0: float
    y0: float
    x1: float
    y1: float


class PopcutDetectFaceResponse(BaseModel):
    # 最大人脸的归一化包围盒(0..1);未检测到 / 检测失败时为 None,前端回退到整图网格。
    face: FaceBox | None = None


@router.post("/detect-face", response_model=PopcutDetectFaceResponse)
def route_popcut_detect_face(request: PopcutDetectFaceRequest) -> PopcutDetectFaceResponse:
    """检测客户端图片里最大的人脸,返回归一化包围盒。供「面部加网格」只在脸部叠网格用
    (此前网格盖整张图/全身,需求是只盖脸)。检测不到返回 face=None,前端回退整图。"""
    import base64
    import os
    import tempfile
    from services.face_detection_service.face_detection_service import (
        FaceDetectionError, FaceRegionRatio,
    )
    try:
        raw = base64.b64decode(request.data_url.split(",", 1)[-1])
    except Exception as exc:
        raise HTTPError(400, f"data_url 解码失败: {exc}") from exc
    fd, tmp = tempfile.mkstemp(suffix=".png")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(raw)
        detector = cast(Any, _get_face_detector())
        try:
            region = detector.detect_largest_face(Path(tmp))
        except FaceDetectionError:
            region = None
        if not isinstance(region, FaceRegionRatio):
            return PopcutDetectFaceResponse(face=None)
        return PopcutDetectFaceResponse(
            face=FaceBox(x0=region.x0, y0=region.y0, x1=region.x1, y1=region.y1)
        )
    finally:
        try:
            os.unlink(tmp)
        except OSError:
            pass


# ── 提交前 lint 门控(付费视频生成前拦非法镜:时长/双说话人前缀/坏 @图N 等)──────
class PopcutLintShotsRequest(BaseModel):
    popcut: dict[str, object]   # 整份 popcut(含 episodes/shotCards/assetEntries/videoGenModel)


class LintIssueDTO(BaseModel):
    severity: str   # 'error' | 'warning'
    code: str
    ref: str        # 'E2#7' / 'asset:名' / 'project'
    message: str


class PopcutLintShotsResponse(BaseModel):
    ok: bool                      # 无 error 级问题(warning 不影响 ok)
    error_count: int
    warning_count: int
    issues: list[LintIssueDTO]


@router.post("/lint-shots", response_model=PopcutLintShotsResponse)
def route_popcut_lint_shots(request: PopcutLintShotsRequest) -> PopcutLintShotsResponse:
    """对整份 popcut 跑 Seedance 机器校验,返回 error/warning 清单。前端在**付费视频
    生成前**调它,有 error 级问题(非法时长/一镜多说话人/台词带「角色名:」前缀/@图N 引用
    不存在等)就拦下提示,避免带着钱进必然失败/跑偏的生成。复用 polish/bridge 同一引擎。"""
    from popcut.seedance_lint import lint_popcut
    from popcut._json_typing import JsonDict
    report = lint_popcut(cast(JsonDict, request.popcut))
    return PopcutLintShotsResponse(
        ok=report.ok,
        error_count=len(report.errors),
        warning_count=len(report.warnings),
        issues=[LintIssueDTO(severity=i.severity, code=i.code, ref=i.ref, message=i.message)
                for i in report.issues],
    )


class ValidateVideoOptionsRequest(BaseModel):
    model: str = Field(min_length=1)
    aspect_ratio: str = ""
    resolution: str = ""
    duration: float | None = None


class ValidateVideoOptionsResponse(BaseModel):
    ok: bool
    issues: list[str]            # 比例/分辨率/时长不被该模型支持的文案(空=合法)
    width: int                   # 据 比例×分辨率 推出的目标尺寸(参考帧画幅对齐用)
    height: int


@router.post("/validate-video-options", response_model=ValidateVideoOptionsResponse)
def route_popcut_validate_video_options(
    request: ValidateVideoOptionsRequest,
) -> ValidateVideoOptionsResponse:
    """出片前校验视频参数是否被该模型支持(比 Ark/Veo 返 400 早一步拦,避免白扣费/白排队),
    并返回据比例×分辨率推出的目标尺寸 —— 供参考帧按视频画幅生成、避免白边/裁切。"""
    from popcut.video_caps import ratio_to_size, validate_video_options
    issues = validate_video_options(
        request.model, aspect_ratio=request.aspect_ratio,
        resolution=request.resolution, duration=request.duration)
    w, h = ratio_to_size(request.aspect_ratio or "16:9", request.resolution or "720p")
    return ValidateVideoOptionsResponse(ok=not issues, issues=issues, width=w, height=h)


class PopcutDetectAliasesRequest(BaseModel):
    popcut: dict[str, object]     # 整份 popcut(含 episodes/shotCards/assetEntries)


class AliasClusterDTO(BaseModel):
    core: str                     # 共享内核
    names: list[str]              # 疑似同一实体的名字


class PopcutDetectAliasesResponse(BaseModel):
    has_findings: bool
    alias_clusters: list[AliasClusterDTO]   # 疑似同一实体的别名簇(陈总/陈副总/老陈)
    orphan_refs: list[str]                  # 被引用但无资产条目的名字(会触发自动建条目)


@router.post("/detect-aliases", response_model=PopcutDetectAliasesResponse)
def route_popcut_detect_aliases(request: PopcutDetectAliasesRequest) -> PopcutDetectAliasesResponse:
    """别名/重复实体检测(出片率头号杀手「别名炸库」的数据侧根因检测)。扫工程找疑似指同一
    实体的名字簇 + 被引用但没建资产的名字(会触发自动建多条目→跨镜引用不同参考图→外观漂移)。
    与 #2 全集自检 prompt 互补:一个在生成侧堵,一个在已落库工程上查。用户据此合并/补建。"""
    from popcut.alias_detect import detect_aliases
    from popcut._json_typing import JsonDict
    report = detect_aliases(cast(JsonDict, request.popcut))
    return PopcutDetectAliasesResponse(
        has_findings=report.has_findings,
        alias_clusters=[AliasClusterDTO(core=c.core, names=sorted(c.names)) for c in report.alias_clusters],
        orphan_refs=report.orphan_refs,
    )


class PopcutScoreRequest(BaseModel):
    popcut: dict[str, object]
    model: str = "gemini-flash-latest"
    llm_provider: str = ""


class ScoreDimDTO(BaseModel):
    key: str
    label: str
    score: float
    rationale: str = ""
    issues: list[str] = Field(default_factory=list)


class PopcutScoreResponse(BaseModel):
    total: float                     # 0-50
    passed: bool                     # 过创作门槛(≥38 且各维≥5 且 lint 过)
    weakest: str                     # 最弱维 key
    lint_ok: bool
    summary: str
    dimensions: list[ScoreDimDTO]
    lint_blocking: list[str]


@router.post("/score-shots", response_model=PopcutScoreResponse)
def route_popcut_score_shots(
    request: PopcutScoreRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutScoreResponse:
    """短剧分镜 5 维 50 分评分(节奏/钩子/爽感/台词人物/视听)。复用 CLI popcut_score 同引擎,
    注入账号 LLM。控制台/前端的质量门:total≥38 且各维≥5 且 lint 过 = 可进生产。"""
    from popcut._json_typing import JsonDict, as_str, first_list
    try:
        r = _require_popcut(handler).score_shots(
            popcut=cast(JsonDict, request.popcut),
            model=request.model, llm_provider=request.llm_provider)
        dims = [ScoreDimDTO(
            key=as_str(d.get("key")), label=as_str(d.get("label")),
            score=float(cast(float, d.get("score") or 0)), rationale=as_str(d.get("rationale")),
            issues=[as_str(x) for x in first_list(d.get("issues"))],
        ) for d in cast("list[JsonDict]", r.get("dimensions") or [])]
        return PopcutScoreResponse(
            total=float(cast(float, r.get("total") or 0)), passed=bool(r.get("passed")),
            weakest=as_str(r.get("weakest")), lint_ok=bool(r.get("lint_ok")),
            summary=as_str(r.get("summary")),
            dimensions=dims, lint_blocking=[as_str(x) for x in first_list(r.get("lint_blocking"))],
        )
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"分镜评分失败: {exc}") from exc


# ── autopolish 异步任务(评分驱动闭环打磨)——见 handler start/get_autopolish ──

class PopcutTaskStartResponse(BaseModel):
    task_id: str


class PopcutAutopolishStartRequest(BaseModel):
    popcut: dict[str, object]
    rounds: int = Field(default=3, ge=1, le=6)
    target: float = Field(default=38.0, ge=0, le=50)
    model: str = "gemini-flash-latest"
    llm_provider: str = ""


class AutopolishRoundDTO(BaseModel):
    round: int
    weakest: str
    before_total: float
    after_total: float
    accepted: bool
    note: str = ""


class PopcutAutopolishProgressResponse(BaseModel):
    status: str                  # running | done | error
    round: int                   # 已完成轮数
    rounds: int                  # 总轮数上限
    error: Optional[str] = None
    # status=done 时填:打磨后的 popcut + 分数轨迹
    start_total: Optional[float] = None
    final_total: Optional[float] = None
    passed: Optional[bool] = None
    start_lint_errors: Optional[int] = None
    final_lint_errors: Optional[int] = None
    polished_popcut: Optional[dict[str, object]] = None
    trajectory: list[AutopolishRoundDTO] = Field(default_factory=list["AutopolishRoundDTO"])


@router.post("/autopolish/start", response_model=PopcutTaskStartResponse)
def route_popcut_autopolish_start(
    request: PopcutAutopolishStartRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutTaskStartResponse:
    """起后台自动打磨(score→改最弱维→apply→重评→取最优),立即返回 task_id。"""
    from popcut._json_typing import JsonDict
    try:
        task_id = _require_popcut(handler).start_autopolish(
            cast(JsonDict, request.popcut), rounds=request.rounds, target=request.target,
            model=request.model, llm_provider=request.llm_provider)
    except RuntimeError as exc:
        raise HTTPError(503, str(exc)) from exc
    return PopcutTaskStartResponse(task_id=task_id)


@router.get("/autopolish/progress/{task_id}", response_model=PopcutAutopolishProgressResponse)
def route_popcut_autopolish_progress(
    task_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutAutopolishProgressResponse:
    job = _require_popcut(handler).get_autopolish_job(task_id)
    if job is None:
        raise HTTPError(404, f"未知打磨任务: {task_id}")
    status = str(job.get("status"))
    resp = PopcutAutopolishProgressResponse(
        status=status,
        round=int(cast(int, job.get("round") or 0)),
        rounds=int(cast(int, job.get("rounds") or 0)),
        error=str(job["error"]) if job.get("error") else None,
    )
    if status == "done" and job.get("result") is not None:
        r = job["result"]
        resp.start_total = float(r.start_total)
        resp.final_total = float(r.final_total)
        resp.passed = bool(r.passed)
        resp.start_lint_errors = int(r.start_lint_errors)
        resp.final_lint_errors = int(r.final_lint_errors)
        resp.polished_popcut = cast("dict[str, object]", r.best)
        traj: list[AutopolishRoundDTO] = []
        for x in cast("list[Any]", r.rounds):
            traj.append(AutopolishRoundDTO(
                round=int(x.round), weakest=str(x.weakest),
                before_total=float(x.before_total), after_total=float(x.after_total),
                accepted=bool(x.accepted), note=str(x.note)))
        resp.trajectory = traj
    return resp


class PopcutReadinessRequest(BaseModel):
    popcut: dict[str, object]      # 整份 popcut(含 episodes/shotCards/assetEntries/videoGenModel)
    pending_only: bool = True      # 只看还没出片的镜(出片前预检默认关注面)
    ep: int = 0                    # >0 只看该集


class ReadinessCheckDTO(BaseModel):
    key: str        # 'prompt'|'duration'|'first_frame'|'refs_resolvable'|'characters_assets'
    ok: bool
    message: str


class ShotReadinessDTO(BaseModel):
    ref: str
    shot_id: str
    ready: bool
    checks: list[ReadinessCheckDTO]


class PopcutReadinessResponse(BaseModel):
    video_model_ok: bool
    video_model_message: str
    ready_count: int
    blocked_count: int
    shots: list[ShotReadinessDTO]


@router.post("/readiness-shots", response_model=PopcutReadinessResponse)
def route_popcut_readiness_shots(request: PopcutReadinessRequest) -> PopcutReadinessResponse:
    """出片就绪度预检(与 lint-shots 互补:lint 查写法,本端点查素材齐不齐能不能出片)。
    逐镜返回 {prompt/duration/first_frame/refs_resolvable/characters_assets} 各项 ok+原因,
    前端在付费出片前以 checklist 展示被卡的镜,避免「image 模式静帧没出 / @图N 拼错 /
    角色没建资产 / 工程没选模型」这类带钱进去必然失败的提交。"""
    from popcut.shot_readiness import readiness_for_popcut
    from popcut._json_typing import JsonDict
    report = readiness_for_popcut(
        cast(JsonDict, request.popcut),
        pending_only=request.pending_only, ep_filter=request.ep)
    return PopcutReadinessResponse(
        video_model_ok=report.model_ok,
        video_model_message=report.model_message,
        ready_count=report.ready_count,
        blocked_count=report.blocked_count,
        shots=[ShotReadinessDTO(
            ref=s.ref, shot_id=s.shot_id, ready=s.ready,
            checks=[ReadinessCheckDTO(key=c.key, ok=c.ok, message=c.message) for c in s.checks],
        ) for s in report.shots],
    )


class PopcutProductionCheckRequest(BaseModel):
    popcut: dict[str, object]      # 整份 popcut(含 episodes/shotCards/assetEntries/videoGenModel)
    pending_only: bool = True      # readiness 只看还没出片的镜
    ep: int = 0                    # >0 只看该集


class PopcutProductionCheckResponse(BaseModel):
    """一键出片体检:把三道**确定性、免费**的检查(写法 lint / 素材就绪 / 别名炸库)
    合成一份统一报告 + 一句话结论。付费的 AI 评分(/score-shots)保持独立,前端在
    体检面板里作为单独一步触发。"""
    can_produce: bool              # 无 lint error + 无 readiness blocked + 无别名/孤儿引用 → 可放心出片
    summary: str                   # 一句话体检结论(给前端直接展示)
    blocking_count: int            # 阻断项总数(lint error + readiness blocked + 别名簇 + 孤儿引用)
    warning_count: int             # 提醒项(lint warning)
    lint: PopcutLintShotsResponse
    readiness: PopcutReadinessResponse
    aliases: PopcutDetectAliasesResponse


@router.post("/production-check", response_model=PopcutProductionCheckResponse)
def route_popcut_production_check(
    request: PopcutProductionCheckRequest,
) -> PopcutProductionCheckResponse:
    """出片前一键体检(聚合入口)。把原本前端分散调的三个确定性端点(lint-shots /
    readiness-shots / detect-aliases)一次跑完,给统一结论——避免用户在多个面板间来回
    对照、漏掉某一道就带钱进生成。三者皆为对 popcut 的纯函数,无 LLM、无扣费、快。
    创作质量分(/score-shots)是付费 LLM,不并进来,由前端作为单独一步。"""
    from popcut.seedance_lint import lint_popcut
    from popcut.alias_detect import detect_aliases
    from popcut.shot_readiness import readiness_for_popcut
    from popcut._json_typing import JsonDict

    pc = cast(JsonDict, request.popcut)
    lint_report = lint_popcut(pc)
    alias_report = detect_aliases(pc)
    ready_report = readiness_for_popcut(
        pc, pending_only=request.pending_only, ep_filter=request.ep)

    lint_dto = PopcutLintShotsResponse(
        ok=lint_report.ok,
        error_count=len(lint_report.errors),
        warning_count=len(lint_report.warnings),
        issues=[LintIssueDTO(severity=i.severity, code=i.code, ref=i.ref, message=i.message)
                for i in lint_report.issues],
    )
    readiness_dto = PopcutReadinessResponse(
        video_model_ok=ready_report.model_ok,
        video_model_message=ready_report.model_message,
        ready_count=ready_report.ready_count,
        blocked_count=ready_report.blocked_count,
        shots=[ShotReadinessDTO(
            ref=s.ref, shot_id=s.shot_id, ready=s.ready,
            checks=[ReadinessCheckDTO(key=c.key, ok=c.ok, message=c.message) for c in s.checks],
        ) for s in ready_report.shots],
    )
    alias_dto = PopcutDetectAliasesResponse(
        has_findings=alias_report.has_findings,
        alias_clusters=[AliasClusterDTO(core=c.core, names=sorted(c.names))
                        for c in alias_report.alias_clusters],
        orphan_refs=alias_report.orphan_refs,
    )

    alias_blocking = len(alias_report.alias_clusters) + len(alias_report.orphan_refs)
    blocking = len(lint_report.errors) + ready_report.blocked_count + alias_blocking
    warnings = len(lint_report.warnings)
    can_produce = blocking == 0

    if can_produce:
        summary = (
            f"体检通过 ✓ 就绪 {ready_report.ready_count} 镜,可放心出片。"
            + (f"另有 {warnings} 条提醒可留意。" if warnings else "")
        )
    else:
        parts: list[str] = []
        if lint_report.errors:
            parts.append(f"写法错误 {len(lint_report.errors)}")
        if ready_report.blocked_count:
            parts.append(f"素材未就绪 {ready_report.blocked_count} 镜")
        if alias_report.alias_clusters:
            parts.append(f"疑似别名簇 {len(alias_report.alias_clusters)}")
        if alias_report.orphan_refs:
            parts.append(f"未建资产引用 {len(alias_report.orphan_refs)}")
        summary = "发现 " + "、".join(parts) + " —— 建议修复后再出片(避免带钱进必然失败/跑偏的生成)。"

    return PopcutProductionCheckResponse(
        can_produce=can_produce,
        summary=summary,
        blocking_count=blocking,
        warning_count=warnings,
        lint=lint_dto,
        readiness=readiness_dto,
        aliases=alias_dto,
    )


class PopcutReviewRequest(BaseModel):
    document: str = Field(min_length=1)
    review_type: str   # 'script-analysis' | 'compliance'
    model: str = "gemini-flash-latest"
    llm_provider: str = ""


class PopcutReviewResponse(BaseModel):
    suggestions: str
    review_type: str


@router.post("/review", response_model=PopcutReviewResponse)
def route_popcut_review(
    request: PopcutReviewRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutReviewResponse:
    try:
        suggestions = _require_popcut(handler).review_document(
            document=request.document,
            review_type=request.review_type,
            model=request.model,
            llm_provider=request.llm_provider,
        )
        return PopcutReviewResponse(suggestions=suggestions, review_type=request.review_type)
    except Exception as exc:
        raise HTTPError(500, f"Review failed: {exc}") from exc

class ShotSlotPayload(BaseModel):
    title: str
    shot_type: str
    description: str
    duration_sec: float
    teleprompter_text: str
    camera_note: str


class ParseShotListRequest(BaseModel):
    script_content: str = Field(min_length=1)
    model: str = "gemini-flash-latest"
    llm_provider: str = ""


class ParseShotListResponse(BaseModel):
    shots: list[ShotSlotPayload]


@router.post("/parse-shot-list", response_model=ParseShotListResponse)
def route_popcut_parse_shot_list(
    request: ParseShotListRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ParseShotListResponse:
    try:
        raw_shots = _require_popcut(handler).parse_shot_list(
            script_content=request.script_content,
            model=request.model,
            llm_provider=request.llm_provider,
        )
        shots = [
            ShotSlotPayload(
                title=str(s.get("title", "")),
                shot_type=str(s.get("shot_type", "")),
                description=str(s.get("description", "")),
                duration_sec=float(str(s.get("duration_sec") or 5)),
                teleprompter_text=str(s.get("teleprompter_text", "")),
                camera_note=str(s.get("camera_note", "")),
            )
            for s in raw_shots
        ]
        return ParseShotListResponse(shots=shots)
    except Exception as exc:
        raise HTTPError(500, f"Shot list parsing failed: {exc}") from exc


@router.post("/generate-asset-prompts", response_model=PopcutGenerateAssetPromptsResponse)
def route_popcut_generate_asset_prompts(
    request: PopcutGenerateAssetPromptsRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutGenerateAssetPromptsResponse:
    try:
        raw_entries = _require_popcut(handler).generate_asset_prompts(
            director_analysis=request.director_analysis,
            visual_style=request.visual_style,
            model=request.model,
            locale=request.locale,
            preset_id=request.preset_id,
            llm_provider=request.llm_provider,
        )
        entries = [PopcutAssetEntry(**e) for e in raw_entries]
        return PopcutGenerateAssetPromptsResponse(entries=entries)
    except Exception as exc:
        raise HTTPError(500, f"Asset prompt generation failed: {exc}") from exc


# ── Generate Shot Cards (剧本成片 → 分镜卡片) ──────────────────────────────────

class ShotCardPayload(BaseModel):
    shot_type: str            # ECU|CU|MCU|MS|MWS|WS|EWS
    camera_movement: str      # static|push|pull|pan|tilt|track|orbit|handheld
    duration_sec: int = 5
    description: str = ""
    dialogue: str = ""
    speaker: str = ""          # canonical role name; listeners may remain in characters
    lighting_note: str = ""
    sound_note: str = ""
    camera_note: str = ""
    characters: list[str] = []  # character names explicitly referenced by the LLM
    scene: str = ""             # scene name explicitly referenced by the LLM
    props: list[str] = []       # prop names explicitly referenced by the LLM


class GenerateShotCardsRequest(BaseModel):
    director_analysis: str = Field(min_length=1)
    visual_style: str = "真人写实"
    model: str = "gemini-flash-latest"
    preset_id: str = "default"
    llm_provider: str = ""
    # 角色动态特征(神态/动作习惯),前端从 assetEntries.dynamicFeatures 拼装。
    # 非空时注入 storyboard-artist,让生成的镜头描述自带角色行为质感(跨镜一致)。
    character_notes: str = ""


class GenerateShotCardsResponse(BaseModel):
    shot_cards: list[ShotCardPayload]


@router.post("/generate-shot-cards", response_model=GenerateShotCardsResponse)
def route_popcut_generate_shot_cards(
    request: GenerateShotCardsRequest,
    handler: AppHandler = Depends(get_state_service),
) -> GenerateShotCardsResponse:
    try:
        raw_cards = _require_popcut(handler).generate_shot_cards(
            director_analysis=request.director_analysis,
            visual_style=request.visual_style,
            model=request.model,
            preset_id=request.preset_id,
            llm_provider=request.llm_provider,
            character_notes=request.character_notes,
        )
        valid_shot_types = {"ECU", "CU", "MCU", "MS", "MWS", "WS", "EWS"}
        valid_movements = {"static", "push", "pull", "pan", "tilt", "track", "orbit", "handheld"}
        cards: list[ShotCardPayload] = []
        for raw in raw_cards:
            shot_type = str(raw.get("shot_type", "MS"))
            if shot_type not in valid_shot_types:
                shot_type = "MS"
            cam_move = str(raw.get("camera_movement", "static"))
            if cam_move not in valid_movements:
                cam_move = "static"
            characters = [str(x) for x in first_list(raw.get("characters")) if isinstance(x, (str, int, float))]
            props = [str(x) for x in first_list(raw.get("props")) if isinstance(x, (str, int, float))]
            cards.append(ShotCardPayload(
                shot_type=shot_type,
                camera_movement=cam_move,
                duration_sec=max(1, int(float(str(raw.get("duration_sec") or 5)))),
                description=str(raw.get("description", "")),
                dialogue=str(raw.get("dialogue", "")),
                speaker=str(raw.get("speaker", "")),
                lighting_note=str(raw.get("lighting_note", "")),
                sound_note=str(raw.get("sound_note", "")),
                camera_note=str(raw.get("camera_note", "")),
                characters=characters,
                scene=str(raw.get("scene", "")),
                props=props,
            ))
        return GenerateShotCardsResponse(shot_cards=cards)
    except Exception as exc:
        raise HTTPError(500, f"Shot card generation failed: {exc}") from exc


# ── Prompt Optimization（提示词优化）─────────────────────────────────────────

class OptimizePromptRequest(BaseModel):
    prompt: str = Field(min_length=1)
    model: str = "gemini-flash-latest"
    llm_provider: str = ""


class OptimizePromptResponse(BaseModel):
    optimized_prompt: str


@router.post("/optimize-prompt", response_model=OptimizePromptResponse)
def route_popcut_optimize_prompt(
    request: OptimizePromptRequest,
    handler: AppHandler = Depends(get_state_service),
) -> OptimizePromptResponse:
    _gate_daily_chat()  # 每日对话上限门控(与 chat 共享 daily_chat 日配额)
    try:
        result = _require_popcut(handler).optimize_video_prompt(
            prompt=request.prompt,
            model=request.model,
            llm_provider=request.llm_provider,
        )
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"Prompt optimization failed: {exc}") from exc
    _consume_daily_chat()  # 成功才计一次用量
    return OptimizePromptResponse(optimized_prompt=result)


# ── Asset state prompt refinement（状态说明 → 完整提示词）────────────────────

class RefineAssetStatePromptRequest(BaseModel):
    base_prompt: str = Field(min_length=1)
    state_description: str = Field(min_length=1)
    category: str = "scene"                       # "character" | "scene" | "prop"
    model: str = "gemini-flash-latest"
    llm_provider: str = ""


class RefineAssetStatePromptResponse(BaseModel):
    prompt: str


@router.post("/refine-asset-state-prompt", response_model=RefineAssetStatePromptResponse)
def route_popcut_refine_asset_state_prompt(
    request: RefineAssetStatePromptRequest,
    handler: AppHandler = Depends(get_state_service),
) -> RefineAssetStatePromptResponse:
    try:
        result = _require_popcut(handler).refine_asset_state_prompt(
            base_prompt=request.base_prompt,
            state_description=request.state_description,
            category=request.category,
            model=request.model,
            llm_provider=request.llm_provider,
        )
        return RefineAssetStatePromptResponse(prompt=result)
    except Exception as exc:
        raise HTTPError(500, f"Refine asset state prompt failed: {exc}") from exc


# ── Asset description enhancement（生图前分析缺失维度 + 补全描述）──────────────

class EnhanceAssetDescriptionRequest(BaseModel):
    description: str = Field(min_length=1)
    category: str = "character"        # "character" | "scene" | "prop" | "costume"
    model: str = "gemini-flash-latest"
    llm_provider: str = ""


class EnhanceAssetDescriptionResponse(BaseModel):
    issues: list[str]                  # 缺失/含糊维度及其对生图稳定性的影响
    optimized_description: str         # 补全后的完整描述(已清洗模糊词)


@router.post("/enhance-asset-description", response_model=EnhanceAssetDescriptionResponse)
def route_popcut_enhance_asset_description(
    request: EnhanceAssetDescriptionRequest,
    handler: AppHandler = Depends(get_state_service),
) -> EnhanceAssetDescriptionResponse:
    """生图前分析资产描述缺哪些视觉维度并补全。残缺描述(「中年男性,西装」)会让 best-of-N
    每次漂移;补全成确定完整的描述给模型一个锚点。用户可触发,返回 issues + 补全描述供采纳。"""
    try:
        result = _require_popcut(handler).enhance_asset_description(
            description=request.description,
            category=request.category,
            model=request.model,
            llm_provider=request.llm_provider,
        )
        from popcut._json_typing import as_str, first_list
        return EnhanceAssetDescriptionResponse(
            issues=[as_str(x) for x in first_list(result.get("issues"))],
            optimized_description=as_str(result.get("optimized_description")),
        )
    except Exception as exc:
        raise HTTPError(500, f"Enhance asset description failed: {exc}") from exc


# ── Video Generation（即梦视频生成，异步任务）──────────────────────────────────

class VideoGenRequest(BaseModel):
    prompt: str = Field(min_length=1)
    duration: int = Field(default=5)  # -1 = 智能时长；Seedance 2.0 为 4–15s
    reference_image_url: str | None = None
    shot_id: str = ""
    model: str = ""
    project_id: str = ""      # routes video to <app_data>/projects/{id}/videos/
    production_run_id: str = ""  # optional cross-module task ledger binding
    episode_dir: str = ""     # e.g. "ep_1" — multi-episode bucket under storyboard/videos/
    filename_hint: str = ""   # e.g. "storyboard_3"
    resolution: str = "720p"  # "480p" | "720p" | "1080p" | "2k"
    aspect_ratio: str = "16:9"  # "16:9" | "9:16" | "4:3" | "3:4" | "1:1" | "21:9" | "adaptive"
    material_image_paths: list[str] = []  # local file paths for multi-ref materials
    module: str = ""          # 计费归属模块(screenplay/finishing/ai_lab/vlog…);空=钱包按 service_kind 兜底
    voice_audio_paths: list[str] = []     # character voice audio files
    # ── Seedance 2.0 extended options ────────────────────────────────────
    last_frame_image_url: str | None = None      # enables 首尾帧 mode when paired with reference_image_url
    reference_video_paths: list[str] = []        # ≤3 videos, ≤15s total (2.0 only)
    generate_audio: bool | None = None           # 2.0 default true; set false for silent
    return_last_frame: bool = False              # request last-frame image for next-shot handoff
    seed: int | None = None                      # -1 or unset = random; int = reproducible
    watermark: bool | None = None                # default false
    web_search: bool = False                     # enable 2.0 联网搜索工具

    @model_validator(mode="after")
    def validate_duration_sentinel(self) -> Self:
        if self.duration != -1 and not 1 <= self.duration <= 20:
            # 模型细分范围由 handler 的 video_caps 校验；这里只拒绝所有模型都不可能
            # 接受的值，同时给 Grok(1s)等短时长模型保留同一路由能力。
            raise ValueError("duration 必须为 -1 或 1–20 秒")
        return self


class VideoGenSubmitResponse(BaseModel):
    job_id: str


class VideoGenStatusResponse(BaseModel):
    status: str           # "pending" | "running" | "done" | "error"
    url: str | None = None
    path: str | None = None
    error: str | None = None
    can_upscale: bool = False  # True if this video can be upscaled (has vid metadata)
    last_frame_url: str | None = None  # local file:// URL to the returned last frame (for 末帧承接)
    last_frame_path: str | None = None
    seed: int | None = None            # actual seed used; returned for reproducibility


@router.post("/video-gen", response_model=VideoGenSubmitResponse)
def route_popcut_submit_video_gen(
    request: VideoGenRequest,
    handler: AppHandler = Depends(get_state_service),
) -> VideoGenSubmitResponse:
    """Submit a video generation task. Returns job_id immediately."""
    pc = _require_popcut(handler)
    # Self-heal a startup-failed video_gen before submitting (covers users who
    # hit Generate without first polling service-status).
    if pc.video_gen is None and "dreamina-cli" not in pc.extra_video_providers:
        handler.ensure_video_gen()
    try:
        job_id = pc.submit_video_gen(
            prompt=request.prompt,
            duration=request.duration,
            reference_image_url=request.reference_image_url,
            shot_id=request.shot_id,
            model=request.model,
            project_id=request.project_id,
            production_run_id=request.production_run_id,
            episode_dir=request.episode_dir,
            filename_hint=request.filename_hint,
            resolution=request.resolution,
            aspect_ratio=request.aspect_ratio,
            material_image_paths=request.material_image_paths,
            voice_audio_paths=request.voice_audio_paths,
            last_frame_image_url=request.last_frame_image_url,
            reference_video_paths=request.reference_video_paths,
            generate_audio=request.generate_audio,
            return_last_frame=request.return_last_frame,
            seed=request.seed,
            watermark=request.watermark,
            web_search=request.web_search,
            module=request.module,
        )
        return VideoGenSubmitResponse(job_id=job_id)
    except InsufficientCreditsError as exc:
        raise HTTPError(402, str(exc), quiet=True) from exc
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"视频生成提交失败: {exc}") from exc


@router.get("/video-gen/status/{job_id}", response_model=VideoGenStatusResponse)
def route_popcut_video_gen_status(
    job_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> VideoGenStatusResponse:
    """Poll the status of a video generation job."""
    try:
        result = _require_popcut(handler).get_video_gen_status(job_id)
        seed_raw = result.get("seed")
        seed_val: int | None = None
        if isinstance(seed_raw, (int, float, str)):
            try:
                seed_val = int(seed_raw)
            except (TypeError, ValueError):
                seed_val = None
        return VideoGenStatusResponse(
            status=str(result.get("status", "error")),
            url=str(result.get("url")) if result.get("url") else None,
            path=str(result.get("path")) if result.get("path") else None,
            error=str(result.get("error")) if result.get("error") else None,
            # 2K 超分依赖 jimeng-web upscale 端点，2026-05 随 jimeng-web 一起删除；
            # 字段保留响应 schema 兼容但恒为 False（前端 UI 也同步移除入口）。
            can_upscale=False,
            last_frame_url=str(result.get("last_frame_url")) if result.get("last_frame_url") else None,
            last_frame_path=str(result.get("last_frame_path")) if result.get("last_frame_path") else None,
            seed=seed_val,
        )
    except Exception as exc:
        raise HTTPError(500, f"Video gen status check failed: {exc}") from exc


# /video-gen/upscale 路由 2026-05 随 jimeng-web 一起删除（2K 超分唯一实现）。
# 前端入口同步移除；如果用户还在调老 client，会得到 404，符合预期。


class VideoGenServiceStatus(BaseModel):
    available: bool
    default_service: str | None = None
    jimeng_cli: bool = False
    message: str = ""
    reason: str = ""  # "ok" / "not_logged_in" / "no_api_key" / "init_pending"


@router.get("/video-gen/service-status", response_model=VideoGenServiceStatus)
def route_popcut_video_gen_service_status(
    handler: AppHandler = Depends(get_state_service),
) -> VideoGenServiceStatus:
    """Check if video generation services are available (no side effects)."""
    ph = _require_popcut(handler)
    has_default = ph.video_gen is not None
    # Self-heal: if video_gen failed to build at startup (cold-start key
    # fetch timeout), re-fetch the key + rebuild now instead of telling the
    # user to "wait 30s / contact admin" forever. Cheap no-op once healed.
    if not has_default:
        has_default = handler.ensure_video_gen()
    has_cli = "dreamina-cli" in ph.extra_video_providers
    if not has_cli:
        from services.video_gen_service.dreamina_cli_video_gen_service import DreaminaCliVideoGenService
        has_cli = DreaminaCliVideoGenService.is_logged_in()
    default_name = type(ph.video_gen).__name__ if ph.video_gen else None

    if has_default or has_cli:
        return VideoGenServiceStatus(
            available=True,
            default_service=default_name,
            jimeng_cli=has_cli,
            reason="ok",
        )

    # ── 诊断：为什么 _video_gen 是 None ──────────────────────────────────
    # 三种可能：1) 用户未登录 → admin panel 拒绝返回 key；2) admin panel
    # 后台没配 jimeng-api-key；3) 冷启动期 startup-config fetch 还没完成。
    # 区分这三种比让用户去"检查网络 / 扫码登录"有用得多。
    import user_token
    logged_in = bool(user_token.get())
    if not logged_in:
        return VideoGenServiceStatus(
            available=False,
            reason="not_logged_in",
            message="请先登录账号 — 视频生成服务通过后台代理调用，需要登录后才能授权。点击右上角头像登录。",
        )
    return VideoGenServiceStatus(
        available=False,
        reason="no_api_key",
        message=(
            "视频生成 API key 未下发。可能是后台尚未给当前账号开通额度，"
            "或冷启动还在拉取配置。请稍候 30 秒重试；若持续出现请联系管理员。"
        ),
    )


class RepairDownloadItem(BaseModel):
    url: str = Field(min_length=1)
    project_id: str = ""
    filename_hint: str = ""


class RepairDownloadResult(BaseModel):
    job_id: str = ""
    filename_hint: str = ""
    url: str
    local_url: str | None = None
    local_path: str | None = None
    success: bool = False
    error: str | None = None


class RepairDownloadResponse(BaseModel):
    results: list[RepairDownloadResult]
    total: int = 0
    repaired: int = 0


class RepairProjectRequest(BaseModel):
    project_id: str = Field(min_length=1)


@router.post("/video-gen/repair-downloads", response_model=RepairDownloadResponse)
def route_popcut_repair_downloads(
    request: RepairProjectRequest,
    handler: AppHandler = Depends(get_state_service),
) -> RepairDownloadResponse:
    """Find all done jobs with remote URLs for a project and re-download them."""
    ph = _require_popcut(handler)
    results: list[RepairDownloadResult] = []
    repaired = 0

    for jid, job in ph.video_jobs.items():
        if job.get("status") != "done":
            continue
        pid = str(job.get("project_id", ""))
        if pid != request.project_id:
            continue
        url = str(job.get("url", ""))
        path_val = job.get("path")
        remote_url = str(job.get("remote_url", "")) or ""

        # Figure out if the local copy is already fine
        from pathlib import Path as _P
        local_ok = bool(path_val) and _P(str(path_val)).exists()
        if local_ok:
            continue  # nothing to repair

        # Determine the download URL — prefer the preserved remote_url, then a raw http url
        download_url = ""
        if remote_url.startswith("http"):
            download_url = remote_url
        elif url.startswith("http"):
            download_url = url

        if not download_url:
            continue

        hint = str(job.get("filename_hint", ""))
        ep_dir = str(job.get("episode_dir", ""))
        try:
            local_path = ph.download_video(
                download_url, jid, request.project_id, hint, episode_dir=ep_dir,
            )
            if local_path:
                # Update the job record
                job["url"] = local_path.as_uri()
                job["path"] = str(local_path)
                job.pop("remote_url", None)
                ph.save_jobs()
                results.append(RepairDownloadResult(
                    job_id=jid, filename_hint=hint, url=download_url,
                    local_url=local_path.as_uri(), local_path=str(local_path), success=True,
                ))
                repaired += 1
            else:
                results.append(RepairDownloadResult(
                    job_id=jid, filename_hint=hint, url=download_url,
                    success=False, error="下载失败",
                ))
        except Exception as exc:
            results.append(RepairDownloadResult(
                job_id=jid, filename_hint=hint, url=download_url,
                success=False, error=plain_vendor_text(str(exc)),
            ))

    return RepairDownloadResponse(results=results, total=len(results), repaired=repaired)


# ── Voice sample files ─────────────────────────────────────────────────────────

# Candidate directories (checked in order): dev layout, then production layout
_VOICE_DIRS: list[Path] = [
    Path(__file__).parent.parent.parent / "frontend" / "public" / "voices",  # dev
    Path(__file__).parent.parent / "voices",  # bundled alongside backend
]


# ── Video Extract (文案提取 / 去水印下载) ─────────────────────────────────────

class VideoExtractRequest(BaseModel):
    url: str = Field(min_length=1)
    project_id: str = ""
    transcribe: bool = True


class VideoExtractResponse(BaseModel):
    video_url: str
    video_path: str
    duration: float
    title: str
    transcript: str


@router.post("/extract-video", response_model=VideoExtractResponse)
def route_popcut_extract_video(
    request: VideoExtractRequest,
    handler: AppHandler = Depends(get_state_service),
) -> VideoExtractResponse:
    """Download a short video (no watermark) and extract transcript."""
    try:
        result = _require_popcut(handler).extract_video(
            url=request.url,
            project_id=request.project_id,
            transcribe=request.transcribe,
        )
        return VideoExtractResponse(
            video_url=str(result.get("video_url", "")),
            video_path=str(result.get("video_path", "")),
            duration=float(str(result.get("duration", 0))),
            title=str(result.get("title", "")),
            transcript=str(result.get("transcript", "")),
        )
    except VideoIngestError as exc:
        reasons = " ".join(reason.lower() for _, reason in exc.attempted_routes)
        if "missing tikhub-api-key" in reasons:
            detail = "抖音链接暂时无法解析，下载线路尚未配置。请上传原视频文件，或配置线路后重试。"
        elif "403" in reasons or "fresh cookies" in reasons:
            detail = "视频平台拒绝访问该链接（403 或登录状态已过期）。请上传原视频文件，或更新平台登录状态后重试。"
        else:
            detail = "视频链接下载失败。请检查链接是否仍可播放，或上传原视频文件。"
        raise HTTPError(502, detail) from exc
    except Exception as exc:
        raise HTTPError(500, f"Video extraction failed: {exc}") from exc



@router.get("/voice-sample/{preset_id}")
def route_voice_sample(preset_id: str) -> FileResponse:
    """Return the pre-generated MP3 sample for a voice preset."""
    # Sanitise: only allow simple identifiers (no path traversal)
    if not preset_id.replace("_", "").isalnum():
        raise HTTPError(400, "Invalid preset_id")
    for directory in _VOICE_DIRS:
        path = directory / f"{preset_id}.mp3"
        if path.is_file():
            return FileResponse(str(path), media_type="audio/mpeg")
    raise HTTPError(404, f"Voice sample not found: {preset_id}")


# ──────────────────────────────────────────────────────────────────────────────
# Project asset reset — wipe on-disk files when user changes core settings
# (visual style / target medium / aspect ratio) from 全局设定. The frontend
# already clears in-memory state (assetEntries, shotCards, episodes); this
# endpoint removes the actual image / video files that were generated against
# the old settings so the project dir doesn't accumulate orphans.
# ──────────────────────────────────────────────────────────────────────────────

class PopcutResetProjectAssetsRequest(BaseModel):
    project_id: str = Field(min_length=1)


class PopcutResetProjectAssetsResponse(BaseModel):
    removed_dirs: list[str]  # relative to project_dir(project_id)


class PopcutPurgeProjectRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # "delete": permanent rmtree (CLI / callers without a system trash).
    # "stage": move the project aside (services.project_purge) so the desktop
    # app can put it in the macOS Trash / Windows Recycle Bin.
    mode: Literal["delete", "stage"] = "delete"


class PopcutPurgeProjectResponse(BaseModel):
    removed: bool
    path: str
    staged: bool = False


class PopcutStagedPurgeRequest(BaseModel):
    project_id: str = Field(min_length=1)


class PopcutStagedPurgeResponse(BaseModel):
    changed: bool
    path: str


def _purge_paths(project_id: str) -> tuple[Path, Path]:
    from services.app_paths import project_dir, projects_root
    from services.project_purge import staging_path
    try:
        d = project_dir(project_id)
    except ValueError as exc:
        raise HTTPError(400, f"无效的工程 ID：{exc}", quiet=True) from exc
    return d, staging_path(projects_root(), project_id)


@router.post("/purge-project", response_model=PopcutPurgeProjectResponse)
def route_popcut_purge_project(
    request: PopcutPurgeProjectRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PopcutPurgeProjectResponse:
    """Remove an entire project directory (recycle bin「彻底删除」).

    ``mode="stage"`` (desktop app) only moves it aside; the app then trashes the
    staged directory via the OS, or — after the user explicitly chooses — calls
    ``/purge-project/staged/discard`` (permanent) or ``.../restore`` (cancel).
    Unlike /reset-project-assets (which keeps the project dir but wipes
    generated sub-folders), this covers the full project root.
    """
    import shutil
    from services.project_purge import ProjectPurgeConflict, stage_directory
    d, staged = _purge_paths(request.project_id)
    stage = request.mode == "stage"
    if (d / "motion" / "project.json").is_file():
        motion = getattr(handler, "motion", None)
        if motion is None:
            raise HTTPError(503, "Motion 服务仍在启动，请稍后重试")
        from handlers.motion_handler import MotionConflictError
        try:
            return PopcutPurgeProjectResponse(**motion.purge_project(request.project_id, stage=stage))
        except MotionConflictError as exc:
            raise HTTPError(409, str(exc), quiet=True) from exc
    if stage:
        try:
            moved = stage_directory(d, staged)
        except ProjectPurgeConflict as exc:
            raise HTTPError(409, str(exc), quiet=True) from exc
        except OSError as exc:
            logger.warning("purge-project staging failed for %s: %s", d, exc)
            raise HTTPError(500, f"无法移动工程文件，工程已保留：{exc.strerror or exc}") from exc
        return PopcutPurgeProjectResponse(removed=moved, path=str(d), staged=moved)
    if not d.exists():
        return PopcutPurgeProjectResponse(removed=False, path=str(d))
    try:
        shutil.rmtree(d)
        return PopcutPurgeProjectResponse(removed=True, path=str(d))
    except Exception as exc:
        logger.warning("purge-project failed for %s: %s", d, exc)
        raise HTTPError(500, f"Failed to purge project dir: {exc}") from exc


@router.post("/purge-project/staged/discard", response_model=PopcutStagedPurgeResponse)
def route_popcut_purge_staged_discard(request: PopcutStagedPurgeRequest) -> PopcutStagedPurgeResponse:
    """Permanently delete a staged project — only after the user chose 永久删除
    because the system trash refused it."""
    from services.project_purge import discard_staged
    _, staged = _purge_paths(request.project_id)
    try:
        return PopcutStagedPurgeResponse(changed=discard_staged(staged), path=str(staged))
    except OSError as exc:
        logger.warning("purge-project discard failed for %s: %s", staged, exc)
        raise HTTPError(500, f"永久删除失败：{exc.strerror or exc}") from exc


@router.post("/purge-project/staged/restore", response_model=PopcutStagedPurgeResponse)
def route_popcut_purge_staged_restore(request: PopcutStagedPurgeRequest) -> PopcutStagedPurgeResponse:
    """Put a staged project back (the user cancelled after the trash refused it)."""
    from services.project_purge import ProjectPurgeConflict, restore_staged
    d, staged = _purge_paths(request.project_id)
    try:
        return PopcutStagedPurgeResponse(changed=restore_staged(staged, d), path=str(d))
    except ProjectPurgeConflict as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    except OSError as exc:
        logger.warning("purge-project restore failed for %s: %s", staged, exc)
        raise HTTPError(500, f"无法放回工程文件：{exc.strerror or exc}") from exc


@router.post("/reset-project-assets", response_model=PopcutResetProjectAssetsResponse)
def route_popcut_reset_project_assets(
    request: PopcutResetProjectAssetsRequest,
) -> PopcutResetProjectAssetsResponse:
    import shutil
    from services.app_paths import project_dir
    root = project_dir(request.project_id)
    removed: list[str] = []
    # Targets: generated asset images + storyboard images/videos. Leave the
    # project root itself and anything outside these subdirs untouched.
    targets = ("assets", "storyboard")
    for sub in targets:
        d = root / sub
        if d.exists():
            try:
                shutil.rmtree(d)
                removed.append(sub)
            except Exception as exc:
                logger.warning("Failed to remove %s: %s", d, exc)
    return PopcutResetProjectAssetsResponse(removed_dirs=removed)


# ──────────────────────────────────────────────────────────────────────────────
# 参考视频翻拍（V0.7+）— 上传视频 → 镜头切分 → VLM 反推提示词 → 提取 BGM
# ──────────────────────────────────────────────────────────────────────────────
#
# 三步分布可控流程，每一步都是独立路由，前端可以让用户在 step 之间编辑：
#   1. POST /reference-video/upload      multipart 上传 → 返回稳定文件路径
#   2. POST /reference-video/segment     scenedetect 切镜头 + 抽缩略图
#   3. POST /reference-video/caption     对选中的镜头跑 Gemini Flash 反推提示词
#   4. POST /reference-video/extract-bgm 跑 audio-separator 拿 instrumental.wav
#
# 上传文件落地到 ``$ADUDIR_APP_DATA_DIR/cache/popcut_reference/<sha1>/`` —— 用内
# 容指纹 dedupe，重复上传同一视频复用文件 + 后续的 scenedetect / caption /
# audio-separation 缓存全部命中。

import hashlib

from popcut.reference_video import (
    CaptionedShot,
    ReferenceShot,
    caption_reference_shots,
    segment_reference_video,
)


def _popcut_reference_video_dir(digest: str) -> Path:
    from services.app_paths import app_data_root
    d = app_data_root() / "cache" / "popcut_reference" / digest
    d.mkdir(parents=True, exist_ok=True)
    return d


def _resolve_reference_path(s: str) -> Path | None:
    """``file://`` URL 或绝对路径都接受。返回 None = 拒绝（路径不合法）。

    SECURITY (H-4): 白名单 root 校验. 仅允许指向 ``projects_root()`` 或
    ``app_data_root() / "cache"`` 之下的文件 — 防止 token 泄漏后被引导
    把任意 mp4 (家庭录像 / 工作视频) 抽帧上传 Gemini.
    """
    s = s.strip()
    if not s:
        return None
    if s.startswith("file://"):
        s = local_path_from_file_url(s, posix="unquote")
    p = Path(s)
    if not p.is_absolute():
        return None
    try:
        resolved = p.resolve()
    except (OSError, RuntimeError):
        return None
    from services.app_paths import projects_root, app_data_root
    allowed_roots = [
        projects_root().resolve(),
        (app_data_root() / "cache").resolve(),
        (app_data_root() / "downloads").resolve(),
    ]
    for root in allowed_roots:
        try:
            resolved.relative_to(root)
            return p
        except ValueError:
            continue
    return None


def _sanitize_filename(name: str) -> str:
    """保留中文 / 英文 / 数字 / 常见标点，剔除路径分隔符 + 控制字符。"""
    import re
    cleaned = re.sub(r"[\x00-\x1f/\\:*?\"<>|]+", "_", name).strip()
    return cleaned[:120] or "reference.mp4"


# ── 1. upload ─────────────────────────────────────────────────────────


class ReferenceVideoUploadResponse(BaseModel):
    video_path: str          # 后续路由用这个 absolute path 引用文件
    video_url: str           # file://，前端可直接 <video src> 预览
    duration_ms: int
    width: int
    height: int


@router.post("/reference-video/upload", response_model=ReferenceVideoUploadResponse)
async def route_popcut_reference_video_upload(
    file: UploadFile = File(...),
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoUploadResponse:
    """接收 multipart 视频上传 → 落到 cache/popcut_reference/<sha1>/，
    内容指纹 dedupe 重复上传。返回路径供后续 segment / caption /
    extract-bgm 路由复用。
    """
    data = await file.read()
    if not data:
        raise HTTPError(400, "uploaded file is empty")
    if len(data) > 500 * 1024 * 1024:
        raise HTTPError(400, "file too large (max 500MB)")

    digest = hashlib.sha1(data).hexdigest()
    target_dir = _popcut_reference_video_dir(digest)
    safe_name = _sanitize_filename(file.filename or "reference.mp4")
    target = target_dir / safe_name
    if not target.exists():
        target.write_bytes(data)

    probe = getattr(handler, "_video_probe_service", None)
    if probe is None:
        raise HTTPError(503, "VideoProbeService 未就绪 — 服务尚未初始化")
    try:
        probed = probe.probe(target)
    except Exception as exc:
        # 删掉刚写入的损坏文件，避免 cache 污染
        try:
            target.unlink(missing_ok=True)
        except OSError:
            pass
        raise HTTPError(400, f"无法解析视频：{exc}") from exc

    return ReferenceVideoUploadResponse(
        video_path=str(target),
        video_url=f"file://{target}",
        duration_ms=probed.duration_ms,
        width=probed.width,
        height=probed.height,
    )


# ── 1b. register-by-path ──────────────────────────────────────────────
# 给"用户已经在本地有这个视频"的路径用 — 文件对话框选的 / Electron
# main 拿到的本地 absolute path,绕开 multipart re-upload 节省一次拷贝.
# 校验同 _resolve_reference_path 白名单 root,防越权读任意磁盘文件.


class ReferenceVideoRegisterByPathRequest(BaseModel):
    video_path: str   # absolute path 或 file:// URL


@router.post(
    "/reference-video/register-by-path",
    response_model=ReferenceVideoUploadResponse,
)
def route_popcut_reference_video_register_by_path(
    req: ReferenceVideoRegisterByPathRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoUploadResponse:
    # 用户选择的本地文件,允许任意磁盘位置(backend 只 bind localhost,
    # 攻击面是本机进程,不是远程 SSRF)。仅做最小校验:absolute path +
    # 文件存在 + 视频后缀。
    raw = req.video_path.strip()
    if raw.startswith("file://"):
        raw = local_path_from_file_url(raw, posix="unquote")
    src = Path(raw)
    if not src.is_absolute():
        raise HTTPError(400, "video_path 必须是 absolute path")
    if not src.exists() or not src.is_file():
        raise HTTPError(404, f"文件不存在: {src}")
    if src.suffix.lower() not in {".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"}:
        raise HTTPError(400, f"不支持的视频格式: {src.suffix}")

    # 落到 cache 让下游 V3 process 的 _resolve_reference_path 白名单能放行.
    # 用 sha1 内容指纹 dedupe — 同一文件拖多次只占一份磁盘.
    data = src.read_bytes()
    if not data:
        raise HTTPError(400, "文件为空")
    if len(data) > 500 * 1024 * 1024:
        raise HTTPError(400, "文件过大 (max 500MB)")
    digest = hashlib.sha1(data).hexdigest()
    target_dir = _popcut_reference_video_dir(digest)
    safe_name = _sanitize_filename(src.name)
    target = target_dir / safe_name
    if not target.exists():
        target.write_bytes(data)

    probe = getattr(handler, "_video_probe_service", None)
    if probe is None:
        raise HTTPError(503, "VideoProbeService 未就绪 — 服务尚未初始化")
    try:
        probed = probe.probe(target)
    except Exception as exc:
        try:
            target.unlink(missing_ok=True)
        except OSError:
            pass
        raise HTTPError(400, f"无法解析视频：{exc}") from exc

    return ReferenceVideoUploadResponse(
        video_path=str(target),
        video_url=f"file://{target}",
        duration_ms=probed.duration_ms,
        width=probed.width,
        height=probed.height,
    )


# ── 2. segment ────────────────────────────────────────────────────────


class ReferenceVideoSegmentRequest(BaseModel):
    video_path: str = Field(min_length=1)


class ReferenceShotDto(BaseModel):
    start_ms: int
    end_ms: int
    thumbnail_url: str | None    # null 表示该镜头缩略图抽帧失败


class ReferenceVideoSegmentResponse(BaseModel):
    shots: list[ReferenceShotDto]


@router.post("/reference-video/segment", response_model=ReferenceVideoSegmentResponse)
def route_popcut_reference_video_segment(
    req: ReferenceVideoSegmentRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoSegmentResponse:
    """跑 scenedetect 切镜头 + 给每段抽一张中间帧作缩略图。

    短视频 / scenedetect 失败时回退到「整段一个镜头」（基于 ffprobe 的
    duration），保证总能给前端一个非空列表。
    """
    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")
    probe = getattr(handler, "_video_probe_service", None)
    if probe is None:
        raise HTTPError(503, "VideoProbeService 未就绪")

    thumbnail_dir = media.parent / "thumbnails"
    shots: list[ReferenceShot] = segment_reference_video(
        media, probe=probe, thumbnail_dir=thumbnail_dir,
    )
    return ReferenceVideoSegmentResponse(shots=[
        ReferenceShotDto(
            start_ms=s.start_ms,
            end_ms=s.end_ms,
            thumbnail_url=f"file://{s.thumbnail_path}" if s.thumbnail_path else None,
        )
        for s in shots
    ])


# ── 3. caption ────────────────────────────────────────────────────────


class ReferenceShotInputDto(BaseModel):
    start_ms: int
    end_ms: int


class ReferenceVideoCaptionRequest(BaseModel):
    video_path: str = Field(min_length=1)
    shots: list[ReferenceShotInputDto] = Field(min_length=1, max_length=200)


class ShotCaptionDto(BaseModel):
    start_ms: int
    end_ms: int
    description: str
    shot_type: str
    camera_movement: str
    lighting: str
    mood: str
    dialogue: str | None
    error: str | None = None


class ReferenceVideoCaptionResponse(BaseModel):
    captions: list[ShotCaptionDto]


@router.post("/reference-video/caption", response_model=ReferenceVideoCaptionResponse)
def route_popcut_reference_video_caption(
    req: ReferenceVideoCaptionRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoCaptionResponse:
    """对每个 shot 跑 Gemini Flash 反推提示词。

    单镜头失败（API 错 / 解析错）只在该条 ``error`` 字段返回，不阻塞
    其它镜头。前端可显示局部错误并允许重试。
    """
    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")
    caption_service = getattr(handler, "_video_caption_service", None)
    if caption_service is None:
        raise HTTPError(503, "VideoCaptionService 未就绪")

    boundaries = [(s.start_ms, s.end_ms) for s in req.shots]
    captioned: list[CaptionedShot] = caption_reference_shots(
        media, boundaries, caption_service=caption_service,
    )

    out: list[ShotCaptionDto] = []
    for c in captioned:
        if c.caption is not None:
            out.append(ShotCaptionDto(
                start_ms=c.start_ms,
                end_ms=c.end_ms,
                description=c.caption.description,
                shot_type=c.caption.shot_type,
                camera_movement=c.caption.camera_movement,
                lighting=c.caption.lighting,
                mood=c.caption.mood,
                dialogue=c.caption.dialogue,
            ))
        else:
            out.append(ShotCaptionDto(
                start_ms=c.start_ms,
                end_ms=c.end_ms,
                description="",
                shot_type="MS",
                camera_movement="none",
                lighting="",
                mood="",
                dialogue=None,
                error=c.error or "未知错误",
            ))
    return ReferenceVideoCaptionResponse(captions=out)


# ── 4. extract bgm ────────────────────────────────────────────────────


class ReferenceVideoExtractBgmRequest(BaseModel):
    video_path: str = Field(min_length=1)


class ReferenceVideoExtractBgmResponse(BaseModel):
    instrumental_url: str    # file://，作为 BGM asset 入素材库
    vocals_url: str          # file://，备用（用户也可丢掉）
    model: str


@router.post("/reference-video/extract-bgm", response_model=ReferenceVideoExtractBgmResponse)
def route_popcut_reference_video_extract_bgm(
    req: ReferenceVideoExtractBgmRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoExtractBgmResponse:
    """跑 audio-separator 把原视频拆成 vocals + instrumental。

    instrumental 就是被去掉人声的纯背景音乐 —— 翻拍 AIGC 视频时配回去
    能保留原音乐情绪。前端把它加到当前项目 assets 库。
    """
    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")
    # 坏/无法解码的媒体先用探针拦下 → 422(可操作),而不是分离阶段炸成 generic 500。
    probe = getattr(handler, "_video_probe_service", None)
    if probe is not None:
        from services.video_probe_service import VideoProbeError
        try:
            probe.probe(media)
        except VideoProbeError as exc:
            raise HTTPError(422, f"媒体文件损坏或无法解码，无法分离音轨：{exc}") from exc
    sep = getattr(handler, "_audio_separation_service", None)
    if sep is None:
        raise HTTPError(503, "AudioSeparationService 未就绪")
    from services.audio_separation_service.audio_separation_service import (
        AudioDecodeError, AudioSeparationError,
    )
    try:
        result = sep.separate(media)
    except AudioDecodeError as exc:
        # 探针没拦住的坏/不支持媒体:ffmpeg 解码失败 = 输入问题 → 400(非 500)。
        raise HTTPError(400, f"媒体无法解码或格式不支持：{exc}") from exc
    except AudioSeparationError as exc:
        # 服务侧故障(ffmpeg 未装 / demucs 挂 / cache 未配)→ 503(可重试)。
        raise HTTPError(503, f"音轨分离服务故障：{exc}") from exc
    except Exception as exc:
        raise HTTPError(500, f"音轨分离失败：{exc}") from exc
    return ReferenceVideoExtractBgmResponse(
        instrumental_url=f"file://{result.instrumental_path}",
        vocals_url=f"file://{result.vocals_path}",
        model=result.model,
    )


# ──────────────────────────────────────────────────────────────────────────────
# 参考视频翻拍 V2(2026-05+)— 全局理解 → 镜头拆解+关联 → assets/shotCards 落地
# ──────────────────────────────────────────────────────────────────────────────
#
# 跟 V0(line ~895 起)的区别:
#   • V0 每段独立 caption,看不到剧情连贯,反推结果是"30 张明信片"
#   • V2 一次 Gemini Pro 调用看整段稀疏帧 + ASR 全文,产出贯穿性的故事线/
#     角色清单/场景清单/道具清单,后续 stage 拿这个全局上下文跑镜头反推,
#     并把角色/场景/道具落到 popcut.assets 让用户在 assets 页换脸
#
# V0 路径**完全不动一行**,V2 是新分支。V2 出问题用户随时退回 V0 modal。
# 上传路由复用 V0 的 /reference-video/upload —— 文件指纹 dedupe 已经够
# 用,V2 不需要单独的上传端点。
#
# 当前 commit(Phase 1.2)只接 Stage 1 analyze;Stage 2 plan-shots /
# Stage 3 apply 见下一 commit。

from services.reference_video_analysis_service import (  # noqa: E402
    ReferenceVideoAnalysisError,
)


class ReferenceVideoV2AnalyzeRequest(BaseModel):
    """Stage 1 全局理解请求。``video_path`` 来自 V0 的 upload 端点返回的
    ``video_path`` 字段(file:// 也接受,前端两种都可能传过来)。"""
    video_path: str = Field(min_length=1)


class ReferenceV2Character(BaseModel):
    name: str
    role: str                # "主角" / "配角" / "路人"
    traits: str
    visual_description: str
    ref_frame_ts_ms: int     # 用于后续 Stage 3 抽参考图


class ReferenceV2NamedItem(BaseModel):
    """Scene 和 Prop 共用的形状(name + description + ts)。"""
    name: str
    description: str
    ref_frame_ts_ms: int


class ReferenceV2NarrationSegment(BaseModel):
    """ASR 切出的单段台词,带精确时间戳。Stage 2 切 dialogue / Phase 3
    配音 TTS 时间对齐都吃这个。"""
    start_ms: int
    end_ms: int
    text: str


class ReferenceVideoV2AnalyzeResponse(BaseModel):
    story_arc: str
    genre: str
    visual_style: str
    characters: list[ReferenceV2Character]
    scenes: list[ReferenceV2NamedItem]
    props: list[ReferenceV2NamedItem]
    narration_full_text: str
    narration_segments: list[ReferenceV2NarrationSegment]
    estimated_shot_count: int


@router.post(
    "/reference-video-v2/analyze",
    response_model=ReferenceVideoV2AnalyzeResponse,
)
def route_popcut_reference_video_v2_analyze(
    req: ReferenceVideoV2AnalyzeRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoV2AnalyzeResponse:
    """Stage 1 — 全局理解。一次 Gemini Pro 调用看整段视频(稀疏抽帧 +
    ASR 全文),产出 ``ReferenceAnalysis`` 的扁平化 JSON。

    错误分类:
      • 400 — video_path 不合法 / 文件不在
      • 503 — V2 服务栈未就绪(缺 Gemini key / probe 等启动失败)
      • 401 — 用户 JWT 过期(handler 抛 NotAuthenticatedError → 全局
        异常处理器自动翻译,不需要这里特殊 catch)
      • 500 — VLM 调用失败 / JSON 不合规
    """
    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")
    try:
        analysis = _require_popcut(handler).analyze_reference_video_v2(media)
    except ReferenceVideoAnalysisError as exc:
        raise HTTPError(500, str(exc)) from exc
    except RuntimeError as exc:
        # PopcutHandler 抛 RuntimeError 表示 V2 deps 未配齐(比如 Gemini
        # key 没填,启动时 service 初始化抛了)。给前端 503 提示。
        raise HTTPError(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPError(500, f"V2 全局分析失败:{exc}") from exc

    return ReferenceVideoV2AnalyzeResponse(
        story_arc=analysis.story_arc,
        genre=analysis.genre,
        visual_style=analysis.visual_style,
        characters=[
            ReferenceV2Character(
                name=c.name, role=c.role, traits=c.traits,
                visual_description=c.visual_description,
                ref_frame_ts_ms=c.ref_frame_ts_ms,
            )
            for c in analysis.characters
        ],
        scenes=[
            ReferenceV2NamedItem(
                name=s.name, description=s.description,
                ref_frame_ts_ms=s.ref_frame_ts_ms,
            )
            for s in analysis.scenes
        ],
        props=[
            ReferenceV2NamedItem(
                name=p.name, description=p.description,
                ref_frame_ts_ms=p.ref_frame_ts_ms,
            )
            for p in analysis.props
        ],
        narration_full_text=analysis.narration_full_text,
        narration_segments=[
            ReferenceV2NarrationSegment(
                start_ms=s.start_ms, end_ms=s.end_ms, text=s.text,
            )
            for s in analysis.narration_segments
        ],
        estimated_shot_count=analysis.estimated_shot_count,
    )


# ── Stage 2: plan-shots ─────────────────────────────────────────────────


class ReferenceVideoV2PlanShotsRequest(BaseModel):
    """Stage 2 输入。``analysis`` 直接复用 Stage 1 的响应形状(往返一次),
    ``boundaries`` 是用户在 V2 modal 编辑后的镜头时间区间;不传则后端
    自己 scenedetect 切。"""
    video_path: str = Field(min_length=1)
    analysis: ReferenceVideoV2AnalyzeResponse
    boundaries: list[tuple[int, int]] | None = None


class ReferenceVideoV2ShotPlan(BaseModel):
    start_ms: int
    end_ms: int
    description: str
    shot_type: str
    camera_movement: str
    lighting: str
    character_names: list[str]
    scene_name: str
    prop_names: list[str]
    dialogue_text: str


class ReferenceVideoV2PlanShotsResponse(BaseModel):
    shots: list[ReferenceVideoV2ShotPlan]


@router.post(
    "/reference-video-v2/plan-shots",
    response_model=ReferenceVideoV2PlanShotsResponse,
)
def route_popcut_reference_video_v2_plan_shots(
    req: ReferenceVideoV2PlanShotsRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoV2PlanShotsResponse:
    """Stage 2 — 逐镜头反推 + 关联角色/场景。

    boundaries 缺省时跑 scenedetect(复用 V0 已有逻辑)。每段并发 1
    串行调用 Gemini Flash + 中间帧;单段失败 fallback 不阻断。
    """
    from popcut.reference_v2.shot_plan import ReferenceShotPlanError
    from services.reference_video_analysis_service import (
        NarrationSegment,
        ReferenceAnalysis,
        ReferenceCharacter,
        ReferenceProp,
        ReferenceScene,
    )

    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")

    # 把 request 里的扁平化 analysis 重组成内部 dataclass
    analysis = ReferenceAnalysis(
        story_arc=req.analysis.story_arc,
        genre=req.analysis.genre,
        visual_style=req.analysis.visual_style,
        characters=[
            ReferenceCharacter(
                name=c.name, role=c.role, traits=c.traits,
                visual_description=c.visual_description,
                ref_frame_ts_ms=c.ref_frame_ts_ms,
            )
            for c in req.analysis.characters
        ],
        scenes=[
            ReferenceScene(
                name=s.name, description=s.description,
                ref_frame_ts_ms=s.ref_frame_ts_ms,
            )
            for s in req.analysis.scenes
        ],
        props=[
            ReferenceProp(
                name=p.name, description=p.description,
                ref_frame_ts_ms=p.ref_frame_ts_ms,
            )
            for p in req.analysis.props
        ],
        narration_full_text=req.analysis.narration_full_text,
        narration_segments=[
            NarrationSegment(start_ms=s.start_ms, end_ms=s.end_ms, text=s.text)
            for s in req.analysis.narration_segments
        ],
        estimated_shot_count=req.analysis.estimated_shot_count,
    )

    # boundaries 缺省时跑 scenedetect
    if req.boundaries:
        boundaries = list(req.boundaries)
    else:
        from services.storyboard_service.storyboard_service_impl import (
            _detect_scene_boundaries,  # pyright: ignore[reportPrivateUsage]
        )
        boundaries = _detect_scene_boundaries(media)
        if not boundaries:
            # scenedetect 失败 → 整段当一个 shot
            from services.video_probe_service import VideoProbeServiceImpl
            probed = VideoProbeServiceImpl().probe(media)
            boundaries = [(0, max(1, probed.duration_ms))]

    # api_key 取 user_token(每次 LLM 调用刷新);跟其它 paid 路径一致
    import user_token

    def _api_key() -> str:
        return user_token.require()

    try:
        plans = _require_popcut(handler).plan_reference_shots_v2(
            media, analysis, boundaries=boundaries, api_key_source=_api_key,
        )
    except ReferenceShotPlanError as exc:
        raise HTTPError(500, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPError(500, f"V2 镜头反推失败:{exc}") from exc

    return ReferenceVideoV2PlanShotsResponse(
        shots=[
            ReferenceVideoV2ShotPlan(
                start_ms=p.start_ms, end_ms=p.end_ms,
                description=p.description, shot_type=p.shot_type,
                camera_movement=p.camera_movement, lighting=p.lighting,
                character_names=p.character_names, scene_name=p.scene_name,
                prop_names=p.prop_names, dialogue_text=p.dialogue_text,
            )
            for p in plans
        ]
    )


# ── Stage 3: extract-frames ─────────────────────────────────────────────


class ReferenceV2FrameRequest(BaseModel):
    name: str = Field(min_length=1)   # 安全文件名前缀(角色/场景/道具名)
    ts_ms: int = Field(ge=0)


class ReferenceVideoV2ExtractFramesRequest(BaseModel):
    """Stage 3 抽 ref 图。前端拿到 Stage 1 的 characters/scenes/props
    后,按 ref_frame_ts_ms 调这个端点批量抽帧,得到 file:// URLs 后塞进
    ``AssetEntry.referenceImages``。用户在 assets 页"换脸"时直接覆盖。"""
    video_path: str = Field(min_length=1)
    frames: list[ReferenceV2FrameRequest]


class ReferenceV2FrameResult(BaseModel):
    name: str
    ts_ms: int
    file_url: str        # file:// URL,前端 <img src> 直接可加载
    path: str            # 绝对路径(用于持久化引用)


class ReferenceVideoV2ExtractFramesResponse(BaseModel):
    frames: list[ReferenceV2FrameResult]
    failures: list[str]   # 抽帧失败的 name 列表(供前端提示用户)


@router.post(
    "/reference-video-v2/extract-frames",
    response_model=ReferenceVideoV2ExtractFramesResponse,
)
def route_popcut_reference_video_v2_extract_frames(
    req: ReferenceVideoV2ExtractFramesRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoV2ExtractFramesResponse:
    """Stage 3 — 批量抽帧。返回 file:// + 绝对路径,前端把它写到
    ``AssetEntry.referenceImages``。失败的 name 单独列出来,前端 toast
    提示"X 张参考图抽取失败,可手动上传"。"""
    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")

    # 落到与 V0 同一根目录,但子目录区分 V2,方便清理
    digest = hashlib.sha1(str(media).encode()).hexdigest()[:16]
    out_dir = _popcut_reference_video_dir(digest) / "v2_refs"

    try:
        results = _require_popcut(handler).extract_reference_frames_v2(
            media,
            frames=[(f.name, f.ts_ms) for f in req.frames],
            out_dir=out_dir,
        )
    except RuntimeError as exc:
        raise HTTPError(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPError(500, f"V2 抽帧失败:{exc}") from exc

    succeeded_names = {name for name, _ in results}
    requested_names = [f.name for f in req.frames]
    failures = [n for n in requested_names if n not in succeeded_names]

    # results 跟 req.frames 一对一(顺序保留),失败的不在结果里 — 前端
    # 按 name 匹配后能区分。
    name_to_ts = {f.name: f.ts_ms for f in req.frames}
    return ReferenceVideoV2ExtractFramesResponse(
        frames=[
            ReferenceV2FrameResult(
                name=name,
                ts_ms=name_to_ts.get(name, 0),
                file_url=f"file://{path}",
                path=str(path),
            )
            for name, path in results
        ],
        failures=failures,
    )


# 参考视频翻拍 V3 已删除（总指挥 11-17：已被 V4 取代、没有调用者）。
from typing import Any, Optional, cast  # noqa: E402


# ──────────────────────────────────────────────────────────────────────────────
# 参考视频翻拍 V4 — top-down 故事理解 → 叙事级分镜规划
# ──────────────────────────────────────────────────────────────────────────────
#
# 跟 V3 的根本区别（详见 docs/V4_REPLICATION_REDESIGN.md）：
#   • V3 bottom-up：PySceneDetect 物理切镜 → 每段独立 VLM → 频次聚合实体
#   • V4 top-down：Gemini 看整片做故事理解（主配角识别 + 场景一致性 +
#     节拍 + 推断剧本） → 再次喂 Gemini 做叙事级分镜规划（直接产 Seedance
#     prompt）→ ffmpeg 按规划的 time_range 切片
#
# 一个端点端到端跑完。V3/V4 路由完全独立，V4 跑出问题用户随时 fallback
# 到 V3（admin-panel 开关或直接调 V3 路由）。


class ReferenceVideoV4ProcessRequest(BaseModel):
    """V4 端到端处理请求。``video_path`` 复用 V0 ``upload`` 的返回值，
    跟 V3 同一格式。"""

    video_path: str = Field(min_length=1)
    project_id: str = Field(min_length=1)


class V4ProtagonistResult(BaseModel):
    """主角 / 配角 — 跨阶段 ID 引用主体，前端 apply 时按 id 关联到
    AssetEntry。``screen_time_pct`` + ``arc`` 区分主角和配角的核心信号，
    前端的 isProtagonist flag 直接看是否在 protagonists 数组里。"""

    id: str
    name: str
    role: str
    screen_time_pct: int
    visual_anchor_ts: float
    appearances: list[list[float]]  # [[start_s, end_s], ...]
    arc: str
    prompt_seed: str


class V4SceneResult(BaseModel):
    """场景 — recurring 跟 oneshot 区分在 ``lock_consistency`` 字段。
    recurring 场景前端建 AssetEntry 时打 lockConsistency=true。"""

    id: str
    name: str
    appearances: list[list[float]]
    visual_anchor_ts: float
    prompt_seed: str
    lock_consistency: bool


class V4PropResult(BaseModel):
    id: str
    name: str
    appearances: list[list[float]]
    visual_anchor_ts: float
    prompt_seed: str


class V4BeatResult(BaseModel):
    """叙事节拍 — 前端可以选择性展示在 ScriptStudio 里给用户看剧本结构。"""

    beat_idx: int
    time_range: list[float]
    intent: str
    tension: int
    dialogue_summary: str


class V4StoryUnderstandingResult(BaseModel):
    """Stage A 完整产物。``inferred_script_md`` 落到 popcut.scriptContent
    省去用户写剧本步骤。"""

    logline: str
    genre: str
    tone: str
    pacing: str
    visual_style: str
    protagonists: list[V4ProtagonistResult]
    supporting_cast: list[V4ProtagonistResult]
    recurring_scenes: list[V4SceneResult]
    oneshot_scenes: list[V4SceneResult]
    key_props: list[V4PropResult]
    narrative_beats: list[V4BeatResult]
    inferred_script_md: str


class V4PlannedShotResult(BaseModel):
    """Stage B 规划出的单镜 + Stage C 切片产物。

    ``prompt`` 是 300-600 字完整 prompt，前端 apply 时落到
    ``shotCard.customVideoPrompt``，出片直接喂 Seedance 不需后处理。
    ``clip_url`` 落到 ``shotCard.videoReferenceVideoPaths[0]``。"""

    shot_idx: int
    time_range: list[float]
    beat_idx: int
    character_ids: list[str]
    scene_id: str
    prop_ids: list[str]
    shot_type: str
    camera_movement: str
    lighting: str
    action: str
    emotion: str
    dialogue: str           # Gemini Stage B 给的对白（清洁版）
    asr_dialogue: str       # ASR 对齐的逐字台词（verbatim）
    prompt: str             # 300-600 字 Seedance prompt
    clip_url: str           # file:// URL，<video> 直接播
    clip_path: str          # 绝对路径，落 shotCard.videoReferenceVideoPaths[0]
    thumbnail_url: Optional[str] = None


class V4ReferenceFrameResult(BaseModel):
    """visual_anchor_ts 处抽的参考帧。``entity_kind`` 让前端区分主配角
    / recurring 场景 / oneshot 场景 / 道具。"""

    entity_kind: str   # "protagonist" / "supporting" / "scene_recurring" / "scene_oneshot" / "prop"
    entity_id: str
    entity_name: str
    frame_url: Optional[str] = None
    frame_path: Optional[str] = None


class ReferenceVideoV4ProcessResponse(BaseModel):
    story: V4StoryUnderstandingResult
    shots: list[V4PlannedShotResult]
    reference_frames: list[V4ReferenceFrameResult]
    bgm_url: Optional[str] = None
    bgm_path: Optional[str] = None
    asr_full_text: str


def _v4_result_to_response(result: Any) -> ReferenceVideoV4ProcessResponse:
    """ProcessV4Result → 响应 DTO。同步 /process 与异步 /progress(done 时)共用。"""
    def _appearances_to_lists(items: Any) -> list[list[float]]:
        return [[float(a), float(b)] for (a, b) in items]

    def _protagonist(p: Any) -> V4ProtagonistResult:
        return V4ProtagonistResult(
            id=p.id, name=p.name, role=p.role,
            screen_time_pct=p.screen_time_pct,
            visual_anchor_ts=p.visual_anchor_ts,
            appearances=_appearances_to_lists(p.appearances),
            arc=p.arc, prompt_seed=p.prompt_seed,
        )

    def _scene(s: Any) -> V4SceneResult:
        return V4SceneResult(
            id=s.id, name=s.name,
            appearances=_appearances_to_lists(s.appearances),
            visual_anchor_ts=s.visual_anchor_ts,
            prompt_seed=s.prompt_seed,
            lock_consistency=s.lock_consistency,
        )

    def _prop(p: Any) -> V4PropResult:
        return V4PropResult(
            id=p.id, name=p.name,
            appearances=_appearances_to_lists(p.appearances),
            visual_anchor_ts=p.visual_anchor_ts,
            prompt_seed=p.prompt_seed,
        )

    def _beat(b: Any) -> V4BeatResult:
        return V4BeatResult(
            beat_idx=b.beat_idx,
            time_range=[float(b.time_range[0]), float(b.time_range[1])],
            intent=b.intent, tension=b.tension,
            dialogue_summary=b.dialogue_summary,
        )

    story_dto = V4StoryUnderstandingResult(
        logline=result.story.logline,
        genre=result.story.genre,
        tone=result.story.tone,
        pacing=result.story.pacing,
        visual_style=result.story.visual_style,
        protagonists=[_protagonist(p) for p in result.story.protagonists],
        supporting_cast=[_protagonist(p) for p in result.story.supporting_cast],
        recurring_scenes=[_scene(s) for s in result.story.recurring_scenes],
        oneshot_scenes=[_scene(s) for s in result.story.oneshot_scenes],
        key_props=[_prop(p) for p in result.story.key_props],
        narrative_beats=[_beat(b) for b in result.story.narrative_beats],
        inferred_script_md=result.story.inferred_script_md,
    )
    shots_dto = [
        V4PlannedShotResult(
            shot_idx=s.plan.shot_idx,
            time_range=[float(s.plan.time_range[0]), float(s.plan.time_range[1])],
            beat_idx=s.plan.beat_idx,
            character_ids=s.plan.character_ids,
            scene_id=s.plan.scene_id,
            prop_ids=s.plan.prop_ids,
            shot_type=s.plan.shot_type,
            camera_movement=s.plan.camera_movement,
            lighting=s.plan.lighting,
            action=s.plan.action,
            emotion=s.plan.emotion,
            dialogue=s.plan.dialogue,
            asr_dialogue=s.asr_dialogue,
            prompt=s.plan.prompt,
            clip_url=f"file://{s.clip_path}",
            clip_path=str(s.clip_path),
            thumbnail_url=f"file://{s.thumbnail_path}" if s.thumbnail_path else None,
        )
        for s in result.shots
    ]
    frames_dto = [
        V4ReferenceFrameResult(
            entity_kind=f.entity_kind,
            entity_id=f.entity_id,
            entity_name=f.entity_name,
            frame_url=f"file://{f.frame_path}" if f.frame_path else None,
            frame_path=str(f.frame_path) if f.frame_path else None,
        )
        for f in result.reference_frames
    ]
    return ReferenceVideoV4ProcessResponse(
        story=story_dto,
        shots=shots_dto,
        reference_frames=frames_dto,
        bgm_url=f"file://{result.bgm_path}" if result.bgm_path else None,
        bgm_path=str(result.bgm_path) if result.bgm_path else None,
        asr_full_text=result.asr_full_text,
    )


@router.post(
    "/reference-video-v4/process",
    response_model=ReferenceVideoV4ProcessResponse,
)
def route_popcut_reference_video_v4_process(
    req: ReferenceVideoV4ProcessRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoV4ProcessResponse:
    """V4 端到端处理。一次调用：故事理解 + 分镜规划 + 切片 + ASR + BGM。

    out_dir 落到 ``storyboard/reference_v4/<digest>/``，跟 V3 共存互不干扰。
    """
    from services.app_paths import projects_root

    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")

    digest = hashlib.sha1(str(media).encode()).hexdigest()[:16]
    project_dir = projects_root() / req.project_id / "storyboard" / "reference_v4" / digest
    try:
        result = _require_popcut(handler).process_reference_video_v4(
            media,
            out_dir=project_dir,
        )
    except RuntimeError as exc:
        raise HTTPError(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPError(500, f"V4 翻拍处理失败：{exc}") from exc

    return _v4_result_to_response(result)


# ── V4 拆解 异步任务(进度轮询 + 取消)——见 popcut_handler.start/get/cancel ──

class ReferenceVideoV4StartResponse(BaseModel):
    task_id: str


class ReferenceVideoV4ProgressResponse(BaseModel):
    status: str                  # running | done | error | cancelled
    progress: float              # 0-100
    stage: str                   # prepare_video / stage_a_start / … / done
    error: Optional[str] = None
    result: Optional[ReferenceVideoV4ProcessResponse] = None  # status=done 时填


def _resolve_v4_out_dir(project_id: str, media: Path) -> Path:
    from services.app_paths import projects_root
    digest = hashlib.sha1(str(media).encode()).hexdigest()[:16]
    return projects_root() / project_id / "storyboard" / "reference_v4" / digest


@router.post("/reference-video-v4/start", response_model=ReferenceVideoV4StartResponse)
def route_popcut_reference_video_v4_start(
    req: ReferenceVideoV4ProcessRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoV4StartResponse:
    """起后台拆解,立即返回 task_id(前端轮询 /progress、可 /cancel)。"""
    media = _resolve_reference_path(req.video_path)
    if media is None or not media.is_file():
        raise HTTPError(400, f"video_path 不合法: {req.video_path}")
    try:
        task_id = _require_popcut(handler).start_reference_video_v4(
            media, out_dir=_resolve_v4_out_dir(req.project_id, media))
    except RuntimeError as exc:
        raise HTTPError(503, str(exc)) from exc
    return ReferenceVideoV4StartResponse(task_id=task_id)


@router.get("/reference-video-v4/progress/{task_id}", response_model=ReferenceVideoV4ProgressResponse)
def route_popcut_reference_video_v4_progress(
    task_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> ReferenceVideoV4ProgressResponse:
    job = _require_popcut(handler).get_reference_video_v4_job(task_id)
    if job is None:
        raise HTTPError(404, f"未知拆解任务: {task_id}")
    status = str(job.get("status"))
    result_dto = None
    if status == "done" and job.get("result") is not None:
        result_dto = _v4_result_to_response(job["result"])
    return ReferenceVideoV4ProgressResponse(
        status=status,
        progress=float(cast(float, job.get("progress") or 0)),
        stage=str(job.get("stage") or ""),
        error=str(job["error"]) if job.get("error") else None,
        result=result_dto,
    )


@router.post("/reference-video-v4/cancel/{task_id}")
def route_popcut_reference_video_v4_cancel(
    task_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, bool]:
    """置取消标志;管线在下个阶段边界协作退出。"""
    found = _require_popcut(handler).cancel_reference_video_v4_job(task_id)
    if not found:
        raise HTTPError(404, f"未知拆解任务: {task_id}")
    return {"cancelled": True}


# ──────────────────────────────────────────────────────────────────────────────
# 短剧多语言翻译配音 (translation + dubbing)
#
# 后端无状态：前端持有 ``PopcutData.dubbing``，按 extract → translate →
# synthesize → extract-ambient 顺序调用，每步把结果存回工程并持久化。DTO
# 在这里 ↔ ``popcut.dubbing`` 的 dataclass 互转。
# ──────────────────────────────────────────────────────────────────────────────

_DUBBING_LANGS = {"zh", "en", "ja", "ko", "es", "ru"}


class DubAsrSegmentDTO(BaseModel):
    text: str = ""
    start_ms: int = 0
    end_ms: int = 0


class DubShotInputDTO(BaseModel):
    shot_id: str
    dialogue: str = ""
    # ge=0:负时长会被 max(0,..) 夹成 0 → 所有句子 span 塌成 (0,0) 重叠堆在镜头开头。
    # 前移到 DTO 校验,负值直接 422,不产无意义时间轴。
    duration_sec: float = Field(default=0.0, ge=0)
    character_ids: list[str] = Field(default_factory=list)
    episode_id: str = ""
    asr_segments: list[DubAsrSegmentDTO] | None = None
    speaker_id: str | None = None  # ShotCard.speakerId:卡片显式说话人(确定性归属)
    # 分镜片绝对路径 → 抽取阶段对它跑 ASR 校准开口时刻(见 asr_timing.py)。空=不跑。
    clip_path: str = ""


class DubSpeakerRefDTO(BaseModel):
    id: str
    name: str = ""
    gender: str = ""


class DubAudioDTO(BaseModel):
    path: str
    duration_ms: int
    fit_method: str = "natural"
    speaker_id_used: str = ""


class DubLineDTO(BaseModel):
    id: str
    shot_id: str
    source_text: str
    start_ms: int
    end_ms: int
    episode_id: str = ""
    speaker_id: str | None = None
    speaker_name: str = ""
    attribution_uncertain: bool = False
    translations: dict[str, str] = Field(default_factory=dict)
    audio: dict[str, DubAudioDTO] = Field(default_factory=dict)


class DubVoiceChoiceDTO(BaseModel):
    # 无克隆 — speaker_id 是火山库存 voice_type。
    speaker_id: str = ""
    speech_rate: float = 1.0


class DubShotClipDTO(BaseModel):
    shot_id: str
    clip_path: str


# ── DTO ↔ dataclass conversion ───────────────────────────────────────────────


def _line_to_dataclass(dto: DubLineDTO):
    from popcut.dubbing.types import DialogueLine, DubbingAudio
    line = DialogueLine(
        id=dto.id, shot_id=dto.shot_id, source_text=dto.source_text,
        start_ms=dto.start_ms, end_ms=dto.end_ms, episode_id=dto.episode_id,
        speaker_id=dto.speaker_id, speaker_name=dto.speaker_name,
        attribution_uncertain=dto.attribution_uncertain,
        translations=dict(dto.translations),
    )
    for lang, a in dto.audio.items():
        line.audio[lang] = DubbingAudio(
            path=a.path, duration_ms=a.duration_ms,
            fit_method=a.fit_method, speaker_id_used=a.speaker_id_used,  # type: ignore[arg-type]
        )
    return line


def _line_to_dto(line: "DialogueLine") -> DubLineDTO:
    return DubLineDTO(
        id=line.id, shot_id=line.shot_id, source_text=line.source_text,
        start_ms=line.start_ms, end_ms=line.end_ms, episode_id=line.episode_id,
        speaker_id=line.speaker_id, speaker_name=line.speaker_name,
        attribution_uncertain=line.attribution_uncertain,
        translations=dict(line.translations),
        audio={
            lang: DubAudioDTO(
                path=a.path, duration_ms=a.duration_ms,
                fit_method=a.fit_method, speaker_id_used=a.speaker_id_used,
            )
            for lang, a in line.audio.items()
        },
    )


def _speakers_to_dataclass(dtos: list[DubSpeakerRefDTO]):
    from popcut.dubbing.types import SpeakerRef
    return [SpeakerRef(id=s.id, name=s.name, gender=s.gender) for s in dtos]


def _validate_lang(lang: str) -> None:
    if lang not in _DUBBING_LANGS:
        raise HTTPError(400, f"unsupported dubbing language: {lang!r}")


# ── extract ───────────────────────────────────────────────────────────────────

class DubbingExtractRequest(BaseModel):
    shots: list[DubShotInputDTO]
    characters: list[DubSpeakerRefDTO] = Field(default_factory=list[DubSpeakerRefDTO])
    llm_provider: str = ""
    model: str = "gemini-flash-latest"


class DubbingExtractResponse(BaseModel):
    lines: list[DubLineDTO]


@router.post("/dubbing/extract", response_model=DubbingExtractResponse)
def route_popcut_dubbing_extract(
    request: DubbingExtractRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingExtractResponse:
    from popcut.dubbing.types import AsrSegment, ShotInput
    from services.app_paths import validate_user_media_path
    try:
        shots: list[ShotInput] = []
        for s in request.shots:
            # clip_path 用户可控 → 白名单校验；非法/越界路径不阻断抽取，仅放弃该镜
            # 的 ASR 校时(回退均分),保持抽取始终可用。
            clip_path = ""
            if s.clip_path:
                try:
                    clip_path = str(validate_user_media_path(s.clip_path))
                except ValueError:
                    clip_path = ""
            shots.append(ShotInput(
                shot_id=s.shot_id, dialogue=s.dialogue, duration_sec=s.duration_sec,
                character_ids=list(s.character_ids), episode_id=s.episode_id,
                speaker_id=s.speaker_id, clip_path=clip_path,
                asr_segments=(
                    [AsrSegment(text=a.text, start_ms=a.start_ms, end_ms=a.end_ms)
                     for a in s.asr_segments]
                    if s.asr_segments else None
                ),
            ))
        lines = _require_popcut(handler).dubbing_extract(
            shots=shots, characters=_speakers_to_dataclass(request.characters),
            llm_provider=request.llm_provider, model=request.model,
        )
        return DubbingExtractResponse(lines=[_line_to_dto(ln) for ln in lines])
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"配音台词抽取失败: {exc}") from exc


# ── translate ──────────────────────────────────────────────────────────────────

class DubbingTranslateRequest(BaseModel):
    lines: list[DubLineDTO]
    target_lang: str
    characters: list[DubSpeakerRefDTO] = Field(default_factory=list[DubSpeakerRefDTO])
    # 术语表（源词→目标词），翻译时强制统一专有名词/称谓。
    glossary: dict[str, str] = Field(default_factory=dict)
    llm_provider: str = ""
    model: str = "gemini-flash-latest"
    source_lang: str = "zh"  # 原片台词语言；目标==源 → 校对模式恒等映射不调 LLM


class DubbingTranslateResponse(BaseModel):
    lines: list[DubLineDTO]


@router.post("/dubbing/translate", response_model=DubbingTranslateResponse)
def route_popcut_dubbing_translate(
    request: DubbingTranslateRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingTranslateResponse:
    _validate_lang(request.target_lang)
    _validate_lang(request.source_lang)
    try:
        lines = [_line_to_dataclass(d) for d in request.lines]
        lines = _require_popcut(handler).dubbing_translate(
            lines=lines, target_lang=request.target_lang,  # type: ignore[arg-type]
            characters=_speakers_to_dataclass(request.characters),
            glossary=dict(request.glossary),
            llm_provider=request.llm_provider, model=request.model,
            source_lang=request.source_lang,  # type: ignore[arg-type]
        )
        return DubbingTranslateResponse(lines=[_line_to_dto(ln) for ln in lines])
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"配音翻译失败: {exc}") from exc


# ── condense (AI 精简过长译文) ───────────────────────────────────────────────────

class DubbingCondenseRequest(BaseModel):
    lines: list[DubLineDTO]
    target_lang: str
    characters: list[DubSpeakerRefDTO] = Field(default_factory=list[DubSpeakerRefDTO])
    llm_provider: str = ""
    model: str = "gemini-flash-latest"
    source_lang: str = "zh"  # 原片台词语言；目标==源 → 校对模式不精简


class DubbingCondenseResponse(BaseModel):
    lines: list[DubLineDTO]


@router.post("/dubbing/condense", response_model=DubbingCondenseResponse)
def route_popcut_dubbing_condense(
    request: DubbingCondenseRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingCondenseResponse:
    """把过长的译文在同语言内 AI 改写得更短，贴合镜头时长（不靠加速）。"""
    _validate_lang(request.target_lang)
    _validate_lang(request.source_lang)
    try:
        lines = [_line_to_dataclass(d) for d in request.lines]
        lines = _require_popcut(handler).dubbing_condense(
            lines=lines, target_lang=request.target_lang,  # type: ignore[arg-type]
            characters=_speakers_to_dataclass(request.characters),
            llm_provider=request.llm_provider, model=request.model,
            source_lang=request.source_lang,  # type: ignore[arg-type]
        )
        return DubbingCondenseResponse(lines=[_line_to_dto(ln) for ln in lines])
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"AI 精简失败: {exc}") from exc


# ── synthesize ──────────────────────────────────────────────────────────────────

class DubbingSynthesizeRequest(BaseModel):
    lines: list[DubLineDTO]
    target_lang: str
    characters: list[DubSpeakerRefDTO] = Field(default_factory=list[DubSpeakerRefDTO])
    # {speaker_id: {lang: VoiceChoiceDTO}} —— 无克隆，speaker_id 是库存 voice_type
    casting: dict[str, dict[str, DubVoiceChoiceDTO]] = Field(default_factory=dict)
    project_id: str = ""
    episode_dir: str = ""
    # {shot_id: 分镜视频文件名词干} —— 配音文件名据此对齐分镜文件名，便于核对。
    shot_labels: dict[str, str] = Field(default_factory=dict)
    # {shot_id: ep_<集号>} —— 全部集模式逐句按所属集落子目录，不全堆 all/。
    shot_episode_dirs: dict[str, str] = Field(default_factory=dict)
    # 整片「生成配音」传 True：成功后清掉相关目录的孤儿文件；per-shot 传 False。
    prune: bool = False


class DubbingSynthesizeResponse(BaseModel):
    lines: list[DubLineDTO]


@router.post("/dubbing/synthesize", response_model=DubbingSynthesizeResponse)
def route_popcut_dubbing_synthesize(
    request: DubbingSynthesizeRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingSynthesizeResponse:
    from popcut.dubbing.casting import VoiceChoice
    _validate_lang(request.target_lang)
    try:
        casting = {
            sid: {
                lang: VoiceChoice(speaker_id=c.speaker_id, speech_rate=c.speech_rate)
                for lang, c in by_lang.items()
            }
            for sid, by_lang in request.casting.items()
        }
        lines = [_line_to_dataclass(d) for d in request.lines]
        lines = _require_popcut(handler).dubbing_synthesize(
            lines=lines, target_lang=request.target_lang,  # type: ignore[arg-type]
            characters=_speakers_to_dataclass(request.characters),
            casting=casting,
            project_id=request.project_id, episode_dir=request.episode_dir,
            shot_labels=request.shot_labels, shot_episode_dirs=request.shot_episode_dirs,
            prune=request.prune,
        )
        return DubbingSynthesizeResponse(lines=[_line_to_dto(ln) for ln in lines])
    except HTTPError:
        raise
    except RuntimeError as exc:
        from popcut.dubbing.synthesize import DubbingBusyError
        if isinstance(exc, DubbingBusyError):
            # 同 (project, lang) 已有合成在跑 → 409（前端提示等待，不再重入）。
            raise HTTPError(409, str(exc)) from exc
        # 服务未就绪 → 503（前端提示去配置 TTS）。
        raise HTTPError(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPError(500, f"配音合成失败: {exc}") from exc


class DubbingPruneRequest(BaseModel):
    project_id: str
    target_lang: str
    # 涉及的集目录（ep_<n> / all / 空=语言根目录）。只清这些目录。
    episode_dirs: list[str] = Field(default_factory=list)
    # 当前工程引用的全部配音音频路径（.srt 同名自动保留）。
    keep: list[str] = Field(default_factory=list)


class DubbingPruneResponse(BaseModel):
    removed: int


@router.post("/dubbing/prune", response_model=DubbingPruneResponse)
def route_popcut_dubbing_prune(
    request: DubbingPruneRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingPruneResponse:
    """整片分批合成完成后清孤儿文件（详见 handler.dubbing_prune docstring）。"""
    _validate_lang(request.target_lang)
    try:
        removed = _require_popcut(handler).dubbing_prune(
            project_id=request.project_id, target_lang=request.target_lang,
            episode_dirs=request.episode_dirs, keep=request.keep,
        )
        return DubbingPruneResponse(removed=removed)
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"配音文件清理失败: {exc}") from exc


class DubbingDeleteAudioRequest(BaseModel):
    project_id: str
    paths: list[str] = Field(default_factory=list)  # 要删除的配音音频绝对路径


class DubbingDeleteAudioResponse(BaseModel):
    deleted: int


@router.post("/dubbing/delete-audio", response_model=DubbingDeleteAudioResponse)
def route_popcut_dubbing_delete_audio(
    request: DubbingDeleteAudioRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingDeleteAudioResponse:
    """删除若干配音音频文件（及同名 .srt）。删句时同步清磁盘文件，避免孤儿堆积。
    仅允许删工程 dubbing 目录内的文件（路径校验，防越权删除）。"""
    try:
        deleted = _require_popcut(handler).dubbing_delete_audio(
            project_id=request.project_id, paths=request.paths,
        )
        return DubbingDeleteAudioResponse(deleted=deleted)
    except Exception as exc:
        raise HTTPError(500, f"删除配音文件失败: {exc}") from exc


# ── auto-cast (AI 自动匹配音色) + voices catalog ──────────────────────────────

class DubCharacterDialogueDTO(BaseModel):
    id: str
    name: str = ""
    gender: str = ""
    lines: list[str] = Field(default_factory=list)


class DubbingAutoCastRequest(BaseModel):
    characters: list[DubCharacterDialogueDTO]
    target_langs: list[str]
    llm_provider: str = ""
    model: str = "gemini-flash-latest"


class DubbingAutoCastResponse(BaseModel):
    # {character_id: {lang: voice_type}}
    casting: dict[str, dict[str, str]]
    warnings: list[str] = Field(default_factory=list)  # 如重复角色 id 已合并(不再静默丢)


@router.post("/dubbing/auto-cast", response_model=DubbingAutoCastResponse)
def route_popcut_dubbing_auto_cast(
    request: DubbingAutoCastRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingAutoCastResponse:
    from popcut.dubbing.profile import CharacterDialogue, find_duplicate_ids
    for lang in request.target_langs:
        _validate_lang(lang)
    try:
        chars = [
            CharacterDialogue(id=c.id, name=c.name, gender=c.gender, lines=list(c.lines))
            for c in request.characters
        ]
        dup_ids = find_duplicate_ids(chars)
        warnings = [
            f"角色 id「{cid}」重复,已合并其台词(请确认是否本应是不同角色、需改用不同 id)"
            for cid in dup_ids
        ]
        casting = _require_popcut(handler).dubbing_auto_cast(
            characters=chars,
            target_langs=request.target_langs,  # type: ignore[arg-type]
            llm_provider=request.llm_provider, model=request.model,
        )
        return DubbingAutoCastResponse(casting=casting, warnings=warnings)
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"音色自动匹配失败: {exc}") from exc


class DubVoiceCatalogEntry(BaseModel):
    voice_type: str
    label: str
    gender: str
    age: str
    tags: list[str]
    langs: list[str]
    provider: str = "volcengine"  # 来源 TTS 服务（前端标小来源标记）
    has_demo: bool = False  # 是否已有可试听的 demo 文件（且未过期）
    demo_version: str = ""  # demo/试听音色的版本戳（= TTS 模型 id），用于缓存失效


class DubVoiceCatalogResponse(BaseModel):
    voices: list[DubVoiceCatalogEntry]


@functools.lru_cache(maxsize=32)
def _demo_version_manifest_cached(dir_str: str, mtime_ns: int) -> "dict[str, str]":
    """按 (路径, mtime) 缓存 —— manifest 文件更新后无需重启进程即生效。"""
    p = Path(dir_str) / "_demo_versions.json"
    if mtime_ns < 0 or not p.is_file():
        return {}
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
        return {k: str(v) for k, v in raw.items() if not k.startswith("_")}
    except Exception:
        return {}


def _demo_version_manifest(dir_str: str) -> "dict[str, str]":
    """读 ``_demo_versions.json``（{voiceType: 生成它的模型版本戳}）。只记录会随官方
    模型更新而变的音色（如 Gemini）；不在表里的（火山）视为稳定、永远有效。
    以 mtime 作为缓存键的一部分：文件被重新生成（gen_gemini_voice_demos.py）后
    自动失效，不会像纯 lru_cache 那样要重启后端才能读到新版本戳。"""
    try:
        mtime_ns = (Path(dir_str) / "_demo_versions.json").stat().st_mtime_ns
    except OSError:
        mtime_ns = -1
    return _demo_version_manifest_cached(dir_str, mtime_ns)


def _voice_demo_exists(voice_type: str) -> bool:
    """内置 demo 是否存在**且未过期**。manifest 记了版本的音色，版本必须等于当前
    voice_catalog 版本戳——Google 升级 Gemini 后旧内置 demo 自动视为不存在、回落现合成。"""
    from popcut.dubbing.voice_catalog import voice_demo_version
    for directory in _VOICE_DIRS:
        if (directory / f"{voice_type}.mp3").is_file():
            recorded = _demo_version_manifest(str(directory)).get(voice_type)
            if recorded is not None and recorded != voice_demo_version(voice_type):
                return False  # 内置 demo 过期 → 当作没有 demo
            return True
    return False


@router.get("/dubbing/voice-preview")
def route_popcut_dubbing_voice_preview(
    voice_type: str,
    lang: str = "zh",
    handler: AppHandler = Depends(get_state_service),
) -> FileResponse:
    """按需合成一句音色试听（主要给没有预录 demo 的 Gemini ru/ko 音色用）。"""
    if not voice_type.replace("_", "").isalnum():
        raise HTTPError(400, "Invalid voice_type")
    _validate_lang(lang)
    try:
        path = _require_popcut(handler).dubbing_voice_preview(voice_type=voice_type, lang=lang)
        media = "audio/mpeg" if path.endswith(".mp3") else "audio/wav"
        return FileResponse(path, media_type=media)
    except HTTPError:
        raise
    except RuntimeError as exc:
        raise HTTPError(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPError(500, f"音色试听失败: {exc}") from exc


@router.get("/dubbing/voices", response_model=DubVoiceCatalogResponse)
def route_popcut_dubbing_voices() -> DubVoiceCatalogResponse:
    """库存音色目录 — 前端选角下拉用（按语言/性别/年龄分组）。"""
    from popcut.dubbing.voice_catalog import VOICE_CATALOG, demo_version
    return DubVoiceCatalogResponse(voices=[
        DubVoiceCatalogEntry(
            voice_type=v.voice_type, label=v.label, gender=v.gender,
            age=v.age, tags=list(v.tags), langs=list(v.langs),
            provider=v.provider,
            has_demo=_voice_demo_exists(v.voice_type),
            demo_version=demo_version(v.provider),
        )
        for v in VOICE_CATALOG
    ])


# ── pricing（配音 TTS 报价，前端积分预估的唯一来源）─────────────────────────────

class DubPricingEntry(BaseModel):
    vendor_rmb_per_1k_chars: float
    # 含 markup 的应付积分/千字（float；前端按 ceil(chars/1000 × 此值) 预估，
    # 与后端 hold 的 rmb_to_credits 公式一致）。
    credits_per_1k_chars: float


class DubPricingResponse(BaseModel):
    pricing: dict[str, DubPricingEntry]


@router.get("/dubbing/pricing", response_model=DubPricingResponse)
def route_popcut_dubbing_pricing() -> DubPricingResponse:
    """按 provider 的配音单价。前端 CTA「生成配音 · 约 N 积分」按这里预估，
    单价经 ``synthesize.vendor_rmb_per_1k`` 走 pricing_client(admin 定价表 + 集中
    回退)统一维护，不再前端硬编码。"""
    from popcut.dubbing.synthesize import vendor_rmb_per_1k, DUBBING_MODEL_BY_PROVIDER
    from services.billing_client import CREDITS_PER_RMB, current_markup_multiplier
    # 总指挥 11-22: the markup the dubbing is charged with (rmb_to_credits), not one written here — read after the prices
    # (reading them fetches the table, which tells this user's markup)
    vendor = {provider: vendor_rmb_per_1k(provider) for provider in DUBBING_MODEL_BY_PROVIDER}
    markup = current_markup_multiplier()
    return DubPricingResponse(pricing={
        provider: DubPricingEntry(vendor_rmb_per_1k_chars=rmb, credits_per_1k_chars=rmb * markup * CREDITS_PER_RMB)
        for provider, rmb in vendor.items()
    })


# ── extract-ambient (人声分离保留环境声) ─────────────────────────────────────────

class DubbingExtractAmbientRequest(BaseModel):
    shot_clips: list[DubShotClipDTO]


class DubbingAmbientEntry(BaseModel):
    shot_id: str
    instrumental_path: str
    instrumental_url: str


class DubbingExtractAmbientResponse(BaseModel):
    ambient: list[DubbingAmbientEntry]


@router.post("/dubbing/extract-ambient", response_model=DubbingExtractAmbientResponse)
def route_popcut_dubbing_extract_ambient(
    request: DubbingExtractAmbientRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DubbingExtractAmbientResponse:
    from services.app_paths import validate_user_media_path
    try:
        # clip_path 来自前端但仍是用户可控输入 —— 走统一白名单校验（resolve +
        # allowed-root + 拒软链接逃逸），不允许喂任意磁盘路径给人声分离。
        clips: list[tuple[str, Path]] = []
        for c in request.shot_clips:
            try:
                clips.append((c.shot_id, validate_user_media_path(c.clip_path)))
            except ValueError as exc:
                raise HTTPError(400, f"非法素材路径 ({c.shot_id}): {exc}") from exc
        # 坏/无法解码的素材先探针拦下 → 422,而不是分离阶段炸成 generic 500。
        probe = getattr(handler, "_video_probe_service", None)
        if probe is not None:
            from services.video_probe_service import VideoProbeError
            for sid, p in clips:
                try:
                    probe.probe(p)
                except VideoProbeError as exc:
                    raise HTTPError(422, f"素材损坏或无法解码 ({sid}): {exc}") from exc
        ambient = _require_popcut(handler).dubbing_extract_ambient(shot_clips=clips)
        return DubbingExtractAmbientResponse(ambient=[
            DubbingAmbientEntry(
                shot_id=sid, instrumental_path=path,
                instrumental_url=f"file://{path}",
            )
            for sid, path in ambient.items()
        ])
    except HTTPError:
        raise
    except RuntimeError as exc:
        raise HTTPError(503, str(exc)) from exc
    except Exception as exc:
        raise HTTPError(500, f"环境声分离失败: {exc}") from exc


# ──────────────────────────────────────────────────────────────────────────────
# P1 — Timeline Copilot(/api/timeline/chat;与 popcut 同 handler 共用 LLM 通路)
# ──────────────────────────────────────────────────────────────────────────────

timeline_router = APIRouter(
    prefix="/api/timeline", tags=["timeline"],
    dependencies=[_Depends(require_tier1_ready)],
)


class TimelineChatOpPayload(BaseModel):
    name: str
    params: dict[str, object] = {}
    label: str = ""
    reason: str = ""
    quote: str = ""


class TimelineChatActionPayload(BaseModel):
    """重能力请求:触发后端管线(生成字幕/精剪/配乐/体检),前端路由到对应工具。"""
    id: str
    label: str = ""
    reason: str = ""
    then: str = ""  # v2 链式:管线完成后自动以此续问 copilot(无则不续)
    params: dict[str, object] = {}  # 可选配置(如 finishingPass 的 unifyStyle=hardcut/dissolve)


class TimelineChatRequest(BaseModel):
    messages: list[PopcutChatMessagePayload] = Field(min_length=1)
    # 前端 describeTimeline()/lintTimeline() 的结构化输出 + 选区
    description: dict[str, object] | None = None
    lint: list[dict[str, object]] = []
    selection: list[str] = []
    # 前端 listOpsForAi() 词汇表(单一来源在 TS;后端只组 prompt + 轻校验)
    ops_catalog: list[dict[str, object]] = []
    # 前端 COPILOT_ACTIONS 重能力目录(单一来源在 TS;后端只组 prompt + 轻校验 id)
    actions_catalog: list[dict[str, object]] = []
    attachments: list[PreparedCopilotAttachment] = Field(default_factory=list, max_length=8)
    model: str = EXECUTION_MODEL
    llm_provider: str = ""
    project_id: str | None = Field(default=None, min_length=1, max_length=240)
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=200)
    surface_id: str = Field(default="timeline", min_length=1, max_length=80)

    @model_validator(mode="after")
    def validate_turn_identity(self) -> Self:
        if bool(self.project_id) != bool(self.idempotency_key):
            raise ValueError("project_id and idempotency_key must be supplied together")
        return self


class TimelineChatResponse(BaseModel):
    reply: str
    plan: str = ""
    ops: list[TimelineChatOpPayload] = []
    invalid_ops: list[dict[str, object]] = []
    actions: list[TimelineChatActionPayload] = []


@timeline_router.post("/chat", response_model=TimelineChatResponse)
def route_timeline_chat(
    request: TimelineChatRequest,
    handler: AppHandler = Depends(get_state_service),
) -> TimelineChatResponse:
    try:
        attachment_context = consume_attachments(request.attachments)
    except TimelineAttachmentError as exc:
        raise HTTPError(422, str(exc), quiet=True) from exc
    if request.attachments and not any(m.role == "user" for m in request.messages):
        raise HTTPError(422, "发送附件需要本轮用户消息。", quiet=True)
    if attachment_context.images and (not request.model.startswith("gpt-") or request.model.startswith("gpt-image-")
                                     or request.llm_provider not in ("", "chatgpt")):
        raise HTTPError(422, "附件里的图片需要能看图的对话模型；不会自动换服务。", quiet=True)
    # P2.2/2.3 — BGM/SFX 库目录随上下文给 Copilot(选配层;落轨用
    # addLibraryAudioClip,人声压低用 duckBgmForVoice + 对白字幕区间)
    audio_library: list[dict[str, Any]] = []
    try:
        for e in list(handler.bgm_library.list_entries())[:30]:
            audio_library.append({
                "role": "bgm", "name": e.title, "url": f"/api/bgm-library/file/{e.id}",
                "mood": list(e.mood_tags), "style": e.style, "duration_sec": e.duration_sec,
            })
        for e in list(handler.sfx_library.list_entries())[:30]:
            audio_library.append({
                "role": "sfx", "name": e.title, "url": f"/api/sfx-library/file/{e.id}",
                "category": e.category, "tags": list(e.tags), "duration_sec": e.duration_sec,
            })
    except Exception:  # 库不可用不阻塞对话(无库也能剪)
        audio_library = []
    def generate() -> dict[str, Any]:
        _gate_daily_chat()
        return _require_popcut(handler).timeline_chat(
            messages=[{"role": m.role, "content": m.content} for m in request.messages],
            audio_library=audio_library,
            description=cast("dict[str, Any] | None", request.description),
            lint=cast("list[dict[str, Any]]", request.lint),
            selection=request.selection,
            ops_catalog=cast("list[dict[str, Any]]", request.ops_catalog),
            actions_catalog=cast("list[dict[str, Any]]", request.actions_catalog),
            attachment_context=attachment_context,
            model=request.model,
            llm_provider=request.llm_provider,
        )
    try:
        if request.project_id and request.idempotency_key:
            from services.creation_runtime.timeline_conversation_turn import execute_timeline_turn
            result, fresh = execute_timeline_turn(handler.creation_sessions,
                project_id=request.project_id, operation_id=request.idempotency_key,
                surface_id=request.surface_id, model=request.model, provider=request.llm_provider or provider_for_model(request.model) or "default",
                request=request.model_dump(), execute=generate)
        else:
            result, fresh = generate(), True
    except ConversationConflict as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(500, f"LLM call failed: {exc}") from exc
    if fresh:
        _consume_daily_chat()  # Cached responses do not consume chat quota twice.
    return TimelineChatResponse(
        reply=cast(str, result["reply"]),
        plan=cast(str, result["plan"]),
        ops=[TimelineChatOpPayload(**o) for o in cast("list[dict[str, Any]]", result["ops"])],
        invalid_ops=cast("list[dict[str, object]]", result["invalid_ops"]),
        actions=[
            TimelineChatActionPayload(**a)
            for a in cast("list[dict[str, Any]]", result.get("actions", []))
        ],
    )
