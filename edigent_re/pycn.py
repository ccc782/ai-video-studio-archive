import marshal,re,sys,glob,os
for p in glob.glob(r'C:\AI\engine\*.pyc'):
    c=marshal.loads(open(p,'rb').read()[16:])
    print('\n==========',os.path.basename(p),'==========')
    def walk(c,d=0):
        for x in c.co_consts:
            if isinstance(x,str) and re.search(r'[\u4e00-\u9fff]',x):
                t=x.replace('\n','\\n')
                print('  '*d+c.co_name+':',t[:900])
            elif hasattr(x,'co_consts'): walk(x,d+1)
    walk(c)
