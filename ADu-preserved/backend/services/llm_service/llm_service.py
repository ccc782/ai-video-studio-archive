"""LLM service Protocol – chat with a large language model."""

from typing import Any, Protocol, runtime_checkable


class LLMTruncatedError(Exception):
    """Raised when the model stopped early (finish_reason != STOP — e.g.
    RECITATION / MAX_TOKENS / SAFETY) and the caller passed
    ``fail_on_truncation=True``. Carries any partial text salvaged so callers
    can decide whether to retry. Used by prompt-optimize to reliably detect
    Gemini's recitation half-stops instead of guessing from text heuristics."""
    def __init__(self, finish_reason: str, partial: str = "") -> None:
        super().__init__(f"LLM response truncated (finish_reason={finish_reason})")
        self.finish_reason = finish_reason
        self.partial = partial


class ChatMessagePayload:
    """A single message in the conversation history."""
    def __init__(self, role: str, content: str) -> None:
        self.role = role
        self.content = content


@runtime_checkable
class LLMService(Protocol):
    def chat(
        self,
        *,
        messages: list[dict[str, str]],
        system_prompt: str,
        model: str,
        permissive_safety: bool = False,
        max_output_tokens: int | None = None,
        response_schema: Any = None,
        fail_on_truncation: bool = False,
    ) -> str:
        """Send a conversation to the LLM and return the assistant reply.

        fail_on_truncation: when True, raise ``LLMTruncatedError`` if the model
        stopped early (finish_reason != STOP) instead of silently returning the
        partial text. Implementations that can't detect this may ignore it.

        permissive_safety: relax provider-side safety filters for creative /
        film-production prompts that generate detailed character descriptions.
        Implementations are free to ignore this flag.

        max_output_tokens: override the default output token cap for cases
        where the expected reply is large (large JSON payloads). Implementations
        are free to ignore this flag.

        response_schema: when provided, the implementation should request a
        JSON-only response shaped by this schema (a pydantic BaseModel class
        for Gemini; implementations may accept other shapes). Reply is
        guaranteed to be a valid JSON string parsable against the schema.
        Implementations that don't support structured output should ignore
        this flag and fall back to plain text — callers decide whether that
        is acceptable.
        """
        ...
