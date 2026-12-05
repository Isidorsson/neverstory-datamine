# Neverstory Wiki

Offline extraction of everything the Neverstory client ships: game code, game data, scene layouts and media. Each game version gets its own snapshot, so patches can be diffed.

Everything here is read from files on disk. Nothing talks to the game server.

Browse it online: **https://isidorsson.github.io/neverstory-datamine/**

Unofficial fan project, not affiliated with the developers. Game data, names and art belong to them. The public repo and site carry only the extracted data, the item/skill icons, and the names and line counts of code files a patch changed, never the decompiled code or the full asset dump.

## Layout

```
datamine/
  mine.ps1                  run the pipeline
  tools/
    setup.ps1               one-time setup (.venv + ilspycmd)
    requirements.txt        pinned Python packages
    neverstory_mine/        the pipeline (python -m neverstory_mine)
      __main__.py           CLI: picks steps, writes the manifest, runs the diff
      game.py               reads the install: version, Unity version, scene list
      unity_env.py          loads Unity files with MonoBehaviour type trees (+ string[] fix)
      references.py         turns object references into "Type:Name"
      definitions.py        step "data": ScriptableObjects -> JSON
      scenes.py             step "scenes": placed objects, positions, props, hierarchy
      transforms.py         local-to-world transform math
      assets.py             step "assets": textures, sprites, meshes, audio, fonts, text
      code.py               step "code": decompile with ilspycmd
      diff.py               diff between two snapshots: data, scene settings, changed code files
      output.py             snapshot paths, JSON writing, file naming
    tests/                  unit tests
  site/                     the website (Vite + React + Tailwind, run with Bun)
    src/lib/                data model, columns, search/filter query language, diff, routing
    src/lib/clientMath/     XP, side-view enemy stats and enchanting, as the client computes them
    src/views/              tables + detail panel, scenes, world map, gallery, patch notes
    scripts/export-pages.ts copies the public subset of snapshots/ into site/public/snapshots
  .github/workflows/        builds and deploys the site to GitHub Pages on push to main
  snapshots/                (local only, not in git)
    <client version>/
      manifest.json         game build info and what each step produced
      code/                 decompiled C# (DesertRPG.Runtime)
      data/                 one JSON per definition type
      scenes/               per scene: <Scene>.json and <Scene>.tree.txt, plus index.json
      assets/               textures/ sprites/ meshes/ audio/ fonts/ text/, each with _index.json
      diff-from-<old>.json  what changed since the previous snapshot: data, scene settings, code files (names and line counts)
  .venv/  .tools/           installed tooling (created by setup.ps1)
```

## Running

```powershell
& ".\tools\setup.ps1"          # once
& ".\mine.ps1"                 # all steps for the installed version, then diff vs the previous snapshot
& ".\mine.ps1" data            # one step: code | data | scenes | assets | diff
& ".\mine.ps1" diff --from 0.1.49
& ".\mine.ps1" diff --to 0.1.57    # diff an existing snapshot again, without the installed game
```

The game updates itself on launch. After a patch, run `mine.ps1` again: the new version gets a new snapshot folder and is diffed against the last one automatically. To diff code, use `git diff --no-index snapshots/<old>/code snapshots/<new>/code`.

Game data and the player's numbers reach the site on their own: the planner reads `PlayerCombat`, `PlayerStats` and `PlayerMana` from the scene, else the code defaults and `const` values that `schema.json` records. The formulas for skills, XP, enemy stats and enchanting are copied from client code, so the diff step warns when a client file named in `site/src/lib/skills/*.ts` or `site/src/lib/clientMath/*.ts` changed; check those by hand.

Tests: `cd tools; ..\.venv\Scripts\python -m unittest discover -s tests -t .`

## Website

```powershell
cd site
bun install
bun run dev        # http://localhost:5178, reads ../snapshots directly, so local runs show every asset
bun run export     # refresh site/public/snapshots, the subset that gets published
bun run test       # unit tests
bun run typecheck
```

Every data type gets a sortable, filterable table with a detail panel: cross-links between records ("dropped by", "sold at", "reward from"), drop odds, where things are placed in scenes, and a JSON copy button. Search understands words, `"phrases"` and conditions such as `level>=10`, `slot:mainhand` or `critchance>5%`. Column menus sort, filter and hide columns, and your column and sort choices are remembered per type. Rows can be compared side by side or exported to CSV. `Ctrl+K` searches everything. `↑ ↓` / `j k` move through a table, and `/` focuses its search. The version picker switches snapshots. The changelog lists each version's data changes, scene settings that changed (such as the player's combat numbers) and which code files were worked on, and Compare diffs the data of any two.

The **Skill planner** (`#/skills`) lays out where each level's points go for the goal you pick (damage, survival, mana or recovery):

- **Build:** pick a class, level, weapon, gear (none, or the best wearable per slot), a target enemy and how many enemies stand in reach. Set skill ranks and attribute points (Strength, Dexterity, Intelligence, Vitality) with + / −.
- **Build order:** walks the levels one at a time. Each level gives a skill point to the class tier you are in at that level and 3 attribute points, a skill takes points only once the level unlocks it, and each point is scored with that level's stats and gear. From scratch plans levels 2 to your level; from your build spends what is unspent now, then plans every level up to the cap. Click a level to see why its points went where they did.
- **Formulas:** the math mirrors the client code (`lib/skills/formulas.ts`, with file references). The level cap comes from the client. Skill and attribute points come from the server, so the per-level rule is an assumption (`lib/skills/points.ts`). Online, the server has the final say.
- **Sharing:** the URL holds the whole build.

Other pages:

- **Leveling** (`#/leveling`): XP and base stats per level up to the game's cap, and which enemies to fight. The same cap limits the planner.
- **Enchanting** (`#/enchanting`): the guide's odds and average attempts. Each piece of gear lists its stats from +0 to +10.
- **Quest chains** (`#/quests`): which quest opens which. A quest's own page lists what it requires and unlocks.
- **World map** (`#/map`): zoomable, with each room's level range.
- **Rooms and enemies:** a room lists its enemies, NPCs, quests and exits. An enemy shows its side-view health and damage, XP per kill and where it is found.

`bun run export` publishes each identical image once: a later version's `_index.json` points at the version that has the file, so never delete an older version's folder on its own. It also leaves the server endpoint and certificate hash out of the published `OnlineCatalog.json` and diffs.

To publish a new game version: run `mine.ps1`, then `bun run export` in `site/`, commit and push. The workflow rebuilds the site.

## What's in the data

`data/` has one file per ScriptableObject class from the game's code. The main ones:

| File | Contents |
| --- | --- |
| `EquipmentDefinition.json` | Gear: slot, weapon type, required level and class, stat block |
| `ItemDefinition.json`, `ConsumableDefinition.json`, `PetDefinition.json` | Other items |
| `SkillDefinition.json`, `StatusEffectDefinition.json`, `ClassDefinition.json` | Skills, buffs and classes |
| `EnemyDefinition.json` | Enemy stats, aggro and leash ranges, respawn time, linked loot table |
| `LootTable.json` | Drop chances and gold ranges per enemy |
| `QuestDefinition.json`, `DialogueDefinition.json`, `NpcDefinition.json`, `ShopDefinition.json` | Quests, dialogue, NPCs and shops |
| `RoomDefinition.json`, `RegionMapDefinition.json` | Zones and the region map |
| `OnlineCatalog.json` | Master list of items and quests, plus the server endpoint |

Enum fields (`slot`, `rarity`, `effect`, ...) are stored as numbers. Look up their names in `code/`, for example `DesertRPG.Equipment/EquipmentSlot.cs`. References read as `Type:AssetName`, for example `MonoBehaviour:LT_goblin`.

`scenes/<Scene>.json` lists every object that has a game component (enemies, NPCs, portals, exits, seats, water), with its hierarchy path, world position and component data. `props` counts how often each mesh is placed. `<Scene>.tree.txt` is the full hierarchy for browsing.

## Limits

- **Server-side values can differ.** The client rolls loot from `LootTable` only in offline mode (`OfflineLoot.Roll`). The live server keeps its own copy of values such as sell prices, so treat the client numbers as very likely but not guaranteed.
- **Meshes are OBJ files without bones or materials.** For rigged FBX models or full prefabs, use AssetRipper on `Neverstory_Data`.
- **Animations and shaders aren't exported.**
- **Snapshot 0.1.49 is partial:** only data and code were captured, before the pipeline existed.
- **The updater could touch this folder.** It lives inside the game folder. If the updater ever cleans unknown files, move `datamine/` next to the game and run with `--game <game folder>`.
