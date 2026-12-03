"""Metadata outbox committed with the existing project state/edit journal.

Collection does no network IO or generation and never copies private prose or
media. The event stream is an observation of existing task/Build facts, not a
second task state machine. Network delivery is outside the project lock and
acks only exact persisted events, so lost replies are safe to replay.
"""
from __future__ import annotations

import re
import time
import uuid
from typing import Any, Callable

from services.template_library.contracts import AccumulationEvent, AccumulationReceipt, content_digest

KEY = 'template_accumulation'
_STATUS = re.compile(r'^[a-z][a-z0-9_-]{0,63}$')
_IDENTITY = re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$')


def _status(value: Any) -> str:
    return value if isinstance(value, str) and _STATUS.fullmatch(value) else 'unknown'


def record(state: dict[str, Any], stream: str, facts: dict[str, Any], *, scope: str | None = None,
           credential: str | None = None) -> None:
    """Mutate only the pending state; the caller owns the atomic commit."""
    from services.template_library.contracts import Observation
    observation = Observation.model_validate(facts).model_dump(mode='json')
    outbox = state.setdefault(KEY, {'version': 1, 'source_work_id': uuid.uuid4().hex,
                                   'sequence': 0, 'observations': {}, 'pending': {}, 'acknowledged': 0})
    tracker = outbox if scope is None else outbox.setdefault('scopes', {}).setdefault(scope, {
        'source_work_id': uuid.uuid4().hex, 'sequence': 0, 'observations': {}})
    signature = content_digest(observation)
    previous = tracker['observations'].get(stream)
    # Merely viewing/saving an unchanged project after a login switch must not
    # reattribute the previous account's inputs, edit or selected result.
    latest = outbox.setdefault('latest_observations', dict(outbox['observations']))
    if latest.get(stream) == signature:
        return
    sequence = tracker['sequence'] + 1
    event = AccumulationEvent.seal(source_work_id=tracker['source_work_id'], sequence=sequence,
        observed_at_ms=max(0, int(time.time() * 1000)), source_revision=state['revision'],
        origin_client='desktop', stream=stream, observation=observation,
        observation_kind='snapshot' if previous is None else 'transition')
    outbox['pending'][event.event_id] = event.model_dump(mode='json')
    outbox.setdefault('pending_scopes', {})[event.event_id] = scope
    outbox.setdefault('pending_credentials', {})[event.event_id] = credential
    tracker['observations'][stream] = signature
    tracker['sequence'] = sequence
    latest[stream] = signature


def observe_state(state: dict[str, Any], *, scope: str | None = None, credential: str | None = None) -> None:
    """Called by common persistence, including GUI, conversation and MCP paths."""
    record(state, 'work', {'identity_digest': content_digest({'kind': 'director-work'}), 'status': 'observed'}, scope=scope, credential=credential)
    box = state[KEY]
    for stream, key, identity in [('task', 'agent', 'operation_id'), ('build', 'build_request', 'id')]:
        value = state.get(key)
        if not isinstance(value, dict) or not isinstance(value.get(identity), str):
            continue
        build = value.get('build_id')
        # A background completion belongs to its initiating account, even if
        # Electron has since refreshed/switched the current login.
        identity_digest = content_digest(value[identity])
        affinity = box.setdefault('actor_affinity', {})
        if affinity.get(stream, {}).get('identity') != identity_digest:
            affinity[stream] = {'identity': identity_digest, 'scope': scope, 'credential': credential}
        record(state, stream, {'identity_digest': content_digest(value[identity]),
            'status': _status(value.get('status')),
            'build_id': build if isinstance(build, str) and _IDENTITY.fullmatch(build) else None},
            scope=affinity[stream]['scope'], credential=affinity[stream].get('credential'))
    references = state.get('references') or []
    if references or 'inputs' in box.get('latest_observations', {}):
        # Names, local paths, URLs, user prompts and media bytes stay in source.
        inputs = [{k: ref.get(k) for k in ('id', 'role', 'sha256')} for ref in references]
        inputs.sort(key=content_digest)
        record(state, 'inputs', {'identity_digest': content_digest(inputs), 'status': 'observed',
            'reference_count': len(inputs), 'reference_present': any(r.get('role') == 'reference' for r in references)}, scope=scope, credential=credential)
    operation = state.get('last_editor_operation')
    if operation:
        record(state, 'edit', {'identity_digest': content_digest(operation), 'status': 'committed'}, scope=scope, credential=credential)
    changed = state.pop('_accumulation_source_change', None)
    if changed is not None:
        record(state, 'source', changed, scope=scope, credential=credential)
    selected = state.get('selected_output')
    if isinstance(selected, dict) and selected.get('build') and selected.get('output'):
        record(state, 'result', {'identity_digest': content_digest({k: selected[k] for k in ('build', 'output')}),
                               'status': 'selected'}, scope=scope, credential=credential)


def status(state: dict[str, Any]) -> dict[str, Any]:
    box = state.get(KEY) or {}
    return {'source_work_id': box.get('source_work_id'), 'pending': len(box.get('pending', {})),
            'acknowledged': box.get('acknowledged', 0),
            'delivery': 'pending' if box.get('pending') else 'idle',
            'last_delivery_error': box.get('last_delivery_error')}


def deliver(workspace: Any, project_id: str,
            send: Callable[[AccumulationEvent], AccumulationReceipt], *, limit: int = 50) -> dict[str, Any]:
    """A trusted transport supplies authentication; no owner is taken from a DTO.

    The receiver must deduplicate event_id and reject same identity/different
    content. Delivery never launches extraction itself. Errors retain the queue.
    """
    from services.director_production.workspace import atomic_write, json_bytes
    if type(limit) is not int or not 1 <= limit <= 100:
        raise ValueError('Delivery batch must be between 1 and 100 events')
    with workspace.locked(project_id):
        initial = workspace.state(project_id)
        box = initial.get(KEY) or {}
        if any(box.get('pending_scopes', {}).values()):
            raise ValueError('Account-bound events require the verified TemplateSync transport')
        work_id = box.get('source_work_id')
        events = list(box.get('pending', {}).values())[:limit]
    for payload in events:
        try:
            event = AccumulationEvent.model_validate(payload)
            receipt = AccumulationReceipt.model_validate(send(event))
            if receipt.event_id != event.event_id:
                raise ValueError('Receipt does not acknowledge the sent event')
        except (OSError, ValueError, RuntimeError):
            # No upstream URL/response/error prose is copied into the project.
            with workspace.locked(project_id):
                state = workspace.state(project_id)
                box = state.get(KEY) or {}
                if box.get('source_work_id') == work_id:
                    box['last_delivery_error'] = 'delivery_unconfirmed'
                    atomic_write(workspace.record_path(project_id), json_bytes(state))
            break
        with workspace.locked(project_id):
            state = workspace.state(project_id)
            box = state.get(KEY) or {}
            if box.get('source_work_id') != work_id:
                break
            if box['pending'].get(event.event_id) != payload:
                continue  # Another worker acknowledged it; don't double-count.
            del box['pending'][event.event_id]
            box.get('pending_scopes', {}).pop(event.event_id, None)
            box.get('pending_credentials', {}).pop(event.event_id, None)
            box['acknowledged'] += 1
            box['last_receipt'] = receipt.model_dump(mode='json')
            box.pop('last_delivery_error', None)
            atomic_write(workspace.record_path(project_id), json_bytes(state))
    with workspace.locked(project_id):
        return status(workspace.state(project_id))
