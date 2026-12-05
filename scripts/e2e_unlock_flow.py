# 機能解放の流れ：18歳の解放通知 → 「株式投資を始める」で株式画面へ → NEWが消える → 戻る → 通知センターから移動 → 時間の進行が解放確認まで止まる
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
ok, ng = [], []
def check(name, cond):
    (ok if cond else ng).append(name); print(('OK  ' if cond else 'NG  ') + name)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?debug'); pg.wait_for_selector('.title-screen, .lf-birth, .lf-hero', timeout=60000)
    for _ in range(30):
        if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
        elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
        elif pg.locator('.ts-panel .btn.gold').count(): pg.wait_for_timeout(450); pg.locator('.ts-panel .btn.gold').first.click()
        elif pg.locator('.lf-bcard').count(): pg.click('text=この人生を始める')
        elif pg.locator('.lf-birth').count() and pg.locator('.btn.gold.lg', has_text='生まれる').count(): pg.locator('.btn.gold.lg', has_text='生まれる').click(); pg.wait_for_selector('.lf-bcard', timeout=60000)
        elif pg.locator('.lf-hero').count() and not pg.locator('.lf-birth, .title-screen').count(): break
        pg.wait_for_timeout(300)
    check('0歳のホーム：株式・カジノは出ていない', pg.locator('.lf-feat', has_text='株式投資').count() == 0 and pg.locator('.lf-feat', has_text='カジノ').count() == 0)
    pg.goto(URL + '?debug#market'); pg.wait_for_timeout(300)
    check('未解放の株式画面は「まだ使えません」表示', pg.locator('.lf-lock').count() == 1)
    # 17歳の誕生日の前日にして、1か月進める → 18歳の解放通知
    pg.evaluate('''() => { const g = window.__game, L = g.s.life; L.born = g.day - 18 * 240 + 5; L.edu.stage = "hs"; L.edu.grade = 3; g.s.cash = 600000; g.life.checkFeatures(true); L.newFeats = []; g.afterChange(); }''')
    pg.goto(URL + '?debug#home'); pg.wait_for_timeout(300)
    (pg.locator('.lf-steps button', has_text='1か月').first.click() if pg.locator('.lf-steps button', has_text='1か月').count() else None, pg.locator('.lf-go'))[1].first.click()
    pg.wait_for_selector('.lf-unlock', timeout=60000)
    check('解放のお知らせが出る', pg.locator('.lf-unlock').count() == 1)
    check('見出しが「18歳になりました！…」', '18歳になりました' in pg.locator('#lf-unlock-t').inner_text())
    check('株式投資が一覧にある', pg.locator('.lf-unlock-item', has_text='株式投資').count() == 1)
    blocked = pg.evaluate('() => !!window.__game.s.life.newFeats.length')
    check('確認するまで時間は進まない（ボタンが押せない）', blocked and pg.locator('.lf-go').is_disabled())
    pg.locator('.lf-unlock-item', has_text='株式投資').locator('.btn').click(); pg.wait_for_timeout(500)
    check('「株式投資を始める」で株式画面へ', pg.evaluate('location.hash') == '#market' and pg.locator('.lf-lock').count() == 0)
    check('お知らせは閉じた', pg.locator('.lf-unlock').count() == 0)
    check('株式のNEWは消えた', pg.evaluate("() => !window.__game.life.isNew('stocks')"))
    pg.locator('.tb-back').click(); pg.wait_for_timeout(400)
    check('戻るボタンで前の画面（ホーム）へ', pg.evaluate('location.hash') in ('#home', '', '#'))
    check('ホームの「いまできること」に株式投資', pg.locator('.lf-feat', has_text='株式投資').count() == 1)
    # スクロール位置の保持
    pg.evaluate('window.scrollTo(0, 600)'); pg.wait_for_timeout(100)
    pg.goto(URL + '?debug#inbox'); pg.wait_for_timeout(300)
    n = pg.locator('.lf-inbox li').count()
    check('通知センターに解放の記録がある', n > 0 and pg.locator('.lf-inbox li', has_text='解放').count() > 0)
    unread0 = pg.evaluate('() => window.__game.life.unread()')
    pg.locator('.lf-inbox li', has_text='解放').first.locator('a').click(); pg.wait_for_timeout(400)
    check('通知をタップすると関連画面へ移動し、既読になる', pg.evaluate('location.hash') != '#inbox' and pg.evaluate('() => window.__game.life.unread()') == unread0 - 1)
    pg.go_back(); pg.wait_for_timeout(300); pg.go_back(); pg.wait_for_timeout(500)
    y = pg.evaluate('window.scrollY')
    check(f'ホームに戻るとスクロール位置が戻る（{y}px）', abs(y - 600) < 40)
    # 時間を進める操作パネル
    pg.goto(URL + '?debug#home'); pg.wait_for_timeout(300)
    pg.locator('.lf-steps button', has_text='1週').click(); pg.wait_for_timeout(100)
    check('幅「1週」を選ぶと大きいボタンが「1週間進める」になる', '1週間進める' in pg.locator('.lf-go').inner_text())
    check('行き先の日付が出る', '→' in pg.locator('.lf-go small').inner_text())
    d0 = pg.evaluate('() => window.__game.day')
    pg.locator('.lf-go').click(); pg.wait_for_function('!document.querySelector(".lf-run")', timeout=60000); pg.wait_for_timeout(200)
    d1 = pg.evaluate('() => window.__game.day')
    halted = pg.evaluate('() => !!document.querySelector(".lf-halt")')
    check(f'1週間（5日）進む（{d1 - d0}日）', d1 - d0 == 5 or (halted and 0 < d1 - d0 <= 5))
    pg.reload(); pg.wait_for_selector('.title-screen, .lf-steps', timeout=60000)
    for _ in range(20):
        if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
        elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
        elif pg.locator('.ts-panel .btn.gold').count(): pg.wait_for_timeout(450); pg.locator('.ts-panel .btn.gold').first.click()
        elif not pg.locator('.title-screen').count(): break
        pg.wait_for_timeout(300)
    pg.wait_for_selector('.lf-steps', timeout=30000)
    check('選んだ幅は読み込み直しても残る', pg.locator('.lf-steps button.on').inner_text() == '1週')
    pg.evaluate('() => { const g = window.__game; if (g.s.life.newFeats?.length) g.life.ackFeatures(); while (g.s.life.pending) g.life.choose(0); g.afterChange(); }')
    ms = pg.evaluate("() => { const e = window.__game.life.nextEvents().find((x) => x.label !== '給料日' && x.days >= 1); return e ? e.days : null; }")
    side = pg.locator('.lf-side', has_text='節目')
    if ms:
        d0 = pg.evaluate('() => window.__game.day'); side.click(); pg.wait_for_function('!document.querySelector(".lf-run")', timeout=120000); pg.wait_for_timeout(200)
        d1 = pg.evaluate('() => window.__game.day')
        check(f'「節目まで」で次の節目の日まで進む（予定{ms}日・実際{d1 - d0}日）', 0 < d1 - d0 <= ms)
    pg.evaluate('() => { const g = window.__game; if (g.s.life.newFeats?.length) g.life.ackFeatures(); while (g.s.life.pending) g.life.choose(0); g.afterChange(); }')
    pg.wait_for_timeout(200)
    # 自動進行は選択肢が出るとすぐ止まる（仕様）。止まったら選んで、もう一度
    for _ in range(4):
        pg.evaluate('() => { const g = window.__game; if (g.s.life.newFeats?.length) g.life.ackFeatures(); let n = 0; while (g.s.life.pending && n++ < 10) { const i = g.s.life.pending.opts.findIndex((o) => !o.disabled); g.life.choose(Math.max(0, i)); } g.afterChange(); }')
        pg.wait_for_timeout(200)
        pg.locator('.lf-side', has_text='自動').click()
        try: pg.wait_for_selector('.lf-speed', timeout=3000); break
        except Exception: pass
    s0 = pg.evaluate("() => localStorage.getItem('jinsei.auto') || 'normal'"); pg.locator('.lf-speed').click(timeout=3000); pg.wait_for_timeout(50)
    s1 = pg.evaluate("() => localStorage.getItem('jinsei.auto')")
    check(f'自動進行中は速さを切り替えられる（{s0}→{s1}）', s0 != s1)
    if pg.locator('.lf-stop').count(): pg.locator('.lf-stop').click(timeout=3000)
    pg.wait_for_function('!document.querySelector(".lf-run")', timeout=60000)
    check('止めるで自動進行が止まる', not pg.evaluate('() => !!document.querySelector(".lf-run")'))
    check('ページエラーなし', not errs)
    b.close()
print(f'{len(ok)} OK / {len(ng)} NG')
sys.exit(1 if ng else 0)
