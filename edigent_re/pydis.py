import marshal, dis, sys, pathlib
p = sys.argv[1]; data = open(p,'rb').read(); code = marshal.loads(data[16:])
out = p + '.dis'
with open(out,'w',encoding='utf-8') as f:
    f.write('FILE: '+p+'\n')
    def walk(c, d=0):
        f.write('\n'+'  '*d+'CODE '+c.co_name+' args='+str(c.co_varnames[:c.co_argcount])+' file='+c.co_filename+'\n')
        f.write('  '*d+'CONSTS: '+repr([x for x in c.co_consts if not hasattr(x,'co_code')])[:4000]+'\n')
        f.write('  '*d+'NAMES: '+repr(c.co_names)+'\n')
        for x in c.co_consts:
            if hasattr(x,'co_code'): walk(x, d+1)
    walk(code)
    dis.dis(code, file=f)
print(out)
