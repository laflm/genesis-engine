"""Bot for SYSTEM CRUSHERS (adapter v3: grid / single / optionalSprites) — import from the start screen, picker, import of a grid sheet, export layout.
Usage: npm run build:local && python3 tests/bot/e2e_crushers.py"""
import io, json, os, sys, tempfile, zipfile, threading, http.server, socketserver, functools
from PIL import Image, ImageDraw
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
errors = []; tmp = tempfile.mkdtemp()

anims = {'idle': {'row': 0, 'frames': [0, 1, 2, 3], 'fps': 6}, 'walk': {'row': 1, 'frames': [0, 1, 2, 3, 4, 5], 'fps': 10}, 'attack': {'row': 2, 'frames': [0, 1, 2, 3], 'fps': 14}, 'hurt': {'row': 3, 'frames': [0, 1], 'fps': 8}}
def grid(key, file, cat, fw, fh, ax, ay): return {'key': key, 'file': file, 'category': cat, 'frameWidth': fw, 'frameHeight': fh, 'columns': 6, 'rows': 4, 'layout': 'grid', 'animations': anims, 'anchor': [0.5, 0.9], 'anchorPx': [ax, ay], 'notes': key}
def single(key, file, cat, w, h): return {'key': key, 'file': file, 'category': cat, 'frameWidth': w, 'frameHeight': h, 'columns': 1, 'rows': 1, 'layout': 'single', 'animations': {'idle': {'row': 0, 'frames': [0], 'fps': 1}}, 'anchor': [0, 0], 'anchorPx': [0, 0], 'notes': key}
adapter = {'format': 'genesis-adapter', 'version': 3, 'game': 'black-boy-go', 'title': 'SYSTEM CRUSHERS', 'pack': {'format': 'bbg-pack', 'version': 1, 'manifest': 'pack.json', 'installPath': 'sprites/'}, 'slots': ['weapon'],
  'sprites': [grid('hero', 'hero_sheet.png', 'character', 260, 200, 130, 180), grid('robot', 'robot_sheet.png', 'character', 160, 200, 80, 180), grid('item_sword', 'gear/item_sword.png', 'gear', 260, 200, 130, 180), single('icon_sword', 'icons/sword.png', 'icon', 64, 64), single('shop', 'buildings/shop.png', 'building', 280, 380)],
  'optionalSprites': [{'key': 'obstacle_crate', 'file': None, 'category': 'obstacle', 'frameWidth': 86, 'frameHeight': 140, 'columns': 1, 'rows': 1, 'layout': 'single', 'anchor': [0.5, 1]},
    {'key': 'fx_ring', 'file': None, 'category': 'effect', 'frameWidth': 128, 'frameHeight': 128, 'columns': 8, 'rows': 1, 'layout': 'strip', 'anchor': [0.5, 0.5]},
    {'key': 'title_bg', 'file': None, 'category': 'title', 'frameWidth': 800, 'frameHeight': 450, 'columns': 1, 'rows': 1, 'layout': 'single', 'anchor': [0, 0]}]}
ap = os.path.join(tmp, 'adapter.json'); json.dump(adapter, open(ap, 'w'))
def png(name, w, h, color=(255, 80, 80)):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); ImageDraw.Draw(im).rectangle([w // 4, h // 4, w * 3 // 4, h - 4], fill=color + (255,)); p = os.path.join(tmp, name); im.save(p); return p
robot = png('robot_sheet.png', 960, 800); ring = png('fx_ring.png', 1024, 128); crate = png('obstacle_crate.png', 86, 140)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1180, 'height': 820}, accept_downloads=True); page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'unpkg' not in m.text and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    page.goto(BASE); page.wait_for_selector('.card')
    check('start screen shows SYSTEM CRUSHERS (bundled name)', 'SYSTEM CRUSHERS' in page.locator('.card[data-game="black-boy-go"]').inner_text())
    with page.expect_file_chooser() as fc: page.click('button[data-action="import-adapter"]')
    fc.value.set_files(ap); page.wait_for_selector('text=Adaptateur importé')
    body = page.locator('.modal-body').inner_text(); check('v3 adapter imported without warning', '8 sprites' in body and 'avertissement' not in body.lower(), body[:160])
    page.get_by_role('button', name='OK').click()
    check('level editor is still offered for SYSTEM CRUSHERS', page.locator('button[data-game="black-boy-go"][data-tool="level-editor"]').count() == 1)
    page.click('.card[data-game="black-boy-go"]'); page.wait_for_selector('.topbar')
    d = page.evaluate("() => { const a = window.__genesis.session.adapter; const r = a.spec('robot'); return [a.name, a.specs.length, r.fw, r.fh, r.layout.cols, r.layout.rows, a.spec('fx_ring').fileName, a.spec('obstacle_crate').optional]; }")
    check('session uses the v3 grid sprites', d == ['SYSTEM CRUSHERS', 8, 160, 200, 6, 4, 'fx/ring.png', True], str(d))
    # import grid sheet by file name (robot) + strip (fx_ring) + single optional (obstacle_crate)
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()
    with page.expect_file_chooser() as fc: page.get_by_role('button', name='⬆ Importer').click()
    fc.value.set_files([robot, ring, crate]); page.wait_for_selector('.imp-row')
    page.get_by_role('button', name='Importer', exact=True).click(); page.wait_for_selector("text=Rapport d'import")
    rep = page.locator('.modal-body').inner_text(); check('import report: 3 accepted', 'Acceptés (3)' in rep, rep[:300])
    page.get_by_role('button', name='OK').click()
    keys = page.evaluate("() => [...window.__genesis.session.project.assets.keys()].sort()")
    check('grid sheet, strip and single optional picture imported by file name', all(k in keys for k in ('robot', 'fx_ring', 'obstacle_crate')), str(keys))
    dims = page.evaluate("() => { const a = window.__genesis.session.project.assets; return [[a.get('robot').w, a.get('robot').h, Object.keys(a.get('robot').anims).length], [a.get('fx_ring').w, a.get('fx_ring').h], [a.get('obstacle_crate').w, a.get('obstacle_crate').h]]; }")
    check('frames cut to 160x200 (4 animations), 128x128, 86x140', dims == [[160, 200, 4], [128, 128], [86, 140]], str(dims))
    page.get_by_role('button', name='⬇ Exporter').click(); page.wait_for_selector('.exp-out ul, .exp-out p.ok')
    txt = page.locator('.exp-out').inner_text(); check('export validation: no blocking error', '⛔' not in txt, txt[:300])
    with page.expect_download() as dl: page.get_by_role('button', name='Télécharger le ZIP').click()
    zp = os.path.join(OUT, 'crushers_export.zip'); dl.value.save_as(zp); z = zipfile.ZipFile(zp); names = z.namelist()
    check('zip: sheets/pictures at the game paths', all(any(n.endswith(p) for n in names) for p in ('hero_sheet.png' if False else 'robot_sheet.png', 'fx/ring.png', 'obstacles/crate.png')), str(names))
    pk = [json.loads(z.read(n)) for n in names if n.endswith('pack.json')]
    check('pack.json: sheets + sprites sections', pk and pk[0].get('sheets', {}).get('robot') == 'robot_sheet.png' and pk[0].get('sprites', {}).get('fx_ring') == 'fx/ring.png', json.dumps(pk)[:200])
    im = Image.open(io.BytesIO(z.read([n for n in names if n.endswith('robot_sheet.png')][0]))); check('robot_sheet.png = 960x800', im.size == (960, 800), str(im.size))
    check('no JavaScript error', not errors, '; '.join(errors[:3]))
    browser.close()
fails = [r for r in results if not r[1]]
print(f'\n{len(results)-len(fails)}/{len(results)} checks OK'); sys.exit(1 if fails else 0)
