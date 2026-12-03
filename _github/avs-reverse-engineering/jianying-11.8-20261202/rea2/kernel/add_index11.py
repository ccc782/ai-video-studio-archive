p=r'C:\AI Video Studio工程参考\jianying_rea2\README.md'
t=open(p,encoding='utf-8').read()
row='| `MATERIAL-SYSTEM.md` | **素材体系全图**：四平台/类型/版权分层、接口协议（分页+签名URL+md5）、资源ID体系、素材包三层格式、本地 625 包库存 | 10 KB |\n| `MATERIAL-INVENTORY.csv` | 本地 625 个素材包全量清单（resource_id/文件数/大小/名称/类型）| — |\n'
anchor='| `render\\RENDER-PIPELINE.md`'
if 'MATERIAL-SYSTEM.md' not in t and anchor in t:
    t=t.replace(anchor, row+anchor, 1)
open(p,'w',encoding='utf-8').write(t)
print('ok')
