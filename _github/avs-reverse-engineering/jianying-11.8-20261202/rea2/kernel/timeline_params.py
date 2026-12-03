import os, re, io
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\timeline-params.md'
w=io.open(out,'w',encoding='utf-8')
# 1) k* 常量名（TimeLine 渲染参数）
seg=b[0x09847000:0x09849000]
ks=sorted(set(m.group().decode() for m in re.finditer(rb'k[A-Z][A-Za-z0-9]{2,40}', seg)))
w.write('# 时间线渲染参数常量名（从 metaobject 字符串表提取）\n\n共 %d 个：\n\n```\n' % len(ks))
for k in ks: w.write(k+'\n')
w.write('```\n')
# 2) 工具栏动作 key
seg2=b[0x09ed2000:0x09ed2800]
acts=sorted(set(m.group().decode() for m in re.finditer(rb'[a-z][A-Za-z0-9]{2,30}', seg2)))
w.write('\n# 工具栏/交互动作 key\n\n```\n' + ' '.join(acts[:200]) + '\n```\n')
# 3) 吸附相关全部标识符
ads=sorted(set(m.group().decode() for m in re.finditer(rb'[A-Za-z_][A-Za-z0-9_]{3,50}', b) if b'Adsorb' in m.group() or b'adsorb' in m.group()))
w.write('\n# 所有含 Adsorb 的标识符（%d）\n\n```\n' % len(ads))
for a in ads: w.write(a+'\n')
w.write('```\n')
# 4) 磁吸按钮资源
svgs=sorted(set(m.group().decode() for m in re.finditer(rb'qrc:/TimeLine/resources/[A-Za-z0-9_/\.\-]{3,80}', b)))
w.write('\n# TimeLine 资源（图标/图片，%d）\n\n```\n' % len(svgs))
for s in svgs[:120]: w.write(s+'\n')
w.write('```\n')
w.close()
print('k* =', len(ks), '| adsorb ids =', len(ads), '| timeline resources =', len(svgs))
print('\nk* 前 25:', ks[:25])
print('\n吸附标识符:', ads[:25])
