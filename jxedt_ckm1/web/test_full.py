# -*- coding: utf-8 -*-
"""完整验证：双科目 + 四大训练模式 + 考试 + 口诀表"""
import os
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:8787/index.html'
SHOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
os.makedirs(SHOT, exist_ok=True)
OK, FAIL = [], []

def chk(name, cond, extra=''):
    (OK if cond else FAIL).append(name)
    print(('  ✅ ' if cond else '  ❌ ') + name + (('  ' + str(extra)) if extra else ''))

def cur(pg):
    return pg.evaluate('()=>{const q=curQ();return {id:q.id,a:q.a,o:q.o.length,t:q.t,q:q.q.slice(0,32),sk:!!q.sk};}')

def ans(pg, correct=True):
    q = cur(pg)
    picks = list(q['a']) if correct else [i for i in range(q['o']) if i not in q['a']][:1]
    for i in picks:
        pg.locator('#qOptions .opt').nth(i).click()
        pg.wait_for_timeout(180)
    pg.wait_for_timeout(320)
    return q

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        pg = b.new_page(viewport={'width': 430, 'height': 920}, device_scale_factor=2)
        errs = []
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.on('dialog', lambda d: d.accept())

        pg.goto(URL, wait_until='networkidle')
        pg.wait_for_timeout(900)

        print('\n【首页】')
        chk('页面加载', pg.title().startswith('驾考'))
        chk('科一题量显示', '8151' in pg.locator('#n1').inner_text(), pg.locator('#n1').inner_text())
        chk('科四题量显示', '1988' in pg.locator('#n4').inner_text(), pg.locator('#n4').inner_text())
        chk('六大模式入口', pg.locator('.mode-card').count() == 6, pg.locator('.mode-card').count())
        pg.screenshot(path=os.path.join(SHOT, 'h1_home.png'), full_page=True)

        print('\n【顺序训练】')
        pg.click('[data-mode="sequence"]'); pg.wait_for_timeout(900)
        st = pg.evaluate('()=>({mode:S.mode,n:S.queue.length,first:S.queue[0],sorted:S.queue.every((v,i,a)=>i===0||a[i-1]<v)})')
        chk('进入顺序训练', st['mode'] == 'sequence')
        chk('队列有序', st['sorted'], f"{st['n']} 题, 首题 {st['first']}")
        ans(pg, correct=False)
        chk('答错有反馈', '错误' in pg.locator('#qFeedback').inner_text())
        chk('显示技巧', pg.locator('#qSkill').is_visible())
        chk('技巧内容非空', len(pg.locator('#qSkillText').inner_text()) > 8)
        pg.screenshot(path=os.path.join(SHOT, 'h2_seq.png'), full_page=True)

        print('\n【随机训练】')
        pg.click('#quizBack'); pg.wait_for_timeout(500)
        pg.click('[data-mode="random"]'); pg.wait_for_timeout(900)
        st = pg.evaluate('()=>({mode:S.mode,round:S.round,n:S.queue.length})')
        chk('进入随机训练', st['mode'] == 'random')
        chk('第1轮', st['round'] == 1)
        q1 = ans(pg, correct=False)
        chk('答错入错题库', pg.evaluate('()=>S.wrongIds.length') >= 1)
        chk('错题登记待重考', pg.evaluate('()=>S.reqQueue.length') >= 1)
        pg.click('#btnNext'); pg.wait_for_timeout(450)
        q2 = ans(pg, correct=True)
        chk('答对记录', pg.evaluate('()=>Object.values(S.answered).filter(a=>a.ok).length') >= 1)
        chk('换题正常', cur(pg)['id'] != q1['id'])
        pg.screenshot(path=os.path.join(SHOT, 'h3_random.png'), full_page=True)

        print('\n【错题循环重考】')
        # 直接把 pos 跳到末尾，验证错题会被追加
        pg.evaluate('()=>{S.pos=S.queue.length-1;save();renderQuiz();}')
        pg.wait_for_timeout(350)
        len_before = pg.evaluate('()=>S.queue.length')
        if not pg.locator('#qOptions .opt.locked').count():
            ans(pg, correct=True)
        pg.click('#btnNext'); pg.wait_for_timeout(600)
        len_after = pg.evaluate('()=>S.queue.length')
        chk('到末尾追加错题', len_after > len_before, f'{len_before} → {len_after}')

        print('\n【专项练习】')
        pg.click('#quizBack'); pg.wait_for_timeout(500)
        pg.click('[data-mode="topic"]'); pg.wait_for_timeout(700)
        chk('专项页打开', pg.locator('#screen-topic').is_visible())
        chk('章节卡片', pg.locator('#topicBody .topic-item').count() > 0,
            pg.locator('#topicBody .topic-item').count())
        pg.screenshot(path=os.path.join(SHOT, 'h4_topic.png'), full_page=True)
        for tab, name in [('type', '题型'), ('skill', '技巧类型'), ('kw', '关键词')]:
            pg.click(f'[data-topic="{tab}"]'); pg.wait_for_timeout(500)
            n = pg.locator('#topicBody .topic-item').count()
            chk(f'{name}筛选', n > 0, f'{n} 项')
        pg.click('[data-topic="chapter"]'); pg.wait_for_timeout(400)
        pg.locator('#topicBody .topic-item').first.click(); pg.wait_for_timeout(800)
        chk('进入章节专项', pg.evaluate('()=>S.mode') == 'topic')
        chk('专项队列非空', pg.evaluate('()=>S.queue.length') > 0, pg.evaluate('()=>S.queue.length'))

        print('\n【难题攻克】')
        pg.click('#quizBack'); pg.wait_for_timeout(500)
        pg.click('[data-mode="hard"]'); pg.wait_for_timeout(900)
        chk('进入难题攻克', pg.evaluate('()=>S.mode') == 'hard')
        chk('难题队列非空', pg.evaluate('()=>S.queue.length') > 0, pg.evaluate('()=>S.queue.length'))
        ans(pg, correct=True)
        chk('难题答题正常', pg.locator('#qSkill').is_visible())
        pg.screenshot(path=os.path.join(SHOT, 'h5_hard.png'), full_page=True)

        print('\n【科目四切换】')
        pg.click('#quizBack'); pg.wait_for_timeout(500)
        pg.click('[data-sub="4"]'); pg.wait_for_timeout(800)
        chk('切到科目四', pg.evaluate('()=>S.sub') == 4)
        chk('科四题量', pg.evaluate('()=>QS().length') == 1988, pg.evaluate('()=>QS().length'))
        pg.click('[data-mode="random"]'); pg.wait_for_timeout(900)
        q4 = ans(pg, correct=False)
        chk('科四答题', '正确' in pg.locator('#qFeedback').inner_text())
        chk('科四技巧', pg.locator('#qSkill').is_visible())
        print('     科四样例:', q4['q'])
        print('     技巧:', pg.locator('#qSkillText').inner_text()[:70])
        pg.screenshot(path=os.path.join(SHOT, 'h6_k4.png'), full_page=True)

        print('\n【模拟考试】')
        pg.click('#quizBack'); pg.wait_for_timeout(600)
        pg.click('[data-mode="exam"]'); pg.wait_for_timeout(1000)
        ex = pg.evaluate('()=>({n:S.exam.ids.length,left:S.exam.left})')
        chk('科四考试50题', ex['n'] == 50, ex)
        chk('科四考试30分钟', 29 * 60 <= ex['left'] <= 30 * 60, str(ex['left'] // 60) + '分')
        ans(pg, correct=True)
        chk('考试可答题', not pg.locator('#btnNext').is_disabled())
        pg.screenshot(path=os.path.join(SHOT, 'h7_exam.png'), full_page=True)
        # 直接交卷
        pg.evaluate('()=>{for(let i=0;i<S.exam.ids.length;i++){if(!S.exam.answers[S.exam.ids[i]])S.exam.answers[S.exam.ids[i]]=[0];}finishExam();}')
        pg.wait_for_timeout(700)
        chk('交卷弹窗', pg.locator('#modalRound').is_visible())
        print('     ', pg.locator('#mrStats').inner_text().replace('\n', ' | '))
        pg.screenshot(path=os.path.join(SHOT, 'h8_exam_done.png'), full_page=True)
        pg.evaluate("()=>{document.querySelector('#modalRound').classList.remove('on');goHome();}")
        pg.wait_for_timeout(500)

        print('\n【口诀表】')
        pg.click('#btnTable'); pg.wait_for_timeout(700)
        chk('记分表', pg.locator('#tableView .tb-item').count() > 20, pg.locator('#tableView .tb-item').count())
        for tab in ['penalty', 'revoke', 'vis', 'limit']:
            pg.click(f'[data-tab="{tab}"]'); pg.wait_for_timeout(400)
            chk(f'{tab}', pg.locator('#tableView .tb-item').count() > 0,
                pg.locator('#tableView .tb-item').count())
        pg.screenshot(path=os.path.join(SHOT, 'h9_table.png'), full_page=True)

        print('\n【统计】')
        pg.evaluate('()=>goHome()'); pg.wait_for_timeout(400)
        pg.click('#btnStats'); pg.wait_for_timeout(700)
        txt = pg.locator('#statsDetail').inner_text()
        chk('统计页', '掌握' in txt, txt[:30].replace('\n', ' '))
        pg.screenshot(path=os.path.join(SHOT, 'h10_stats.png'), full_page=True)

        print('\n【刷新持久化】')
        pg.evaluate('()=>goHome()'); pg.wait_for_timeout(400)
        before = pg.evaluate('()=>({w:S.wrongIds.length,a:Object.keys(S.answered).length,sub:S.sub})')
        pg.reload(wait_until='networkidle'); pg.wait_for_timeout(900)
        after = pg.evaluate('()=>({w:S.wrongIds.length,a:Object.keys(S.answered).length,sub:S.sub})')
        chk('进度刷新保留', before == after, f'{before} vs {after}')

        print('\n控制台错误:', errs[:5] if errs else '无')
        chk('无 JS 报错', len(errs) == 0, errs[:2])
        b.close()

    print(f'\n{"="*46}')
    print(f'通过 {len(OK)} / {len(OK)+len(FAIL)}')
    if FAIL:
        print('失败:', FAIL)

if __name__ == '__main__':
    main()
