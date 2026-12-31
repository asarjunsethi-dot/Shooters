# Wildmere

An open world to explore in smooth 3D, on a phone or a computer. One hero, one island, nine places to find.

| Action | Phone | Computer |
| --- | --- | --- |
| Walk | Left thumb | W A S D or arrow keys |
| Sprint | Push the left thumb further | Shift |
| Look | Drag with the right thumb | Mouse |
| Jump | Arrow button | Space |
| Somersault | Jump while sprinting | Space while sprinting |
| Map | Tap the small map | M |

## Working on it

```
npm install
npm run check   # types
npm test        # world and movement rules
npm run build   # writes dist/index.html, one file that runs anywhere
```

`src/world.ts` and `src/player.ts` hold the land and the movement rules and draw nothing, so a server can run the same rules when other players are added. `src/structures.ts` builds each landmark and its solid parts together. `src/materials.ts`, `src/shaders.ts` and `src/post.ts` hold the painted look, `src/life.ts` the birds, smoke, spray and other small movement. Everything else is drawing, input and sound.

See `GAME_LOG.md` for what changed and why.
