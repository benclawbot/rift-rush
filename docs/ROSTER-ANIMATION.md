# Rift Rush: pre-rendered roster

The client selects ready-rendered sprite frames for Kai, Vesper, Onyx, and
Rei. All four fighters use the same renderer and file format; there is no
character-specific runtime preview or live fighter skeleton. WebGL keeps the
arena, lighting and floor; Canvas 2D retains the same frames and combat.

Each character has 11 selectable attack clips plus movement, defense, and
reaction clips. The clip selection is indexed by the existing action clock
(including held frames during hitstop). The collider and simulation remain
separate and unchanged. Hit effects use an authored contact marker when
present, and use the combat event’s position as a fallback.

Browser loading is scoped to the selected matchup. The original
Vesper showcase’s pose keys, duration and foot/strike markers are retained
for the overlapping actions. Those poses now use the same offline art pass as
her other actions. The old test URLs
open the normal match experience.

## Rebuild the art offline

The archived authoring build is the Git revision
`9f344449561bc25b593bedbeafe13300722f351c`. Use a separate checkout for its
original Three.js authoring models and set `RIFT_ROOT` to that checkout’s
`dist` directory when running the offline roster bake. Offline authoring
is not part of the runtime or the public Site. See the bake script for
the per-fighter CLI and asset paths.

After checking out the authoring revision separately and installing
Playwright and Sharp, run the following from this repository. Replace the
reference checkout path with your own. Leave the browser app's `dist/`
alone while generating.

```sh
export RIFT_ROOT=/path/to/authoring-checkout/dist
export RIFT_OUT=/tmp/rift-roster
RIFT_SCALE=.9 RIFT_POSE_MODULE=scripts/roster-bake/kai-onyx.mjs node scripts/roster-bake/bake.cjs kai
RIFT_SCALE=1 RIFT_POSE_MODULE=scripts/roster-bake/kai-onyx.mjs node scripts/roster-bake/bake.cjs onyx
RIFT_SCALE=.8 RIFT_POSE_MODULE=scripts/roster-bake/rei.mjs node scripts/roster-bake/bake.cjs rei
RIFT_SCALE=1 RIFT_POSE_MODULE=scripts/roster-bake/vesper-offline.mjs node scripts/roster-bake/bake.cjs vesper
```

Copy each fighter's manifest, fallback image and manifest-listed WebP sheets
to `dist/assets/roster-baked/<fighter>/`. Remove retired atlas pages not in the new manifest.
`npm test` verifies all attack contact frames and roster asset bounds.

## Kai and Rei: stance and anatomical pass

`scripts/roster-bake/direction.mjs` runs only inside the offline exporter.
It keys arms from the shoulders, solves planted knees, flexes the upper
leather of each boot toward the shin while preserving its sole, and adds
collar-anchored waves to the hanging cloth. Rebuild these two fighters with
the same Kai and Rei commands above. The exporter packs identical cells only
once and stores each clip's own contact and foot markers.

The browser still draws one complete frame per fighter. At separations of
122 units or less it uses short punch, kick and heavy clips, through 156
units it selects medium reach, and above that it uses full travel. The
selection holds through contact and recovery. A tighter step is available
below 152 units; all walking clips share the same travel clock. There are
no extra input commands, timings, hitboxes, or damage changes. Run
`node --test test/stance-anatomy.mjs` to check the saved books, transition
poses and the selection boundaries.

## Head and collar profiles

The offline profile pass seats each skull at a fixed distance in the chest’s
local frame. Strike recoil still rotates the head, but no longer stretches
the throat. Kai’s crest is shorter, his jaw sits ahead of the neck, and
Onyx’s beard has more clearance at the chest harness. Rei’s hood tapers around the
unchanged visor design. Vesper’s two neck surfaces taper together and her
head, hair and jewelry move as one, including when she falls. Her six master
clips are regenerated from keys, not spliced in from older sheets.

All sprites are oversampled at 2× offline, then packed at their normal
per-character scale. No rig, authoring model or additional renderer is loaded
by the player. Check the Vesper punch against Kai through recovery, especially
punch tick 16 against hurt tick 12. Also inspect the Onyx kick and Rei sweep
side-on, and compare guard to idle. Run `node --test test/roster-profile.mjs`
for attachment and pose-marker checks.
