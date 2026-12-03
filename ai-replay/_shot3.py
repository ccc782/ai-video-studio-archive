import re
from playwright.sync_api import sync_playwright
s=open(r'C:\AI Video Studio工程参考\ai-replay\anim.html',encoding='utf-8').read()
open(r'C:\AI Video Studio工程参考\ai-replay\_check2.js','w',encoding='utf-8').write(re.search(r'<script>(.*?)</script>',s,re.S).group(1))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',headless=True)
    page=b.new_page(viewport={'width':1700,'height':900})
    errs=[]; page.on('pageerror',lambda e: errs.append(str(e)))
    page.goto('file:///C:/AI%20Video%20Studio%E5%B7%A5%E7%A8%8B%E5%8F%82%E8%80%83/ai-replay/anim.html')
    page.wait_for_timeout(400)
    for v,name in [(310,'a1'),(560,'a2'),(880,'a3')]:
        page.eval_on_selector('#seek','(el,v)=>{el.value=v;el.dispatchEvent(new Event("input"))}',v)
        page.wait_for_timeout(120)
        page.locator('#cv').screenshot(path=rf'C:\AI Video Studio工程参考\ai-replay\{name}.png')
    print('errors:',errs,'clock:',page.locator('#clock').inner_text())
    b.close()
