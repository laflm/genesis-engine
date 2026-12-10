"""Bot for the per-sheet grid editor (⚙ « Grille de la feuille »): edit frame size/anchor/animations, drawings kept (anchor-aligned),
validation, export (pack.json anchorPx/animations/PNG size), persistence after reload, quality-switch guard, reset.
Usage: npm run build:local && python3 tests/bot/e2e_sheetgrid.py"""
import io, json, os, sys, threading, http.server, socketserver, functools, zipfile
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

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1180, 'height': 820}, accept_downloads=True); page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'unpkg' not in m.text and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    page.goto(BASE); page.wait_for_selector('.card'); page.click('.card[data-game="shin-cao-runners"]'); page.wait_for_selector('.topbar')
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()
    page.evaluate(f"() => window.__genesis.session.select('{KEY}')"); page.wait_for_timeout(200)
    o = page.evaluate("() => { const s = window.__genesis.session.asset.spec; return [s.fw, s.fh, s.ax, s.ay, s.layout.cols, s.layout.rows, Object.keys(s.layout.anims).length]; }")
    fw, fh, ax, ay, cols, rows, nan = o
    check('sheet has a ⚙ grid button', page.locator('button[data-action="sheet-grid"]').count() == 1, str(o))
    page.evaluate("() => { const c = window.__genesis.session.layer.canvas, g = c.getContext('2d'); g.fillStyle = '#f00'; g.fillRect(10, 20, 4, 4); }")
    page.click('button[data-action="sheet-grid"]'); page.wait_for_selector('.sheet-dialog')
    check('dialog shows the current grid', page.input_value('input[data-field="fw"]') == str(fw) and page.locator('tr[data-anim]').count() == nan, str(o))

    # validation: invalid value keeps the dialog open and shows a message
    page.fill('input[data-field="fw"]', '0'); page.get_by_role('button', name='Appliquer').click()
    check('invalid grid is refused (dialog stays, message shown)', page.locator('.sheet-dialog').count() == 1 and 'entiers' in page.locator('[data-field="errors"]').inner_text())
    page.fill('input[data-field="fw"]', '5000'); check('oversized sheet is reported', '4096' in page.locator('[data-field="errors"]').inner_text())

    # real edit: wider frames, moved anchor, a new animation
    page.fill('input[data-field="fw"]', str(fw + 10)); page.fill('input[data-field="ax"]', str(ax + 5))
    page.fill('input[data-field="new-anim-name"]', 'taunt'); page.click('button[data-action="add-anim"]')
    page.wait_for_selector('tr[data-anim="taunt"]')
    check('new animation row appears', page.locator('tr[data-anim="taunt"]').count() == 1)
    page.get_by_role('button', name='Appliquer').click(); page.wait_for_timeout(400)
    st = page.evaluate("() => { const S = window.__genesis.session, a = S.project.assets.get('%s'); const d = a.anims.idle ? 'idle' : Object.keys(a.anims)[0]; const g = a.anims[d][0].layers[0].canvas.getContext('2d'); const px = (x, y) => g.getImageData(x, y, 1, 1).data[3]; return { w: a.w, h: a.h, ov: S.adapter.spec('%s').override, taunt: (a.anims.taunt || []).length, ax: a.spec.ax, moved: px(15, 20), old: px(10, 20), sheets: Object.keys(S.adapter.sheetOverrides || {}) , anim: d}; }" % (KEY, KEY))
    check('asset rebuilt with the new frame size', st['w'] == fw + 10 and st['h'] == fh, str(st))
    check('anchor moved by +5: drawing shifted with it (anchor-aligned)', st['moved'] > 0 and st['old'] == 0 and st['ax'] == ax + 5, str(st))
    check('new animation has 1 empty frame; override flag + adapter record', st['taunt'] == 1 and st['ov'] is True and st['sheets'] == [KEY], str(st))
    check('⚙ button shows the sheet is edited (active)', 'active' in (page.get_attribute('button[data-action="sheet-grid"]', 'class') or ''))

    # export
    page.get_by_role('button', name='⬇ Exporter').click(); page.wait_for_selector('.exp-out ul, .exp-out p.ok')
    txt = page.locator('.exp-out').inner_text(); check('export validation: no blocking error', '⛔' not in txt, txt[:300])
    with page.expect_download() as dl: page.get_by_role('button', name='Télécharger le ZIP').click()
    zp = os.path.join(OUT, 'sheetgrid_export.zip'); dl.value.save_as(zp); z = zipfile.ZipFile(zp)
    pk = json.loads(z.read('public/assets/pack/pack.json')); e = pk['sprites'].get(KEY, {})
    check('pack.json: new frame size, anchorPx, columns and animations incl. taunt', e.get('frameWidth') == fw + 10 and e.get('anchorPx') == [ax + 5, ay] and e.get('columns') == cols + 1 and 'taunt' in e.get('animations', {}), json.dumps(e)[:300])
    im = Image.open(io.BytesIO(z.read('public/assets/pack/layer_body_base.png')))
    check('exported PNG = (frame width) × cols', im.size[0] == (fw + 10) * (cols + 1) and im.size[1] == fh, str(im.size))
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()

    # quality switch is guarded while a grid is edited
    page.get_by_role('button', name='📁').click(); page.wait_for_selector('select[data-action="quality"]')
    page.select_option('select[data-action="quality"]', '2k'); page.wait_for_timeout(300)
    q = page.evaluate("() => window.__genesis.session.adapter.quality || 'standard'")
    check('quality change refused while a grid is edited', q == 'standard', q)
    page.get_by_role('button', name='Fermer').click()

    # persistence
    page.wait_for_function("() => window.__genesisSavedAt", timeout=60000); page.goto(BASE + '#'); page.reload(); page.wait_for_selector('.card')
    page.click('.card[data-game="shin-cao-runners"]'); page.wait_for_selector('.topbar')
    page.wait_for_timeout(600)
    r = page.evaluate("() => { const S = window.__genesis.session, a = S.project.assets.get('%s'); return a ? [a.w, !!S.adapter.spec('%s').override, Object.keys(a.anims).includes('taunt')] : null; }" % (KEY, KEY))
    check('edited grid and drawing survive a reload (autosave)', r == [fw + 10, True, True], str(r))

    # reset
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()
    page.evaluate(f"() => window.__genesis.session.select('{KEY}')"); page.wait_for_timeout(200)
    page.click('button[data-action="sheet-grid"]'); page.wait_for_selector('.sheet-dialog')
    page.get_by_role('button', name='Rétablir les valeurs du jeu').click(); page.wait_for_timeout(400)
    r = page.evaluate("() => { const S = window.__genesis.session, a = S.project.assets.get('%s'); const d = Object.keys(a.anims)[0]; const g = a.anims[d][0].layers[0].canvas.getContext('2d'); return [a.w, S.adapter.spec('%s').override || false, !!S.adapter.sheetOverrides, g.getImageData(10, 20, 1, 1).data[3] > 0, Object.keys(a.anims).includes('taunt')]; }" % (KEY, KEY))
    check('reset: game grid back, drawing back in place, taunt dropped', r == [fw, False, False, True, False], str(r))
    check('no console / page errors', not errors, str(errors[:3]))
    browser.close()

bad = [r for r in results if not r[1]]
print(f'\n{len(results) - len(bad)}/{len(results)} checks passed'); sys.exit(1 if bad else 0)
