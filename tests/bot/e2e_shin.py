"""End-to-end bot for Shin Cao Runners, whose adapter is the game's genesis/adapter.json (Playwright + Chromium).
Usage: npm run build:local && python3 tests/bot/e2e_shin.py
Checks: start screen, catalog tabs, import by file name AND through a game pack.json, strip timeline,
per-sprite preview poses, drawing, palette editor, export layout/format, adapter import + persistence.
"""
import io, json, os, shutil, sys, tempfile, zipfile, threading, http.server, socketserver, functools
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
shutil.copytree(os.path.join(ROOT, 'tests', 'fixtures', 'mock-game'), os.path.join(ROOT, 'dist', 'mock-game'), dirs_exist_ok=True)
errors = []
tmp = tempfile.mkdtemp()

def strip(name, fw, fh, n, color):
    im = Image.new('RGBA', (fw * n, fh), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(n): d.rectangle([i * fw + fw // 4, fh // 4, i * fw + 3 * fw // 4, fh - 2], fill=color + (255,))
    p = os.path.join(tmp, name); im.save(p); return p
files = [strip('player.png', 96, 160, 7, (230, 230, 240)), strip('enemy_agent.png', 96, 160, 2, (255, 45, 85)),
         strip('obstacle_barrier.png', 160, 80, 1, (200, 120, 40)), strip('my_sign_v2.png', 160, 208, 1, (60, 200, 180))]
pack = {'format': 'genesis-pack', 'version': 1, 'game': 'shin-cao-runners', 'palette': {'laneLine': '#112233', 'nonexistent': '#ffffff'}, 'sprites': {'obstacle.sign': {'file': 'my_sign_v2.png'}}}
pack_path = os.path.join(tmp, 'pack.json'); json.dump(pack, open(pack_path, 'w')); files.append(pack_path)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1180, 'height': 820}, accept_downloads=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)

    # 1. start screen
    page.goto(BASE); page.wait_for_selector('.card')
    ids = page.eval_on_selector_all('.card', 'els => els.map(e => e.getAttribute("data-game"))')
    check('start screen lists both games', 'black-boy-go' in ids and 'shin-cao-runners' in ids, str(ids))
    check('start screen offers adapter import', page.locator('button[data-action="import-adapter"]').count() == 1)
    page.click('.card[data-game="shin-cao-runners"]'); page.wait_for_selector('.topbar')
    d = page.evaluate("() => { const a = window.__genesis.session.adapter; return [a.name, a.specs.length, a.exportDir, a.packFormat]; }")
    check('adapter = the game\'s adapter.json (15 sprites, public/assets/pack, genesis-pack)', d == ['Shin Cao Runners', 15, 'public/assets/pack', 'genesis-pack'], str(d))

    # 2. catalog tabs
    rows = page.eval_on_selector_all('.asset-row small', 'els => els.map(e => e.textContent)')
    check('Skins tab: player + 5 enemies', sorted(rows) == ['enemy.agent', 'enemy.drone', 'enemy.gunner', 'enemy.pursuer', 'enemy.shield', 'player'], str(rows))
    page.get_by_role('button', name='Fermer').click()
    page.get_by_role('button', name='Sprites & icônes').click()
    rows = page.eval_on_selector_all('.asset-row small', 'els => els.map(e => e.textContent)')
    check('Sprites tab: 4 obstacles, bullet, 2 facades, sky, icon', len(rows) == 9 and 'obstacle.van' in rows and 'ui.pursuit_icon' in rows, str(rows))
    page.get_by_role('button', name='Fermer').click()

    # 3. import: by file name and through the game's pack.json
    with page.expect_file_chooser() as fc: page.get_by_role('button', name='⬆ Importer').click()
    fc.value.set_files(files); page.wait_for_selector('.imp-row')
    keys = page.eval_on_selector_all('.imp-row select[aria-label="Clé du jeu"]', 'els => els.map(e => e.value)')
    check('import: names and pack.json mapped to catalog keys', sorted(keys) == ['enemy.agent', 'obstacle.barrier', 'obstacle.sign', 'player'], str(keys))
    page.get_by_role('button', name='Importer', exact=True).click(); page.wait_for_selector("text=Rapport d'import")
    rep = page.locator('.modal-body').inner_text()
    check('import report: 4 accepted', 'Acceptés (4)' in rep, rep[:200])
    check('import report: unknown palette colour is reported, not silent', 'nonexistent' in rep, rep[:300])
    page.get_by_role('button', name='OK').click()
    pal = page.evaluate("() => window.__genesis.session.project.palette")
    check('pack.json palette applied (laneLine) and unknown one ignored', pal.get('laneLine') == '#112233' and 'nonexistent' not in pal, str(pal))
    sizes = page.evaluate("() => Object.fromEntries([...window.__genesis.session.project.assets.values()].map(a => [a.key, [a.w, a.h, Object.fromEntries(Object.entries(a.anims).map(([k,v]) => [k, v.length]))]]))")
    check('player: 96x160 frames, run 4 / jump 1 / slide 1 / hit 1', sizes['player'] == [96, 160, {'run': 4, 'jump': 1, 'slide': 1, 'hit': 1}], str(sizes.get('player')))
    check('enemy.agent: 2 run frames', sizes['enemy.agent'][2] == {'run': 2}, str(sizes.get('enemy.agent')))

    # 4. timeline + notes
    page.evaluate("() => window.__genesis.session.select('player')"); page.wait_for_timeout(300)
    tabs = page.eval_on_selector_all('button.tab', 'els => els.map(e => e.textContent)')
    check('timeline tabs follow the sprite\'s own animations', all(t in ' '.join(tabs) for t in ['run · 4', 'jump · 1', 'slide · 1', 'hit · 1']), str(tabs))
    notes = page.locator('.asset-notes').inner_text() if page.locator('.asset-notes').count() else ''
    check('artist notes + in-game size shown', 'Seen from behind' in notes and '1.1 × 1.85 m' in notes, notes)

    # 5. drawing
    def alpha(): return page.evaluate("() => { const c = window.__genesis.session.layer.canvas; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>0) n++; return n; }")
    before = alpha(); box = page.locator('.main-canvas').bounding_box()
    page.mouse.move(box['x'] + 200, box['y'] + 200); page.mouse.down(); page.mouse.move(box['x'] + 300, box['y'] + 260, steps=5); page.mouse.up()
    check('drawing on a strip frame changes the layer', alpha() != before, f'{before} -> {alpha()}')
    check('status becomes edited', page.evaluate("() => window.__genesis.session.project.assets.get('player').status") == 'edited')

    # 6. preview poses per sprite
    page.get_by_role('button', name='Aperçu').click(); page.wait_for_selector('.preview-canvas')
    page.select_option('select[aria-label="Corps"]', 'player'); page.wait_for_timeout(200)
    poses = page.eval_on_selector_all('button.pose', 'els => els.map(e => e.getAttribute("data-pose"))')
    check('preview poses for player = its animations', poses == ['run', 'jump', 'slide', 'hit'], str(poses))
    for p in poses:
        page.click(f'button[data-pose="{p}"]'); page.wait_for_timeout(200)
        ink = page.evaluate("""() => { const c = document.querySelector('.preview-canvas'), d = c.getContext('2d').getImageData(0,0,c.width,c.height).data, bg=[0xcf,0xe8,0xff]; let n=0; for (let i=0;i<d.length;i+=4) if (Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2])>60) n++; return n; }""")
        check(f'preview pose {p} draws the sprite', ink > 300, str(ink))
    page.select_option('select[aria-label="Corps"]', 'enemy.agent'); page.wait_for_timeout(250)
    poses = page.eval_on_selector_all('button.pose', 'els => els.map(e => e.getAttribute("data-pose"))')
    check('preview poses follow the selected sprite (enemy.agent: run only)', poses == ['run'], str(poses))

    # 7. palette editor
    page.get_by_role('button', name='Palette du jeu').click(); page.wait_for_selector('.theme-row')
    nrows = page.locator('.theme-row').count()
    check('palette editor lists the 19 game colours', nrows == 19, str(nrows))
    page.evaluate("""() => { const i = document.querySelector('.theme-row[data-color="road"] input'); i.value = '#abcdef'; i.dispatchEvent(new Event('input', {bubbles: true})); }""")
    check('changing a colour is stored in the project', page.evaluate("() => window.__genesis.session.project.palette.road") == '#abcdef')
    page.get_by_role('button', name='Utiliser neon comme couleur du pinceau').click()
    check('colour name sets the brush colour', page.evaluate("() => window.__genesis.session.color") == '#37f2c8')
    page.get_by_role('button', name='Fermer').click()

    # 7b. "Tester" button: the game (stand-in page reading ?pack=) receives the CURRENT project
    def game_pack():
        for _ in range(40):
            fr = [f for f in page.frames if f != page.main_frame]
            if fr:
                try:
                    r = fr[-1].evaluate("() => window.__pack || (window.__err ? {err: window.__err} : null)")
                    if r: return r
                except Exception: pass
            page.wait_for_timeout(250)
        return None
    page.get_by_role('button', name='▶ Tester').click(); page.wait_for_selector('input[aria-label="Adresse du jeu"]')
    page.fill('input[aria-label="Adresse du jeu"]', BASE + 'mock-game/'); page.get_by_role('button', name='Enregistrer et lancer').click()
    page.wait_for_selector('iframe.game-frame')
    gp = game_pack()
    check('Test (same domain): game loads the project pack through blob: URLs', gp and gp.get('format') == 'genesis-pack' and gp['sprites'].get('player') == [672, 160, 96, 160], str(gp)[:200])
    check('Test: palette changes reach the game', gp and gp['palette'].get('road') == '#abcdef' and gp['palette'].get('laneLine') == '#112233', str(gp and gp.get('palette')))
    check('Test: every project sprite is delivered', gp and sorted(gp['sprites']) == ['enemy.agent', 'obstacle.barrier', 'obstacle.sign', 'player'], str(gp and sorted(gp['sprites'])))
    page.get_by_role('button', name='Changer l\'adresse').click(); page.wait_for_selector('input[aria-label="Adresse du jeu"]')
    page.fill('input[aria-label="Adresse du jeu"]', BASE.replace('127.0.0.1', 'localhost') + 'mock-game/'); page.get_by_role('button', name='Enregistrer et lancer').click()
    page.wait_for_selector('iframe.game-frame')
    gp = game_pack()
    check('Test (other domain): small pack travels as data: URLs and loads', gp and gp['sprites'].get('player') == [672, 160, 96, 160], str(gp)[:200])
    page.get_by_role('button', name='Fermer').click()
    saved = page.evaluate("() => new Promise(r => { const q = indexedDB.open('genesis-engine'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('game-html:url:shin-cao-runners'); g.onsuccess = () => r(g.result); }; })")
    check('game address is remembered', saved and 'localhost' in saved, str(saved))

    # 8. export
    page.get_by_role('button', name='⬇ Exporter').click(); page.wait_for_selector('.exp-out ul, .exp-out p.ok')
    txt = page.locator('.exp-out').inner_text()
    check('export validation: no blocking error', '⛔' not in txt, txt[:300])
    with page.expect_download() as dl: page.get_by_role('button', name='Télécharger le ZIP').click()
    zp = os.path.join(OUT, 'shin_export.zip'); dl.value.save_as(zp); z = zipfile.ZipFile(zp); names = z.namelist()
    check('zip valid', z.testzip() is None)
    need = ['public/assets/pack/pack.json', 'public/assets/pack/player.png', 'public/assets/pack/enemy_agent.png', 'public/assets/pack/obstacle_barrier.png', 'public/assets/pack/obstacle_sign.png', 'PATCH_NOTES.txt', 'README_UPLOAD.txt']
    check('zip layout: public/assets/pack/<file>.png named like the catalog', all(n in names for n in need), str(names))
    pk = json.loads(z.read('public/assets/pack/pack.json'))
    check('pack.json: genesis-pack v1 for the game', pk.get('format') == 'genesis-pack' and pk.get('version') == 1 and pk.get('game') == 'shin-cao-runners', json.dumps(pk)[:200])
    check('pack.json: only changed colours (laneLine, road)', pk['palette'] == {'laneLine': '#112233', 'road': '#abcdef'}, str(pk.get('palette')))
    check('pack.json: sprite entries with file + frame size', pk['sprites'].get('player') == {'file': 'player.png', 'frameWidth': 96, 'frameHeight': 160} and pk['sprites'].get('obstacle.sign', {}).get('file') == 'obstacle_sign.png', json.dumps(pk['sprites'])[:300])
    im = Image.open(io.BytesIO(z.read('public/assets/pack/player.png')))
    check('player.png = 672x160 RGBA strip', im.size == (672, 160) and im.mode == 'RGBA', f'{im.size} {im.mode}')
    patch = z.read('PATCH_NOTES.txt').decode()
    check('PATCH_NOTES in English, no Black Boy Go! vocabulary', 'No game code change' in patch and 'SHEETDIM' not in patch)
    check('file names lower-case, no spaces', all(n == n.lower() and ' ' not in n for n in names if n.startswith('public/')))

    # 9. adapter import from the start screen + persistence
    adapter = json.load(open(os.path.join(ROOT, 'src', 'games', 'shin-cao-runners', 'adapter.json')))
    adapter['sprites'].append({'key': 'ui.new_icon', 'file': 'ui_new_icon.png', 'category': 'ui', 'frameWidth': 32, 'frameHeight': 32, 'frames': 1, 'animations': {'idle': {'frames': [0], 'fps': 1}}, 'anchor': [0, 0], 'worldSize': None, 'notes': 'new'})
    adapter['layers'] = [{'slot': 'shoes'}]
    ap = os.path.join(tmp, 'adapter.json'); json.dump(adapter, open(ap, 'w'))
    page.goto(BASE + '#'); page.reload(); page.wait_for_selector('.card')
    with page.expect_file_chooser() as fc: page.click('button[data-action="import-adapter"]')
    fc.value.set_files(ap); page.wait_for_selector('text=Adaptateur importé')
    body = page.locator('.modal-body').inner_text()
    check('adapter import: 16 sprites, warning about unsupported layers', '16 sprites' in body and 'layers' in body, body[:200])
    page.get_by_role('button', name='OK').click()
    check('still ONE card for the game (replaced, not duplicated)', page.locator('.card[data-game="shin-cao-runners"]').count() == 1)
    bad = os.path.join(tmp, 'bad.json'); json.dump({'format': 'genesis-adapter', 'version': 9}, open(bad, 'w'))
    with page.expect_file_chooser() as fc: page.click('button[data-action="import-adapter"]')
    fc.value.set_files(bad); page.wait_for_selector('.toast')
    check('invalid adapter.json gives a readable error', 'version 9' in page.locator('.toast').first.inner_text())
    page.reload(); page.wait_for_selector('.card')
    page.click('.card[data-game="shin-cao-runners"]'); page.wait_for_selector('.topbar')
    n = page.evaluate("() => window.__genesis.session.adapter.specs.length")
    check('imported adapter persists after reload (16 sprites)', n == 16, str(n))
    check('no JavaScript error during the whole session', not errors, '; '.join(errors[:3]))
    browser.close()

fails = [r for r in results if not r[1]]
print(f'\n{len(results)-len(fails)}/{len(results)} checks OK'); sys.exit(1 if fails else 0)
