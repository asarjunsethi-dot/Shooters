# Last Dock: game log

Newest entry first. Each entry says what changed, why, and what was checked.
Add an entry with every change to the game.

## 31 December 2026, version 3: smooth style, reload and focus

**Changed**
- Smooth is now the only graphic style. All 20 characters stay, drawn in it.
- Reload button: refills the rifle early. An empty rifle still reloads by itself.
- Focus button: zooms in, tightens shots, aims for the head, doubles damage, and slows walking by 20 percent.

**Why**
- The owner chose the smooth style and asked for both buttons.
- Double damage was added because the first Focus made players worse: simulated players who always used it lasted 129 seconds, against 197 without it.

**Checked**
- 24 of 24 game tests and 30 of 30 simulated phone and computer checks passed.
- Slow simulated players last 213 seconds with Focus always on, against 232 without it. Gaps under about 30 seconds may be chance.

## 31 December 2026, version 2: 20 characters, simpler controls

**Changed**
- 20 characters, each shown in its own graphic style so that one style could be chosen.
- Controls cut to move, aim and jump. The gun fires, reloads and changes by itself.
- The shotgun became a pickup. Barriers and crates can be jumped on.
- A short screen before the first game explains "Just aim".

**Fixed**
- A wall beside the player could stop the gun firing while enemies could still hit the player.

**Checked**
- 21 of 21 game tests and 22 of 22 simulated phone and computer checks passed.
- Aiming alone got a kill in 1,000 of 1,000 simulated games.

## 31 December 2026, version 1: first playable game

**Changed**
- Third person shooter on a container port at sunset, with endless waves.
- Four enemies: trooper, runner, drone, brute. Two guns: rifle, shotgun.
- Game rules written in Blood 0.0.28. Drawing, touch and sound run in the browser.

**Checked**
- 16 of 16 game tests and 20 of 20 simulated phone and computer checks passed.

## Open questions

- Never tested on a real phone: speed, sound and feel are unknown.
- Aiming skill mattered little in version 2: slow simulated players lasted 231 seconds, fast ones 246.
- Reload may rarely matter, because the rifle reloads itself.
- Decide whether to keep all 20 characters or choose about five and add detail.
- Blood is an early language with no promise that updates keep old code working.
