# カジュアルモードの流れ：タイトルでモード選択 → 出生 → ＋1歳 → 選択肢 → 行動 → 資産 → 求人 → 目標 → 早送り → 人生の結果
# 使い方: python3 scripts/e2e_casual.py http://localhost:4186/ [スクリーンショットの出力先]
import sys, os
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
OUT = sys.argv[2] if len(sys.argv) > 2 else None
ok, ng = [], []
def check(name, cond):
    (ok if cond else ng).append(name); print(('OK  ' if cond else 'NG  ') + name, flush=True)
def shot(pg, name):
    if OUT: os.makedirs(OUT, exist_ok=True); pg.screenshot(path=f'{OUT}/{name}.png')
def settle(pg):
    """選択肢・解放のお知らせが出ていたら閉じる（最初の選択肢を選ぶ）"""
    for _ in range(12):
        if pg.locator('.lf-unlock').count(): pg.locator('.lf-unlock-foot .btn').click(); pg.wait_for_timeout(150); continue
        if pg.locator('.lf-ask .lf-opt:not([disabled])').count(): pg.locator('.lf-ask .lf-opt:not([disabled])').first.click(); pg.wait_for_timeout(150); continue
        if pg.locator('.rankup .btn').count(): pg.locator('.rankup .btn').first.click(); pg.wait_for_timeout(100); continue
        break
def wait_idle(pg, t=120000):
    pg.wait_for_function('!document.querySelector(".cz-bar.running")', timeout=t); pg.wait_for_timeout(150)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?debug'); pg.wait_for_selector('.title-screen, .lf-birth', timeout=60000)
    if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
    elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
    pg.wait_for_selector('.ts-modes', timeout=10000)
    check('タイトルに2つのモードと目安の時間', pg.locator('.ts-mode').count() == 2 and '15〜30分' in pg.locator('.ts-modes').inner_text() and '数時間' in pg.locator('.ts-modes').inner_text())
    shot(pg, '01_title')
    pg.locator('.ts-mode', has_text='カジュアルモード').click()
    pg.wait_for_load_state('load'); pg.wait_for_selector('.title-screen, .lf-birth', timeout=60000)
    for _ in range(20):
        if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
        elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
        elif pg.locator('.ts-mode.on').count(): pg.wait_for_timeout(450); pg.locator('.ts-mode.on').click()
        elif pg.locator('.lf-birth').count(): break
        pg.wait_for_timeout(300)
    pg.wait_for_selector('.lf-birth', timeout=20000)
    check('カジュアルの出生画面（説明つき・ワンタップ）', pg.locator('.cz-intro').count() == 1)
    shot(pg, '02_birth')
    pg.locator('.btn.gold.lg', has_text='生まれる').click(); pg.wait_for_selector('.lf-bcard', timeout=60000)
    pg.click('text=この人生を始める'); pg.wait_for_selector('.cz-hero', timeout=20000)
    check('カジュアルのホーム（大きい人物・4つの指標・＋1歳）', pg.locator('.cz-hero').count() == 1 and pg.locator('.cz-stat').count() == 4 and pg.locator('.cz-age').count() == 1)
    check('下部ナビは ホーム／活動／人間関係／資産／記録', pg.locator('.cz-nav a').all_inner_texts() == ['ホーム', '活動', '人間関係', '資産', '記録'])
    check('カジュアルの配色（html.casual）', pg.evaluate("document.documentElement.classList.contains('casual')"))
    check('セーブ先はカジュアルのスロット', pg.evaluate("localStorage.getItem('jinsei-sim:mode')") == 'casual')
    shot(pg, '03_home0')
    # ＋1歳 を何度か
    ages = []
    for i in range(4):
        a0 = pg.evaluate('() => window.__game.life.age')
        pg.locator('.cz-age').click(); wait_idle(pg)
        settle(pg)
        # 途中で止まった場合は、もう一度押して誕生日まで進める
        for _ in range(6):
            if pg.evaluate('() => window.__game.life.age') > a0: break
            pg.locator('.cz-age').click(); wait_idle(pg); settle(pg)
        ages.append(pg.evaluate('() => window.__game.life.age'))
    check(f'＋1歳で1歳ずつ増える（{ages}）', ages == [1, 2, 3, 4])
    shot(pg, '04_home4')
    # 選択肢イベントがカードで出る
    pg.evaluate("() => { const g = window.__game; g.life.rollChoice(); g.afterChange(); }")
    pg.wait_for_timeout(200)
    has_choice = pg.locator('.lf-ask .lf-opt').count()
    check(f'選択肢イベントが選べる（{has_choice}個）', 2 <= has_choice <= 4)
    shot(pg, '05_choice')
    picks0 = pg.evaluate('() => window.__game.s.life.cz.picks')
    settle(pg)
    check('選んだ選択肢が記録される', pg.evaluate('() => window.__game.s.life.cz.picks') == picks0 + 1)
    # 活動：重点行動を3つまで
    pg.goto(URL + '?debug#act'); pg.wait_for_selector('.cz-acts-grid', timeout=10000)
    acts = pg.locator('.cz-act')
    for i in range(min(4, acts.count())): acts.nth(i).click(); pg.wait_for_timeout(80)
    check('重点行動は3つまで', pg.evaluate('() => window.__game.s.life.cz.acts.length') == min(3, acts.count()))
    shot(pg, '06_act')
    # 18歳・社会人に（デバッグで年齢を進める）→ 資産・求人
    pg.evaluate('''() => { const g = window.__game, L = g.s.life; L.born = g.day - 23 * 240 - 2; L.edu.stage = "done"; L.edu.final = "大学卒"; L.indep = true; L.home = "apart"; g.s.cash = 3000000; g.life.checkFeatures(true); L.newFeats = []; g.afterChange(); }''')
    pg.goto(URL + '?debug#money'); pg.wait_for_selector('.cz-pols', timeout=10000)
    check('おまかせ投資の方針が5つ', pg.locator('.cz-pol').count() == 5)
    pg.locator('.cz-pol', has_text='成長重視').click()
    pg.locator('.cz-chip', has_text='10万円').first.click()
    cash0 = pg.evaluate('() => window.__game.s.cash')
    pg.locator('.cz-btn.wide').click(); pg.wait_for_timeout(300)
    check('おまかせ投資で10万円分を買える', cash0 - pg.evaluate('() => window.__game.s.cash') == 100000 and pg.evaluate('() => window.__game.funds.assets()') > 99000)
    pg.locator('.cz-chip', has_text='毎月3万円').click(); pg.wait_for_timeout(200)
    check('自動積立を設定できる', pg.evaluate('() => window.__game.funds.st.plans.length') == 1 and pg.locator('.cz-ok').count() == 1)
    shot(pg, '07_money')
    pg.goto(URL + '?debug#jobs'); pg.wait_for_selector('.cz-job, .cz-note', timeout=10000)
    check('求人に年収・安定性・ストレス・将来性・条件が出る', pg.locator('.cz-job').count() > 0 and all(k in pg.locator('.cz-job').first.inner_text() for k in ['年収', '安定性', 'ストレス', '将来性']))
    shot(pg, '08_jobs')
    pg.goto(URL + '?debug#log/goals'); pg.wait_for_selector('.cz-goals', timeout=10000)
    pg.locator('.cz-goalc', has_text='億万長者').click(); pg.wait_for_timeout(150)
    check('人生の目標を設定できる', pg.evaluate('() => window.__game.s.life.cz.goal') == 'rich')
    pg.goto(URL + '?debug#'); pg.wait_for_selector('.cz-goal', timeout=10000)
    check('ホームに目標の進み具合', '億万長者' in pg.locator('.cz-goal').inner_text())
    shot(pg, '09_home23')
    # 早送り：5歳進める（止まったら選んで、また進める）
    pg.locator('.cz-ff').click(); pg.wait_for_selector('.cz-sheet', timeout=5000)
    check('早送りの選択肢（5歳・10歳・次のステージ・次の重要イベント・おまかせ）', pg.locator('.cz-opt').count() >= 4)
    shot(pg, '10_sheet')
    a0 = pg.evaluate('() => window.__game.life.age')
    pg.locator('.cz-opt', has_text='5歳進める').click(); wait_idle(pg, 180000); settle(pg)
    stops = 0
    while pg.evaluate('() => window.__game.life.age') < a0 + 5 and stops < 12 and not pg.evaluate('() => !!window.__game.s.life.dead'):
        stops += 1
        pg.locator('.cz-ff').click(); pg.wait_for_selector('.cz-sheet', timeout=5000)
        pg.locator('.cz-opt', has_text='5歳進める').click(); wait_idle(pg, 180000); settle(pg)
    a1 = pg.evaluate('() => window.__game.life.age')
    check(f'5歳進める（重要な出来事で{stops}回止まった）：{a0}→{a1}', a0 + 5 <= a1 <= a0 + 10 or pg.evaluate('() => !!window.__game.s.life.dead'))
    # 人生の結果
    pg.evaluate("() => { const g = window.__game; g.life['die'](g.day, 'テスト'); g.afterChange(); }")
    pg.goto(URL + '?debug#'); pg.wait_for_selector('.lf-end', timeout=10000)
    check('人生の結果に称号', pg.locator('.lf-badge').count() >= 1)
    check('結果に達成した目標・選んだ選択肢', '達成した目標' in pg.locator('.lf-dl').inner_text() and '選んだ選択肢' in pg.locator('.lf-dl').inner_text())
    shot(pg, '11_result')
    pg.goto(URL + '?debug#log/collection'); pg.wait_for_selector('.cz-badges', timeout=10000)
    pg.evaluate("() => {}")
    check('ページエラーなし', not errs)
    if errs: print(errs[:3])
    b.close()
print(f'{len(ok)} OK / {len(ng)} NG')
sys.exit(1 if ng else 0)
