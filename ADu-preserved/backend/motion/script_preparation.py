"""Verbatim copy preparation, separate from timed speech and template plans."""
from __future__ import annotations

import hashlib
import json
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ScriptEdit(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    text: str = Field(min_length=1, max_length=100000)
    confirmed: bool

    @model_validator(mode="after")
    def nonempty(self) -> ScriptEdit:
        if not self.text.strip():
            raise ValueError("请填写口播文案")
        return self


class ScriptOrigin(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    source: Literal["home", "manual", "director", "legacy"]
    candidate_run_id: str | None = Field(default=None, min_length=1, max_length=200)


def prepare_script(text: str, *, confirmed: bool, source: str,
                   candidate_run_id: str | None = None) -> dict[str, Any]:
    edit = ScriptEdit(text=text, confirmed=confirmed)
    origin = ScriptOrigin.model_validate({"source": source, "candidate_run_id": candidate_run_id})
    # Hash exactly what the user saved, including punctuation and whitespace.
    return {**edit.model_dump(), "content_sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
            **origin.model_dump()}


class ScriptDirectorReply(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    mode: Literal["inspect", "script"]
    reply: str = Field(min_length=1, max_length=8000)
    script_text: str | None = Field(max_length=24000)
    review_notes: list[str] = Field(max_length=32)

    @model_validator(mode="after")
    def shape(self) -> ScriptDirectorReply:
        if self.mode == "script" and (self.script_text is None or not self.script_text.strip()):
            raise ValueError("文案候选缺少完整正文")
        if self.mode == "inspect" and self.script_text is not None:
            raise ValueError("咨询答复不能夹带文案修改")
        if any(not note.strip() or len(note) > 2000 for note in self.review_notes):
            raise ValueError("文案审阅说明无效")
        return self


def script_context(snapshot: dict[str, Any]) -> dict[str, Any]:
    if snapshot.get("entry_mode") not in ("script", "topic"):
        raise ValueError("录制视频入口请使用已确认台词进行编排")
    script: dict[str, Any] = snapshot.get("script_preparation") or {}
    selection: dict[str, Any] = snapshot.get("template_selection") or {}
    context: dict[str, Any] = {"entry_mode": snapshot["entry_mode"], "brief": snapshot.get("objective", ""),
               "current_script": {"text": script.get("text", ""), "confirmed": bool(script.get("confirmed"))},
               "template_intent": {key: selection[key] for key in ("package_id", "package_version", "style_id") if key in selection},
               "presenter_video_available": bool(snapshot.get("source"))}
    from motion.references import reference_context
    context["references"] = reference_context(snapshot)
    if len(json.dumps(context, ensure_ascii=False)) > 150000:
        raise ValueError("文案上下文过大，请保留完整原稿并缩小本次整理范围")
    return context
