import os, io, re
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\canvas_agent\app'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ball-keywords.txt'
kw=['粗剪素材','上下分屏','分屏','B-roll','b-roll','替换元素','消除元素','换背景','智能美颜','超清画质','抖音视频搜索','轨道整理','批量切片','素材推荐','整理片段','素材筛选','智能初剪','口播做解说','写解说','按脚本','字幕改写','多版本','图片生成','视频生成','视频编辑','今天想创作']
w=io.open(out,'w',encoding='utf-8')
files=[]
for dp,dn,fn in os.walk(base):
    for f in fn:
        if f.endswith('.js'): files.append(os.path.join(dp,f))
w.write(f'扫描 {len(files)} 个 js\n')
found={}
for p in files:
    try: b=open(p,'rb').read()
    except: continue
    for k in kw:
        kb=k.encode('utf-8')
        idx=b.find(kb)
        if idx>=0:
            found.setdefault(k,[]).append((os.path.basename(p), b.count(kb)))
for k in kw:
    if k in found:
        tot=sum(c for _,c in found[k])
        w.write(f'\n== {k}  (总 {tot} 次, {len(found[k])} 文件)\n')
        for n,c in found[k][:4]: w.write(f'   {n}  x{c}\n')
    else:
        w.write(f'\n== {k}  未命中\n')
w.close()
print('ok')
