import json,os,subprocess,tempfile,sys
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
CLI=r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
W=os.path.dirname(os.path.abspath(__file__))
def go(payload,env=None):
    fd,p=tempfile.mkstemp(suffix=".json",dir=W); os.close(fd)
    open(p,"w",encoding="utf-8").write(json.dumps(payload,ensure_ascii=False))
    e=os.environ.copy(); e["JIANYING_AGENT_RUNTIME_TOKEN"]="t"
    if env: e.update(env)
    r=subprocess.run([CLI,"draft","fetch-feishu-doc","--input",p],capture_output=True,encoding="utf-8",errors="replace",env=e)
    os.unlink(p); return r.stdout.strip()
U="https://abc.feishu.cn/docx/ABCDEFG123"
for k in ["materialSource","source","form","content","url","docUrl","documentUrl","feishuUrl","input"]:
    print(k,"->",go({k:U})[:200])
print("env JY_AGENT_LYRA_DRAFT_REF ->",go({}, {"JY_AGENT_LYRA_DRAFT_REF":U})[:200])
for k in ["materialSource","source","form"]:
    print("obj",k,"->",go({k:{"url":U,"type":"feishu_doc"}})[:200])
