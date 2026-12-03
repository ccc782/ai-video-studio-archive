import marshal,re,os,io
dst=open(r'C:\AI Video Studio工程参考\edigent_re\py_中文常量.txt','w',encoding='utf-8')
for p in os.listdir(r'C:\AI\engine'):
    if not p.endswith('.pyc'): continue
    c=marshal.loads(open(r'C:\AI\engine\\'+p,'rb').read()[16:])
    dst.write('\n========== '+p+' ==========\n')
    def walk(c,d=0):
        for x in c.co_consts:
            if isinstance(x,str) and re.search(r'[\u4e00-\u9fff]',x):
                dst.write('  '*d+c.co_name+': '+x.replace('\n','\\n')[:1200]+'\n')
            elif hasattr(x,'co_consts'): walk(x,d+1)
    walk(c)
dst.close()
print('done')
