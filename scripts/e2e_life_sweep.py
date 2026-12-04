# 人生の段階ごとに全画面を開き、コンソールエラー・例外・横のはみ出しを調べる（スマホ幅とPC幅）
import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/sweep'
ROUTES = ['home', 'life', 'life-family', 'life-school', 'life-living', 'life-roadmap', 'inbox', 'life-timeline', 'life-records', 'act', 'biz', 'more', 'assets', 'bank',
  'market', 'funds', 'funds-plans', 'funds-compare', 'portfolio', 'dividend', 'dividend-stocks', 'advisor', 'bonds', 'estate', 'sectors', 'history',
  'career', 'career-jobs', 'career-pay', 'career-gigs', 'learn', 'learn-courses', 'learn-certs', 'learn-tree', 'casino', 'casino-roulette', 'casino-slots', 'casino-blackjack',
  'lottery', 'racing', 'news', 'world', 'calendar', 'achievements', 'settings']
STAGES = {
  'age0': '() => {}',
  'elem8': '() => { const g = window.__game, L = g.s.life; L.born = g.day - 8 * 240 - 3; L.edu.stage = "elem"; L.edu.grade = 3; L.edu.school = "市立第一小学校"; L.edu.lessons = ["swim"]; }',
  'hs16': '() => { const g = window.__game, L = g.s.life; L.born = g.day - 16 * 240 - 3; L.edu.stage = "hs"; L.edu.grade = 2; L.edu.school = "県立北高等学校"; L.edu.dev = 60; L.edu.tier = "upper"; L.edu.club = "sports"; L.edu.tests = [{d:0,dev:52,label:"a"},{d:1,dev:55,label:"b"}]; }',
  'work25': '() => { const g = window.__game, L = g.s.life; L.born = g.day - 25 * 240 - 3; L.edu.stage = "done"; L.edu.final = "高校卒"; L.indep = true; L.home = "apart"; g.s.cash = 3000000; const c = g.career; const l = c.st.listings.find((x) => x.type === "full"); if (l) c.joinListing(l); }',
  'family40': '''() => { const g = window.__game, L = g.s.life, life = g.life; L.born = g.day - 40 * 240 - 3; L.edu.stage = "done"; L.edu.final = "大学卒"; L.indep = true; L.home = "apart"; g.s.cash = 120000000; L.stats.looks = 90; L.stats.comm = 90;
      for (let i = 0; i < 60 && !life.partner(); i++) { life.meet("職場"); life.choose(0); } const p = life.partner(); if (p) { p.rel = "spouse"; p.married = g.day; L.flags.married = g.day; life.birth(p); while (L.pending) life.choose(0); life.birth(p); while (L.pending) life.choose(0); const ks = life.children(); ks[0].born = g.day - 9 * 240; ks[0].kid.stage = "elem"; ks[1].born = g.day - 19 * 240; ks[1].kid.stage = "univ"; ks[1].kid.tier = "nat"; }
      life.makeFriend("職場"); life.makeFriend("大学"); life.foundBiz("consult", 5000000, false, "テスト"); life.bizHire(3); life.buyHouse("house", 1); life.deposit(1000000, 3); life.buyCoin(500000); g.afterChange(); }''',
  'old72': '() => { const g = window.__game, L = g.s.life; L.born = g.day - 72 * 240 - 3; L.edu.stage = "done"; L.edu.final = "高校卒"; L.indep = true; L.home = "senior"; L.pensionOn = true; L.pensionMonths = 400; g.s.cash = 20000000; }',
  'dead': '() => { const g = window.__game, L = g.s.life; L.born = g.day - 60 * 240 - 3; L.edu.stage = "done"; L.edu.final = "高校卒"; L.indep = true; L.home = "apart"; g.life.die(g.day, "病気"); }',
}
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for vw, vh, mob in [(390, 844, True), (1280, 860, False)]:
      for stage, js in STAGES.items():
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob)
        pg = ctx.new_page()
        cur = {'where': ''}
        def dismiss():
            for _ in range(5):
                if pg.locator('.lf-unlock').count(): pg.locator('.lf-unlock-foot .btn').click(); pg.wait_for_timeout(120)
                elif pg.locator('.rankup').count(): pg.locator('.rankup .btn').first.click(); pg.wait_for_timeout(120)
                elif pg.locator('.lf-ask').count(): pg.locator('.lf-opt:not([disabled])').last.click(); pg.wait_for_timeout(120)
                else: break
        pg.on('console', lambda m: errs.append(f"[{vw}] {cur['where']} console: {m.text[:200]}") if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(f"[{vw}] {cur['where']} PAGEERROR {str(e)[:300]}"))
        if True:
            cur['where'] = f'{stage}/boot'
            pg.goto(URL + '?debug'); pg.wait_for_selector('.title-screen, .lf-birth, .lf-hero', timeout=60000)
            for _ in range(30):
                if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
                elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
                elif pg.locator('.ts-panel .btn.gold').count(): pg.wait_for_timeout(450); pg.locator('.ts-panel .btn.gold').first.click()
                elif pg.locator('.lf-bcard').count(): pg.click('text=この人生を始める')
                elif pg.locator('.lf-birth').count() and pg.locator('.btn.gold.lg', has_text='生まれる').count(): pg.locator('.btn.gold.lg', has_text='生まれる').click(); pg.wait_for_selector('.lf-bcard', timeout=60000)
                elif pg.locator('.lf-hero, .lf-end').count() and not pg.locator('.lf-birth, .title-screen').count(): break
                pg.wait_for_timeout(300)
            # 毎回あたらしい人生から始める（前の段階の状態を持ち込まない）
            try: pg.evaluate(js)
            except Exception as e: errs.append(f'[{vw}] {stage} setup failed: {str(e)[:200]}')
            pg.evaluate('() => { const g = window.__game; while (g.s.life.pending) g.life.choose(g.s.life.pending.opts.findIndex((o) => !o.disabled)); g.s.life.halt = null; g.afterChange(); }')
            for r in ROUTES:
                cur['where'] = f'{stage}#{r}'
                pg.goto(URL + '?debug#' + r); pg.wait_for_timeout(250)
                dismiss()
                w = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                if w > 1: errs.append(f'[{vw}] {stage}#{r} OVERFLOW {w}px')
                if vw == 390 and r in ('home', 'life-family', 'life-living', 'biz', 'bank', 'act'): pg.screenshot(path=f'{OUT}/{stage}_{r}.png', full_page=True)
            # 時間を1か月進める（画面からの操作）
            cur['where'] = f'{stage}#advance'
            pg.goto(URL + '?debug#home'); pg.wait_for_timeout(250); dismiss()
            btn = (pg.locator('.lf-steps button', has_text='1か月').first.click() if pg.locator('.lf-steps button', has_text='1か月').count() else None, pg.locator('.lf-go'))[1]
            if btn.count() and btn.first.is_enabled():
                btn.first.click(); pg.wait_for_function('!document.querySelector(".lf-prog")', timeout=60000)
        ctx.close()
    b.close()
print(json.dumps({'count': len(errs), 'errors': errs[:60]}, ensure_ascii=False, indent=0))
