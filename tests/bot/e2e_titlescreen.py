"""Bot for the title-screen visual editor (800x450 preview in the Content Editor, drag to move, add character/image, undo).
Usage: npm run build:local && python3 tests/bot/e2e_titlescreen.py"""
import json, os, sys, tempfile, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'bot', 'out'); os.makedirs(OUT, exist_ok=True)
FIX = os.path.join(ROOT, 'tests', 'fixtures')
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (f'  - {detail}' if detail and not ok else (f'  ({detail})' if detail else '')))
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.join(ROOT, 'dist')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}/'
errors = []; tmp = tempfile.mkdtemp()

spec = json.load(open(os.path.join(FIX, 'crushers-content-spec.json')))
anim = {'idle': {'row': 0, 'frames': [0], 'fps': 6}}
adapter = {'format': 'genesis-adapter', 'version': 3, 'game': 'black-boy-go', 'title': 'SYSTEM CRUSHERS', 'pack': {'format': 'bbg-pack', 'version': 1, 'manifest': 'pack.json', 'installPath': 'sprites/'}, 'slots': ['weapon'],
  'sprites': [{'key': 'hero', 'file': 'hero_sheet.png', 'category': 'character', 'frameWidth': 64, 'frameHeight': 64, 'columns': 1, 'rows': 1, 'layout': 'grid', 'animations': anim, 'anchor': [0.5, 0.9], 'anchorPx': [32, 58]}],
  'content': spec}
ap = os.path.join(tmp, 'adapter.json'); json.dump(adapter, open(ap, 'w'))
example = os.path.join(FIX, 'crushers-example-content.json')

def pack(page): return page.evaluate("() => JSON.parse(JSON.stringify(window.__genesisContent.pack))")
def ce(page, path): return page.locator(f'[data-ce="{path}"]')
def drag(page, gx, gy, dx, dy):
    page.locator('canvas[data-ts="canvas"]').scroll_into_view_if_needed(); box = page.locator('canvas[data-ts="canvas"]').bounding_box(); k = box['width'] / 800
    x0, y0 = box['x'] + gx * k, box['y'] + gy * k
    page.mouse.move(x0, y0); page.mouse.down(); page.mouse.move(x0 + dx * k / 2, y0 + dy * k / 2); page.mouse.move(x0 + dx * k, y0 + dy * k); page.mouse.up(); page.wait_for_timeout(200)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1180, 'height': 1000}); page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'unpkg' not in m.text and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    page.goto(BASE); page.wait_for_selector('.card')
    with page.expect_file_chooser() as fc: page.click('button[data-action="import-adapter"]')
    fc.value.set_files(ap); page.wait_for_selector('text=Adaptateur importé'); page.get_by_role('button', name='OK').click()
    page.locator('button[data-game="black-boy-go"][data-tool="content-editor"]').click(); page.wait_for_selector('.ce-tabs')
    with page.expect_file_chooser() as fc: page.click('[data-ce-bar="import"]')
    fc.value.set_files(example); page.wait_for_timeout(300)
    page.click('.ce-tab[data-section="titleScreen"]'); page.wait_for_selector('canvas[data-ts="canvas"]')
    check('title screen tab shows the 800x450 preview AND the form', page.eval_on_selector('canvas[data-ts="canvas"]', 'c => [c.width, c.height]') == [800, 450] and ce(page, 'titleScreen.characters.0.skin').count() == 1)
    px = page.evaluate("() => Array.from(document.querySelector('canvas[data-ts=canvas]').getContext('2d').getImageData(5, 5, 1, 1).data)")
    check('preview is painted (sky, opaque)', px[3] == 255 and (px[0] + px[1] + px[2]) > 0, str(px))
    drag(page, 170, 300, 0, 0)
    check('hidden character is not hit: the image above it is selected instead', 'Image #1' in page.locator('[data-ts="info"]').inner_text(), page.locator('[data-ts="info"]').inner_text())

    # remove the image: characters become visible and draggable
    page.locator('[data-ce-obj="titleScreen.images.0"] > summary [data-ce-act="remove"]').click(); page.wait_for_timeout(200)
    check('image removed from the pack', pack(page)['titleScreen']['images'] == [])
    before = pack(page)['titleScreen']['characters'][0]
    drag(page, 170, 300, 100, -20)
    after = pack(page)['titleScreen']['characters'][0]
    check('dragging the hero moves x/y in the pack (+100, -20)', after['x'] == before['x'] + 100 and after['y'] == before['y'] - 20, f"{before['x']},{before['y']} -> {after['x']},{after['y']}")
    check('other fields of the character untouched', after['skin'] == before['skin'] and after['scale'] == before['scale'] and after['equip'] == before['equip'])
    check('form shows the new x', ce(page, 'titleScreen.characters.0.x').input_value() == str(after['x']))
    page.keyboard.press('Control+z'); page.wait_for_timeout(200)
    back = pack(page)['titleScreen']['characters'][0]
    check('ONE undo restores both x and y', back['x'] == before['x'] and back['y'] == before['y'], str(back))

    # logo drag + click without move changes nothing
    lp = pack(page)['titleScreen'].get('logo', {}); lx = lp.get('x', 400); ly = lp.get('y', 120)
    drag(page, 400, 120, 0, 0); same = pack(page)['titleScreen'].get('logo', {})
    check('a click without moving does not write to the pack', same == lp)
    drag(page, lx, ly, -50, 30)
    lg = pack(page)['titleScreen']['logo']
    check('dragging the logo writes logo.x / logo.y', lg['x'] == lx - 50 and lg['y'] == ly + 30, str(lg))
    check('info line reports the selected element', 'Logo' in page.locator('[data-ts="info"]').inner_text())

    # add character / image buttons
    nc = len(pack(page)['titleScreen']['characters']); ni = len(pack(page)['titleScreen']['images'])
    page.click('[data-ts-act="add-characters"]'); page.wait_for_timeout(200)
    check('＋ Personnage appends a default character', len(pack(page)['titleScreen']['characters']) == nc + 1 and pack(page)['titleScreen']['characters'][-1]['skin'] == 'hero')
    page.click('[data-ts-act="add-images"]'); page.wait_for_timeout(200)
    check('＋ Image appends a default image', len(pack(page)['titleScreen']['images']) == ni + 1)
    drag(page, 400, 270, 40, 0)  # the new character (x 400, y 300, scale 1.8 -> body around y 190..300)
    c = pack(page)['titleScreen']['characters'][-1]
    check('the new character can be dragged', c['x'] == 440, str(c))
    page.screenshot(path=os.path.join(OUT, 'titlescreen_editor.png'))

    # form edit redraws the preview; absent section creates from defaults
    check('no JS errors', not errors, '; '.join(errors[:3]))
    browser.close()
bad = [r for r in results if not r[1]]
print(f'\n{len(results) - len(bad)}/{len(results)} checks passed'); sys.exit(1 if bad else 0)
