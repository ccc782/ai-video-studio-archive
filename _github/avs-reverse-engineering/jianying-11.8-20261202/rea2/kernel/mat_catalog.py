import os, io, csv, collections
lib=r'C:\AI Video Studio工程参考\jianying_rea2\materials'
cache=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\effect'
def scan(base):
    out={}
    if not os.path.isdir(base): return out
    for rid in sorted(os.listdir(base)):
        p=os.path.join(base,rid)
        if not os.path.isdir(p) or rid in ('model',): continue
        n=0; tot=0; feats=set(); thumb=None; has_audio=False
        for dp,dn,fn in os.walk(p):
            for f in fn:
                fp=os.path.join(dp,f)
                try: s=os.path.getsize(fp)
                except: continue
                n+=1; tot+=s
                low=f.lower()
                if low.endswith('.mp3') or low.endswith('.wav'): has_audio=True
                if low.endswith('.png') and thumb is None: thumb=fp
                if f in ('sticker.config','main.scene','algorithmConfig.json','LuaRTTI.MarkGen.lua','effect_required_files.tag'): feats.add(f)
        if 'AmazingAuto_out' in os.listdir(p) or any('AmazingAuto_out' in d for d in os.listdir(p)): feats.add('AmazingAuto_out')
        out[rid]=(n,tot,feats,has_audio,thumb)
    return out
a=scan(lib); b=scan(cache)
print('下载库: %d 包 / %d 文件 / %.1f MB' % (len(a), sum(v[0] for v in a.values()), sum(v[1] for v in a.values())/1048576))
print('本地缓存: %d 包 / %d 文件 / %.1f MB' % (len(b), sum(v[0] for v in b.values()), sum(v[1] for v in b.values())/1048576))
print('重叠 ID: %d' % len(set(a)&set(b)))
# 分类
def cls(feats, has_audio):
    if has_audio and 'main.scene' in feats: return '音效/带声特效'
    if 'AmazingAuto_out' in feats: return '模板/自动'
    if 'sticker.config' in feats and 'main.scene' not in feats: return '贴纸'
    if 'main.scene' in feats: return '场景特效'
    return '其它'
cnt=collections.Counter()
rows=[]
for src,name in ((a,'downloaded'),(b,'cache')):
    for rid,(n,tot,feats,au,thumb) in src.items():
        c=cls(feats,au); cnt[(name,c)]+=1
        rows.append((name,rid,c,n,round(tot/1024,1),thumb or ''))
print('\n分类:')
for (name,c),v in sorted(cnt.items()): print('  %-11s %-12s %d' % (name,c,v))
outcsv=r'C:\AI Video Studio工程参考\jianying_rea2\MATERIAL-CATALOG.csv'
with io.open(outcsv,'w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f); w.writerow(['source','resource_id','category','files','KB','thumb'])
    for r in sorted(rows, key=lambda x:(x[0],x[2],-x[4])): w.writerow(r)
print('\n目录已写:', outcsv, os.path.getsize(outcsv), 'B,', len(rows), '行')
