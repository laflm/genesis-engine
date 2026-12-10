# Guide de modifications — GENESIS Engine

Ce guide dit **où** et **comment** modifier chaque fonctionnalité, pas à pas, avec des exemples.
Règle d'or : **une fonctionnalité = un fichier (ou un petit dossier)**. Pour en ajouter, on crée un fichier
puis on ajoute **une ligne d'import**. Pour en retirer, on supprime cette ligne.

Après CHAQUE modification, lance : `npm run typecheck && npm test` (et `npm run build:local && npm run bot` pour les bots).

## 0. Carte du projet

| Je veux modifier…                         | Fichier(s)                                             |
|-------------------------------------------|--------------------------------------------------------|
| Une valeur (taille, couleur, délai, geste)| `src/config/index.ts`                                   |
| Ce que le moteur sait d'un jeu            | `src/games/<jeu>/adapter.ts`                            |
| La liste des jeux disponibles             | `src/games/index.ts` (1 ligne par jeu)                  |
| Un pinceau                                | `src/modules/sprite-editor/brushes/`                    |
| Un outil (remplir, pipette…)              | `src/modules/sprite-editor/tools/`                      |
| La façon d'importer des fichiers          | `src/modules/sprite-editor/import/`                     |
| Ce qui est exporté / vérifié              | `src/modules/sprite-editor/export/`                     |
| Les gestes tactiles / Pencil              | `src/modules/sprite-editor/canvas/input.ts` + CONFIG    |
| L'aperçu animé                            | `src/modules/sprite-editor/preview/preview.ts`          |
| Les calques / frames (actions annulables) | `src/modules/sprite-editor/layers/actions.ts`           |
| L'apparence (couleurs, tailles de boutons)| `src/ui/style.css`                                      |
| Les futurs outils (niveaux, HUD, sons)    | `src/modules/level-editor`, `ui-editor`, `sound-manager`|

Schéma des dépendances (jamais de cycle) : `shared` ← `config` ← `core` ← `engine` ← `games` / `modules`.
Les modules ne s'appellent **pas** entre eux directement : ils se parlent via le bus d'événements
(`src/core/events.ts`) et lisent l'état commun `session` (`src/modules/sprite-editor/session.ts`).

---

## 1. Changer une valeur (le plus simple)

Tout est dans `src/config/index.ts`.

**Exemple : épaissir le contour noir du pinceau d'encrage.**
1. Ouvre `src/config/index.ts`, section `brush`.
2. Change `inkOutlineRatio: 0.3` en `0.45` (contour = 45 % de la taille du pinceau).
3. `npm test` puis recharge l'appli : le contour est plus épais.

**Exemple : appui long plus court pour la pipette** → `brush.longPressMs: 550` → `350`.
**Exemple : zones tactiles plus grandes** → `minTouchPx: 44` → `52`, puis dans `src/ui/style.css` change `--touch:44px` en `52px`.
**Exemple : plus d'annulations** → `undoDepth: 100` → `300` (attention à la mémoire sur iPad).
**Exemple : fond de l'aperçu** → `preview.background`.
**Exemple : aperçu plus grand / plus petit** → `preview.canvasPx` (côté du carré, 520 par défaut). L'échelle est calculée pour que la frame ENTIÈRE du corps tienne (tête, arme, attaque) ; `marginPx` règle la marge, `zoomMin`/`zoomMax` les bornes du curseur Zoom. Code : `preview/preview.ts`.
**Exemple : autosave plus rapide** → `autosaveMs`.

## 2. Changer un geste

Les gestes sont dans `src/modules/sprite-editor/canvas/input.ts`, leurs seuils dans `CONFIG.gestures`.

**Exemple : le tap à deux doigts doit RÉTABLIR au lieu d'annuler.**
1. Dans `input.ts`, cherche `gestureMax === 2` (fonction `end`).
2. Remplace `session.history.undo()` par `session.history.redo()` pour 2 doigts, et l'inverse pour 3 doigts.
3. Mets à jour le test du bot `tests/bot/e2e.py` (`touch_tap(2)` / `touch_tap(3)`).

**Exemple : empêcher les doigts de dessiner (Pencil seulement)** → `CONFIG.gestures.touchDrawsWithoutPen: false`.
**Exemple : appui long = autre action** → dans `input.ts`, remplace l'appel à `pickColor` dans le `setTimeout`.

## 3. Ajouter un pinceau (1 fichier + 1 ligne)

**Exemple : un « marqueur » à bout carré fin, sans contour.**
1. Crée `src/modules/sprite-editor/brushes/marker.ts` :
   ```ts
   import { registerBrush } from './registry';
   registerBrush({
     id: 'marker', label: 'Marqueur',
     outline: false,       // true = contour noir épais comme le pinceau d'encrage
     erase: false,         // true = se comporte comme une gomme
     radius: (size, pressure) => Math.max(0.5, (size / 2) * (0.6 + 0.4 * pressure)), // rayon du tampon
   });
   ```
2. Ouvre `src/modules/sprite-editor/brushes/index.ts` et ajoute `import './marker';`.
3. Le pinceau apparaît dans la liste déroulante sous le canvas. Fini.
Pour le retirer : supprime l'import (et le fichier).

## 4. Ajouter un outil (1 fichier + 1 ligne)

Un outil peut aussi définir `activate()`, `deactivate()` (ex. valider une action en cours) et `options(host)` (sa barre de réglages) ; pour changer d'outil par code utilise `setActiveTool('id')`.

**Exemple : un outil « miroir horizontal » du calque.**
1. Crée `src/modules/sprite-editor/tools/flip.ts` :
   ```ts
   import { cloneCanvas, ctxOf } from '../canvas/pixels';
   import { commitPixels } from '../layers/actions';
   import { session } from '../session';
   import { registerSpriteTool } from './registry';

   registerSpriteTool({
     id: 'flip', label: 'Miroir', icon: '⇋', shortcut: 'F',
     down() {
       const l = session.layer; if (!l || l.locked) return;
       const g = ctxOf(l.canvas), before = g.getImageData(0, 0, l.canvas.width, l.canvas.height), copy = cloneCanvas(l.canvas);
       g.clearRect(0, 0, l.canvas.width, l.canvas.height);
       g.save(); g.scale(-1, 1); g.drawImage(copy, -l.canvas.width, 0); g.restore();
       commitPixels(l, before, 'Miroir');   // rend l'action annulable
     },
     move() {}, up() {}, cancel() {},
   });
   ```
2. Ajoute `import './flip';` dans `tools/index.ts`.
3. (Optionnel) raccourci clavier : dans `ui/shortcuts.ts`, ajoute `else if (k === 'f') tool('flip');` et la clé dans `CONFIG.shortcuts`.

## 4b. Sélection, transformation et fondu de couleurs (outils intégrés)

| Fonction | Fichier | Réglages (`src/config/index.ts`) |
|---|---|---|
| Sélection (rectangle, ellipse, lasso) | `tools/select.ts`, état dans `selection/selection.ts` | `selection` |
| Déplacer / pivoter / redimensionner / miroir | `tools/transform.ts`, géométrie pure dans `tools/transformMath.ts` | `transform` |
| Fondu (mélange les couleurs en glissant) | `tools/blend.ts` | `blend` |
| Modes de fusion des calques | `model.ts` (`drawFrame`), liste dans `CONFIG.blendModes` | `blendModes` |

Comment ça se comporte :
- **Sélection** : un glissé crée la zone, un simple tap la supprime. Pinceau, gomme, remplissage et fondu ne modifient que l'intérieur
  (le calcul est dans `selection/selection.ts`, fonction `restoreOutside`, appelée par chaque outil de dessin).
- **Transformer** (`T`) : soulève la sélection (ou tout le calque s'il n'y a pas de sélection). Glisse à l'intérieur = déplacer,
  un coin = redimensionner, la poignée ronde au-dessus = pivoter ; ou utilise les curseurs Rotation / Échelle, `±15°`, les miroirs.
  `Entrée` ou ✓ valide (une seule étape d'annulation), `Échap` ou ✕ annule.
- **Fondu** (`U`) : glisse d'une couleur vers l'autre. Taille = diamètre, Opacité = force du mélange.
- **Modes de fusion** : panneau Calques > « Mode de fusion ». Ils sont appliqués aussi dans le PNG exporté (ce que tu vois = ce que le jeu affiche).

**Exemple : pivoter par pas de 5° au lieu de 15°** → `CONFIG.transform.stepDeg: 5`.
**Exemple : poignées plus faciles à toucher** → `CONFIG.transform.handlePx: 22` → `30`.
**Exemple : le fondu étale la couleur plus loin** → `CONFIG.blend.carry` plus haut (0,9) ; plus court → plus bas (0,6).
**Exemple : fondu plus doux sur les bords** → `CONFIG.blend.hardness` plus bas (0,1).
**Exemple : ajouter le mode « Soustraire »** → aucun : seuls les modes listés dans `CONFIG.blendModes` (valeurs canvas) sont proposés ;
ajoute `{ id: 'plus-lighter', label: 'Ajouter' }` à la liste.
**Exemple : ajouter une forme de sélection (triangle)** → dans `select.ts`, ajoute `'triangle'` au type `SelectShape`,
un cas dans `shapePath()` et une `<option>` dans `options()`.
**Raccourcis** : chaque outil déclare le sien (`shortcut: 'U'` dans son fichier) ; Ctrl+A / Ctrl+D / Ctrl+I et Entrée/Échap sont dans `CONFIG.shortcuts`.

## 5. Ajouter un importer (nouveau format de fichier)

Les importers sont dans `src/modules/sprite-editor/import/importers.ts` (PNG, ZIP, pack.json).

**Exemple : accepter aussi les fichiers `.webp`.**
1. Crée `src/modules/sprite-editor/import/webp.ts` :
   ```ts
   import { registerImporter } from './importers';
   registerImporter({
     id: 'webp', label: 'Image WebP',
     accepts: (name) => /\.webp$/i.test(name),
     async read(name, bytes, ctx) {
       // Convertit en PNG puis donne le résultat au système (comme si l'utilisateur avait déposé un PNG).
       const bmp = await createImageBitmap(new Blob([bytes as BlobPart]));
       const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
       c.getContext('2d')!.drawImage(bmp, 0, 0);
       const png = new Uint8Array(await (await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))).arrayBuffer());
       await ctx.expand(name.replace(/\.webp$/i, '.png'), png);
     },
   });
   ```
2. Ajoute `import './webp';` en haut de `import/ui.ts`, et `.webp` dans l'attribut `accept` de `pickFiles()`.

**Changer l'association automatique fichier → clé** : `import/matcher.ts` (`SUFFIXES`, `PREFIXES` = suffixes/préfixes ignorés,
ex. ajoute `|_fix` à `SUFFIXES` pour que `hero_fix.png` → `hero`). Les tests : `tests/import.test.ts`.

## 6. Ajouter un skin (ennemi, PNJ…) au jeu

**Dans l'éditeur** (sans code) : onglet « Skins » → « ＋ Nouveau skin » → clé, taille de frame, ancre. À l'export, `PATCH_NOTES.txt`
donne la ligne à coller dans `SHEETDIM` du jeu.

**Dans l'adaptateur** (pour qu'il existe en permanence) : `src/games/black-boy-go/adapter.ts`, tableau `skins` :
```ts
{ key: 'ninja', label: 'Ninja', fw: 200, fh: 180, ax: 100, ay: 170 },
```
Ajoute la **même** entrée dans `SHEETDIM` du `index.html` du jeu. C'est tout : clé, export, validation, pack.json suivent.

## 7. Ajouter un item (arme, chapeau…)

1. Ajoute l'item dans l'objet `ITEMS` du **jeu** (`index.html`).
2. Copie le jeu à jour dans `public/game/index.html`, puis `npm run extract:items` : il régénère
   `src/games/black-boy-go/items.generated.json`. L'éditeur propose alors `item_<id>` et `icon_<id>`.
3. Rien d'autre à modifier : les items ne sont jamais écrits à la main dans l'éditeur.

## 8. Ajouter un layer / un slot d'équipement

1. Dans le jeu : ajoute le nom dans `SLOTS` et `LAYER` (voir l'en-tête du `index.html`).
2. Dans `src/games/black-boy-go/adapter.ts` : ajoute-le dans `slots` et `layerOrder` (même ordre que `LAYER`).
3. L'aperçu affiche automatiquement un nouveau sélecteur pour ce slot ; l'ordre de superposition suit `layerOrder`.

## 9. Changer un chemin ou un nom d'export

- Dossier (`sprites/` → `assets/sprites/`) : `exportDir` dans l'adaptateur. `pack.json` et le README_UPLOAD suivent.
- Nom du fichier pack : `packFile`. Nom de chaque PNG : `fileName` dans `src/engine/adapter.ts` (fonction `createAdapter`).
- Nom du ZIP : `CONFIG.export.baseName`.
- Contenu de `PATCH_NOTES.txt` / `README_UPLOAD.txt` : `export/docs.ts`.
- Règles de validation (taille max, noms valides) : `validation` dans l'adaptateur + `export/validate.ts`.
  Exemple : limite 1 Mo par PNG → `maxFileBytes: 1_000_000`.

## 10. Ajouter une destination d'export (ex. GitHub direct)

L'export passe par l'interface `ExportTarget` (`src/shared/types.ts`).
1. Crée `src/modules/sprite-editor/export/github.ts` :
   ```ts
   import { registerTarget } from './targets';
   registerTarget({ id: 'github', label: 'Commit GitHub',
     async deliver(files, meta) { /* pour chaque fichier : PUT /repos/{o}/{r}/contents/{path} */ } });
   ```
2. Importe-le dans `export/ui.ts` et remplace `getTarget('zip')` par `getTarget('github')` (ou ajoute un choix dans la fenêtre d'export).
Le plan d'export (`planExport`) et la validation ne changent pas.

## 11. Ajouter un jeu (étape 5 du cycle de vie de la charte GENESIS ARCADE)

Règle du projet : **chaque jeu fournit son `genesis/adapter.json` et le tient à jour à chaque étape** ; GENESIS Engine le lit (charte, section 7).
Deux façons de décrire un jeu, au choix :

### 11a. Le jeu publie un `genesis/adapter.json` (cas de Shin Cao Runners) : RIEN à coder
1. Sur l'écran de démarrage, **« Importer un adaptateur (adapter.json) »**, choisis le fichier. Le jeu apparaît (ou est REMPLACÉ s'il existe déjà : c'est ainsi qu'on récupère l'étape suivante du jeu sans reconstruire Engine). Les avertissements (ex. `layers` pas encore géré) s'affichent.
2. Pour l'embarquer dans le build : copie le fichier dans `src/games/<jeu>/adapter.json` et crée `adapter.ts` de 3 lignes (modèle : `src/games/shin-cao-runners/adapter.ts`), puis ajoute UNE ligne dans `src/games/index.ts`.
3. Mettre à jour après une étape du jeu : remplace `src/games/<jeu>/adapter.json` (ou ré-importe-le), lance `npm test`, `npm run bot:shin`.
Format lu : `docs/ADAPTER_JSON.md`.

### 11a-bis. Exemple : ajouter un sprite au catalogue d'un jeu
Dans le jeu (`src/config/assets.ts`) puis `npm run genesis` côté jeu → nouveau `adapter.json` → import dans Engine. Aucune modification d'Engine.

### 11a-ter. Palette
Si l'adaptateur a une section `palette`, le bouton 🎨 ouvre l'éditeur (`src/modules/sprite-editor/palette/theme.ts`). Seules les couleurs CHANGÉES sont écrites dans `pack.json > palette`.

### 11d. Le jeu n'a pas d'adaptateur JSON (cas de Black Boy Go!, sheets à lignes)
1. Copie `src/games/black-boy-go/` vers `src/games/<jeu>/` et édite `adapter.ts` : `id`, `name`, `exportDir`, `anims` (une LIGNE par animation), `layerOrder` + `slots`, `skins` (taille de frame + ancre aux pieds), `playerSkin`, `fixedSprites`, `iconSize`, `selectAnimation` / `frameFor` (copie de la logique du jeu), `exportDocs`.
2. Items : `items.generated.json` extrait du jeu (`scripts/extract-items.mjs`) ou liste écrite à la main.
3. Ajoute UNE ligne dans `src/games/index.ts`. Le noyau et les outils ne sont pas modifiés.

### Dans les deux cas
- Tests : copie `tests/manifest.test.ts` (adaptateur JSON) ou `tests/adapter.test.ts` (classique). Bot : copie `tests/bot/e2e_shin.py`.
- Mets à jour ce guide et `docs/CHARTER_CHECKLIST.md`.

### 11b. Change the preview poses of a game
The preview builds ONE pose button per animation of the SELECTED sprite (`spec.layout.anims`, `preview/preview.ts`, function `poseState`); strip games have different animations per sprite.
Your `selectAnimation(state)` receives `state.name` = the requested animation. Example: to add a `wall_run` animation to Shin Cao Runners,
add `wall_run: { row: 7, frames: 4, fps: 12 }` in `anims`; the button appears, nothing else to touch.

### 11c. Change the wording of PATCH_NOTES / README_UPLOAD for a game
Edit `exportDocs` in the adapter (`codeFile`, `repoRootMarker`, `noPatch`, `newSkinIntro`, `newSkinLine`, `newSkinOutro`).

## 12. Brancher un nouvel outil (Level Editor, HUD, sons)

Les trois stubs existent déjà (`src/modules/level-editor`, `ui-editor`, `sound-manager`).
1. Ouvre le stub, remplis `mount(host, adapter)` (l'interface de l'outil) et `supports(adapter)`
   (ex. `adapter.future?.levels !== undefined`), passe `status` à `'ready'`.
2. Déclare les données du jeu nécessaires dans `AdapterData.future` (`src/shared/types.ts`) puis dans l'adaptateur.
3. Importe le module dans `src/main.ts` (déjà fait pour les 3 stubs). Le noyau n'est pas touché.

## 13. Changer l'apparence

`src/ui/style.css` : variables en haut (`--acc` couleur d'accent, `--panel` fond des panneaux, `--touch` taille minimale des boutons).
Raccourcis clavier : `CONFIG.shortcuts` + `ui/shortcuts.ts`. Modes de l'éditeur (onglets) : `CONFIG.modes`.

## 14. Ajouter un test

> **Règle CI** : les tests de `npm test` ne doivent dépendre que de Node. GitHub Actions n'a pas Pillow ni aucun paquet Python ; pour comparer des octets, écris un décodeur/vérificateur en TypeScript (voir `tests/png.test.ts`) et, si un outil externe est un bonus, marque le test `skip` quand il est absent.

- Logique pure (adaptateur, import, validation, export) : `tests/*.test.ts` (`node:test`, lancés par `npm test`).
- Scénario complet (traits, import de PNG, export, chargement dans le jeu) : `tests/bot/e2e.py` (Playwright), via `npm run build:local && npm run bot`.
  Ajoute un `check('nom', condition)` à l'endroit voulu du scénario.

## 15. Fichiers projet et sélecteurs de fichiers (iPad)

- Le fichier projet est un ZIP nommé `<nom>.genesis.zip` (génération : `export/ui.ts`, `openProjectDialog`). Il est reconnu à son CONTENU
  (signature ZIP + `project.json`), jamais à son extension : les anciens `.genesis` s'ouvrent toujours.
- **Ne mets pas d'extension inconnue dans un attribut `accept`** : l'iPad grise alors les fichiers. Tous les sélecteurs passent par
  `pickFiles()` (`ui/dom.ts`), qui attache l'input à la page (nécessaire sur Safari) ; ajoute `accept` seulement pour des types standard (`.png`, `.zip`).
- Enregistrement d'un fichier (ZIP d'export, projet) : `saveFile()` dans `export/targets.ts` (feuille de partage sur iPad, téléchargement ailleurs).

## 16. Calques : insertion, sélection multiple, copier/coller

Fichiers : logique d'ordre pure `layers/order.ts` (testée), actions annulables `layers/actions.ts`, interface `layers/panel.ts`.
- **Nouveau calque** : inséré JUSTE AU-DESSUS du calque actif (`insertIndexAbove`). Pour l'insérer plutôt en haut de la pile, remplace l'appel dans `addLayer()` par `f.layers.length`.
- **En-tête collant** : le bloc `.layers-head` (boutons, opacité, mode de fusion) est en `position: sticky` dans `src/ui/style.css`. Retire cette règle pour qu'il défile avec la liste.
- **Sélection multiple** : bouton ☑ (tactile), Ctrl/Cmd + clic (ajouter/retirer), Maj + clic (plage). Le groupe = `session.selectedLayers`. Agissent sur tout le groupe : visibilité, verrou, opacité, mode de fusion, monter/descendre, fusionner, supprimer, copier, dupliquer et l'outil Déplacer.
  Transformer et Déformer travaillent sur le calque actif seulement.
  *Exemple : faire agir un nouvel outil sur le groupe* → utilise `session.selectedLayers` à la place de `session.layer`.
- **Coller** n'efface jamais rien : les calques copiés sont AJOUTÉS au-dessus du calque actif (`pasteLayers`). Pour vider la frame, utilise « ∅ Vider ».
  Entre sprites de tailles différentes, le contenu est aligné sur l'ancre (pieds) si les deux en ont une, sinon centré.
  *Exemple : coller sans alignement* → mets `dx = 0, dy = 0` dans `pasteLayers`.

## 17. Outil Déformer (`D`)

Fichiers : `tools/deform.ts` (interface, 4 modes), `tools/deformMath.ts` (maillage, perspective, warp ; pur et testé), `tools/lift.ts` (soulève le contenu, partagé avec Transformer).
Réglages `CONFIG.deform` : `perspectiveSub` (finesse du maillage de perspective), `warpGrid` (points de contrôle par côté, 4 = grille 4×4), `warpSub` (finesse de la courbe du warp), `minSizePx`.
- **Libre** : chaque bord/coin se déplace séparément. **Ratio** : garde le rapport largeur/hauteur, le côté opposé reste fixe. **Perspective** : 4 coins indépendants (le quadrilatère doit rester convexe). **Warp** : grille de points de contrôle lissée (Catmull-Rom).
- Changer de mode « cuit » la déformation en cours dans l'image : on peut enchaîner libre → perspective → warp. Tout s'annule en UNE étape. Entrée = appliquer, Échap = annuler.
- *Exemple : warp plus souple* → `warpGrid: 5` (25 points). *Perspective plus précise* → `perspectiveSub: 20`.
- *Exemple : ajouter un mode « Cisaillement »* : ajoute `'shear'` à `Mode` et `GROUP` dans `deform.ts`, un cas dans `nodes()` qui renvoie les 4 nœuds d'un parallélogramme, et la poignée correspondante.
- Le rendu (`renderMesh`) est logiciel et suréchantillonné ×2 à la validation pour des bords lisses.

## 18. Rotation de la vue

Fichiers : `canvas/viewMath.ts` (maths pures et testées), `canvas/view.ts` (rendu), `canvas/input.ts` (gestes).
- **Deux doigts** : pincer = zoom, glisser = déplacer, tourner = pivoter. La rotation ne démarre qu'après `CONFIG.view.rotateStartDeg` (8°) pour éviter de tourner par accident en zoomant ; en fin de geste, un angle résiduel inférieur à `rotateSnapDeg` (5°) est redressé.
- **Ordinateur** : Alt + molette. Bouton 🧭 = remettre la vue droite. ⛶ = ajuster zoom + rotation.
- La vue reste ajustée à la zone de dessin tant que tu n'as pas zoomé/déplacé/pivoté toi-même (`autoFit` dans `view.ts`).
  *Exemple : désactiver la rotation par geste* → supprime le bloc `rotating` dans `input.ts` (zoom et déplacement continuent de marcher).

## 19. Règles à respecter quand tu ajoutes de l'interface

- **Nettoyage** : l'interface est reconstruite à l'ouverture d'un projet. Tout écouteur global doit passer par `listen(window, …)` ; tout abonnement par `bus.on(...)` ; toute boucle d'animation doit s'arrêter avec `registerDisposer(() => { alive = false; })` (`core/events.ts`). Sinon les raccourcis se déclenchent en double (un Ctrl+Z annulerait plusieurs actions).
- **Barre de réglages à hauteur fixe** (`.settings` dans `style.css`) : changer d'outil ne doit jamais redimensionner la zone de dessin. Un outil avec beaucoup d'options met `hideBrushSettings: true` pour masquer taille/couleur/pinceau.
- **PNG** : `canvasToPng` utilise l'encodeur maison `core/png.ts` (et un cache par contenu), pas `canvas.toBlob`, qui devient très lent (~1 s par image) quand la page anime en continu. Ne remets pas `toBlob`.

## 20. Project rules (charter GENESIS ARCADE) : where each rule lives

See `docs/CHARTER_CHECKLIST.md` for the full checklist applied at every delivery. Short version:
- one adapter per game, registered in `src/games/index.ts` (section 11);
- every tunable value in `src/config/index.ts` (section 1); every game fact in its adapter;
- assets replaceable without code: the export is always `<exportDir>/pack.json` + PNG (section 9);
- each delivery: review, `npm run typecheck`, `npm test`, `npm run build:local`, `npm run bot` (Black Boy Go!), `npm run bot:shin` (Shin Cao Runners).

## 21. Sprite layouts (classic sheets vs strips)

Every sheet asset has `spec.layout` (`SheetLayout` in `src/shared/types.ts`): grid size + the cell of each frame of each animation.
- Classic sheets (Black Boy Go!): one ROW per animation, built from `adapter.anims` by `classicLayout()` in `src/engine/adapter.ts`.
- Strips (games with `genesis/adapter.json`): one row, animations list frame indexes, built by `src/engine/manifest-adapter.ts`.
All code (model, import fit, validation, timeline, preview) reads `spec.layout`, never `adapter.anims` directly. To support a third layout, build a `SheetLayout` in a new adapter factory: nothing else changes.

## 22. Projects saved before a game update
If a saved project has a sprite whose frame layout no longer matches the game's adapter (frames added/removed), that sprite is NOT loaded and a message lists its key (`Project.dropped`). Re-import its PNG.

## 23. « ▶ Tester » for games with an adapter.json
First click asks the game address (stored in IndexedDB under `game-html:url:<game id>`); « Changer l'adresse » in the test window edits it. To change the limit for cross-domain packs edit `MAX_DATA_URL_PACK_BYTES` in `preview/testgame.ts`. The bot `tests/bot/e2e_shin.py` checks it against `tests/fixtures/mock-game/`.


## 24. Layered character (adapter version 2): where it lives and how to change it

What it is: a game (Shin Cao Runners, from its step 5) describes its character as stacked pieces in `genesis/adapter.json` (`layers`, `tints`). Engine shows them in the « Personnage » tab (editing) and in the preview panel (stacked look).

| I want to... | Edit | Example |
|---|---|---|
| Update a game after it added/removed pieces or sprites | Replace `src/games/<game>/adapter.json` with the game's new file, or use the start-screen button « Importer un adaptateur » (kept in the browser) | New hairstyle `layer.hair.mohawk`: the game adds it to `layers[hair].items`; re-import the file |
| Change the name of the tab | `src/config/index.ts` → `modes` entry `id: 'layers'` | `label: 'Personnage'` → `label: 'Character'` |
| Hide/show a tab | `modeUsed` in `src/modules/sprite-editor/ui/shell.ts` (a tab shows only if the game has sprites in its groups; Skins and Retouche always show) | |
| Change how a tinted piece is drawn | `drawTinted` in `src/modules/sprite-editor/preview/look.ts` (multiply + keep alpha) | Use `'overlay'` instead of `'multiply'` for a softer tint |
| Put another category in its own tab | `group` choice in `manifest-adapter.ts` (`sp.category === 'layer' ? 'layer' : ...`), add the group to `AssetGroup` (`types.ts`) and a `modes` entry | `category === 'vehicle'` → group `'vehicle'` + tab « Véhicules » |
| Move the look panel | `host.append(...)` at the end of `createPreview` (`preview/preview.ts`) | put `look.el` before `cv` |

Test after a change: `npm test` (blocks « adapter version 2 » in `tests/manifest.test.ts`) and `npm run bot:shin` (checks 6b: slots, tint, optional slot, skipped missing piece).
The old version-1 file of the game (step 3, single `player` strip) is kept as `tests/fixtures/shin-step3-adapter.json` so version 1 stays supported.


## 25. Level Editor (Black Boy Go!): where it lives and how to change it

What it does: edit the levels of a game (order, enemy level, theme, allowed barriers, stages, boss, texts in each language), preview them, check them against the game's rules, export `content/content.json` and try it with « ▶ Tester ». Open it from the start screen: the **Éditeur de niveaux** button under the game card (address `#game=black-boy-go&tool=level-editor`).

Files (`src/modules/level-editor/`, each one movable on its own):

| File | Responsibility |
|---|---|
| `index.ts` | registers the tool; enabled for any game whose adapter has `levels` |
| `config.ts` | **tunable values**: timeline sizes, stage colours, field limits, export file name, test limits |
| `model.ts` | pure helpers: default state, known enemies/themes, new level, move, stats |
| `content.ts` | read (`parseContent`) and write (`buildContent`) the content pack |
| `validate.ts` | the rules (errors block export, warnings do not) |
| `session.ts` | state + undo/redo + autosave (IndexedDB key `genesis.levels:<game>`) |
| `ui/*.ts` | `toolbar`, `level-list`, `level-form` (+ texts), `stage-list`, `timeline` (preview), `issues`, `test-game`, `fields` (widgets), `shell` (assembly) |

What the game declares (the editor core knows no game): `src/games/black-boy-go/levels.ts`, plugged into the adapter with `levels: blackBoyGoLevels`.

### Example A — offer a new stage type in the editor
The game must support it first (it is game code). Then in `src/games/black-boy-go/levels.ts`:
1. Add the id to `stageTypes` (and to `bonusStageTypes` if it has no enemies): `stageTypes: [..., 'lava']`.
2. Add a colour in `src/modules/level-editor/config.ts` → `stageColors: { ..., lava: '#e0592a' }`.
3. `npm test` → rebuild → the type appears in the stage « Type » list.

### Example B — add a new theme, obstacle or enemy to the lists
Same file: `themes`, `obstacles`, `enemies` (`{ id, label, boss }`), and `themeSky` for the preview colours. Enemies and themes declared in an imported pack's own `enemies` / `themes` sections are added automatically (no code change).

### Example C — change a validation rule
`validate.ts`, one `add(severity, level, message, stage)` call per rule. Example: allow more than 30 enemies without a warning → change `s.n > 30`. Add a test in `tests/levels.test.ts` (copy the « stage rules » test).

### Example D — change what « + Étape » or « + Niveau » creates
`levels.ts` → `newStage: { type: 'normal', n: 6, pool: [...], len: 2400 }`; a new level takes `lvl` = previous + 3 (`model.ts` → `newLevel`).

### Example E — support another game
1. Write `src/games/<game>/levels.ts` exporting a `LevelsConfig` (see `src/shared/types.ts`; copy the Black Boy Go! one).
2. Add `levels: <config>` to the game's adapter. Nothing else: the Level Editor button appears under that game's card.
If the game's levels do not live in a content pack, only `content.ts` (read/write) has to change.

### Content pack rules
- Export holds `format`, `version`, `levels` and the level texts (`levels.<index>.name / .boss / .lines`, one set per language). Importing a full pack (`genesis/default-content.json` or your `content.json`) keeps every other section **exactly as imported** (items, enemies, HUD, other languages, unknown fields on levels/stages).
- `levels` **replaces** the game's list: order = play order. Level numbers in the texts follow the order, so moving a level moves its texts.
- Stage with `pool: null` = bonus stage (no enemies, `n: 0`); `shop` is written as `1`.
- Drop the file at `content/content.json` in the game repo, or try it without copying: « ▶ Tester » asks the game's address once, then opens it with `?content=<url of your work>` (same domain = no size limit, other domain = 60 Ko; `config.ts` → `maxDataUrlChars`). The game must be a version that reads `?content=`.
- A reload keeps the open tool (the address holds `#game=…&tool=…`).

### Tests for this feature
`npm test` (`tests/levels.test.ts`: model, validation, content round trip) and `npm run bot:levels` (full user scenario in Chromium, incl. a fake game reading `?content=`).


## 26. Game / tool switcher (« ⇄ Jeu / outil »)

Every tool's top bar has a **⇄ Jeu / outil** button. It opens a list of all registered games; under each game, one button per tool that supports it. The current tool is greyed. « Écran de démarrage » returns to the start screen. Nothing is hard-coded: the list is built from the registry.

### Files
| What | File |
|---|---|
| The button + the list (look, wording) | `src/ui/switcher.ts` |
| What happens on click (opens game + tool, updates the URL hash) | `src/main.ts` → `openGame(id, toolId)` and the `genesis:open` listener |
| Where the button sits in each tool | `src/modules/sprite-editor/ui/shell.ts` (top bar), `src/modules/level-editor/ui/toolbar.ts` |
| List styling | `src/ui/style.css`, block « Game / tool switcher » |

### Example A — a new tool appears in the switcher
Register it with `registerTool({ id, label, status: 'ready', supports: (a) => ..., mount, unmount })`. It shows up under every game where `supports(adapter)` is true. Nothing to change in `switcher.ts`.

### Example B — put the button in a new tool
In the tool's top bar: `import { switcherButton } from '../../ui/switcher'` then add `switcherButton(adapter.id, '<your tool id>')`.

### Example C — rename the button or the list title
Edit the two strings in `switcher.ts`: `'⇄ Jeu / outil'` (button) and `'Changer de jeu ou d\'outil'` (title).

### Example D — a tool must save before being replaced
Implement `unmount()` and write pending work there. The Sprite Editor (`flushSave`) and the Level Editor (`session.flush()`) already do. `main.ts` calls `unmount()` of the open tool before opening another one.

### Tests for this feature
`npm run bot:levels`, section « game / tool switcher » (lists, switching both ways, URL hash, edit kept across a switch, return to start screen, close).

## 27. Sub-tabs of the sprite picker (Shin Cao Runners and any game with categories)

« Choisir un sprite… » (and every mode switch) opens the picker. Inside it, a **row of sub-tabs** splits the sprites by type. For Shin Cao Runners, in mode « Personnage »: **Personnage** (body, mouth, eyes, brows, hair) and **Équipement** (shoes, pants, shirt, chain, accessory), the latter with a second row of chips (Chaussures, Pantalon, Haut, Chaîne, Accessoire). In mode « Sprites & icônes »: Obstacles, Projectiles, Effets, Véhicules, Bonus & pièces, Décor, Fond, Interface (UI). In mode « Skins »: only the enemies, so no tab row. « Tous » shows everything of the mode. The last tab used is remembered per mode. A game with a single type of sprite per mode (Black Boy Go!) shows no tab row.

### Files
| What | File |
|---|---|
| Tabs of Shin Cao Runners (names, order, which sprites go where) + French names of the slots | `src/games/shin-cao-runners/tabs.ts` |
| Tab logic (pure, tested): matching, « Autres », default tabs | `src/modules/sprite-editor/asset-tabs.ts` |
| Default names when a game declares no tabs (category → label) | `src/config/index.ts` → `assetCategoryLabels` |
| Picker window (tab buttons, chips, list) | `src/modules/sprite-editor/ui/shell.ts` → `openAssetPicker` |
| Look of tabs and chips | `src/ui/style.css`, block « Asset picker sub-tabs » |
| Type `AssetTabDef`, fields `assetTabs` / `slotLabels` of an adapter | `src/shared/types.ts` |

### Example A — rename or reorder a tab
In `tabs.ts` change `label` or move the line. The order of the lines is the order of the tabs.

### Example B — move the « chain » pieces into the Personnage tab
In `tabs.ts`, add `'chain'` to the `slots` of `character` and remove it from `equipment`. A sprite goes to the FIRST tab it matches.

### Example C — a new sprite type (say category `weapon` in adapter.json)
Nothing is required: it lands in « Autres ». To give it its own tab: add `{ id: 'weapons', label: 'Armes', categories: ['weapon'] }` to `SHIN_TABS` (and a French name in `assetCategoryLabels` if a game has no tabs at all).

### Example D — merge two types into one tab
`{ id: 'foes', label: 'Ennemis & obstacles', categories: ['enemy', 'obstacle'] }` (and delete the two old lines).

### Example E — tabs for another game
Create `src/games/<game>/tabs.ts` like Shin's and set `assetTabs` (and `slotLabels`) on the game's adapter data (see `src/games/shin-cao-runners/adapter.ts`). Without it, one tab per `category` is made for you.

### Adapter version 3
`genesis/adapter.json` version 3 (game data sections `content`, `exports`…) is read like version 2: the sprite editor only uses `sprites`, `layers`, `tints`, `palette`. The bundled Shin Cao Runners adapter is now the v3 one (53 sprites: pickups, fx.shield and icon.revive added).

### Tests for this feature
`npm test` (`tests/asset-tabs.test.ts`, `tests/manifest.test.ts`) and `npm run bot:shin` (section « sub-tabs of the picker »).

## 28. Scale ghost: the player, transparent, at game scale (Shin Cao Runners)

On the canvas of every sprite **except the character's own pieces** (body, mouth, eyes, brows, hair, shoes, pants, shirt, chain, accessory), a transparent copy of the player is drawn at the size it has **in the game**, with a dashed outline and a label (« Personnage 1,1 × 1,85 m »). It shows at which scale to draw: an obstacle, an enemy, a car, a coin, an aura… The 🧍 button of the left toolbar turns it on/off.

How the size is computed: in the game, every sprite is stretched to its `worldSize` (metres). So one metre = `frame width / world width` pixels horizontally and `frame height / world height` vertically, for THAT sprite. The player (1,1 × 1,85 m) is drawn with those pixels per metre, feet on the bottom edge of the frame, centred on the sprite's anchor. If you resize the frame, the ghost follows. Sprites without a game size (UI icons, building fronts, the sky) get no ghost: there is no scale to show.

**Character pieces** (mouth, eyes, brows, hair, shoes, pants, shirt, chain, accessory) get the other kind of ghost: the **body** (`layer.body.base`, same animation frame) is shown behind them, transparent, so you see where to draw clothes, hair and accessories. The body itself has no ghost. Same 🧍 button; if the body is not imported/drawn yet, a grey silhouette stands in. Opacity: `CONFIG.reference.alpha`; which piece is the base: the first layer of `layers` in adapter.json (`skinRef` is set in `manifest-adapter.ts`).

The scale ghost is made from the character pieces you have already imported or drawn (front view); until you have any, a plain grey silhouette is shown.

### Files
| What | File |
|---|---|
| Which pieces make the ghost (Shin) | `src/games/shin-cao-runners/scale.ts` → `SHIN_SCALE_LAYERS` |
| Size / anchor / frame of the character (read from the game's adapter.json `character`) | `src/engine/manifest-adapter.ts` → `scaleReferenceFrom` |
| Geometry (pure, tested) and drawing | `src/modules/sprite-editor/canvas/scale-ref.ts` |
| Opacity, outline colour, label size, silhouette colour | `src/config/index.ts` → `scaleRef` |
| Which sprites are excluded (character pieces) | `excludeGroups` in `scaleReferenceFrom` (default `['layer']`) |
| The 🧍 button | `src/modules/sprite-editor/ui/shell.ts` (search `scale-ghost`) |
| Type `ScaleReferenceDef` | `src/shared/types.ts` |

### Example A — make the ghost fainter or stronger
`src/config/index.ts`: `scaleRef: { alpha: 0.4, ... }` → `0.2` (fainter) or `0.7`.

### Example B — show the ghost in a hoodie and boots
`scale.ts`: replace `'layer.shirt.tee'` by `'layer.shirt.hoodie'` and `'layer.shoes.sneakers'` by `'layer.shoes.boots'`. Only imported/drawn pieces are used.

### Example C — hide the dashed outline and the label
`scale-ref.ts`, function `drawScaleReference`: delete the lines after `g.globalAlpha = c.outlineAlpha` (outline and `fillText`).

### Example D — show another piece behind the clothes (e.g. the hair behind a cap)
Set `skinRef` for that slot in `manifest-adapter.ts` (the block « Every other piece is drawn on top of the base layer »), or give the piece its own `skinRef` there.

### Example E — another game
Any game whose adapter.json has a `character` section with `worldSize` gets the ghost for free. Black Boy Go! keeps its own reference (body behind equipment).

### Tests for this feature
`npm test` (`tests/scale-ref.test.ts`: exact pixel geometry, which sprites get it, body reference of the pieces) and `npm run bot:shin` (section « scale ghost »).

## 29. Picture quality: Standard / 2K (Shin Cao Runners, adapter v3 `size2K`)
A game can give each sprite a second frame size for sharp pictures on a 2K screen (1440 × 2560). In the sprite editor, **📁 Projet → Qualité des images** switches the whole project between « Standard » (catalog size, every sheet a horizontal strip) and « 2K » (the `size2K` frame size, big sheets wrapped onto rows).
- Your drawings are **resized** (layers, names, opacity, blend modes and the original picture are kept), so after going to 2K you retouch for sharpness; going back to Standard shrinks them again. The quality is saved with the project (also in the .genesis file) and restored at the next launch.
- A 2K sheet wraps: frame 0 top left, left to right then top to bottom, `columns` frames per row. `pack.json` gets `"columns": N` **only** for wrapped sheets (a one-row sheet is exported exactly like before).
- Export refuses a sheet larger than `pack.render2K.maxTextureSize` (4096 px) with a clear message.
- Games without `size2K` (SYSTEM CRUSHERS today) do not show the selector and are not affected.

### Files
| What | File |
|---|---|
| Frame size, frames per row for every sprite at 2K | the game's `adapter.json` → each sprite's `size2K` `{frameWidth, frameHeight, columns}` (+ `character.size2K`) |
| Biggest sheet side accepted | `adapter.json` → `pack.render2K.maxTextureSize` (read as `adapter.maxSheetPx`) |
| Standard ↔ 2K maths (pure, tested): re-grid, anchor, anim cells | `src/engine/quality.ts` (`specAtQuality`, `adapterAtQuality`, `hasQuality2K`) |
| Reading `size2K` (invalid values are ignored with a warning) | `src/engine/manifest-adapter.ts` → `size2K()` |
| Resizing the drawings, switching the open project | `src/modules/sprite-editor/quality-switch.ts` (`convertProject`, `switchQuality`) |
| The selector | `src/modules/sprite-editor/export/ui.ts` → `openProjectDialog` (search `data-action="quality"`) |
| Quality saved in the project | `src/modules/sprite-editor/project-io.ts` (`meta.quality`) |
| `columns` in pack.json / sheet size check | `export/pack.ts` (`buildGenesisPack`), `export/validate.ts` |
| Smoothing used when resizing | `src/config/index.ts` → `quality` |

### Example A — give a new sprite a 2K size
In `adapter.json`, add to the sprite: `"size2K": {"frameWidth": 400, "frameHeight": 400, "columns": 2}` (columns ≤ frames; sheet side must stay ≤ 4096). Re-import the adapter on the start screen.

### Example B — make a sprite wrap earlier (shorter, wider-than-tall sheets)
Lower its `size2K.columns` (12 frames with `columns: 6` = 2 rows). The animation frame numbers do not change, only their place in the sheet.

### Example C — pixel-art look when resizing instead of smooth
`src/config/index.ts`: `quality: { smoothing: false, ... }`.

### Example D — new game that has a 2K mode
Add `size2K` on its sprites and `pack.render2K.maxTextureSize` in its adapter.json; nothing else to change in the engine.

### Tests for this feature
`npm test` (`tests/quality.test.ts`: 2K grid and anchor maths, 4096 limit, `columns` only when wrapped, invalid `size2K`) and `npm run bot:shin` (section « picture quality »: switch, resize, export `columns`, reload, back to Standard).

## 30. New sprite category « rival » and the 55-sprite Shin catalog
`vehicle.system_car` (a player caught by the System, multiplayer) and `rival.runner` (another runner of a race) were added to Shin Cao Runners' adapter.json, with the category `rival`. In the picker it has its own sub-tab **Rivaux** (`src/games/shin-cao-runners/tabs.ts`), its label is in `src/config/index.ts` → `assetCategoryLabels.rival`. A new category in a game = one line in its `tabs.ts` + one label.

## 31. SYSTEM CRUSHERS (ex Black Boy Go!) — adapter v3
Display name: `title` of the game's adapter.json (bundled: `name` in `src/games/black-boy-go/adapter.ts`). The technical id stays `black-boy-go` (saved projects, `#game=` addresses and the switcher keep working).

**What the engine reads now** (`src/engine/manifest-adapter.ts`, tested in `tests/crushers-v3.test.ts` and `npm run bot:crushers`):
- `layout: "grid"` sprites (one animation per row, `row` + frame indexes, `columns` × `rows`), `"strip"` (fx: one row) and `"single"` (icons, buildings, backdrops). Feet at `anchorPx`.
- Categories → editor modes: `character` = Skins, `gear` = Équipements (hero shown behind), `icon` = icons, everything else = Sprites & icônes.
- `optionalSprites[]`: pictures the game uses only when present (`obstacle_<type>`, `fx_<kind>`, `title_bg`, `title_logo`…). Editable and exportable, marked « (optionnel) ». Template entries such as `<theme sky image>` are skipped. Their export path: `obstacles/<type>.png`, `fx/<kind>.png`, `title/<key>.png`.
- pack.json in the game's `bbg-pack` shape: `sheets` for grid sprites, `sprites` for the rest.
- Importing the game's adapter.json on the start screen keeps the engine-side extras of the bundled game (Level Editor, picker tabs): see `keepBundledExtras` in `src/engine/stored-adapters.ts`.

**How to use it:** copy `genesis/adapter.json` of the game to the start screen (« Importer un adaptateur »). The bundled SYSTEM CRUSHERS adapter (hand-written) stays as the fallback.

The title-screen editor with a live preview is done (section 35). Levels stay in the Level Editor.

### Example A — new optional picture
In the game's adapter.json add to `optionalSprites`: `{"key": "fx_spark", "file": null, "category": "effect", "frameWidth": 128, "frameHeight": 128, "columns": 8, "rows": 1, "layout": "strip", "anchor": [0.5, 0.5]}` and re-import: `fx/spark.png` appears in the picker.

### Example B — other folder for optional pictures
`OPTIONAL_DIRS` in `src/engine/manifest-adapter.ts` (category → folder), or give `"file": "my/path.png"` in the entry.

## 32. Sheet grid editor (⚙ « Grille de la feuille »)

Edit, for ONE sheet, the frame size, the anchor, the columns / rows and the animation table (row, first column, number of frames, fps).

- Open a sheet, click **⚙** in the left toolbar (only shown for sheets, in Standard quality).
- Existing drawings are kept (same animation name + same frame index), re-aligned on the anchor; new frames are empty; removed frames / animations are lost (the history is reset).
- **Rétablir les valeurs du jeu** goes back to the game's grid. The edit is saved with the project (`project.json` → `sheetOverrides`).
- Export: the classic pack (SYSTEM CRUSHERS) gets `dims[key] = {w,h,fw,fh,ax,ay,cols,rows}` and `anims[key][name] = {row,start,n,frames,fps}` (union of the two shapes the game docs mention); the genesis pack (Shin Cao Runners) gets `anchorPx`, `columns` and `animations` on that sprite. Only edited sheets get them.
- Not available in 2K (change the quality back first; the quality selector refuses while a grid is edited).

Where to change things:
| What | File |
|---|---|
| Rules (what is valid, max 4096 px) | `src/engine/sheet-overrides.ts` → `validateOverride`, `MAX_SHEET_PX` |
| How an override changes a spec / adapter | same file → `specWithOverride`, `withSheetOverrides` |
| What happens to the drawings | `src/modules/sprite-editor/sheet-apply.ts` → `applyOverrides`, `realign` |
| The dialog | `src/modules/sprite-editor/ui/sheet-dialog.ts` |
| Toolbar button | `ui/shell.ts` → `renderTools` (`data-action="sheet-grid"`) |
| What is written in pack.json | `export/pack.ts` (`buildPack`, `buildGenesisPack`) |

### Example A — allow bigger sheets
In `sheet-overrides.ts` change `MAX_SHEET_PX = 4096` to `8192` (and the same limit in `export/validate.ts` if the game accepts it).

### Example B — also keep the old drawings anchored at the top-left instead of the anchor
In `sheet-apply.ts` replace `dx`/`dy` by `0`.

### Example C — move the button
In `ui/shell.ts` the `...(canEditSheet() ? [h('button', … '⚙')] : [])` block inside `renderTools`: cut and paste it elsewhere (e.g. in the top bar).

### Example D — scattered animations
Animations whose frames are not consecutive on one row are not editable (the ⚙ is hidden): extend `overrideFromSpec` and `SheetAnimOverride` with an explicit list of cells.

## 33. Content Editor (forms generated from the game's content schema)

Tool « Éditeur de contenu » (start screen button, or ⇄ Jeu / outil). Shown for a game whose adapter.json has a `content` section (`schema` + `enums`): for SYSTEM CRUSHERS, **import the v3 adapter.json first** (the bundled adapter has no content schema).

- Tabs = sections of the content pack: items, enemies, sets, themes, barrières, effects, abilityFx, abilities, hud, ui, titleScreen, identity, bossIntro, anims, texts… A « • » marks sections present in the pack; a section not in the pack means « the game keeps its own values » (button « Modifier cette section » creates it, « Retirer la section » drops it again).
- Collections (items, enemies, themes…): keys on the left (filter, « ＋ Nouveau », duplicate, rename, delete), form on the right.
- Controls follow the schema hint and the value: `enum X` → select (looks follow the item's slot), `#rrggbb` → colour picker + hex, `1 = …` → checkbox (unchecked removes the key), `[min,max]` → two numbers, lists → rows with ↑ ↓ ✕ and « ＋ élément » (copies the last one), objects → fold-out with « ＋ champ » (menu from the schema / stats / slots).
- Texts: one tab per language, filter, list texts one line per entry; validation warns about texts missing in a language and `{variables}` that differ.
- Errors (bad colour, bad key, drop chance outside 0..1, min > max) block the export; unknown enum values are warnings. Undo/redo, autosave, ⬆ Importer, ⬇ Exporter (content.json), ▶ Tester (same game address as the Level Editor).
- Levels are NOT edited here (Level Editor). Both tools keep the other sections of the pack untouched; to keep them in sync, export from one and import into the other.

Where to change things:
| What | File |
|---|---|
| Which control a value gets (enum, colour, flag, pair…) | `src/engine/content-schema.ts` → `controlFor`, `KEY_ENUMS`, `OBJECT_KEYS` |
| Tab names / order, new-entry templates, key rule | `src/modules/content-editor/config.ts` |
| Validation rules | `src/modules/content-editor/validate.ts` |
| Reading / writing the pack, path operations | `src/modules/content-editor/model.ts` |
| Undo, autosave | `src/modules/content-editor/session.ts` |
| Form rendering | `ui/node.ts` (values), `ui/section.ts` (collections, texts), `ui/shell.ts`, `ui/toolbar.ts` |
| `content` read from adapter.json | `src/engine/manifest-adapter.ts` → `contentSpec` |

### Example A — a new field in the game
Add it to `content.schema.items.fields` in the game's adapter.json (e.g. `"rarity": "enum rarities"` + `"enums": {"rarities": [...]}`), re-import the adapter: the field is offered in « ＋ champ » with a select. No Engine code change.

### Example B — a field name that must always be a select
`KEY_ENUMS` in `content-schema.ts`: `{ theme: 'themes', skin: 'skins', ... }` → add `mood: 'moods'`.

### Example C — what « ＋ Nouveau » creates
`CONTENT_EDITOR.newEntry` in `content-editor/config.ts`: add `{ sets: { abil: 'melee' } }`.

### Example D — rename a tab
`CONTENT_EDITOR.sectionLabels.hud = 'Interface en jeu'`.

## 34. Import an external image into a layer (🖼 Image)

Layers panel → **🖼 Image**: pick a PNG / JPG / WebP / GIF / BMP / SVG file, then a dialog shows a live preview (current drawing faded + the image) and lets you choose:
- **Mode**: Ajuster (contain), Remplir (cover), Étirer (stretch), Taille d'origine; **Zoom %**, **Horizontal / Vertical** alignment, **Décalage X / Y** (layer pixels).
- **Destination**: new layer above the active one (default), add onto the active layer, or replace the active layer's content.
- **Supprimer le fond uni** (same algorithm as the sprite importer; only offered when a flat background is detected), **Lissage** (off = crisp pixels, good for pixel art), layer name (defaults to the file name).
- Everything is ONE undo step. Refused with a message: unreadable file, image > 8192 px, image entirely outside the sprite, locked active layer (for « add » / « replace »).

Where to change things (module `src/modules/sprite-editor/layer-import/`):
| What | File |
|---|---|
| Defaults, modes / destinations list, file filter, max size, zoom limits, bg tolerance | `config.ts` → `LAYER_IMPORT` |
| Placement maths (pure, unit-tested) | `placement.ts` → `computePlacement` |
| Drawing + commit + undo, decoding | `apply.ts` (`renderPlacement`, `commitImport`, `decodeFile`) |
| Dialog UI | `dialog.ts` |
| Button | `layers/panel.ts` (one line, class `li-btn`); « new layer » history step: `layers/actions.ts` → `addLayerFromCanvas` |

### Example A — pixel art by default
`LAYER_IMPORT.defaults.mode = 'original'` and `smooth: false` (already false).
### Example B — add a mode « bottom-centre, feet on the ground »
In `placement.ts` extend `FitMode`/`computePlacement` (a new `case`), then add `{ id: 'yourmode', label: '…' }` to `LAYER_IMPORT.modes`; add a case to `tests/layer-import.test.ts`.
### Example C — allow bigger images
`LAYER_IMPORT.maxSidePx = 12000` (careful: iPad canvas memory).
### Example D — remove the button
Delete the `btn('🖼 Image', …)` line in `layers/panel.ts`; the module stays self-contained.

## 35. Title-screen editor (live 800×450 preview in the Content Editor)

Content Editor → tab **Écran de titre**: above the generic form, an 800×450 preview shows what the pack describes (sky + ground from the theme / `background` colours / identity colours, logo text lines, characters, pictures). **Drag** the logo, a character or a picture to move it: x and y are written together (ONE undo step; Ctrl/Cmd+Z also works outside text fields). **＋ Personnage / ＋ Image** append a default entry. The form below stays the source of truth (every field, including `hint`, `menu`, `equip`…) and the preview redraws after every change.

Honest limits: the preview is APPROXIMATE. Characters are blue silhouettes (feet on y, centred on x, width/height from `TITLE_EDITOR.character` × `scale`, an eye shows `face`); pictures and the background/logo image are dashed frames with their name (the real files are not loaded); a level theme that is not in the pack is only named (the game owns its colours); sway / bob / scroll animations are not played. While at least one picture is set, characters are drawn faded and cannot be picked (same rule as the game: `hideCharactersWithImages`). Unchecking that flag removes the key (the game then uses its own default, which hides them): to show characters, remove the pictures.

Where to change things (module `src/modules/content-editor/title-screen/`):
| What | File |
|---|---|
| Screen size, default values, silhouette size, new-entry templates, drag snap / margin, preview colours | `config.ts` → `TITLE_EDITOR` |
| Pack → scene, hit-test, drag result (pure, unit-tested) | `layout.ts` |
| Drawing + drag handling | `preview.ts` |
| Tab body (preview + buttons + form) and where it is plugged | `index.ts`; one line in `ui/section.ts` (`info.id === 'titleScreen'`) |
| Undo/redo keys | `content-editor/index.ts` (`onKey`) |

### Example A — snap to a 10 px grid
`TITLE_EDITOR.snapPx = 10`.
### Example B — bigger default silhouette
`TITLE_EDITOR.character = { w: 48, h: 80 }` (only changes the preview and hit boxes, not the game).
### Example C — a new character starts on the right
`TITLE_EDITOR.newCharacter.x = 600` and `face: -1`.
### Example D — use the same editor for another game's title screen
Keep the same `titleScreen` field names in its adapter `content.schema`; otherwise adapt `layout.ts → buildScene` (the only place that knows the pack shape).
