from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',headless=True)
    page=b.new_page(viewport={'width':1700,'height':900})
    errs=[]; page.on('pageerror',lambda e: errs.append(str(e)))
    page.goto('file:///C:/AI%20Video%20Studio%E5%B7%A5%E7%A8%8B%E5%8F%82%E8%80%83/ai-replay/index.html')
    page.wait_for_timeout(500)
    for v,name in [(620,'mid'),(980,'end')]:
        page.eval_on_selector('#seek','(el,v)=>{el.value=v;el.dispatchEvent(new Event("input"))}',v)
        page.wait_for_timeout(200)
        page.locator('#cv').screenshot(path=rf'C:\AI Video Studio工程参考\ai-replay\{name}.png')
        print(name,page.locator('#clock').inner_text())
    print('errors:',errs)
    b.close()
