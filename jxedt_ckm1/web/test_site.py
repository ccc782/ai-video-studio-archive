# -*- coding: utf-8 -*-
"""端到端验证刷题网站（稳健版）"""
import os
from playwright.sync_api import sync_playwright

WEB = os.path.dirname(os.path.abspath(__file__))
URL = 'http://127.0.0.1:8787/index.html'
SHOT = os.path.join(WEB, 'shots')
os.makedirs(SHOT, exist_ok=True)

def cur(page):
    return page.evaluate('()=>{const q=QMAP.get(curId());return {id:q.id,a:q.a,t:q.t,o:q.o.length,q:q.q.slice(0,36),sk:!!q.sk};}')

def answer(page, correct=True):
    q = cur(page)
    if correct:
        picks = list(q['a'])
    else:
        picks = [i for i in range(q['o']) if i not in q['a']][:1]
    for i in picks:
        page.locator('#qOptions .opt').nth(i).click()
        page.wait_for_timeout(200)
    page.wait_for_timeout(400)
    return q

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        page = b.new_page(viewport={'width': 420, 'height': 900}, device_scale_factor=2)
        errs = []
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
        page.on('dialog', lambda d: d.accept())

        page.goto(URL, wait_until='networkidle')
        page.wait_for_timeout(700)
        print('✅ 标题:', page.title())
        print('   首页:', page.locator('#homeStats').inner_text().replace('\n', ' '))
        page.screenshot(path=os.path.join(SHOT, '01_home.png'), full_page=True)

        page.click('[data-mode="new"]')
        page.wait_for_timeout(900)

        # ── 第1题 故意答错 ──
        q1 = answer(page, correct=False)
        print(f'✅ Q1 [{q1["id"]}] {q1["q"]}  → 答错')
        print('   反馈:', page.locator('#qFeedback').inner_text())
        print('   技巧已显示:', page.locator('#qSkill').is_visible(), '|', page.locator('#qSkillText').inner_text()[:60])
        page.screenshot(path=os.path.join(SHOT, '02_wrong.png'), full_page=True)

        st = page.evaluate('()=>({wrong:S.wrongIds.length,ok:Object.values(S.answered).filter(a=>a.ok).length,len:S.queue.length})')
        print('   错题库:', st['wrong'], '| 已答对:', st['ok'], '| 队列长度:', st['len'])

        page.click('#btnNext'); page.wait_for_timeout(450)

        # ── 第2题 答对 ──
        q2 = answer(page, correct=True)
        print(f'✅ Q2 [{q2["id"]}] {q2["q"]}  → 答对')
        print('   反馈:', page.locator('#qFeedback').inner_text())
        page.screenshot(path=os.path.join(SHOT, '03_right.png'), full_page=True)

        st2 = page.evaluate('()=>({wrong:S.wrongIds.length,ok:Object.values(S.answered).filter(a=>a.ok).length,len:S.queue.length})')
        print('   答对后: 错题库', st2['wrong'], '| 已答对', st2['ok'], '| 队列', st2['len'])

        # ── 验证未作答不能跳过（用 JS 触发，绕过按钮禁用）──
        page.click('#btnNext'); page.wait_for_timeout(400)
        before = page.evaluate('()=>S.pos')
        page.evaluate('()=>next()'); page.wait_for_timeout(300)
        print('   未作答点下一题提示:', page.locator('#qFeedback').inner_text())
        print('   仍停在当前题:', page.evaluate('()=>S.pos') == before)

        # ── 跳到末题完成本轮 ──
        page.evaluate('()=>{S.pos=S.queue.length-1;save();renderQuiz();}')
        page.wait_for_timeout(400)
        answer(page, correct=True)
        print('   末题按钮:', page.locator('#btnNext').inner_text())
        page.click('#btnNext'); page.wait_for_timeout(900)
        print('✅ 轮次弹窗出现:', page.locator('#modalRound').is_visible())
        print('   ', page.locator('#mrStats').inner_text().replace('\n', ' | '))
        page.screenshot(path=os.path.join(SHOT, '04_round_done.png'), full_page=True)

        page.click('#mrNext'); page.wait_for_timeout(900)
        print('✅ 进入:', page.locator('#roundTag').inner_text())
        page.screenshot(path=os.path.join(SHOT, '05_round2.png'), full_page=True)

        # ── 错题专项 ──
        page.click('#quizBack'); page.wait_for_timeout(500)
        page.click('[data-mode="wrong"]'); page.wait_for_timeout(800)
        print('✅ 错题专项:', page.evaluate('()=>S.mode'), '| 队列', page.evaluate('()=>S.queue.length'))
        page.screenshot(path=os.path.join(SHOT, '06_wrong_mode.png'), full_page=True)

        # ── 口诀表 ──
        page.click('#quizBack'); page.wait_for_timeout(500)
        page.click('#btnTable'); page.wait_for_timeout(700)
        print('✅ 口诀表项数:', page.locator('#tableView .tb-item').count())
        page.screenshot(path=os.path.join(SHOT, '07_table.png'), full_page=True)
        for tab in ['penalty', 'revoke', 'vis', 'limit']:
            page.click(f'[data-tab="{tab}"]'); page.wait_for_timeout(400)
            print(f'   {tab}: {page.locator("#tableView .tb-item").count()} 项')
        page.screenshot(path=os.path.join(SHOT, '08_table_penalty.png'), full_page=True)

        # ── 章节 ──
        page.click('[data-back]'); page.wait_for_timeout(400)
        page.click('[data-mode="chapter"]'); page.wait_for_timeout(600)
        print('✅ 章节数:', page.locator('.ch-card').count())
        page.screenshot(path=os.path.join(SHOT, '09_chapter.png'), full_page=True)
        page.locator('.ch-card').first.click(); page.wait_for_timeout(800)
        print('   进入章节练习:', page.evaluate('()=>S.mode'), '| 题量', page.evaluate('()=>S.queue.length'))

        # ── 统计 ──
        page.click('#quizBack'); page.wait_for_timeout(500)
        page.click('#btnStats'); page.wait_for_timeout(700)
        print('✅ 统计页 OK')
        page.screenshot(path=os.path.join(SHOT, '10_stats.png'), full_page=True)

        # ── 模拟考试 ──
        page.click('[data-back]'); page.wait_for_timeout(400)
        page.click('[data-mode="exam"]'); page.wait_for_timeout(900)
        print('✅ 模拟考试题量:', page.evaluate('()=>S.exam.ids.length'))
        answer(page, correct=True)
        print('   考试答完按钮:', page.locator('#btnNext').is_disabled())
        page.screenshot(path=os.path.join(SHOT, '11_exam.png'), full_page=True)

        print('\n控制台错误:', errs if errs else '无 ✅')
        b.close()

if __name__ == '__main__':
    main()
