import marshal, os, json, sys

ENGINE = r'C:\AI\engine'
out = []
for name in sorted(os.listdir(ENGINE)):
    if not name.endswith('.pyc'):
        continue
    p = os.path.join(ENGINE, name)
    code = marshal.loads(open(p, 'rb').read()[16:])
    doc = code.co_consts[0] if code.co_consts and isinstance(code.co_consts[0], str) else ''
    out.append({'module': name, 'doc': doc.strip(), 'code_objects': sum(1 for _ in [code])})

json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for item in out:
    print('===', item['module'], '===')
    print(item['doc'][:800])
    print()
