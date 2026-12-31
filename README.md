# Last Dock

A third person shooter for phones. All game rules, enemies, collision and character poses are written in Blood and compiled to WebAssembly. `web/index.html` only draws, plays sound and reads touches.

| File | Holds |
|---|---|
| `world.blood` | The dock, ray casts, collision, enemy pathfinding |
| `sim.blood` | Player, weapons, enemies, waves, score |
| `skins.blood` | The 20 characters: proportions, colours, outfit pieces |
| `draw.blood` | Character poses and effects |
| `main.blood` | The functions the browser calls |
| `game_tests.blood` | Tests |
| `web/index.html` | Drawing, touch controls, sound, menus |
| `GAME_LOG.md` | What changed in each version, why, and what was checked |

Test: `blood test`. Build: `./build.sh`, which writes the single playable file `dist/index.html`.
Weapon numbers are in the `GUNS` table and enemy numbers in `Game.spawn`, both in `sim.blood`.

Controls: left side moves, right side aims, and the gun fires by itself. Buttons: jump, reload, focus (zoom, tighter shots, double damage, slower walk, aims for the head).
Character names are in `NAMES` in `web/index.html`, in the same order as `SKINS`.

To play, open `dist/index.html` in a browser. To build, install Blood 0.0.28 from https://github.com/anomalyco/blood and Node.
