# genesis/adapter.json: what GENESIS Engine reads

Produced by the game (`npm run genesis`), format `genesis-adapter`, version 1. Engine code: `src/engine/manifest-adapter.ts` (pure function `adapterFromManifest`).

| Field | Used for |
|---|---|
| `game` | id of the game (lower-case, dashes). Same id = replaces the previous adapter |
| `name` (optional) | display name; default = title-cased id |
| `pack.installPath`, `pack.manifest` | export folder (`public/assets/pack/`) and manifest name (`pack.json`) |
| `palette` | colours for the palette editor (`#rrggbb`) |
| `sprites[]` | one editable picture each: `key`, `file` (lower-case .png), `category`, `frameWidth`, `frameHeight`, `frames`, `animations`, `anchor` (0..1), `worldSize`, `notes` |
| `entities` | not used by Engine (informational) |
| `layers` | NOT supported yet: ignored with a warning (character layers arrive with game step 5) |

Rules checked on import (readable error otherwise): format/version, unique keys and files, integer sizes, anchor in 0..1, animation frames inside 0..frames-1, fps > 0.
Warnings: a frame shared by two animations is editable only in the first; frames used by no animation go to an `extra` tab.
Categories `player` and `enemy` appear in the Skins tab; the others in Sprites & icônes.

Export (`pack.json`): `{format:"genesis-pack", version:1, game, palette:{changed colours only}, sprites:{key:{file, frameWidth, frameHeight}}}` + PNG strips, all under `installPath`.
Engine edits at the catalogue resolution (frameWidth x frames by frameHeight). A higher-resolution image is scaled down on import.

Test button: Engine opens the game's address with `?pack=<url of pack.json>`; `file` entries are absolute `blob:` URLs (game on the same domain as Engine) or `data:` URLs (other domain, pack under 60 KB). The game must resolve `file` with `new URL(file, packUrl)` (Shin Cao Runners does). Code: `buildLivePack` in `src/modules/sprite-editor/preview/testgame.ts`; stand-in game for tests: `tests/fixtures/mock-game/`.

Known limits: no character layers yet; frames shared between animations.
