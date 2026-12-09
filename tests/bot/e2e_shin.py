"""End-to-end bot for Shin Cao Runners, whose adapter is the game's genesis/adapter.json (Playwright + Chromium).
Usage: npm run build:local && python3 tests/bot/e2e_shin.py
Checks: start screen, catalog tabs, import by file name AND through a game pack.json, strip timeline,
per-sprite preview poses, layered character look (adapter v2), drawing, palette editor, export layout/format, adapter import + persistence.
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

def strip(name, fw, fh, n, color, box=(0.25, 0.25, 0.75, 1.0)):
    im = Image.new('RGBA', (fw * n, fh), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(n): d.rectangle([i * fw + int(fw * box[0]), int(fh * box[1]), i * fw + int(fw * box[2]), int(fh * box[3]) - 2], fill=color + (255,))
    p = os.path.join(tmp, name); im.save(p); return p
files = [strip('layer_body_base.png', 96, 160, 12, (200, 200, 200), (0.1, 0.1, 0.9, 1.0)), strip('layer_hair_afro.png', 96, 160, 12, (200, 200, 200), (0.3, 0.0, 0.7, 0.2)), strip('layer_shirt_tee.png', 96, 160, 12, (240, 240, 240), (0.4, 0.5, 0.6, 0.7)), strip('enemy_agent.png', 96, 160, 2, (255, 45, 85)),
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
    check('adapter = the game\'s adapter.json (55 sprites, public/assets/pack, genesis-pack)', d == ['Shin Cao Runners', 55, 'public/assets/pack', 'genesis-pack'], str(d))

    # 2. catalog tabs
    rows = page.eval_on_selector_all('.asset-row small', 'els => els.map(e => e.textContent)')
    check('Skins tab: the 5 enemies', sorted(rows) == ['enemy.agent', 'enemy.drone', 'enemy.gunner', 'enemy.pursuer', 'enemy.shield'], str(rows))
    page.get_by_role('button', name='Fermer').click()
    tabnames = page.eval_on_selector_all('.modes button, button.tab', 'els => els.map(e => e.textContent)')
    check('Personnage tab exists, Équipements tab hidden (no items in this game)', 'Personnage' in tabnames and 'Équipements' not in tabnames, str(tabnames))
    page.get_by_role('button', name='Personnage', exact=True).click()
    rows = page.eval_on_selector_all('.asset-row small', 'els => els.map(e => e.textContent)')
    check('Personnage tab: 24 character pieces', len(rows) == 24 and all(r.startswith('layer.') for r in rows), str(len(rows)))
    page.get_by_role('button', name='Fermer').click()
    page.get_by_role('button', name='Sprites & icônes').click()
    rows = page.eval_on_selector_all('.asset-row small', 'els => els.map(e => e.textContent)')
    check('Sprites tab: 26 (obstacles, projectiles, fx, vehicles, rival, pickups, scenery, sky, icons)', len(rows) == 26 and 'obstacle.roadblock' in rows and 'vehicle.car' in rows and 'fx.dash' in rows and not any(r.startswith('layer.') for r in rows), str(rows))
    page.get_by_role('button', name='Fermer').click()

    # 2b. sub-tabs of the picker: one per type of sprite, character split from equipment
    def picker(mode):
        page.get_by_role('button', name=mode, exact=True).click()
        page.wait_for_selector('.asset-tabs')   # switching mode opens the picker by itself
    def tab(id_): page.click(f'.asset-tabs [data-tab="{id_}"]')
    def rows_(): return page.eval_on_selector_all('.asset-row', 'els => els.map(e => e.dataset.key)')
    picker('Personnage')
    ids = page.eval_on_selector_all('.asset-tabs [data-tab]', 'els => els.map(e => e.dataset.tab)')
    check('Personnage mode: tabs Tous / Personnage / Équipement', ids == ['all', 'character', 'equipment'], str(ids))
    tab('character'); r = rows_()
    check('Personnage tab: body, mouth, eyes, brows, hair only (10)', len(r) == 10 and all(k.split('.')[1] in ('body', 'mouth', 'eyes', 'brows', 'hair') for k in r), str(r))
    tab('equipment'); r = rows_()
    check('Équipement tab: shoes, pants, shirt, chain, accessory (14)', len(r) == 14 and all(k.split('.')[1] in ('shoes', 'pants', 'shirt', 'chain', 'accessory') for k in r), str(r))
    chips = page.eval_on_selector_all('.asset-slots [data-slot]', 'els => els.map(e => e.dataset.slot)')
    check('Équipement tab: one chip per piece type + « all »', chips == ['all', 'shoes', 'pants', 'shirt', 'chain', 'accessory'], str(chips))
    page.click('.asset-slots [data-slot="shoes"]')
    check('chip « Chaussures » filters to the 2 shoes', sorted(rows_()) == ['layer.shoes.boots', 'layer.shoes.sneakers'], str(rows_()))
    check('chip label is the French name', 'Chaussures' in page.locator('.asset-slots').inner_text())
    page.fill('.modal input[type=search]', 'cap')
    check('search inside a tab drops a chip that no longer matches anything', rows_() == ['layer.accessory.cap'] and page.locator('.asset-slots [data-slot]').count() == 0, str(rows_()))
    page.fill('.modal input[type=search]', '')
    tab('all'); check('« Tous » shows the 24 pieces', len(rows_()) == 24)
    page.get_by_role('button', name='Fermer').click()
    picker('Sprites & icônes')
    ids = page.eval_on_selector_all('.asset-tabs [data-tab]', 'els => els.map(e => e.dataset.tab)')
    check('Sprites mode: one tab per sprite type', ids == ['all', 'obstacles', 'projectiles', 'fx', 'vehicles', 'rivals', 'pickups', 'scenery', 'background', 'ui'], str(ids))
    tab('ui'); r = rows_()
    check('UI tab: 4 chain/revive icons + pursuit icon', sorted(r) == ['icon.chain_breaker', 'icon.chain_phantom', 'icon.chain_spark', 'icon.revive', 'ui.pursuit_icon'], str(r))
    tab('pickups'); check('Bonus & pièces tab: coin + 3 bonuses', len(rows_()) == 4, str(rows_()))
    tab('obstacles'); check('Obstacles tab: 6', len(rows_()) == 6, str(rows_()))
    page.click('.asset-row[data-key="obstacle.barrier"]'); page.wait_for_function("() => window.__genesis.session.asset?.key === 'obstacle.barrier'")
    check('picking a sprite from a sub-tab selects it and closes the picker', page.locator('.modal').count() == 0)
    page.click('.asset-btn'); page.wait_for_selector('.asset-tabs')
    check('the picker reopens on the last tab of the mode', page.locator('.asset-tabs [data-tab="obstacles"].on').count() == 1)
    page.get_by_role('button', name='Fermer').click()
    page.get_by_role('button', name='Skins').click(); page.wait_for_selector('.asset-row')
    check('Skins mode (only enemies): no tab row, nothing to choose', page.locator('.asset-tabs [data-tab]').count() == 0)
    page.get_by_role('button', name='Fermer').click()

    # 3. import: by file name and through the game's pack.json
    with page.expect_file_chooser() as fc: page.get_by_role('button', name='⬆ Importer').click()
    fc.value.set_files(files); page.wait_for_selector('.imp-row')
    keys = page.eval_on_selector_all('.imp-row select[aria-label="Clé du jeu"]', 'els => els.map(e => e.value)')
    check('import: names and pack.json mapped to catalog keys', sorted(keys) == ['enemy.agent', 'layer.body.base', 'layer.hair.afro', 'layer.shirt.tee', 'obstacle.barrier', 'obstacle.sign'], str(keys))
    page.get_by_role('button', name='Importer', exact=True).click(); page.wait_for_selector("text=Rapport d'import")
    rep = page.locator('.modal-body').inner_text()
    check('import report: 6 accepted', 'Acceptés (6)' in rep, rep[:200])
    check('import report: unknown palette colour is reported, not silent', 'nonexistent' in rep, rep[:300])
    page.get_by_role('button', name='OK').click()
    pal = page.evaluate("() => window.__genesis.session.project.palette")
    check('pack.json palette applied (laneLine) and unknown one ignored', pal.get('laneLine') == '#112233' and 'nonexistent' not in pal, str(pal))
    sizes = page.evaluate("() => Object.fromEntries([...window.__genesis.session.project.assets.values()].map(a => [a.key, [a.w, a.h, Object.fromEntries(Object.entries(a.anims).map(([k,v]) => [k, v.length]))]]))")
    ANIMS = {'run': 4, 'jump': 1, 'slide': 1, 'hit': 1, 'attack': 1, 'dash': 1, 'laneLeft': 1, 'laneRight': 1, 'front': 1}
    check('layer.body.base: 96x160 frames, 9 animations over 12 frames', sizes['layer.body.base'] == [96, 160, ANIMS], str(sizes.get('layer.body.base')))
    check('enemy.agent: 2 run frames', sizes['enemy.agent'][2] == {'run': 2}, str(sizes.get('enemy.agent')))

    # 4. timeline + notes
    page.evaluate("() => window.__genesis.session.select('layer.body.base')"); page.wait_for_timeout(300)
    tabs = page.eval_on_selector_all('button.tab', 'els => els.map(e => e.textContent)')
    check('timeline tabs follow the sprite\'s own animations', all(t in ' '.join(tabs) for t in ['run · 4', 'jump · 1', 'front · 1', 'laneLeft · 1']), str(tabs))
    notes = page.locator('.asset-notes').inner_text() if page.locator('.asset-notes').count() else ''
    check('artist notes + in-game size shown', 'LIGHT GREY' in notes and '1.1 × 1.85 m' in notes, notes)

    # 5. drawing
    def alpha(): return page.evaluate("() => { const c = window.__genesis.session.layer.canvas; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>0) n++; return n; }")
    before = alpha(); box = page.locator('.main-canvas').bounding_box()
    page.mouse.move(box['x'] + 200, box['y'] + 200); page.mouse.down(); page.mouse.move(box['x'] + 300, box['y'] + 260, steps=5); page.mouse.up()
    check('drawing on a strip frame changes the layer', alpha() != before, f'{before} -> {alpha()}')
    check('status becomes edited', page.evaluate("() => window.__genesis.session.project.assets.get('layer.body.base').status") == 'edited')

    # 6. preview poses per sprite
    page.get_by_role('button', name='Aperçu').click(); page.wait_for_selector('.preview-canvas')
    page.wait_for_timeout(200)
    poses = page.eval_on_selector_all('button.pose', 'els => els.map(e => e.getAttribute("data-pose"))')
    check('preview poses (look mode) = animations of the character pieces', poses == list(ANIMS), str(poses))
    for p in poses:
        page.click(f'button[data-pose="{p}"]'); page.wait_for_timeout(200)
        ink = page.evaluate("""() => { const c = document.querySelector('.preview-canvas'), d = c.getContext('2d').getImageData(0,0,c.width,c.height).data, bg=[0xcf,0xe8,0xff]; let n=0; for (let i=0;i<d.length;i+=4) if (Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2])>60) n++; return n; }""")
        check(f'preview pose {p} draws the sprite', ink > 300, str(ink))
    # 6b. layered look (adapter v2): one select per slot, tint swatches, grey x colour
    check('look panel: 10 slots, 12 tint colours', page.locator('.look select').count() == 10 and page.locator('.look .swatch').count() == 12, f"{page.locator('.look select').count()} {page.locator('.look .swatch').count()}")
    check('look panel: optional slots (hair, accessory) can be empty', page.locator('.look select[data-slot="hair"] option[value=""]').count() == 1 and page.locator('.look select[data-slot="body"] option[value=""]').count() == 0)
    page.click('button.pose[data-pose="front"]'); page.wait_for_timeout(200)
    INK = """() => { const c = document.querySelector('.preview-canvas'), d = c.getContext('2d').getImageData(0,0,c.width,c.height).data, bg=[0xcf,0xe8,0xff]; let n=0, r=0, b=0; for (let i=0;i<d.length;i+=4) if (Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2])>60) { n++; r+=d[i]; b+=d[i+2]; } return [n, n ? r/n : 0, n ? b/n : 0]; }"""
    page.click('.look-tint[data-channel="skin"] .swatch[data-color="#f3d2b3"]'); page.wait_for_timeout(250); light = page.evaluate(INK)
    page.click('.look-tint[data-channel="skin"] .swatch[data-color="#4a3020"]'); page.wait_for_timeout(250); dark = page.evaluate(INK)
    check('skin tint multiplies the grey body (light vs dark skin)', light[0] > 500 and light[1] > dark[1] + 25, f'{light} {dark}')
    page.select_option('.look select[data-slot="hair"]', ''); page.wait_for_timeout(250); nohair = page.evaluate(INK)
    page.select_option('.look select[data-slot="hair"]', 'afro'); page.wait_for_timeout(250); hair = page.evaluate(INK)
    check('hair slot: empty removes the piece, afro draws it', nohair[0] != hair[0], f'{nohair[0]} vs {hair[0]}')
    page.select_option('.look select[data-slot="shirt"]', 'hoodie'); page.wait_for_timeout(250)
    check('a piece not imported yet is skipped without error', page.evaluate(INK)[0] > 300)
    page.uncheck('input[aria-label="Aperçu du personnage"]'); page.wait_for_timeout(200)
    page.select_option('select[aria-label="Corps"]', 'enemy.agent'); page.wait_for_timeout(250)
    poses = page.eval_on_selector_all('button.pose', 'els => els.map(e => e.getAttribute("data-pose"))')
    check('look off: preview follows the selected sprite (enemy.agent: run only)', poses == ['run'], str(poses))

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
    check('Test (same domain): game loads the project pack through blob: URLs', gp and gp.get('format') == 'genesis-pack' and gp['sprites'].get('layer.body.base') == [1152, 160, 96, 160], str(gp)[:200])
    check('Test: palette changes reach the game', gp and gp['palette'].get('road') == '#abcdef' and gp['palette'].get('laneLine') == '#112233', str(gp and gp.get('palette')))
    check('Test: every project sprite is delivered', gp and sorted(gp['sprites']) == ['enemy.agent', 'layer.body.base', 'layer.hair.afro', 'layer.shirt.tee', 'obstacle.barrier', 'obstacle.sign'], str(gp and sorted(gp['sprites'])))
    page.get_by_role('button', name='Changer l\'adresse').click(); page.wait_for_selector('input[aria-label="Adresse du jeu"]')
    page.fill('input[aria-label="Adresse du jeu"]', BASE.replace('127.0.0.1', 'localhost') + 'mock-game/'); page.get_by_role('button', name='Enregistrer et lancer').click()
    page.wait_for_selector('iframe.game-frame')
    gp = game_pack()
    check('Test (other domain): small pack travels as data: URLs and loads', gp and gp['sprites'].get('layer.body.base') == [1152, 160, 96, 160], str(gp)[:200])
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
    need = ['public/assets/pack/pack.json', 'public/assets/pack/layer_body_base.png', 'public/assets/pack/layer_hair_afro.png', 'public/assets/pack/enemy_agent.png', 'public/assets/pack/obstacle_barrier.png', 'public/assets/pack/obstacle_sign.png', 'PATCH_NOTES.txt', 'README_UPLOAD.txt']
    check('zip layout: public/assets/pack/<file>.png named like the catalog', all(n in names for n in need), str(names))
    pk = json.loads(z.read('public/assets/pack/pack.json'))
    check('pack.json: genesis-pack v1 for the game', pk.get('format') == 'genesis-pack' and pk.get('version') == 1 and pk.get('game') == 'shin-cao-runners', json.dumps(pk)[:200])
    check('pack.json: only changed colours (laneLine, road)', pk['palette'] == {'laneLine': '#112233', 'road': '#abcdef'}, str(pk.get('palette')))
    check('pack.json: sprite entries with file + frame size', pk['sprites'].get('layer.body.base') == {'file': 'layer_body_base.png', 'frameWidth': 96, 'frameHeight': 160} and pk['sprites'].get('obstacle.sign', {}).get('file') == 'obstacle_sign.png', json.dumps(pk['sprites'])[:300])
    im = Image.open(io.BytesIO(z.read('public/assets/pack/layer_body_base.png')))
    check('layer_body_base.png = 1152x160 RGBA strip', im.size == (1152, 160) and im.mode == 'RGBA', f'{im.size} {im.mode}')
    patch = z.read('PATCH_NOTES.txt').decode()
    check('PATCH_NOTES in English, no Black Boy Go! vocabulary', 'No game code change' in patch and 'SHEETDIM' not in patch)
    check('file names lower-case, no spaces', all(n == n.lower() and ' ' not in n for n in names if n.startswith('public/')))

    # 9. adapter import from the start screen + persistence
    adapter = json.load(open(os.path.join(ROOT, 'src', 'games', 'shin-cao-runners', 'adapter.json')))
    adapter['sprites'].append({'key': 'ui.new_icon', 'file': 'ui_new_icon.png', 'category': 'ui', 'frameWidth': 32, 'frameHeight': 32, 'frames': 1, 'animations': {'idle': {'frames': [0], 'fps': 1}}, 'anchor': [0, 0], 'worldSize': None, 'notes': 'new'})
    adapter['layers'][0]['items']['ghost'] = 'layer.body.nope'
    ap = os.path.join(tmp, 'adapter.json'); json.dump(adapter, open(ap, 'w'))
    page.goto(BASE + '#'); page.reload(); page.wait_for_selector('.card')
    with page.expect_file_chooser() as fc: page.click('button[data-action="import-adapter"]')
    fc.value.set_files(ap); page.wait_for_selector('text=Adaptateur importé')
    body = page.locator('.modal-body').inner_text()
    check('adapter import: 56 sprites, warning about the unknown layer piece', '56 sprites' in body and 'layers.body.ghost' in body, body[:200])
    page.get_by_role('button', name='OK').click()
    check('still ONE card for the game (replaced, not duplicated)', page.locator('.card[data-game="shin-cao-runners"]').count() == 1)
    bad = os.path.join(tmp, 'bad.json'); json.dump({'format': 'genesis-adapter', 'version': 9}, open(bad, 'w'))
    with page.expect_file_chooser() as fc: page.click('button[data-action="import-adapter"]')
    fc.value.set_files(bad); page.wait_for_selector('.toast')
    check('invalid adapter.json gives a readable error', 'version 9' in page.locator('.toast').first.inner_text())
    page.reload(); page.wait_for_selector('.card')
    page.click('.card[data-game="shin-cao-runners"]'); page.wait_for_selector('.topbar')
    n = page.evaluate("() => window.__genesis.session.adapter.specs.length")
    check('imported adapter persists after reload (56 sprites)', n == 56, str(n))
    # 2c. scale ghost: the player, transparent, at game scale, on every sprite except the character's own pieces
    def canvas_img(): page.wait_for_timeout(250); return page.evaluate("() => document.querySelector('.main-canvas').toDataURL()")
    def select(key): page.evaluate(f"() => window.__genesis.session.select('{key}')"); page.wait_for_timeout(150)
    check('scale ghost button exists and is on by default', page.locator('[data-action="scale-ghost"].active').count() == 1)
    for key in ['obstacle.barrier', 'enemy.agent', 'vehicle.car', 'pickup.coin', 'fx.dash']:
        select(key); on = canvas_img(); page.click('[data-action="scale-ghost"]'); off = canvas_img(); page.click('[data-action="scale-ghost"]')
        check(f'ghost visible on {key} (canvas differs with the toggle)', on != off)
    for key in ['layer.hair.afro', 'layer.shirt.tee', 'layer.shoes.boots', 'layer.accessory.cap', 'layer.eyes.sharp']:
        select(key); on = canvas_img(); page.click('[data-action="scale-ghost"]'); off = canvas_img(); page.click('[data-action="scale-ghost"]')
        check(f'body shown behind {key} (canvas differs with the toggle)', on != off)
    for key in ['layer.body.base', 'ui.pursuit_icon', 'background.sky']:
        select(key); on = canvas_img(); page.click('[data-action="scale-ghost"]'); off = canvas_img(); page.click('[data-action="scale-ghost"]')
        check(f'no ghost on {key} ' + ('(it IS the body)' if key.startswith('layer') else '(no game size)'), on == off)
    page.click('[data-action="scale-ghost"]'); check('toggle turns the ghost off', page.locator('[data-action="scale-ghost"].active').count() == 0)
    page.click('[data-action="scale-ghost"]')
    # 2d. picture quality: Standard <-> 2K (project dialog), sheets wrapped onto rows, columns in pack.json, persisted
    dims = lambda: page.evaluate("() => Object.fromEntries([...window.__genesis.session.project.assets.values()].map(a => [a.key, [a.w, a.h]]))")
    page.get_by_role('button', name='📁').click(); page.wait_for_selector('select[data-action="quality"]')
    check('quality selector offered (game has 2K sizes), Standard selected', page.input_value('select[data-action="quality"]') == 'standard')
    before = dims(); check('imported sheets are at catalog size before the switch', before.get('layer_body_base') == [96, 160] or before.get('layer.body.base') == [96, 160], str(before)[:200])
    page.select_option('select[data-action="quality"]', '2k'); page.wait_for_timeout(1200)
    q = page.evaluate("() => { const a = window.__genesis.session.adapter; const s = a.spec('layer.body.base'); return [a.quality, s.fw, s.fh, s.columns, s.layout.cols, s.layout.rows]; }")
    check('2K: adapter quality + body sheet 524x872, 7 columns x 2 rows', q == ['2k', 524, 872, 7, 7, 2], str(q))
    after = dims(); check('existing drawings were resized to 2K frames', after.get('layer.body.base') == [524, 872] and after.get('enemy.agent') == [524, 872], str(after)[:200])
    page.keyboard.press('Escape')
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()
    page.get_by_role('button', name='⬇ Exporter').click(); page.wait_for_selector('.exp-out ul, .exp-out p.ok')
    txt = page.locator('.exp-out').inner_text(); check('2K export validation: no blocking error', '⛔' not in txt, txt[:300])
    with page.expect_download() as dl: page.get_by_role('button', name='Télécharger le ZIP').click()
    zp = os.path.join(OUT, 'shin_export_2k.zip'); dl.value.save_as(zp); z = zipfile.ZipFile(zp)
    pk = json.loads(z.read('public/assets/pack/pack.json'))
    check('2K pack.json: body sheet has frame 524x872 and columns 7', pk['sprites'].get('layer.body.base') == {'file': 'layer_body_base.png', 'frameWidth': 524, 'frameHeight': 872, 'columns': 7}, json.dumps(pk['sprites'].get('layer.body.base')))
    check('2K pack.json: single-row sheets have no columns', 'columns' not in pk['sprites'].get('enemy.agent', {}) and pk['sprites'].get('obstacle.sign', {}).get('frameWidth') == 906, json.dumps(pk['sprites'].get('obstacle.sign')))
    im = Image.open(io.BytesIO(z.read('public/assets/pack/layer_body_base.png')))
    check('2K body sheet PNG = 3668x1744 (under 4096)', im.size == (3668, 1744), str(im.size))
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()
    page.wait_for_function("() => window.__genesisSavedAt", timeout=60000); page.goto(BASE + '#'); page.reload(); page.wait_for_selector('.card'); page.click('.card[data-game="shin-cao-runners"]'); page.wait_for_selector('.topbar')
    qq = page.evaluate("() => [window.__genesis.session.adapter.quality, window.__genesisSaveError || '', Object.keys([...window.__genesis.session.project.assets.values()]).length]")
    check('quality 2K is remembered after reload', qq[0] == '2k', str(qq))
    page.get_by_role('button', name='📁').click(); page.wait_for_selector('select[data-action="quality"]')
    page.select_option('select[data-action="quality"]', 'standard'); page.wait_for_timeout(1200)
    back = dims(); check('back to Standard: sheets are catalog size again', back.get('layer.body.base') == [96, 160], str(back)[:200])
    if page.locator('.modal').count(): page.get_by_role('button', name='Fermer').click()
    check('no JavaScript error during the whole session', not errors, '; '.join(errors[:3]))
    browser.close()

fails = [r for r in results if not r[1]]
print(f'\n{len(results)-len(fails)}/{len(results)} checks OK'); sys.exit(1 if fails else 0)
