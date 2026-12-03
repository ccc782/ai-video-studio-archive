"""Single source for template-exchange/v1 wire schemas and canonical digests.

Events are restricted provenance metadata, not public template payloads. An
authenticated receiver supplies the owner; callers cannot assert an owner or
approval in this contract. Observing a completed Build is not quality approval.
"""
from __future__ import annotations

import hashlib
import json
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]
Identity = Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$")]
SafeInteger = Annotated[int, Field(ge=0, le=9_007_199_254_740_991)]


def canonical_bytes(value: Any) -> bytes:
    """Unicode scalar key order, integer-only numbers, UTF-8, no whitespace.

    This explicitly versioned encoding is not advertised as RFC 8785. No
    normalization, floating-point coercion or omission of null is performed.
    """
    def check(item: Any) -> None:
        if item is None or type(item) is bool:
            return
        if type(item) is int and abs(item) <= 9_007_199_254_740_991:
            return
        if isinstance(item, str):
            item.encode('utf-8', errors='strict')
            return
        if isinstance(item, list):
            for child in item:
                check(child)
            return
        if isinstance(item, dict) and all(isinstance(key, str) for key in item):
            for key, child in item.items():
                check(key)
                check(child)
            return
        raise ValueError('Template exchange requires JSON scalar strings and safe integers, not floats')
    check(value)
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')


def content_digest(value: Any) -> str:
    return hashlib.sha256(canonical_bytes(value)).hexdigest()


class Contract(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True, frozen=True, revalidate_instances='always')


class Observation(Contract):
    # identity_digest refers to an existing operation/revision, never a new task.
    identity_digest: Digest
    status: Annotated[str, Field(pattern=r'^[a-z][a-z0-9_-]{0,63}$')]
    build_id: Identity | None = None
    source_digest: Digest | None = None
    selection_id: Digest | None = None
    reference_count: Annotated[int, Field(ge=0, le=1_000_000)] | None = None
    reference_present: bool | None = None


class AccumulationEvent(Contract):
    schema_version: Literal['adudir.template-accumulation/1'] = 'adudir.template-accumulation/1'
    event_id: Digest
    source_work_id: Annotated[str, Field(pattern=r'^[a-f0-9]{32}$')]
    sequence: Annotated[int, Field(ge=1, le=9_007_199_254_740_991)]
    observed_at_ms: SafeInteger
    source_revision: SafeInteger
    origin_client: Literal['desktop', 'mobile']
    stream: Literal['work', 'task', 'build', 'inputs', 'edit', 'result', 'source', 'evidence', 'cancel']
    observation: Observation
    observation_kind: Literal['snapshot', 'transition']

    @model_validator(mode='after')
    def verify_identity(self) -> AccumulationEvent:
        if self.event_id != content_digest(self.model_dump(mode='json', exclude={'event_id'})):
            raise ValueError('Accumulation event digest does not match its immutable payload')
        return self

    @classmethod
    def seal(cls, **values: Any) -> AccumulationEvent:
        # Normalize defaults and reject malformed fields before calculating ID.
        observation = Observation.model_validate(values['observation'])
        payload = {'schema_version': 'adudir.template-accumulation/1', **values,
                   'observation': observation.model_dump(mode='json')}
        return cls.model_validate({'event_id': content_digest(payload), **payload})


class AccumulationReceipt(Contract):
    schema_version: Literal['adudir.template-accumulation-receipt/1'] = 'adudir.template-accumulation-receipt/1'
    event_id: Digest
    receipt_id: Identity
    candidate_id: Identity | None = None
    disposition: Literal['recorded', 'replayed']


class DesktopIdentity(Contract):
    schema_version: Literal['adudir.template-identity/1'] = 'adudir.template-identity/1'
    subject: Annotated[str, Field(pattern=r'^user:[1-9][0-9]{0,18}$')]


WIRE_MODELS = {'accumulation-event': AccumulationEvent, 'accumulation-receipt': AccumulationReceipt,
               'desktop-identity': DesktopIdentity}
