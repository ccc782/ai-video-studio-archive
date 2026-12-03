import os, struct
root=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
# 1) 有没有 pdb / 调试符号文件
pdbs=[]
for dp,dn,fn in os.walk(root):
    for f in fn:
        if f.lower().endswith(('.pdb','.dbg','.map','.ilk')): pdbs.append(os.path.join(dp,f))
print('调试文件:', len(pdbs), pdbs[:5])

# 2) PE 里是否残留 RSDS 调试目录（CodeView 路径）
def has_rsds(p):
    try:
        b=open(p,'rb').read(1024*1024*2)
    except: return None
    return b.count(b'RSDS')
for n in ['VECreator.dll','cccrator.dll','cccreator.dll','lens.dll','videoeditor.dll','JianyingPro.exe']:
    p=os.path.join(root,n)
    if os.path.exists(p):
        b=open(p,'rb').read()
        print(f'{n:20s} RSDS={b.count(b"RSDS"):3d}  PGU/PDB-path={b.count(b".pdb"):2d}')
