import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\agent_runtime_env\env-manifest.json'
j=json.load(open(p,encoding='utf-8'))
def walk(o,pre='',depth=0):
    if depth>1: return
    if isinstance(o,dict):
        for k,v in o.items():
            t=type(v).__name__
            n=len(v) if isinstance(v,(list,dict,str)) else v
            print(f'{pre}{k}: {t}({n})')
            if isinstance(v,dict) and depth<1: walk(v,pre+'  ',depth+1)
walk(j)
