import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\canvas_agent\app\web-manifest.json'
j=json.load(open(p,encoding='utf-8'))
print('top keys:', list(j)[:25] if isinstance(j,dict) else len(j))
print(json.dumps(j, ensure_ascii=False)[:1800])
