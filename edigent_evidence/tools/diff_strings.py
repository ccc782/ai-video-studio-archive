import re, sys, json

KEY = re.compile(r'(api/|http|edigent|claude|anthropic|token|layer|track|sfx|matte|subtitle|export|replay|agent|prompt|花字|字幕|音效|抠像|导出|剪辑|时间线|预览|素材|视频|台词|包装|图层|用户|参考|片段|转场|镜头|为什么|因为|\.py|\.js|\.json|\.onnx|/v\d)')

def extract(path):
    data = open(path, 'rb').read()
    out = set()
    for m in re.finditer(rb'[ -~]{6,}', data):
        s = m.group().decode('ascii', 'ignore')
        if len(s) >= 6 and KEY.search(s):
            out.add(s)
    # 中文串（UTF-8）
    for m in re.finditer(rb'(?:[\xe4-\xe9][\x80-\xbf]{2}){2,}', data):
        try:
            s = m.group().decode('utf-8')
            if len(s) >= 2:
                out.add(s)
        except UnicodeDecodeError:
            pass
    return out

a = extract(sys.argv[1]); b = extract(sys.argv[2])
new = sorted(b - a); gone = sorted(a - b)
json.dump({'v100': len(a), 'v103': len(b), 'added': len(new), 'removed': len(gone),
           'added_strings': new, 'removed_strings': gone},
          open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"v100={len(a)} v103={len(b)} added={len(new)} removed={len(gone)}")
print("--- 新增语义字符串 ---")
for s in new: print(s[:300])
print("--- 消失的语义字符串 ---")
for s in gone[:60]: print(s[:300])
