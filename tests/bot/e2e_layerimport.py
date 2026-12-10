"""Bot for « 🖼 Image » (import an external image into a layer): real file chooser, placement dialog + live preview,
3 destinations, ONE undo step, background removal, bad file, locked layer, oversize.
Usage: npm run build:local && python3 tests/bot/e2e_layerimport.py"""
import io, os, sys, threading, http.server, socketserver, functools
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'bot', 'out'); os.makedirs(OUT, exist_ok=True)
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (f'  - {detail}' if detail and not ok else (f'  ({detail})' if detail else '')))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.join(ROOT, 'dist')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}/'
errors = []
KEY = 'layer.body.base'

# test images: opaque red 40x20 on a green flat background (bg removable), a JPEG, a text file posing as png
img = Image.new('RGBA', (40, 20), (0, 200, 0, 255))
for x in range(10, 30):
    for y in range(5, 15): img.putpixel((x, y), (255, 0, 0, 255))
png_path = os.path.join(OUT, 'li_test.png'); img.save(png_path)
jpg_path = os.path.join(OUT, 'li_test.jpg'); img.convert('RGB').save(jpg_path, quality=95)
bad_path = os.path.join(OUT, 'li_bad.png'); open(bad_path, 'w').write('not an image')

STATE = """() => { const S = window.__genesis.session, f = S.frame; const l = S.layer; const g = l.canvas.getContext('2d');
  const px = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data);
  return { n: f.layers.length, name: l.name, w: l.canvas.width, h: l.canvas.height, hist: S.history.undoCount ?? null, a: S.asset.w, b: S.asset.h,
           opaque: (() => { const d = g.getImageData(0, 0, l.canvas.width, l.canvas.height).data; let c = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) c++; return c; })() }; }"""

def open_dialog(page, path):
    with page.expect_file_chooser() as fc: page.click('button.li-btn')
    fc.value.set_files(path)
    page.wait_for_selector('.li-dialog')

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1180, 'height': 820}); page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'unpkg' not in m.text and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    page.goto(BASE); page.wait_for_selector('.card'); page.click('.card[data-game="shin-cao-runners"]'); page.wait_for_selector('.topbar')
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()
    page.evaluate(f"() => window.__genesis.session.select('{KEY}')"); page.wait_for_timeout(200)
    s0 = page.evaluate(STATE)
    check('layers panel has the 🖼 Image button', page.locator('button.li-btn').count() == 1)

    # 1) new layer, contain, centred
    open_dialog(page, png_path)
    check('dialog opens with preview + info', page.locator('canvas[data-li="preview"]').count() == 1 and 'Image 40×20' in page.locator('[data-li="info"]').inner_text(), page.locator('[data-li="info"]').inner_text())
    check('layer name defaults to the file name', page.input_value('input[data-li="name"]') == 'li_test')
    page.select_option('select[data-li="mode"]', 'original'); page.fill('input[data-li="scale"]', '200')
    check('info reflects mode+zoom (80×40)', '80×40' in page.locator('[data-li="info"]').inner_text(), page.locator('[data-li="info"]').inner_text())
    page.screenshot(path=os.path.join(OUT, 'layerimport_dialog.png'))
    page.locator('.modal-actions .btn.primary').click(); page.wait_for_timeout(300)
    s1 = page.evaluate(STATE)
    check('a NEW layer was added and is active, named after the file', s1['n'] == s0['n'] + 1 and s1['name'] == 'li_test', str(s1))
    check('new layer has the asset size and non-empty pixels', s1['w'] == s0['a'] and s1['h'] == s0['b'] and s1['opaque'] > 0, str(s1))
    page.keyboard.press('Control+z'); page.wait_for_timeout(200)
    s2 = page.evaluate(STATE)
    check('ONE undo removes the imported layer', s2['n'] == s0['n'], str(s2))
    page.keyboard.press('Control+y'); page.wait_for_timeout(200)
    check('redo brings it back', page.evaluate(STATE)['n'] == s0['n'] + 1)

    # 2) add onto active layer (JPEG), pixel-exact original size, top-left
    page.evaluate("() => { const S = window.__genesis.session, g = S.layer.canvas.getContext('2d'); g.clearRect(0,0,999,999); }")
    open_dialog(page, jpg_path)
    page.select_option('select[data-li="mode"]', 'original'); page.select_option('select[data-li="target"]', 'add')
    page.select_option('select[data-li="alignX"]', '0'); page.select_option('select[data-li="alignY"]', '0')
    page.locator('.modal-actions .btn.primary').click(); page.wait_for_timeout(300)
    r = page.evaluate("() => { const g = window.__genesis.session.layer.canvas.getContext('2d'); const p = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data); return { red: p(15, 10), green: p(2, 2), out: p(60, 60) }; }")
    check('JPEG drawn 1:1 at top-left (red centre, green corner)', r['red'][0] > 200 and r['red'][3] == 255 and r['green'][1] > 150 and r['out'][3] == 0, str(r))
    page.keyboard.press('Control+z'); page.wait_for_timeout(200)
    check('undo of "add" empties the layer again', page.evaluate(STATE)['opaque'] == 0)

    # 3) background removal + replace
    page.evaluate("() => { const g = window.__genesis.session.layer.canvas.getContext('2d'); g.fillStyle = '#00f'; g.fillRect(40, 40, 6, 6); }")
    open_dialog(page, png_path)
    page.select_option('select[data-li="mode"]', 'original'); page.select_option('select[data-li="target"]', 'replace')
    page.select_option('select[data-li="alignX"]', '0'); page.select_option('select[data-li="alignY"]', '0')
    page.check('input[data-li="bg"]'); page.locator('.modal-actions .btn.primary').click(); page.wait_for_timeout(300)
    r = page.evaluate("() => { const g = window.__genesis.session.layer.canvas.getContext('2d'); const p = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data); return { red: p(15, 10), bg: p(2, 2), old: p(42, 42) }; }")
    check('bg removed (green corner transparent), red kept, replace cleared old blue', r['red'][3] == 255 and r['bg'][3] == 0 and r['old'][3] == 0, str(r))

    # 4) errors
    with page.expect_file_chooser() as fc: page.click('button.li-btn')
    fc.value.set_files(bad_path); page.wait_for_timeout(500)
    check('unreadable file → toast, no dialog', page.locator('.li-dialog').count() == 0 and 'illisible' in page.locator('.toast').last.inner_text())
    page.evaluate("() => { window.__genesis.session.layer.locked = true; }")
    open_dialog(page, png_path); page.select_option('select[data-li="target"]', 'add'); page.locator('.modal-actions .btn.primary').click(); page.wait_for_timeout(300)
    check('locked active layer is refused (dialog stays open, toast)', page.locator('.li-dialog').count() == 1 and 'verrouillé' in page.locator('.toast').last.inner_text())
    page.select_option('select[data-li="target"]', 'new'); page.locator('.modal-actions .btn.primary').click(); page.wait_for_timeout(300)
    check('"new layer" still works while the active one is locked', page.locator('.li-dialog').count() == 0)
    page.evaluate("() => { window.__genesis.session.layer.locked = false; }")
    open_dialog(page, png_path); page.select_option('select[data-li="mode"]', 'original'); page.fill('input[data-li="dx"]', '5000')
    check('outside image is flagged in the info line', 'En dehors' in page.locator('[data-li="info"]').inner_text())
    page.locator('.modal-actions .btn.primary').click(); page.wait_for_timeout(200)
    check('outside image is refused', page.locator('.li-dialog').count() == 1 and 'en dehors' in page.locator('.toast').last.inner_text().lower())
    page.locator('.modal-actions .btn', has_text='Annuler').click()
    check('cancel closes the dialog', page.locator('.li-dialog').count() == 0)
    check('no JS errors', not errors, '; '.join(errors[:3]))
    browser.close()
bad = [r for r in results if not r[1]]
print(f'\n{len(results) - len(bad)}/{len(results)} checks passed'); sys.exit(1 if bad else 0)
