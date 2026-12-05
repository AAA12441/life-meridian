# モードの切り替え：読み込み直さずにその場で切り替わり、両方のセーブが残ること・切り替えの速さ
import sys, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
ok, ng = [], []
def check(name, cond):
    (ok if cond else ng).append(name); print(('OK  ' if cond else 'NG  ') + name, flush=True)
def to_menu(pg):
    for _ in range(20):
        if pg.locator('.ts-modes').count(): return
        if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
        elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
        pg.wait_for_timeout(250)
def born(pg):
    pg.wait_for_selector('.lf-birth', timeout=20000)
    pg.locator('.btn.gold.lg', has_text='生まれる').click(); pg.wait_for_selector('.lf-bcard', timeout=60000)
    pg.click('text=この人生を始める'); pg.wait_for_timeout(400)
def pick(pg, name):
    pg.wait_for_timeout(450)
    t0 = time.time()
    pg.locator('.ts-mode', has_text=name).click()
    pg.wait_for_function('!document.querySelector(".title-screen")', timeout=30000)
    pg.wait_for_selector('.lf-birth, .cz, .lf', timeout=30000)
    return round((time.time() - t0) * 1000)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    nav = []
    pg.on('framenavigated', lambda f: nav.append(f.url) if f == pg.main_frame else None)
    pg.goto(URL + '?debug'); pg.wait_for_selector('.title-screen, .lf-birth', timeout=60000)
    to_menu(pg)
    ms = pick(pg, '本格シミュレーション')
    # 選んだあと、出生画面から遊び方の選択に戻れる
    pg.wait_for_selector('.lf-birth', timeout=20000)
    pg.locator('.lf-back-title').click(); pg.wait_for_selector('.ts-modes', timeout=5000)
    check('出生画面から「遊び方を選び直す」でタイトルに戻れる', pg.locator('.ts-mode.on', has_text='本格').count() == 1)
    pick(pg, 'カジュアルモード')
    check('戻ってから別のモードを選び直せる（カジュアルの出生画面）', pg.locator('.cz-intro').count() == 1)
    pg.locator('.lf-back-title').click(); pg.wait_for_selector('.ts-modes', timeout=5000)
    pick(pg, '本格シミュレーション')
    check('もう一度本格に戻せる', pg.locator('.cz-intro').count() == 0 and pg.locator('.lf-birth').count() == 1)
    born(pg)
    pg.evaluate('() => { const g = window.__game; g.s.life.born -= 240 * 7; g.life.checkFeatures(true); g.s.life.newFeats = []; g.afterChange(); }')
    full_name = pg.evaluate('() => window.__game.life.name'); full_age = pg.evaluate('() => window.__game.life.age')
    pg.evaluate('() => window.__saveNow && window.__saveNow()')
    n0 = len(nav)
    # 本格 → カジュアル（設定画面のボタンから。確認ダイアログは承諾）
    pg.goto(URL + '?debug#more'); pg.wait_for_timeout(500)
    n0 = len(nav)
    t0 = time.time()
    pg.locator('.lf-rowbtn button', has_text='カジュアルへ').click()
    pg.wait_for_selector('.lf-birth', timeout=30000)
    t_switch = round((time.time() - t0) * 1000)
    check(f'本格→カジュアル：ページを読み込み直さずに切り替わる（{t_switch}ms）', len(nav) - n0 <= 1 and t_switch < 3000)
    born(pg)
    check('カジュアルの人生が始まる', pg.evaluate('() => !!window.__game.s.life.casual') and pg.locator('.cz-hero').count() == 1)
    cz_name = pg.evaluate('() => window.__game.life.name')
    pg.locator('.cz-age').click(); pg.wait_for_function('!document.querySelector(".cz-bar.running")', timeout=60000)
    # カジュアル → 本格（記録画面のセーブスロットから）
    pg.goto(URL + '?debug#log'); pg.wait_for_timeout(500)
    t0 = time.time()
    pg.locator('.lf-rowbtn button', has_text='本格モードへ').click()
    pg.wait_for_selector('.lf-hero', timeout=30000)
    t_back = round((time.time() - t0) * 1000)
    check(f'カジュアル→本格：その場で切り替わり、本格の人生が残っている（{t_back}ms）', pg.evaluate('() => window.__game.life.name') == full_name and pg.evaluate('() => !window.__game.s.life.casual') and pg.evaluate('() => window.__game.life.age') == full_age)
    check('本格モードの配色に戻る（html.casual が外れる）', not pg.evaluate("document.documentElement.classList.contains('casual')"))
    # 読み込み直しても、モードとセーブが保たれる
    pg.reload(); pg.wait_for_selector('.title-screen, .lf-hero', timeout=60000)
    to_menu(pg)
    ms2 = pick(pg, 'カジュアルモード')
    check(f'タイトルからカジュアルを選ぶと、続きから始まる（{ms2}ms）', pg.evaluate('() => window.__game.life.name') == cz_name and pg.locator('.cz-hero').count() == 1)
    # ゲームの途中からタイトル（遊び方の選択）に戻れる
    pg.goto(URL + '?debug#log'); pg.wait_for_timeout(400)
    pg.locator('.lf-rowbtn button', has_text='タイトルへ').click(); pg.wait_for_selector('.ts-modes', timeout=5000)
    check('ゲームの途中から「タイトルへ」で遊び方の選択に戻れる', pg.locator('.ts-mode').count() == 2)
    pick(pg, 'カジュアルモード')
    check('同じモードを選ぶと、そのまま続きから', pg.evaluate('() => window.__game.life.name') == cz_name)
    # セーブスロットもその場で切り替わる（カジュアルのスロット2 → 空き → スロット1に戻ると元の人生）
    pg.goto(URL + '?debug#log'); pg.wait_for_timeout(500)
    n0 = len(nav); t0 = time.time()
    pg.locator('.lf-rowbtn', has_text='カジュアルスロット2').locator('button').click()
    pg.wait_for_selector('.lf-birth', timeout=30000)
    check(f'スロットの切り替えも読み込み直さない（{round((time.time() - t0) * 1000)}ms）', len(nav) - n0 <= 1)
    born(pg)
    pg.goto(URL + '?debug#log'); pg.wait_for_timeout(500)
    pg.locator('.lf-rowbtn', has_text='カジュアルスロット1').locator('button').click()
    pg.wait_for_selector('.cz-hero', timeout=30000); pg.wait_for_timeout(300)
    check('スロット1に戻ると元の人生', pg.evaluate('() => window.__game.life.name') == cz_name)
    check('ページエラーなし', not errs)
    if errs: print(errs[:3])
    b.close()
print(f'{len(ok)} OK / {len(ng)} NG')
sys.exit(1 if ng else 0)
