# -*- coding: utf-8 -*-
"""把题库内联进单文件 HTML，双击即用，无需服务器"""
import json, os, re

BASE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(BASE, 'web')

html = open(os.path.join(WEB, 'index.html'), encoding='utf-8').read()
css = open(os.path.join(WEB, 'style.css'), encoding='utf-8').read()
js = open(os.path.join(WEB, 'app.js'), encoding='utf-8').read()
bank = open(os.path.join(WEB, 'bank.js'), encoding='utf-8').read()

html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '\n</style>')
html = html.replace('<script src="bank.js"></script>', '<script>\n' + bank + '\n</script>')
html = html.replace('<script src="app.js"></script>', '<script>\n' + js + '\n</script>')

out = os.path.join(BASE, '驾考刷题.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)

print(f'已生成单文件: {out}')
print(f'体积 {os.path.getsize(out)/1024/1024:.2f} MB')
print(f'含 {len(html)} 字符')
