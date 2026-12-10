# Charter checklist (GENESIS ARCADE) applied to GENESIS Engine

Source of truth: `claude/charte-genesis-arcade.md` in the GENESIS ARCADE project. Platform for the Engine: iPad Pro first (Apple Pencil), then PC and mobile.

| Rule | How GENESIS Engine follows it | Where |
|---|---|---|
| Each game gets an Engine adapter and keeps it up to date at every step (charter 7 and 10.5) | The game's `genesis/adapter.json` is read by Engine (import button, or bundled file + 3-line adapter); classic adapters still possible; adapter versions 1 and 2 (character layers) | `src/engine/manifest-adapter.ts`, `src/games/<game>/`, GUIDE section 11, `docs/ADAPTER_JSON.md` |
| Assets replaceable without code (pack contract) | Export = `<exportDir>/pack.json` + PNG; PATCH_NOTES lists any manual code change | `export/` module, `exportDocs` in the adapter |
| Modular code, movable features | One responsibility per file; tools/brushes/importers/targets are plugins; no cycles | GUIDE sections 3 to 5, 10, 12 |
| Everything tunable is centralised | `src/config/index.ts` (Engine) and the adapter (game facts) | GUIDE section 1 |
| Step-by-step modification guide, updated each evolution | `docs/GUIDE_MODIFICATIONS.md` | this folder |
| Lower-case file names, no spaces | Export validation + tests | `export/validate.ts` |
| Code and technical docs in English | New files are in English. Older Engine files still contain French comments and a French UI (the Engine UI language is not covered by the 5-language rule, which targets the games). Migration to English comments is NOT done yet | see report |
| Sprite picker sub-tabs by sprite type (character / equipment / obstacles / UI…) | Per-game list in `tabs.ts`; default = one tab per category | `src/games/<game>/tabs.ts`, `src/modules/sprite-editor/asset-tabs.ts`, GUIDE section 27 |
| Scale reference (player ghost at game scale on other sprites) | Built from adapter.json `character`; pieces in `scale.ts`; style in `CONFIG.scaleRef` | `src/modules/sprite-editor/canvas/scale-ref.ts`, GUIDE section 28 |
| Switching game/tool from inside a tool | « ⇄ Jeu / outil » button in each top bar, list built from the registry | `src/ui/switcher.ts`, GUIDE section 26 |
| Level editing without code (content pack) | The Level Editor reads/writes the game's `content.json` (levels + texts) and passes every other section through untouched; the game declares what the editor offers in `levels` on its adapter | `src/modules/level-editor/`, `src/games/<game>/levels.ts`, GUIDE section 25 |
| Picture quality Standard/2K, `size2K`, `columns` in pack.json, 4096 px limit | `src/engine/quality.ts`, `quality-switch.ts`, GUIDE §29 |
| New game catalog (Shin 55 sprites, `rival` category), SYSTEM CRUSHERS adapter v3 (grid/strip/single, optional pictures) | GUIDE §30–31, `tests/crushers-v3.test.ts` |
| Quality gate at each delivery | typecheck, unit tests, local build, Playwright bots, then deliver with an honest list of what was and was not verified | package.json scripts |

## Delivery checklist
1. `npm run typecheck`
2. `npm test` (Node only, no Python needed: CI runs it)
3. `npm run build:local`
4. `npm run bot` (Black Boy Go!), `npm run bot:shin` (Shin Cao Runners) and `npm run bot:levels` (Level Editor) and `npm run bot:crushers` (SYSTEM CRUSHERS v3 adapter) and `npm run bot:sheetgrid` (sheet grid editor) and `npm run bot:content` (Content Editor forms) and `npm run bot:layerimport` (image import into a layer) and `npm run bot:titlescreen` (title-screen editor)
5. Update the GUIDE and this file, zip, deliver.
