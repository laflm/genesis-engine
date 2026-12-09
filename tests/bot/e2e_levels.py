"""End-to-end bot for the Level Editor (Playwright + Chromium): uses the app like a user.
Usage : npm run build:local && python3 tests/bot/e2e_levels.py
"""
import json, os, sys, tempfile, threading, http.server, socketserver, functools, shutil
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIST = os.path.join(ROOT, 'dist')
OUT = os.path.join(ROOT, 'tests', 'bot', 'out'); os.makedirs(OUT, exist_ok=True)
results = []

def check(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (f'  — {detail}' if detail and not ok else (f'  ({detail})' if detail else '')))

# A fake « game » on the same origin: reads ?content=<url>, fetches it, exposes it (what the real game does).
FAKE = os.path.join(DIST, 'fakegame'); os.makedirs(FAKE, exist_ok=True)
open(os.path.join(FAKE, 'index.html'), 'w').write("""<!doctype html><meta charset=utf-8><body><pre id=out>waiting</pre><script>
const u=new URLSearchParams(location.search).get('content');
fetch(u).then(r=>r.json()).then(j=>{window.__content=j;document.getElementById('out').textContent='LEVELS='+(j.levels||[]).length}).catch(e=>{document.getElementById('out').textContent='ERR '+e});
</script>""")

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=DIST)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}/'
errors = []
tmp = tempfile.mkdtemp()

def le(page, name, nth=None):
    loc = page.locator(f'[data-le="{name}"]')
    return loc if nth is None else loc.nth(nth)
def state(page):
    return page.evaluate("() => { const s = window.__genesisLevels; return {n: s.state.levels.length, sel: s.selected, errors: s.errors.length, issues: s.issues.length, levels: JSON.parse(JSON.stringify(s.state.levels))} }")
def commit(page, loc, value):
    loc.fill(str(value)); loc.press('Tab')

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1180, 'height': 820}, accept_downloads=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'unpkg' not in m.text and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    page.on('dialog', lambda d: d.accept())

    # 1. start screen: default tool unchanged, level editor offered for BBG only
    page.goto(BASE); page.wait_for_selector('.card')
    check('level editor button under Black Boy Go!', page.locator('button[data-game="black-boy-go"][data-tool="level-editor"]').count() == 1)
    check('no level editor button for Shin Cao Runners (no levels declared)', page.locator('button[data-game="shin-cao-runners"][data-tool="level-editor"]').count() == 0)
    page.click('.card[data-game="black-boy-go"]'); page.wait_for_selector('.topbar')
    check('clicking the game card still opens the Sprite Editor', page.locator('.le').count() == 0)
    page.goto(BASE + '#'); page.reload(); page.wait_for_selector('.card')
    page.click('button[data-game="black-boy-go"][data-tool="level-editor"]'); page.wait_for_selector('.le')
    check('level editor opens from the button', True)

    # 2. initial state = the game's 3 levels, valid
    s = state(page)
    check('3 levels loaded, first selected', s['n'] == 3 and s['sel'] == 0)
    check('default levels have no issue', s['issues'] == 0, str(s['issues']))
    check('level list shows the names', 'Downtown Rustville' in le(page, 'level', 0).inner_text() and 'Overlord Tower' in le(page, 'level', 2).inner_text())
    check('preview: 3 stage blocks + 1 boss block', le(page, 'block').count() == 3 and le(page, 'block-boss').count() == 1)
    check('preview stats text', '3 étapes · 22 ennemis · 1 boutique(s)' in le(page, 'stats').inner_text(), le(page, 'stats').inner_text())
    check('issues panel says all good', 'Aucun problème' in page.locator('.le-issues').inner_text())
    check('export button has no error count', le(page, 'export').inner_text().strip() == '⬇ Exporter')

    # 3. editing + undo/redo
    commit(page, le(page, 'level-lvl'), 2)
    check('lvl edited', state(page)['levels'][0]['def']['lvl'] == 2)
    le(page, 'undo').click(); check('undo restores lvl 1', state(page)['levels'][0]['def']['lvl'] == 1)
    le(page, 'redo').click(); check('redo reapplies lvl 2', state(page)['levels'][0]['def']['lvl'] == 2)
    le(page, 'level-theme').select_option('sewer'); check('theme changed', state(page)['levels'][0]['def']['theme'] == 'sewer')
    check('preview sky follows the theme', 'rgb(61, 90, 74)' in page.locator('.le-track').get_attribute('style') or '#3d5a4a' in page.locator('.le-track').get_attribute('style'), page.locator('.le-track').get_attribute('style'))
    le(page, 'level-boss').select_option('boss2'); check('boss changed (only bosses offered)', state(page)['levels'][0]['def']['boss']['kind'] == 'boss2' and page.locator('[data-le="level-boss"] option').count() == 3)
    page.locator('[data-le="level-obstacles"] .le-chip[data-value="wall"]').click()
    check('barrier chip adds obstacles', state(page)['levels'][0]['def']['obstacles'] == ['wall'])
    page.locator('[data-le="level-obstacles"] .le-chip[data-value="wall"]').click()
    check('un-checking the last barrier removes the field', 'obstacles' not in state(page)['levels'][0]['def'])

    # 4. texts
    commit(page, le(page, 'text-name-fr'), 'Centre ruiné')
    check('French name edited', state(page)['levels'][0]['texts']['fr']['name'] == 'Centre ruiné')
    page.locator('[data-le="text-lines-en"]').fill('Line one\n\n  Line two  \n'); page.locator('[data-le="text-lines-en"]').press('Tab')
    check('dialogue lines: one per line, blanks dropped, trimmed', state(page)['levels'][0]['texts']['en']['lines'] == ['Line one', 'Line two'])

    # 5. stages
    le(page, 'stage-add').click(); check('stage added', len(state(page)['levels'][0]['def']['stages']) == 4)
    check('preview has 4 blocks', le(page, 'block').count() == 4)
    commit(page, le(page, 'stage-n', 3), 0)
    check('n=0 on an enemy stage is an error, shown and counted', state(page)['errors'] == 1 and 'entier ≥ 1' in page.locator('.le-issues').inner_text())
    check('export button shows the error count', '(1 erreur(s))' in le(page, 'export').inner_text())
    check('invalid stage row and block are flagged', page.locator('.le-stage.bad').count() == 1 and page.locator('.le-block.bad').count() == 1)
    got = False
    try:
        with page.expect_download(timeout=1500): le(page, 'export').click()
        got = True
    except Exception: pass
    check('export is blocked while there are errors (no download, toast shown)', not got and 'Export bloqué' in page.locator('.toast').first.inner_text())
    commit(page, le(page, 'stage-n', 3), 5)
    check('fixing n clears the error', state(page)['errors'] == 0)
    for _ in range(5):
        on = page.locator('[data-le="stage"]').nth(3).locator('.le-chip.on')
        if on.count(): on.first.click()
    check('empty pool is an error', state(page)['errors'] == 1 and "liste d'ennemis est vide" in page.locator('.le-issues').inner_text())
    page.locator('[data-le="stage"]').nth(3).locator('.le-chip[data-value="bat"]').click()
    check('adding an enemy to the pool fixes it', state(page)['errors'] == 0 and 'bat' in state(page)['levels'][0]['def']['stages'][3]['pool'])
    le(page, 'stage-type', 3).select_option('pinata')
    st3 = state(page)['levels'][0]['def']['stages'][3]
    check('switching to a bonus type makes the stage enemy-less', st3['pool'] is None and st3['n'] == 0 and page.locator('[data-le="stage"]').nth(3).locator('.le-chip').count() == 0)
    le(page, 'stage-type', 3).select_option('hazard')
    st3 = state(page)['levels'][0]['def']['stages'][3]
    check('switching back gives it a pool again', st3['pool'] and st3['n'] >= 1 and state(page)['errors'] == 0)
    le(page, 'stage-up', 3).click(); check('stage moved up', state(page)['levels'][0]['def']['stages'][2]['type'] == 'hazard' and state(page)['levels'][0]['def']['stages'][3]['type'] == 'hazard')
    le(page, 'stage-dup', 0).click(); check('stage duplicated', len(state(page)['levels'][0]['def']['stages']) == 5)
    le(page, 'stage-del', 1).click(); check('stage deleted', len(state(page)['levels'][0]['def']['stages']) == 4)
    page.locator('[data-le="stage"]').nth(0).locator('[data-le="stage-shop"]').check(); check('shop flag on', state(page)['levels'][0]['def']['stages'][0].get('shop') is True)
    commit(page, le(page, 'stage-len', 0), 100)
    check('short length is only a warning', state(page)['errors'] == 0 and state(page)['issues'] >= 1 and 'hors de' in page.locator('.le-issues').inner_text())
    commit(page, le(page, 'stage-len', 0), '')
    check('empty length removes the field', 'len' not in state(page)['levels'][0]['def']['stages'][0])

    # 6. levels: add / duplicate / move / delete
    le(page, 'level-add').click(); s = state(page)
    check('level added and selected', s['n'] == 4 and s['sel'] == 3 and s['levels'][3]['def']['lvl'] == 10)
    check('new level has no names → warnings, no error', s['errors'] == 0 and s['issues'] >= 2)
    le(page, 'level-dup').click(); s = state(page); check('level duplicated after the selected one', s['n'] == 5 and s['sel'] == 4)
    le(page, 'level-up').click(); check('level moved up', state(page)['sel'] == 3)
    le(page, 'level-down').click(); le(page, 'level-del').click(); s = state(page)
    check('level deleted, selection clamped', s['n'] == 4 and s['sel'] == 3)
    page.locator('[data-le="level"]').nth(0).click(); check('clicking a level selects it', state(page)['sel'] == 0)
    for _ in range(80):
        if not page.locator('[data-le="undo"]').is_enabled(): break
        le(page, 'undo').click()
    check('undo all the way back restores the 3 default levels', state(page)['n'] == 3 and state(page)['issues'] == 0 and state(page)['levels'][0]['def']['lvl'] == 1)

    # 7. export + import round trip
    commit(page, le(page, 'level-lvl'), 3); commit(page, le(page, 'text-name-en'), 'Rusty Downtown')
    with page.expect_download() as dl: le(page, 'export').click()
    path = os.path.join(tmp, 'exported.json'); dl.value.save_as(path)
    check('download is named content.json', dl.value.suggested_filename == 'content.json', dl.value.suggested_filename)
    ex = json.load(open(path))
    check('exported pack: format/version/3 levels', ex['format'] == 'bbg-content' and ex['version'] == 1 and len(ex['levels']) == 3)
    check('exported edits present (lvl 3, EN name)', ex['levels'][0]['lvl'] == 3 and ex['texts']['en']['levels.0.name'] == 'Rusty Downtown')
    check('exported shop flag is 1 and bonus stage pool null', ex['levels'][1]['stages'][2]['shop'] == 1 and ex['levels'][1]['stages'][1]['pool'] is None)
    check('only levels + texts when nothing was imported', sorted(ex.keys()) == ['format', 'levels', 'texts', 'version'], str(sorted(ex.keys())))
    page.get_by_role('button', name='OK').click()

    pack = {'format': 'bbg-content', 'version': 1, 'items': {'newsword': {'slot': 'weapon', 'price': 9}}, 'hud': {'hp': {'show': True}},
            'enemies': {'ghost': {'skin': 'robot', 'xp': 1}, 'boss4': {'skin': 'boss', 'boss': 1}},
            'levels': [{'lvl': 5, 'theme': 'night', 'wind': 3, 'stages': [{'type': 'normal', 'n': 4, 'pool': ['ghost'], 'gravity': 2}], 'boss': {'kind': 'boss4'}}],
            'texts': {'en': {'levels.0.name': 'Ghost Town', 'items.newsword.name': 'New Sword'}, 'es': {'menu.close': 'Cerrar'}}}
    pp = os.path.join(tmp, 'pack.json'); json.dump(pack, open(pp, 'w'))
    with page.expect_file_chooser() as fc: le(page, 'import').click()
    fc.value.set_files(pp); page.wait_for_selector('text=Content pack importé')
    check('import report shown', '1 niveau(x)' in page.locator('.modal-body').inner_text())
    page.get_by_role('button', name='OK').click()
    s = state(page)
    check('imported level replaces the list (1 level)', s['n'] == 1 and s['levels'][0]['def']['lvl'] == 5 and s['errors'] == 0, str(s['issues']))
    check('pack enemies (ghost, boss4) usable: no error', s['errors'] == 0)
    check('pool chips include the pack enemy ghost', page.locator('[data-le="stage"] .le-chip[data-value="ghost"]').count() == 1)
    check('boss select offers the pack boss', page.locator('[data-le="level-boss"] option[value="boss4"]').count() == 1)
    check('imported name shown', page.locator('[data-le="text-name-en"]').input_value() == 'Ghost Town')
    le(page, 'level-lvl').fill('6'); le(page, 'level-lvl').press('Tab')
    with page.expect_download() as dl: le(page, 'export').click()
    dl.value.save_as(os.path.join(tmp, 'ex2.json')); ex2 = json.load(open(os.path.join(tmp, 'ex2.json')))
    page.get_by_role('button', name='OK').click()
    check('export keeps items, hud, enemies untouched', ex2['items'] == pack['items'] and ex2['hud'] == pack['hud'] and ex2['enemies'] == pack['enemies'])
    check('export keeps unknown level/stage fields', ex2['levels'][0]['wind'] == 3 and ex2['levels'][0]['stages'][0]['gravity'] == 2 and ex2['levels'][0]['lvl'] == 6)
    check('export keeps foreign texts and other languages', ex2['texts']['en']['items.newsword.name'] == 'New Sword' and ex2['texts']['es'] == {'menu.close': 'Cerrar'})
    le(page, 'undo').click(); le(page, 'undo').click() if page.locator('[data-le="undo"]').is_enabled() else None
    le(page, 'undo').click() if page.locator('[data-le="undo"]').is_enabled() else None
    check('undo of the import restores the previous levels', state(page)['n'] == 3, str(state(page)['n']))

    bad = os.path.join(tmp, 'bad.json'); json.dump({'format': 'nope', 'version': 1}, open(bad, 'w'))
    with page.expect_file_chooser() as fc: le(page, 'import').click()
    fc.value.set_files(bad); page.wait_for_selector('.toast')
    check('wrong-format file gives a readable error and changes nothing', 'content pack' in page.locator('.toast').last.inner_text() and state(page)['n'] == 3)
    badj = os.path.join(tmp, 'bad2.json'); open(badj, 'w').write('{not json')
    with page.expect_file_chooser() as fc: le(page, 'import').click()
    fc.value.set_files(badj); page.wait_for_timeout(300)
    check('invalid JSON gives a readable error', 'JSON invalide' in ' '.join(page.locator('.toast').all_inner_texts()))

    # 8. reset
    le(page, 'reset').click(); check('reset restores the game levels', state(page)['n'] == 3 and state(page)['levels'][0]['def']['lvl'] == 1)

    # 9. test in the game (fake game honoring ?content=, same origin → blob URL)
    commit(page, le(page, 'level-lvl'), 4)
    le(page, 'test').click(); page.wait_for_selector('[data-le="game-url"]')
    page.fill('[data-le="game-url"]', BASE + 'fakegame/index.html'); page.get_by_role('button', name='Enregistrer et lancer').click()
    page.wait_for_selector('[data-le="game-frame"]')
    fr = page.frame_locator('[data-le="game-frame"]'); fr.locator('#out').wait_for()
    page.wait_for_function("() => { const f = document.querySelector('[data-le=\"game-frame\"]'); return f && f.contentWindow && f.contentWindow.__content }", timeout=5000)
    loaded = page.evaluate("() => document.querySelector('[data-le=\"game-frame\"]').contentWindow.__content")
    check('game received the pack through ?content= (3 levels, lvl 4, format ok)', loaded['format'] == 'bbg-content' and len(loaded['levels']) == 3 and loaded['levels'][0]['lvl'] == 4)
    src = page.locator('[data-le="game-frame"]').get_attribute('src')
    check('same-origin test uses a blob: URL', 'content=blob%3A' in src, src[:120])
    page.get_by_role('button', name='Fermer').click()
    commit(page, le(page, 'stage-n', 0), 0)
    le(page, 'test').click(); page.wait_for_timeout(300)
    check('test is refused while the pack has errors', page.locator('[data-le="game-frame"]').count() == 0 and 'erreur' in page.locator('.toast').last.inner_text())
    commit(page, le(page, 'stage-n', 0), 6)

    # 10. autosave survives a reload
    page.wait_for_function("() => window.__genesisLevelsSavedAt > 0", timeout=5000)
    page.wait_for_timeout(2200)
    page.reload(); page.wait_for_selector('.le')   # the address (#game=…&tool=…) brings the editor back
    s = state(page)
    check('work is restored after reload (autosave)', s['n'] == 3 and s['levels'][0]['def']['lvl'] == 4, str(s['levels'][0]['def']['lvl']))

    # 10b. game / tool switcher (src/ui/switcher.ts), from the level editor and the sprite editor
    def sw_open():
        # the sprite editor opens its « Choisir un sprite » picker first: close it, it covers the top bar
        if page.locator('.modal:has-text("Choisir un sprite")').count(): page.click('.modal button:has-text("Fermer")')
        page.click('[data-action="switcher"]'); page.wait_for_selector('.sw-list')
    sw_open()
    check('switcher lists both games', page.locator('.sw-row').count() == 2)
    check('BBG offers sprite + level editor', page.locator('.sw-row[data-game="black-boy-go"] button[data-tool]').count() == 2)
    check('Shin offers only the sprite editor', page.locator('.sw-row[data-game="shin-cao-runners"] button[data-tool]').count() == 1)
    check('current tool button is disabled', page.locator('button[data-game="black-boy-go"][data-tool="level-editor"]').is_disabled())
    commit(page, le(page, 'level-lvl'), 3)   # unsaved-looking edit must survive the switch (autosave)
    page.click('button[data-game="black-boy-go"][data-tool="sprite-editor"]'); page.wait_for_selector('.topbar')
    check('switch level editor -> sprite editor', page.locator('.le').count() == 0 and page.locator('.topbar').count() == 1)
    check('url hash follows the switch', 'game=black-boy-go' in page.evaluate('location.hash') and 'tool=' not in page.evaluate('location.hash'))
    sw_open(); page.click('button[data-game="shin-cao-runners"][data-tool="sprite-editor"]'); page.wait_for_selector('.topbar')
    check('switch to another game', 'Shin' in page.locator('.brand').inner_text(), page.locator('.brand').inner_text())
    sw_open(); check('in Shin, only its own tool exists', page.locator('.sw-row[data-game="shin-cao-runners"] button[data-tool]').count() == 1)
    page.click('button[data-game="black-boy-go"][data-tool="level-editor"]'); page.wait_for_selector('.le')
    check('back to the level editor of BBG', 'level-editor' in page.evaluate('location.hash'))
    check('edit made before leaving is still there', state(page)['levels'][0]['def']['lvl'] == 3, str(state(page)['levels'][0]['def']['lvl']))
    commit(page, le(page, 'level-lvl'), 1)
    sw_open(); page.click('text=Écran de démarrage'); page.wait_for_selector('.card')
    check('switcher can return to the start screen', page.locator('.le').count() == 0)
    page.click('button[data-game="black-boy-go"][data-tool="level-editor"]'); page.wait_for_selector('.le')
    sw_open(); page.click('text=Fermer')
    check('switcher closes without changing anything', page.locator('.sw-list').count() == 0 and page.locator('.le').count() == 1)

    # 11. layout on iPad landscape and portrait, then back to the game list
    page.screenshot(path=os.path.join(OUT, 'levels_landscape.png'))
    page.set_viewport_size({'width': 820, 'height': 1180}); page.wait_for_timeout(200)
    page.screenshot(path=os.path.join(OUT, 'levels_portrait.png'))
    ov = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
    check('no horizontal page overflow in portrait', not ov)
    small = page.evaluate("() => [...document.querySelectorAll('.le button, .le select, .le input[type=number]')].filter(e => e.getBoundingClientRect().height < 34 && e.offsetParent).length")
    check('touch targets are not tiny (>= 34 px)', small == 0, str(small))
    page.set_viewport_size({'width': 1180, 'height': 820})
    le(page, 'home').click(); page.wait_for_selector('.card')
    check('back button returns to the game list', page.locator('.le').count() == 0)
    check('no JavaScript error during the whole session', not errors, '; '.join(errors[:3]))
    browser.close()

shutil.rmtree(FAKE, ignore_errors=True)
fails = [r for r in results if not r[1]]
print(f'\n{len(results)-len(fails)}/{len(results)} checks OK'); sys.exit(1 if fails else 0)
