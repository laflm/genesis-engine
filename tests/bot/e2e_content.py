"""Bot for the Content Editor (forms generated from adapter content.schema + enums): import adapter with `content`, import a pack,
edit items / enemies / texts / title screen, validation blocks the export, undo/redo, export, persistence.
Usage: npm run build:local && python3 tests/bot/e2e_content.py"""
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

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1180, 'height': 820}, accept_downloads=True); page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'unpkg' not in m.text and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    page.goto(BASE); page.wait_for_selector('.card')
    check('no content editor before the adapter declares `content`', page.locator('button[data-game="black-boy-go"][data-tool="content-editor"]').count() == 0)
    with page.expect_file_chooser() as fc: page.click('button[data-action="import-adapter"]')
    fc.value.set_files(ap); page.wait_for_selector('text=Adaptateur importé'); page.get_by_role('button', name='OK').click()
    btn = page.locator('button[data-game="black-boy-go"][data-tool="content-editor"]')
    check('adapter with `content` offers « Éditeur de contenu »', btn.count() == 1)
    btn.click(); page.wait_for_selector('.ce-tabs')
    tabs = page.eval_on_selector_all('.ce-tab', 'els => els.map(e => e.dataset.section)')
    check('tabs = schema sections in the configured order', tabs[:3] == ['items', 'enemies', 'levels'] and 'texts' in tabs and 'titleScreen' in tabs, str(tabs))
    check('empty pack: section says the game keeps its values', 'garde ses propres valeurs' in page.locator('.ce-main').inner_text())

    # import a pack
    with page.expect_file_chooser() as fc: page.click('[data-ce-bar="import"]')
    fc.value.set_files(example); page.wait_for_timeout(300)
    p = pack(page); check('pack imported (items, enemies, texts present)', all(k in p for k in ('items', 'enemies', 'texts', 'titleScreen')), str(list(p)))
    check('items: list of keys + form of the first entry', page.locator('.ce-key').count() == 2 and ce(page, 'items.pizzahat.price').count() == 1)

    # items
    ce(page, 'items.pizzahat.price').fill('120'); ce(page, 'items.pizzahat.price').dispatch_event('change'); page.wait_for_timeout(150)
    check('number field commits', pack(page)['items']['pizzahat']['price'] == 120)
    opts = page.eval_on_selector('[data-ce="items.pizzahat.look"]', 'e => [...e.options].map(o => o.value)')
    check('look select lists the looks of the slot (head)', opts == ['cap', 'helm', 'crown'], str(opts))
    ce(page, 'items.pizzahat.slot').select_option('weapon'); page.wait_for_timeout(150)
    opts = page.eval_on_selector('[data-ce="items.pizzahat.look"]', 'e => [...e.options].map(o => o.value)')
    check('slot change → looks follow (weapon looks, stale value flagged)', 'axe' in opts and any('⚠' in t for t in page.eval_on_selector_all('[data-ce="items.pizzahat.look"] option', 'os => os.map(o => o.textContent)')), str(opts))
    check('slot enum offers the 6 slots + empty', page.eval_on_selector('[data-ce="items.pizzahat.slot"]', 'e => e.options.length') == 7)
    ce(page, 'items.pizzahat.shop').click(); page.wait_for_timeout(200)
    check('flag unchecked removes the key', 'shop' not in pack(page)['items']['pizzahat'])
    check('unchecked flag stays visible (schema field)', ce(page, 'items.pizzahat.shop').count() == 1 and not ce(page, 'items.pizzahat.shop').is_checked())
    ce(page, 'items.pizzahat.shop').click(); page.wait_for_timeout(200)
    check('flag checked writes 1', pack(page)['items']['pizzahat']['shop'] == 1)
    page.fill('[data-ce-add="items.pizzahat.stats"]', 'str'); page.click('[data-ce-obj="items.pizzahat.stats"] [data-ce-act="add-field"]'); page.wait_for_timeout(150)
    check('« + champ » adds a stat as a number (1)', pack(page)['items']['pizzahat']['stats'].get('str') == 1)
    ce(page, 'items.pizzahat.color').fill('red'); ce(page, 'items.pizzahat.color').dispatch_event('change'); page.wait_for_timeout(200)
    check('bad colour → error counted in the toolbar, export blocked', 'erreur' in page.locator('[data-ce-bar="export"]').inner_text(), page.locator('[data-ce-bar="export"]').inner_text())
    page.click('[data-ce-bar="export"]'); page.wait_for_timeout(300)
    check('export refused while there is an error (toast, no dialog)', page.locator('.modal').count() == 0 and 'bloqué' in page.locator('.toast').last.inner_text())
    ce(page, 'items.pizzahat.color').fill('#112233'); ce(page, 'items.pizzahat.color').dispatch_event('change'); page.wait_for_timeout(200)
    check('error gone after the fix', 'erreur' not in page.locator('[data-ce-bar="export"]').inner_text())
    page.fill('[data-ce-newkey="items"]', 'laser'); page.click('[data-ce-act="new-entry"]'); page.wait_for_timeout(150)
    check('new entry from the template, selected', pack(page)['items']['laser']['price'] == 10 and ce(page, 'items.laser.price').count() == 1)
    page.click('[data-ce-act="duplicate"]'); page.wait_for_timeout(150)
    check('duplicate → laser_2', 'laser_2' in pack(page)['items'])
    ren = page.locator('[data-ce-rename="items"]'); ren.fill('laser_big'); ren.dispatch_event('change'); page.wait_for_timeout(150)
    check('rename keeps order and selection', list(pack(page)['items']) == ['pizzahat', 'megajuice', 'laser', 'laser_big'], str(list(pack(page)['items'])))
    ren = page.locator('[data-ce-rename="items"]'); ren.fill('laser'); ren.dispatch_event('change'); page.wait_for_timeout(150)
    check('rename to an existing key refused', 'existe déjà' in page.locator('.toast').last.inner_text() and 'laser_big' in pack(page)['items'])
    page.click('[data-ce-act="delete-entry"]'); page.wait_for_timeout(150)
    check('delete entry', 'laser_big' not in pack(page)['items'])
    page.click('[data-ce-bar="undo"]'); page.wait_for_timeout(150)
    check('undo restores the deleted entry', 'laser_big' in pack(page)['items'])
    page.click('[data-ce-bar="redo"]'); page.wait_for_timeout(150)
    check('redo deletes it again', 'laser_big' not in pack(page)['items'])

    # enemies
    page.click('.ce-tab[data-section="enemies"]'); page.wait_for_selector('[data-ce="enemies.goblin.hpMul"]')
    check('enemy skin is a select of skins; gold is a min–max pair', page.eval_on_selector('[data-ce="enemies.goblin.skin"]', 'e => e.options.length') == 6 and ce(page, 'enemies.goblin.gold.1').count() == 1)
    ce(page, 'enemies.goblin.gold.1').fill('9'); ce(page, 'enemies.goblin.gold.1').dispatch_event('change'); page.wait_for_timeout(150)
    check('pair commits', pack(page)['enemies']['goblin']['gold'] == [2, 9])
    ce(page, 'enemies.goblin.drops.scrap').fill('2'); ce(page, 'enemies.goblin.drops.scrap').dispatch_event('change'); page.wait_for_timeout(200)
    check('drop chance > 1 is an error', 'erreur' in page.locator('[data-ce-bar="export"]').inner_text())
    ce(page, 'enemies.goblin.drops.scrap').fill('0.5'); ce(page, 'enemies.goblin.drops.scrap').dispatch_event('change'); page.wait_for_timeout(150)

    # texts
    page.click('.ce-tab[data-section="texts"]'); page.wait_for_selector('[data-ce-texts]')
    check('texts: one tab per language with counts', page.locator('[data-lang]').count() == 2 and 'en' in page.locator('[data-lang="en"]').inner_text())
    page.click('[data-lang="fr"]'); page.wait_for_timeout(150)
    t = page.locator('[data-ce-text="fr.items.pizzahat.name"]'); t.fill('Chapeau à pizza'); t.dispatch_event('change'); page.wait_for_timeout(150)
    check('text edit commits', pack(page)['texts']['fr']['items.pizzahat.name'] == 'Chapeau à pizza')
    page.fill('[data-ce-textfilter]', 'lines'); page.wait_for_timeout(100)
    check('filter keeps matching rows only', page.locator('[data-ce-texts] .ce-row').count() == 1)
    check('list text edited one line per entry (textarea)', page.locator('textarea[data-ce-text="fr.levels.1.lines"]').count() == 1)
    page.fill('[data-ce-newtext]', 'items.laser.name'); page.click('[data-ce-act="add-text"]'); page.wait_for_timeout(200)
    check('new text key added (empty), and flagged missing in the other language', pack(page)['texts']['fr'].get('items.laser.name') == '' and 'avertissement' in page.locator('[data-ce-bar="warnings"]').inner_text())

    # title screen: array of objects
    page.click('.ce-tab[data-section="titleScreen"]'); page.wait_for_selector('[data-ce-list="titleScreen.characters"]')
    check('title screen characters: skin select + equip object + numbers', ce(page, 'titleScreen.characters.0.skin').count() == 1 and ce(page, 'titleScreen.characters.0.equip.weapon').count() == 1 and ce(page, 'titleScreen.characters.0.scale').count() == 1)
    check('bool field is a checkbox', ce(page, 'titleScreen.hideCharactersWithImages').get_attribute('type') == 'checkbox')
    page.click('[data-ce-list="titleScreen.characters"] > [data-ce-act="add-item"]'); page.wait_for_timeout(150)
    check('« + élément » copies the last character', len(pack(page)['titleScreen']['characters']) == 2)
    page.locator('[data-ce-obj="titleScreen.characters.1"] > summary [data-ce-act="up"]').click(); page.wait_for_timeout(150)
    check('↑ reorders (copy now first)', pack(page)['titleScreen']['characters'][0] == pack(page)['titleScreen']['characters'][1])
    ce(page, 'titleScreen.characters.1.skin').select_option('boss'); page.wait_for_timeout(150)
    check('nested select commits', pack(page)['titleScreen']['characters'][1]['skin'] == 'boss')

    # levels stay untouched; hud / section controls
    page.click('.ce-tab[data-section="levels"]'); page.wait_for_timeout(100)
    check('levels tab points to the Level Editor', 'Éditeur de niveaux' in page.locator('.ce-main').inner_text())
    page.click('.ce-tab[data-section="obstacleRules"]'); page.click('[data-ce-act="create-section"]'); page.wait_for_timeout(150)
    check('absent section can be created, then dropped from the pack', pack(page).get('obstacleRules') == {})
    page.click('[data-ce-act="drop-section"]'); page.wait_for_timeout(150)
    check('« Retirer la section » removes it', 'obstacleRules' not in pack(page))

    # export
    page.wait_for_function("() => window.__genesisContentSavedAt", timeout=15000)
    with page.expect_download() as dl: page.click('[data-ce-bar="export"]')
    zp = os.path.join(OUT, 'content_export.json'); dl.value.save_as(zp); out = json.load(open(zp))
    check('exported file: format/version first, file name content.json', list(out)[:2] == ['format', 'version'] and dl.value.suggested_filename == 'content.json', str(list(out)[:3]))
    check('export keeps the edits and the untouched levels', out['items']['pizzahat']['price'] == 120 and out['enemies']['goblin']['gold'] == [2, 9] and out['texts']['fr']['items.pizzahat.name'] == 'Chapeau à pizza' and out['levels'][0]['boss'] == {'kind': 'boss'}, json.dumps(out)[:200])
    check('export drops the section removed from the pack', 'obstacleRules' not in out)
    if page.locator('.modal').count(): page.get_by_role('button', name='OK').click()

    # persistence: leave the tool, come back
    page.wait_for_timeout(1800)
    page.goto(BASE + '#'); page.reload(); page.wait_for_selector('.card')
    page.locator('button[data-game="black-boy-go"][data-tool="content-editor"]').click(); page.wait_for_selector('.ce-tabs')
    p2 = pack(page)
    check('autosave: pack restored after a reload', p2['items']['pizzahat']['price'] == 120 and p2['texts']['fr']['items.pizzahat.name'] == 'Chapeau à pizza', str(list(p2)))
    # reset
    page.click('[data-ce-bar="reset"]'); page.wait_for_timeout(200)
    check('reset empties the pack (undoable)', list(pack(page)) == ['format', 'version'])
    page.click('[data-ce-bar="undo"]'); page.wait_for_timeout(150)
    check('undo brings the pack back', 'items' in pack(page))
    check('no console / page errors', not errors, str(errors[:3]))
    browser.close()

bad = [r for r in results if not r[1]]
print(f'\n{len(results) - len(bad)}/{len(results)} checks passed'); sys.exit(1 if bad else 0)
