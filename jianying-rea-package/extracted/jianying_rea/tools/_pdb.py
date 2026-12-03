import re, os
root=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
for n in ['VECreator.dll','videoeditor.dll','lens.dll','cccrator.dll']:
    p=os.path.join(root,n)
    if not os.path.exists(p): continue
    b=open(p,'rb').read()
    i=b.find(b'.pdb')
    print(f'{n}: pdb path -> {b[max(0,i-70):i+8]!r}')
    # 导出表符号数：用 rea 更准，这里只看是否大量装饰名
    nm=len(re.findall(rb'\?[A-Za-z_][A-Za-z0-9_@$?]{6,}', b))
    print(f'   MSVC 修饰名(?? 前缀) 命中: {nm}')
