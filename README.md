# Plane Rider 3D

Open `index.html` in a browser. Works offline (Three.js is included in `js/lib`).
`single/PlaneRider3D.html` is the same game in one file (for hosts that only accept one file).

## Controls
| Key | Action |
|---|---|
| SPACE / W / ↑ (hold) | Climb — release to glide down |
| A / D / ← / → | Steer |
| S / ↓ | Brake |
| SHIFT / E | Boost |
| P / ESC | Pause |

## Features (v2)
- 10 worlds that change with distance: Valley, Desert, Canyon, Jungle, Glacier, Islands, Volcano, City, Night, Neon
- Speed and difficulty rise with meters (LVL 1 → 14): more obstacles, faster moving parts, stacked patterns
- Obstacles: rock/crystal/cactus pillars, skyscrapers, arches, floating rocks, laser gates, wind turbines, balloons, mine walls, bridges, giant rotors, drone swarms, meteors, crossing planes
- Rare hearts = extra lives (max 2), always placed in risky spots
- 13 planes and 18 trails in the hangar
- Save system: localStorage + IndexedDB + cookie, plus a **backup code** (Settings) to move progress between sites/devices
