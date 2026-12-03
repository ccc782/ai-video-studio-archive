# -*- coding: utf-8 -*-
"""修复 jxedt_ckm1_full.json 中的非法转义，输出干净的 bank_raw.json"""
import json, re, os

BASE = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(BASE, 'jxedt_ckm1_full.json')
raw = open(src, encoding='utf-8').read()
print('原始长度', len(raw))

# 定位非法转义
bad = []
for m in re.finditer(r'\\(.)', raw):
    c = m.group(1)
    if c not in '"\\/bfnrtu':
        bad.append((m.start(), c))
print('非法转义数', len(bad))
if bad:
    print('前10个:', [(p, repr(c)) for p, c in bad[:10]])
    # 把 \X 替换成 \\X （保留 X）
    out = []
    last = 0
    for pos, c in bad:
        out.append(raw[last:pos])
        out.append('\\\\' + c)
        last = pos + 2
    out.append(raw[last:])
    raw = ''.join(out)
    print('修复后长度', len(raw))

try:
    data = json.loads(raw)
except json.JSONDecodeError as e:
    print('仍失败:', e)
    # 更暴力的方案：用宽松解析
    raise

qs = data['questions']
print('题目数', len(qs))

# 逐题清洗字段
def clean(s):
    if not isinstance(s, str): return s
    s = s.replace('\r', ' ').replace('\n', ' ').replace('\t', ' ')
    s = re.sub(r'\s+', ' ', s)
    return s.strip()

kept = []
for it in qs:
    q = clean(it.get('question', ''))
    if not q or '$question' in q:
        continue
    it['question'] = q
    for k in ('skillInfo', 'explain', 'an1', 'an2', 'an3', 'an4', 'imageurl'):
        if k in it:
            it[k] = clean(it.get(k, ''))
    # 修掉结尾多了的句号
    if it.get('skillInfo'):
        it['skillInfo'] = re.sub(r'。{2,}$', '。', it['skillInfo']).strip()
    kept.append(it)
print('清洗后保留', len(kept))

data['questions'] = kept
data['meta']['totalQuestions'] = len(kept)
with open(os.path.join(BASE, 'bank_raw.json'), 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print('已输出 bank_raw.json', os.path.getsize(os.path.join(BASE, 'bank_raw.json')))
