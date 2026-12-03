"""Durable timeline model request; proposals never imply applied edits."""
import hashlib
import json
from typing import Any, Callable

from handlers.creation_session_handler import CreationSessionHandler
from state.conversation_database import ConversationConflict


def execute_timeline_turn(sessions: CreationSessionHandler, *, project_id: str,
                          operation_id: str, surface_id: str, model: str, provider: str,
                          request: dict[str, Any], execute: Callable[[], dict[str, Any]]) -> tuple[dict[str, Any], bool]:
    session = sessions.get_by_project(project_id)
    if session is None:
        raise ConversationConflict("工程对话记录尚未就绪，请稍后重试。")
    journal = sessions.journal
    if journal is None:
        return execute(), True
    fingerprint = hashlib.sha256(json.dumps(request, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    # Media bytes stay in the existing attachment store, not duplicated in SQLite.
    facts = {"fingerprint": fingerprint, "messages": request["messages"], "surface_id": surface_id,
             "attachment_ids": [a.get("id") for a in request.get("attachments", [])]}
    turn = journal.begin_turn(session.id, operation_id, purpose="execution", model=model, provider=provider, request=facts)
    if not turn["created"]:
        if turn["status"] == "completed" and turn["result"]:
            return json.loads(turn["result"])["response"], False
        raise ConversationConflict("本轮已在执行或曾中断，请查看记录后继续；未重复调用模型。")
    try:
        user = next((m["content"] for m in reversed(request["messages"]) if m["role"] == "user"), "")
        sessions.append_message(session.id, role="user", text=user, idempotency_key=operation_id,
            module_id="timeline", surface_id=surface_id)
        response = execute()
        journal.record_event(session.id, operation_id, "model_reply", {"response": response, "applied": False})
        sessions.append_project_exchange(project_id, user_text=user,
            assistant_text=response.get("reply") or "执行建议已保存，尚未应用编辑。",
            idempotency_key=operation_id, module_id="timeline", surface_id=surface_id)
        journal.finish_turn(session.id, operation_id, status="completed", result={"response": response, "applied": False})
        return response, True
    except Exception:
        journal.finish_turn(session.id, operation_id, status="failed", result={"reason": "timeline_reply_not_committed", "applied": False})
        raise
