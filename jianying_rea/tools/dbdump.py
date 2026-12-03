#!/usr/bin/env python3
"""List SQLite tables/columns, or dump rows of one table (bounded)."""
import sqlite3, sys, json

def main():
    path = sys.argv[1]
    table = sys.argv[2] if len(sys.argv) > 2 else None
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 20
    con = sqlite3.connect(f'file:{path}?mode=ro', uri=True)
    cur = con.cursor()
    if not table:
        for (name, sql) in cur.execute(
                "select name, sql from sqlite_master where type='table' order by name"):
            print(f'=== {name}')
            print(sql)
            try:
                n = cur.execute(f'select count(*) from "{name}"').fetchone()[0]
                print(f'-- rows: {n}')
            except Exception as e:
                print(f'-- rows: error {e}')
    else:
        cur.execute(f'select * from "{table}" limit {limit}')
        cols = [d[0] for d in cur.description]
        print('\t'.join(cols))
        for row in cur.fetchall():
            print('\t'.join('' if v is None else str(v)[:400] for v in row))

if __name__ == '__main__':
    main()