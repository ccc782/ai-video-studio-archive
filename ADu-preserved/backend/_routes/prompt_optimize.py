"""Route handler for /api/prompt/optimize — rewrite a prompt per an instruction."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from api_types import OptimizePromptRequest, OptimizePromptResponse
from app_handler import AppHandler
from state import get_state_service

router = APIRouter(prefix="/api", tags=["prompt"])


@router.post("/prompt/optimize", response_model=OptimizePromptResponse)
def route_prompt_optimize(
    req: OptimizePromptRequest,
    handler: AppHandler = Depends(get_state_service),
) -> OptimizePromptResponse:
    return handler.prompt_optimize.optimize(req)
