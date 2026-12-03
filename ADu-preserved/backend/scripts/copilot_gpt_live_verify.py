"""One authorized GPT timeline request through the existing authenticated route.

No credentials are discovered from files/keychains, no quota gate is replaced,
and no provider is called directly. ADUDIR_AUTH_TOKEN is used only in memory.
The output contains an isolated synthetic fixture and credential-free receipts.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

import requests


_REPO = Path(__file__).resolve().parents[2]
_VERIFY = _REPO / 'frontend/views/finishing/editor/timeline-ops-verify.mjs'
if __package__ in (None, ''):
    sys.path.insert(0, str(_REPO / 'backend'))
from services.llm_service.model_policy import EXECUTION_MODEL


def local_server(value: str) -> str:
    parsed = urlsplit(value)
    if (parsed.scheme != 'http' or parsed.hostname not in {'127.0.0.1', 'localhost', '::1'}
            or parsed.username or parsed.password or parsed.query or parsed.fragment
            or parsed.path not in {'', '/'}):
        raise ValueError('Use the existing loopback backend origin, without credentials or paths.')
    return value.rstrip('/')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--server', default='')
    parser.add_argument('--node', default='node')
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--model', default=EXECUTION_MODEL)
    args = parser.parse_args()
    if not args.model.startswith('gpt-') or args.model.startswith('gpt-image-'):
        parser.error('A GPT conversation model is required.')
    record: dict = {'model': args.model, 'provider': 'chatgpt', 'maxRequests': 1,
                    'providerDirectCalls': 0, 'quotaGate': 'existing /api/timeline/chat unchanged',
                    'credentialPresence': {name: bool(os.environ.get(name)) for name in (
                        'CHATGPT_PROXY_API_KEY', 'ADUDIR_USER_ACCESS_TOKEN', 'ADMIN_SERVICE_TOKEN', 'ADUDIR_AUTH_TOKEN')}}
    started = time.monotonic()
    try:
        if not args.server or not os.environ.get('ADUDIR_AUTH_TOKEN'):
            record.update(status='blocked', classification='existing-authenticated-backend-unavailable',
                          networkRequests=0)
        else:
            base = local_server(args.server)
            dumped = subprocess.run([args.node, '--experimental-strip-types', str(_VERIFY), '--dump-json'], cwd=_REPO,
                                    capture_output=True, text=True, check=True)
            fixture = json.loads(dumped.stdout)
            catalog = [item for item in fixture['ops_catalog'] if item['name'] == 'setClipProps']
            if not catalog:
                raise ValueError('The current executor does not expose setClipProps.')
            body = {'messages': [{'role': 'user', 'content': '只把视频片段 v1 静音，不修改其它片段或属性。请给出可应用的 timeline-ops，不调用任何生成或分析管线。'}],
                    'description': fixture['description'], 'lint': [], 'selection': ['v1'],
                    'ops_catalog': catalog, 'actions_catalog': [], 'model': args.model, 'llm_provider': 'chatgpt'}
            record.update(networkRequests=1, request=body, fixture=fixture['state'])
            with requests.Session() as client:
                client.trust_env = False  # Loopback must not forward the local auth token through an HTTP proxy.
                response = client.post(base + '/api/timeline/chat', json=body,
                                       headers={'Authorization': 'Bearer ' + os.environ['ADUDIR_AUTH_TOKEN']}, timeout=(10, 210))
            record['httpStatus'] = response.status_code
            if response.status_code != 200:
                # Arbitrary provider errors may contain request headers. Keep the code/class only.
                record.update(status='failed', classification='auth-or-login' if response.status_code in {401, 403} else
                              'quota' if response.status_code == 402 else 'route-error')
            else:
                result = response.json()
                record['response'] = result
                ops = result.get('ops', [])
                semantic = bool(ops) and not result.get('invalid_ops') and not result.get('actions') and all(
                    op.get('name') == 'setClipProps' and op.get('params') == {'clipIds': ['v1'], 'props': {'muted': True}} for op in ops)
                with tempfile.TemporaryDirectory(prefix='adudir-gpt-ops-') as temporary:
                    state = Path(temporary) / 'state.json'; edits = Path(temporary) / 'ops.json'
                    state.write_text(json.dumps(fixture['state'])); edits.write_text(json.dumps(ops))
                    applied = subprocess.run([args.node, '--experimental-strip-types', str(_VERIFY), str(state), str(edits)], cwd=_REPO,
                                             capture_output=True, text=True)
                    record['executor'] = {'exitCode': applied.returncode, 'output': applied.stdout,
                                          'hasRealMutation': '(no-op)' not in applied.stdout and 'applied' in applied.stdout}
                passed = semantic and applied.returncode == 0 and record['executor']['hasRealMutation']
                record.update(status='passed' if passed else 'failed', classification='valid-applied-ops' if passed else 'invalid-or-unapplied-ops')
    except Exception as exc:
        # Deliberately omit exception text: transports can include Authorization/URLs.
        record.update(status='failed', classification='diagnostic-error', errorType=type(exc).__name__)
    record['elapsedSeconds'] = round(time.monotonic() - started, 3)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(record, ensure_ascii=False, indent=2))
    print(json.dumps({key: record[key] for key in ('status', 'classification', 'elapsedSeconds')}))
    return 0 if record['status'] == 'passed' else 2 if record['status'] == 'blocked' else 1


if __name__ == '__main__':
    raise SystemExit(main())
