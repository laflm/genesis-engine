# genesis/adapter.json: what GENESIS Engine reads

Produced by the game (`npm run genesis`), format `genesis-adapter`, version 1 or 2. Engine code: `src/engine/manifest-adapter.ts` (pure function `adapterFromManifest`).

| Field | Used for |
|---|---|
| `game` | id of the game (lower-case, dashes). Same id = replaces the previous adapter |
| `name` (optional) | display name; default = title-cased id |
| `pack.installPath`, `pack.manifest` | export folder (`public/assets/pack/`) and manifest name (`pack.json`) |
| `palette` | colours for the palette editor (`#rrggbb`) |
| `sprites[]` | one editable picture each: `key`, `file` (lower-case .png), `category`, `frameWidth`, `frameHeight`, `frames`, `animations`, `anchor` (0..1), `worldSize`, `notes` |
| `entities` | not used by Engine (informational: obstacles, enemies, chains, vehicles, pickups...) |
| `layers` (v2) | character slots, lowest first: `slot`, `tint` (channel or null), `optional`, `source`, `items` (id -> sprite key). Drives the « Personnage » preview panel |
| `tints` (v2) | colours offered per tint channel (`skin`, `hair`...), used by the preview |
| `character` (v2) | shared grid of the character pieces (informational) |

Rules checked on import (readable error otherwise): format/version, unique keys and files, integer sizes, anchor in 0..1, animation frames inside 0..frames-1, fps > 0.
Warnings: a frame shared by two animations is editable only in the first; frames used by no animation go to an `extra` tab.
Categories `player` and `enemy` appear in the Skins tab; category `layer` in the « Personnage » tab; every other category (obstacle, fx, vehicle, pickup, ui...) in Sprites & icônes with its category in the label. Tabs with nothing in them are hidden.
A layer item pointing to an unknown sprite key, or a bad tint list, is dropped with a warning.

Export (`pack.json`): `{format:"genesis-pack", version:1, game, palette:{changed colours only}, sprites:{key:{file, frameWidth, frameHeight}}}` + PNG strips, all under `installPath`.
Engine edits at the catalogue resolution (frameWidth x frames by frameHeight). A higher-resolution image is scaled down on import.

Test button: Engine opens the game's address with `?pack=<url of pack.json>`; `file` entries are absolute `blob:` URLs (game on the same domain as Engine) or `data:` URLs (other domain, pack under 60 KB). The game must resolve `file` with `new URL(file, packUrl)` (Shin Cao Runners does). Code: `buildLivePack` in `src/modules/sprite-editor/preview/testgame.ts`; stand-in game for tests: `tests/fixtures/mock-game/`.

## Layered character preview (adapter v2)
When `layers` is present the preview shows a « Personnage (calques empilés) » panel: one select per slot (optional slots have « — »), colour swatches per tint channel, and a checkbox to switch back to the single-sprite preview. Pieces are stacked in `layers` order; a tinted piece is drawn as grey x colour (multiply, transparency kept). Pieces that are not in the project yet are skipped (the select says « non importé »). Code: `src/modules/sprite-editor/preview/look.ts`; parsing: `parseCharacter` in `manifest-adapter.ts`.

Known limits: frames shared between animations are editable only in the first; the look panel previews, it does not export a combination (each piece is exported as its own PNG); `entities` is not used.
