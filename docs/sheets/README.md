# Rift Rush · Animation keys

**Painted rig:** [Kai](kai-textured.webp) · [Vesper](vesper-textured.webp) · [Onyx](onyx-textured.webp) · [Rei](rei-textured.webp)

**Illustrated rig:** [Kai](kai.webp) · [Vesper](vesper.webp) · [Onyx](onyx.webp) · [Rei](rei.webp)

The painted sheets use the actual textured fighter renderer with Neon Heights stage lighting. The illustrated sheets use the original vector rig. The header portraits are roster artwork for reference; the poses below them are rendered from combat state.

Each sheet collects 36 key poses from the game, with the fighters facing right at one shared scale. The first four rows compare movement, aerial poses, strikes and reactions. The last two follow the fighter’s special and super from preparation to recovery.

- **F** is the frame within the named action, pose or reaction at 60 ticks per second, not a timestamp across the sheet.
- **Colored tabs** mark active strikes or projectile release. The little timelines mark all hits in a move; actual contact with a rival depends on spacing.
- The figures are drawn in place. Jump height, travel, stage effects and detached projectiles are separate in the game. Sheet backlights highlight active frames; the effects on the fighters are drawn by the live signature renderer.

## Regenerate

The game needs no build step. The following offline rendering tool uses Node 22+ with the optional development dependency `@napi-rs/canvas` (tested with 0.1.100). Run from the repository root:

```sh
npm install --no-save --package-lock=false @napi-rs/canvas@0.1.100
node scripts/render-animation-sheets.mjs
node scripts/render-animation-sheets.mjs --textured
```

To export transparent PNG atlases and metadata as well, add `--sprites <output-directory>` to either rendering command. Save compact review-page images with `--jpeg <output-directory>`. Each entry in the JSON identifies a crop by `x, y, width, height` in top-left coordinates. Subtract the two values in `pivot` from the fighter’s screen position to place the cropped frame.

These are selected animation keys, not every in-between. The runtime draws the rigs directly and never downloads these sheets.
