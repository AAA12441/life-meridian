# 文字のコントラスト検査：各画面の見えている文字について、文字色と背後の背景色の比を測る（WCAG AA：通常4.5、大きい文字3.0）
# 使い方: python3 scripts/e2e_contrast.py http://localhost:4186/ [light|dark]
import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
THEME = sys.argv[2] if len(sys.argv) > 2 else 'light'
MODE = sys.argv[3] if len(sys.argv) > 3 else 'full'
ROUTES = ['home', 'life', 'life-family', 'life-school', 'life-living', 'life-roadmap', 'life-timeline', 'life-records', 'inbox', 'act', 'biz', 'more', 'assets', 'bank',
  'market', 'funds', 'portfolio', 'dividend', 'advisor', 'bonds', 'estate', 'sectors', 'history', 'career', 'career-jobs', 'career-pay', 'learn', 'learn-courses',
  'casino', 'lottery', 'racing', 'news', 'world', 'calendar', 'achievements', 'settings']
SETUP = '''() => { const g = window.__game, L = g.s.life; L.born = g.day - 30 * 240 - 3; L.edu.stage = "done"; L.edu.final = "大学卒"; L.indep = true; L.home = "apart"; g.s.cash = 40000000;
  const c = g.career; const l = c.st.listings.find((x) => x.type === "full"); if (l) c.joinListing(l); g.life.checkFeatures(true); L.newFeats = []; while (L.pending) g.life.choose(0); L.halt = null; g.afterChange(); }'''
MEASURE = r'''() => {
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; const c = parse(cs.backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; } }
    let base = { r: 255, g: 255, b: 255, a: 1 }; for (let i = stack.length - 1; i >= 0; i--) base = blend(stack[i], base); return base; };
  const out = []; const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight * 3) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; if (op < 0.6) continue; // 薄くした（無効の）項目は対象外
    if (el.closest('svg, canvas, button:disabled, [aria-hidden="true"], .pcard, .es-card-img, .cr-thumb')) continue;
    const fg = parse(cs.color); const bg = bgOf(el); if (!fg || !bg) continue;
    const f = fg.a < 1 ? blend(fg, bg) : fg; const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700; const large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5;
    if (ratio < need) out.push({ t: t.slice(0, 30), ratio: Math.round(ratio * 100) / 100, need, color: cs.color, cls: (el.className && el.className.baseVal === undefined ? el.className : '') + ' <' + el.tagName.toLowerCase() + '>' });
  }
  return out;
}'''
bad = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    ctx.add_init_script(f"try {{ localStorage.setItem('jinsei.theme', '{THEME}'); localStorage.setItem('jinsei-sim:mode', '{MODE}') }} catch (e) {{}}")
    pg = ctx.new_page()
    pg.goto(URL + '?debug'); pg.wait_for_selector('.title-screen, .lf-birth, .lf-hero', timeout=60000)
    for _ in range(30):
        if pg.locator('text=音なしで始める').count(): pg.click('text=音なしで始める')
        elif pg.locator('.ts-tap').count(): pg.locator('.title-screen').click(position={'x': 30, 'y': 30})
        elif pg.locator('.ts-panel .btn.gold').count(): pg.wait_for_timeout(450); pg.locator('.ts-panel .btn.gold').first.click()
        elif pg.locator('.lf-bcard').count(): pg.click('text=この人生を始める')
        elif pg.locator('.lf-birth').count() and pg.locator('.btn.gold.lg', has_text='生まれる').count(): pg.locator('.btn.gold.lg', has_text='生まれる').click(); pg.wait_for_selector('.lf-bcard', timeout=60000)
        elif pg.locator('.lf-hero, .lf-end').count() and not pg.locator('.lf-birth, .title-screen').count(): break
        pg.wait_for_timeout(300)
    pg.evaluate(SETUP)
    routes = ROUTES + (['people', 'money', 'log', 'log-goals', 'log-collection', 'jobs'] if MODE == 'casual' else [])
    for r in routes:
        pg.goto(URL + '?debug#' + r); pg.wait_for_timeout(450)
        pg.evaluate("() => document.querySelectorAll('.toasts').forEach((e) => e.remove())")
        res = pg.evaluate(MEASURE)
        if res: bad[r] = res
    b.close()
total = sum(len(v) for v in bad.values())
for r, items in bad.items():
    print(f'#{r}: {len(items)}')
    for x in items[:8]: print('   ', x)
print(f'THEME={THEME} MODE={MODE} 画面{len(ROUTES) + (6 if MODE == "casual" else 0)} 不足 {total}件')
