# -*- coding: utf-8 -*-
"""科目四题库爬取（纯题库，评论可选）"""
import json, os, sys, time
import urllib.request, concurrent.futures as cf

BASE = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
REF = 'https://m.jxedt.com/mnks/ckm4/sxlx/'


def fetch(url, timeout=15):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Referer': REF})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', errors='replace')


def get_q(qid):
    for _ in range(2):
        try:
            t = fetch(f'https://m.jxedt.com/mnksnew/g.asp?id={qid}')
            if '$question.id' in t or '"question":"$' in t:
                return None
            o = json.loads(t)
            return o if o.get('question') else None
        except Exception:
            time.sleep(0.2)
    return None


def main():
    ids = [int(x) for x in open(os.path.join(BASE, 'k4_ids.txt'), encoding='utf-8').read().strip().split(',') if x.strip()]
    print(f'待抓 {len(ids)} 题', flush=True)
    res = {}
    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        futs = {ex.submit(get_q, i): i for i in ids}
        n = 0
        for f in cf.as_completed(futs):
            i = futs[f]
            try:
                r = f.result()
                if r:
                    res[i] = r
            except Exception:
                pass
            n += 1
            if n % 200 == 0:
                print(f'  {n}/{len(ids)} 已收 {len(res)}', flush=True)
    print(f'收齐 {len(res)} 题', flush=True)
    out = [res[i] for i in sorted(res)]
    meta = {
        'source': 'https://m.jxedt.com/mnks/ckm4/sxlx/',
        'subject': 4,
        'subjectName': '科目四 安全文明驾驶常识',
        'crawledAt': time.strftime('%Y-%m-%d %H:%M:%S'),
        'totalQuestions': len(out),
        'questionsWithComments': 0,
        'totalComments': 0,
    }
    p = os.path.join(BASE, 'k4_raw.json')
    with open(p, 'w', encoding='utf-8') as f:
        json.dump({'meta': meta, 'questions': out}, f, ensure_ascii=False, separators=(',', ':'))
    print('已写 k4_raw.json', round(os.path.getsize(p) / 1024 / 1024, 2), 'MB')


if __name__ == '__main__':
    main()
