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

The loader fetches WebP sheets only for the selected matchup. The
illustrated character-picker portraits are separate from these sheets.

## Painted match sprites

Kai's sleeveless vest has an open neckline, no scarf or floating cloth.
Vesper wears a cropped berry jacket and violet hand wraps. Onyx keeps his amber visor, beard, gold harness and armored gloves. Rei's
cyan kerchief sits inside the collar of the dark hood, without long loose
tails. All four fighters use their painted artwork in movement, defense, attacks, reactions, throws,
victory and the fallback still. Frame counts include all authored timings,
not necessarily unique images: the exporter can reuse the same cell.

| Fighter | Attack moves | Clips including range variants and non-attacks | Frame entries |
| --- | ---: | ---: | ---: |
| Kai | 11 | 33 | 406 |
| Vesper | 11 | 26 | 362 |
| Onyx | 11 | 39 | 461 |
| Rei | 11 | 33 | 396 |

Onyx adds 152 entries to his original 309: 13 whole-figure variants
for tight stances, steps and blocks, plus close/medium punches, kicks and
heavy attacks. The guard and step variants use a gap below 152. The attack
variant locks at contact on the existing short/medium/long selector. The
extra poses are authored by `onyx-range.cjs` at export, without changing
damage, collision shapes, clocks or the original clips' anchor coordinates.

### Rebuild the four packs

`scripts/roster-bake/match-plates.png` and `onyx-rei-plates.png` are original generated character
art, not gameplay captured from another game. The offline painter uses the
illustrated details in these plates and `paint-keys.json.gz` (pose coordinates,
including the seated head profile) to draw whole match frames. Scarf
geometry is not part of the painter. The resulting WebP files and their
JSON books are the only runtime assets. Existing game logic supplies move
timings and the previously authored positions remain in the frame books.

From a checkout containing the current fighter books, use Node.js 24:

```sh
npm install --no-save --package-lock=false @napi-rs/canvas@0.1.100 sharp@0.35.6
export RIFT_OUT="$(mktemp -d)"
node scripts/roster-bake/paint.cjs
diff -qr dist/assets/roster-baked/kai "$RIFT_OUT/kai"
diff -qr dist/assets/roster-baked/vesper "$RIFT_OUT/vesper"
diff -qr dist/assets/roster-baked/onyx "$RIFT_OUT/onyx"
diff -qr dist/assets/roster-baked/rei "$RIFT_OUT/rei"
```

Append `kai`, `vesper`, `onyx` or `rei` to the paint command to export just that
fighter. Use a fresh output folder. After changing the artwork, inspect
the results and replace that actor's directory as a unit; the named pages
can change between exports. WebP compression may differ across platforms.

Only to change poses, regenerate the frozen keys with
`RIFT_ROOT=/path/to/authoring-checkout/dist node scripts/roster-bake/paint-poses.cjs`
using the archived source described below. This is separate from repainting
and requires rechecking the authored anchors against the new poses.

### Verify a rebuild

Run `node --test test/roster-redesign.mjs test/roster-assets.mjs` to
check the art handoff. The v17 baseline hashes cover the animation clocks,
stride, sole and contact markers; they intentionally exclude artwork, page
order, packing and pixel scale. Do not update them merely to accept a
repaint. `node scripts/fidelity-check.mjs` is a separate 2,400-tick combat
replay.

Inspect real match frames too: compare the first walk step against idle,
guard against close kick, and Vesper's punch tick 16 against Kai's hurt
tick 12. Check both facings, knockdown and recovery, ankle and neck
connections, and that the silhouettes read at phone size. Matching
markers alone cannot establish that a painted glove or boot looks right.

## Archived 3D pose sources

The commands below recreate the earlier 3D-based pose pipeline, not the
current painted art. Do not deploy its pages directly.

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

Use the painted exporter above to produce final sheets for all four fighters.
`npm test` verifies all attack contact frames and roster asset bounds.

## Kai and Rei: stance and anatomical pass

`scripts/roster-bake/direction.mjs` runs only inside the offline exporter.
It keys arms from the shoulders, solves planted knees, flexes the upper
leather of each boot toward the shin while preserving its sole, and animates
the cloth in these archived poses. The exporter packs identical cells
only once and stores each clip’s own contact and foot markers.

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

This original exporter oversamples its renders at 2× offline. Inspect
the Onyx kick and Rei sweep side-on. Run `node --test test/roster-profile.mjs`
for the original attachment and pose-marker checks.
