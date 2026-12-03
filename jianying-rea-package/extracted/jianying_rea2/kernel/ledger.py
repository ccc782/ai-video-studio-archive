import sqlite3, io, os, json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\agent_adoption_ledger.db'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\ledger-dump.md'
w=io.open(out,'w',encoding='utf-8')
con=sqlite3.connect('file:%s?mode=ro'%p.replace('\\','/'), uri=True)
cur=con.cursor()
tabs=[r[0] for r in cur.execute("select name from sqlite_master where type='table'")]
w.write('# agent_adoption_ledger.db\n\ntables: '+', '.join(tabs)+'\n')
for t in tabs:
    try:
        n=cur.execute('select count(*) from "%s"'%t).fetchone()[0]
    except Exception as e:
        n='?'
    cols=[d[1] for d in cur.execute('PRAGMA table_info("%s")'%t)]
    w.write('\n## %s  rows=%s\ncols: %s\n' % (t,n,', '.join(cols)))
    if t=='card_candidates' and n:
        w.write('```\n')
        for row in cur.execute('select * from card_candidates limit 60'):
            w.write(json.dumps(row, ensure_ascii=False, default=str)[:400]+'\n')
        w.write('```\n')
con.close()
w.close()
print('tables:', tabs)
