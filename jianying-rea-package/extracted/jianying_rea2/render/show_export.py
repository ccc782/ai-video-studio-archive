import io, re
p=r'C:\AI Video Studio工程参考\jianying_rea2\render\EXPORT-PARAMS.md'
t=open(p,encoding='utf-8').read()
# 只挑有实际含义的行（含数字/驼峰/参数名）
keys=['gop','keyint','crf','qp','preset','profile','level','bitrate','rc_','two_pass','maxrate','bufsize','nvenc','qsv','amf','tune','refs','bframe']
lines=[l for l in t.split('\n') if any(k in l.lower() for k in keys)]
print('命中行数', len(lines))
print('\n'.join(lines[:45]))
