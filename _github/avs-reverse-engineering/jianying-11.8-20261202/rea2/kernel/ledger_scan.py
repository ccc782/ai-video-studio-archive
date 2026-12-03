import sqlite3, os, io, glob
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ledger-scan.md'
w=io.open(out,'w',encoding='utf-8')
dbs=[]
for dp,dn,fn in os.walk(base):
    for f in fn:
        if f in ('agent_adoption_ledger.db','deepagent.db'):
            dbs.append(os.path.join(dp,f))
for p in dbs:
    rel=p.replace(base+'\\','')
    w.write('\n## '+rel+'  %d B\n' % os.path.getsize(p))
    try:
        con=sqlite3.connect('file:%s?mode=ro'%p.replace('\\','/'), uri=True)
        cur=con.cursor()
        tabs=[r[0] for r in cur.execute("select name from sqlite_master where type='table'")]
        w.write('tables: '+', '.join(tabs)+'\n')
        for t in tabs:
            n=cur.execute('select count(*) from "%s"'%t).fetchone()[0]
            w.write('  %-38s %d\n' % (t,n))
        con.close()
    except Exception as e:
        w.write('  NOT SQLITE: %s\n' % str(e)[:80])
w.close()
print(open(out,encoding='utf-8').read()[:2500])
