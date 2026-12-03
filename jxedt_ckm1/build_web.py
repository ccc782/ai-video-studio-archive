# -*- coding: utf-8 -*-
"""生成刷题网站用的精简体数据 bank_web.json（去掉冗余字段，压缩体积）"""
import json, os, re

BASE = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(os.path.join(BASE, 'bank_full.json'), encoding='utf-8'))
qs = data['questions']

# 章节名映射（依据题库内实际出现的 chapterid 及其题目内容归纳）
CH = {
    '1': '驾驶证申领与使用', '2': '交通信号与标志标线', '3': '道路交通安全法基础',
    '4': '道路通行条件与通行规定', '5': '大型中型载客汽车专项', '6': '载货汽车专项',
    '7': '违法行为与法律责任', '8': '特殊道路与天气行驶', '9': '地方交通限行',
    '10': '道路运输经营管理',
    '1001': '货运驾驶员职业道德', '1002': '货运安全驾驶意识', '1003': '货运应急处置',
    '1004': '货运车辆维护', '1005': '道路货物运输法规',
    '1101': '客运驾驶员职业道德', '1102': '客运安全驾驶意识', '1103': '客运应急处置',
    '1104': '客运车辆维护', '1105': '道路旅客运输法规',
    '1301': '教练员职责', '1302': '机动车驾驶培训法规', '1303': '道路运输经营规范',
    '1304': '安全意识与事故原因', '1305': '学员心理与教学', '1306': '驾驶员培训教学大纲',
    '1307': '规范化教学', '1308': '教学组织', '1309': '教案编写',
    '13010': '碰撞事故类型', '13011': '汽车构造', '13012': '车辆维修制度',
    '13013': '车辆安全检视', '13014': '汽车环保', '13015': '夜间行车',
    '13016': '险情处置', '13017': '事故现场急救', '13018': '礼让行人',
    '1409': '出租汽车资格证', '201405': '道路运输管理主体', '201406': '经营性道路运输车辆',
    '201407': '离合器', '201408': '转向轮', '7000': '轮式专用机械车',
}

# C1 科目一核心章节（其余为货运/客运/教练员等从业资格内容）
CORE = {'1', '2', '3', '4', '5', '6', '7', '8', '9', '1302', '13018'}

def clean_text(s):
    if not isinstance(s, str):
        return ''
    s = s.replace('\u00a0', ' ').replace('\\\\', '\\')
    s = re.sub(r'\s+', ' ', s)
    return s.strip()

out = []
for it in qs:
    q = clean_text(it.get('question', ''))
    if not q:
        continue
    opts = []
    for i in range(1, 5):
        t = clean_text(it.get(f'an{i}', ''))
        if t:
            opts.append(t)
    if len(opts) < 2:
        continue
    ans = str(it.get('answertrue', '')).strip()
    # 多选题用逗号分隔，单选就一个数字
    ans_idx = []
    for ch in re.findall(r'\d', ans):
        v = int(ch) - 1
        if 0 <= v < len(opts):
            ans_idx.append(v)
    if not ans_idx:
        continue
    ch = str(it.get('chapterid', ''))
    out.append({
        'id': int(it['id']),
        'q': q,
        'o': opts,
        'a': ans_idx,
        't': int(it.get('type', 1)) if str(it.get('type', '1')).isdigit() else 1,
        'ch': ch,
        'img': clean_text(it.get('imageurl', '')),
        'ex': clean_text(it.get('explain', '')),
        'sk': clean_text(it.get('skillFull') or it.get('skillInfo', '')),
        'skt': it.get('skillType', ''),
        'core': ch in CORE,
        'fix': it.get('legalFix'),
        # 考友互动只留前 6 条，压缩体积
        'cm': [
            {'u': clean_text(c.get('u', '')), 'c': clean_text(c.get('c', ''))}
            for c in (it.get('comments') or [])[:6]
            if clean_text(c.get('c', ''))
        ],
    })

chapters = {}
for x in out:
    chapters.setdefault(x['ch'], 0)
    chapters[x['ch']] += 1

meta = {
    'source': 'https://mnks.jxedt.com/ckm1/sxlx/',
    'lawVersion': data['meta'].get('lawVersion', ''),
    'mnemonic': data['meta'].get('mnemonic', ''),
    'scoreTable': data['meta'].get('scoreTable', []),
    'penaltyTable': data['meta'].get('penaltyTable', []),
    'revokeTable': data['meta'].get('revokeTable', []),
    'visibility': data['meta'].get('visibility', []),
    'limits': data['meta'].get('limits', {}),
    'chapters': [{'id': k, 'name': CH.get(k, '第' + k + '章'), 'count': v, 'core': k in CORE}
                 for k, v in sorted(chapters.items(), key=lambda x: (not (x[0] in CORE), -x[1]))],
    'total': len(out),
    'coreCount': sum(1 for x in out if x['core']),
    'legalFixes': data['meta'].get('legalFixes', []),
}

with open(os.path.join(BASE, 'bank_web.json'), 'w', encoding='utf-8') as f:
    json.dump({'meta': meta, 'questions': out}, f, ensure_ascii=False, separators=(',', ':'))

size = os.path.getsize(os.path.join(BASE, 'bank_web.json'))
print(f'输出 {len(out)} 题, {size/1024/1024:.2f} MB')
print(f'核心章节题量 {meta["coreCount"]}')
print('章节:', [(c['id'], c['name'], c['count'], c['core']) for c in meta['chapters'][:14]])
print('技巧缺失:', sum(1 for x in out if not x['sk']))
print('带图:', sum(1 for x in out if x['img']))
print('有互动:', sum(1 for x in out if x['cm']))
