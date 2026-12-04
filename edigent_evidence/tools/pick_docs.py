import json
d=json.load(open(r'C:\AI Video Studio工程参考\edigent_evidence\module_docs.json',encoding='utf-8'))
f=open(r'C:\AI Video Studio工程参考\edigent_evidence\新模块说明.txt','w',encoding='utf-8')
for x in d:
    if x['module'] in ('cutsnap.pyc','mediafx.pyc','userpy.pyc','export.pyc','replay_sfx.pyc'):
        f.write('=== '+x['module']+' ===\n'+x['doc']+'\n\n')
f.close(); print('ok')
