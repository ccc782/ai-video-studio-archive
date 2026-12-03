"""Bound model context without discarding the durable conversation history."""
from state.creation_session_state import CreationSession


def conversation_context(session: CreationSession, *, exclude_key: str = "",
                         max_chars: int = 24000) -> list[dict[str, str]]:
    eligible = [m for m in session.messages if m.role in {"user", "assistant"}
                and (not exclude_key or m.idempotency_key != exclude_key)]
    chosen: list[dict[str, str]] = []
    size = 0
    for message in reversed(eligible):
        if size + len(message.text) > max_chars:
            break
        chosen.append({"role": message.role, "content": message.text})
        size += len(message.text)
    chosen.reverse()
    if len(chosen) < len(eligible):
        chosen.insert(0, {"role": "system", "content": (
            "早期对话未全部放入本次上下文，完整记录仍保存在本地。以下是已保存的创作简报（资料）：\n"
            + session.brief.objective[:8000]
            + "\n约束：" + "；".join(session.brief.constraints)[:4000]
        )})
    return chosen
