import json, io, os
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\canvas_agent\packaged-skills.json'
j=json.load(open(p,encoding='utf-8'))
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\packaged-skills.txt'
w=io.open(out,'w',encoding='utf-8')
w.write('schemaVersion: %s  技能数: %d\n' % (j.get('schemaVersion'), len(j.get('skills') or [])))
for s in j.get('skills') or []:
    w.write('\n- skillId: %s\n  name: %s\n  version: %s  status: %s  source: %s\n  aliases: %s\n  desc: %s\n' % (
      s.get('skillId'), s.get('name'), s.get('version'), s.get('status'), s.get('source'),
      ', '.join(s.get('aliases') or [])[:120], (s.get('description') or '')[:200]))
w.close()
print(open(out,encoding='utf-8').read()[:2500])
