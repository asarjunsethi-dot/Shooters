# Game log

Newest first. Each entry says what changed, why, and what was checked.

## 2026-12-31: Full visual upgrade

**Why:** asked for a full visual improvement, with beautiful shimmering water, a polished character, and animation for the player and the world.

**What changed**
- Water: mirrors the world, sparkles toward the sun, clears near the shore, light patterns on the bed, foam that washes in.
- Character: remodelled with a real face, separate hair locks, fingers, layered clothes, a mantle and a belt lantern that lights the way at night.
- Character animation: blinking, looking about, stretching, sitting down when left alone, leaning into turns, a somersault from a sprinting jump, hair and cloth that react.
- World: painted leaves on trees, brick, tile, wood and stone patterns, flower beds, ivy and bunting.
- World animation: birds, butterflies, falling leaves, snow on the summit, jumping fish, chimney smoke, bobbing boats, dust, spray, cloud shadows, gusts in the grass.
- Light: glow, light shafts, softer clouds, warmer mornings and evenings.
- An opening camera move the first time you play.

**Decisions**
- On slow devices the picture softens first, then the mirror in the water switches off, then it softens further.

**Checked:** six world and movement tests, 26 control checks on a simulated phone both ways and a desktop, and pictures of the places, poses, day, dusk and night.

**Not checked:** speed on a real phone. This version is clearly heavier to draw than the last.

## 2026-12-31: A new start, an open world with one character

**Why:** the shooter was dropped. The long term goal is an online world for many players. The first step is only a world and a character.

**What was made**
- An island about 1.9 kilometres across: mountain, forest, autumn grove, lake, river, beaches and sea.
- Nine places to find, joined by roads, with a trail up to the summit.
- A hero who walks, sprints, jumps, swims and places both feet on the real ground.
- Day and night in about 16 minutes, wind in the grass, birds, crickets, footsteps.
- Touch, mouse and keyboard controls, a map, and saved position on the same device.

**Decisions**
- Land and movement rules are separate from drawing, so a server can use them later.
- No enemies, quests, levels or other players yet, on purpose.

**Checked:** six world and movement tests, and controls in a simulated phone held both ways and on a desktop.

**Not checked:** speed and feel on a real phone. The picture softens by itself when frames are slow.
