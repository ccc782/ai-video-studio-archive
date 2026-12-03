"""``GET /api/llm/models`` — list LLM models the backend can actually serve.

The frontend uses this to render the unified ``<LLMModelPicker>`` without
hard-coding a second copy of the catalog. Each entry includes routing info
(provider key) plus display metadata (name, family, speed tier) and the
``available`` flag — false when the model's provider isn't wired at the
moment (e.g. ChatGPT proxy creds missing), so the picker can grey it out
instead of letting users pick a model that'll just 500 on first chat.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Any, Callable, Literal, cast

from app_handler import AppHandler
from services.llm_service.model_registry import LLM_MODELS, LLMModelInfo, SpeedTier, default_model_id
from services.llm_service.model_policy import GUIDANCE_MODEL, EXECUTION_MODEL
from state import get_state_service

router = APIRouter(prefix="/api/llm", tags=["llm"])


class LLMModelEntry(BaseModel):
    id: str
    provider: str
    family: str
    display_name: str
    provider_label: str
    speed_tier: str
    supports_structured_output: bool
    max_input_tokens: int
    # ``true`` when the backend has the provider wired up (default LLM or
    # a registered extra). Frontend shows non-available rows greyed.
    available: bool
    catalog_source: str = "catalog"


class LLMModelsResponse(BaseModel):
    models: list[LLMModelEntry]
    default_model_id: str
    guidance_model_id: str = GUIDANCE_MODEL
    execution_model_id: str = EXECUTION_MODEL


@router.get("/models", response_model=LLMModelsResponse)
def route_llm_models(
    handler: AppHandler = Depends(get_state_service),
) -> LLMModelsResponse:
    router_ref = getattr(handler, "llm_router", None)
    # Provider is "available" when:
    #   • it's the router's default (always counted in — Gemini)
    #   • OR it's registered in ``providers`` (e.g. chatgpt)
    available_providers: set[str] = set()
    if router_ref is not None:
        available_providers.update(router_ref.registered_providers())
        # The default LLM has no provider key — we treat "gemini" as the
        # default's implicit name (matches the registry's mapping). Older
        # call sites still address Gemini via empty provider + ``gemini-*``
        # model id, which routes to the default; surface it as available
        # regardless.
        available_providers.add("gemini")

    entries: list[LLMModelEntry] = []
    catalog = list(LLM_MODELS)
    policy_ids: set[str] = set()
    policy_models: tuple[tuple[str, str, SpeedTier], ...] = ((GUIDANCE_MODEL, "GPT-6 Luna", "fast"), (EXECUTION_MODEL, "GPT-6.1 Sol", "smart"))
    for model_id, label, speed in policy_models:
        if not any(m.id == model_id for m in catalog):
            policy_ids.add(model_id)
            catalog.append(LLMModelInfo(id=model_id, provider="chatgpt", family="openai", display_name=label,
                speed_tier=speed, supports_structured_output=False, max_input_tokens=200_000))
    for m in catalog:
        entries.append(LLMModelEntry(
            id=m.id,
            provider=m.provider,
            family=m.family,
            display_name=m.display_name,
            provider_label=m.provider_label,
            speed_tier=m.speed_tier,
            supports_structured_output=m.supports_structured_output,
            max_input_tokens=m.max_input_tokens,
            available=m.provider in available_providers,
            catalog_source="desktop_policy" if m.id in policy_ids else "catalog",
        ))
    return LLMModelsResponse(
        models=entries,
        default_model_id=default_model_id(),
    )


class TestGPTConnectionRequest(BaseModel):
    purpose: Literal["guidance", "execution"] = "guidance"


@router.get("/connection")
def gpt_connection_status(handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    runtime = getattr(handler, "llm_router", None)
    service = runtime.resolve(provider="chatgpt", model=GUIDANCE_MODEL) if runtime else None
    inspect = cast(Callable[[], dict[str, bool]] | None, getattr(service, "configuration_status", None))
    configuration = inspect() if callable(inspect) else {"endpoint_configured": False, "credential_configured": False}
    return {**configuration, "network_verified": False,
            "guidance_model_id": GUIDANCE_MODEL, "execution_model_id": EXECUTION_MODEL}


@router.post("/connection/test")
def test_gpt_connection(req: TestGPTConnectionRequest,
                        handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    from services.llm_service.connection_diagnostics import test_connection
    return test_connection(getattr(handler, "llm_router", None), req.purpose)
