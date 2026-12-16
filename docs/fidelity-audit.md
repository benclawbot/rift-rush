# Rift Rush · Match fidelity

This pass tests what players can see and hear during a match. The baseline
is the published build before this pass (v14). Fighters are authored
whole-body animation cells, not live rigs. Stage rendering uses WebGL 2
or the existing Canvas 2D fallback. No new art, licensed media, or downloads
are required.

## Fixed-step comparison

Run these from a current checkout with Node.js:

    node --test test/*.mjs
    node scripts/fidelity-check.mjs
    node scripts/fidelity-check.mjs ../path-to-previous-checkout

The optional argument must be a trusted local copy of the previous game,
including its dist directory and frame books. It is not a network address.

| Check | v14 | This pass |
| --- | ---: | ---: |
| Walking cells shown while pinned against the wall, 60 ticks per fighter | 240/240 | 0/240 |
| Signature KO poses held when the winning blow freezes | 0/8 | 8/8 |
| Rei crossover releases on the displayed side of the body | 0/8 | 8/8 |
| Left fighter origin in a close corner, logical pixels from the edge | 112.14 | 396 |

The same 2,400 input ticks across four matchups produced the same SHA-256
trace for position, velocity, facing, pose, active move and frame, health,
meter, hitstop, winner and clock:
6442f5438cc5dd62094245e4ce328effddf5d3954c82bcf217b5737fdd24cfeb.
This checks the recorded scenarios, not every possible input. The simulation
still clears active moves at KO. Only the renderer retains the contact pose.

## What changed, and how to see it

- **Animation, game feel and camera.** In Training, back into either wall.
  The stride follows actual post-collision distance, not held input. Close
  spacing leaves room for the trailing leg and scarf before an attack starts.
  Cross the opponent with Rei's special or super from both sides. Watch the
  release on the newly facing side. The fighter picker fills its panel with
  the selected illustrated face rather than switching to a gameplay sprite.
- **Lighting, materials, geometry and atmosphere.** Rooftop windows and railings
  used to compete with the silhouettes. A tinted depth band quiets the backdrop
  without filtering the HUD. Rims follow the cutout of the actual frame,
  with magenta, amber or cyan light from the room. Compare the same fighter
  across all three stages. No changes to hitbox geometry, stage layout or
  the 44 attack clips.
- **Shadows, reflections and water.** The 3D renderer had contact blobs but
  no directional fighter silhouettes. A compressed projection now shares the
  active cell, pivot and UVs. Compare the broken reflection and landing ripples
  on the wet rooftop and harbor with the dry shrine. Empty shadow passes are
  skipped when the room has no shadow casters.
- **Effects and feedback.** Contrast a clean kick with a block and a miss.
  Paint fragments read from first contact; confirmed contacts light nearby
  fighters and wet ground. The existing Rift Storm plume keeps its own light.
  System reduced motion suppresses the new contact flash and animated ripples.
- **Audio.** Walk on each stage with sound enabled. Crossing an authored foot
  marker cues a short material-specific step, panned by its position and capped
  independently per fighter. A knockdown landing uses the heavier landing mix.
  Muting, tab suspension and recovery do not queue stale footsteps.
- **Performance, anti-aliasing and scaling.** In Options, Auto chooses a profile.
  Performance starts at 0.66 render scale, Balanced at 0.83 and Detail at 1.0
  with antialiasing requested. WebGL sheds wet echoes below 0.76 and cast
  silhouettes and edge sampling below 0.68. It uses at most four additional
  projected quads and keeps the three-atlas limit per fighter. Canvas uses
  two bounded 512×512 scratch surfaces for the current lit cells; Performance
  bypasses these. The simulation rate is independent of the rendering scale.

## Limits and verification

The Node suite passed 120 checks, with eight separate browser scenarios
opt-in. Chrome preview checks covered the Canvas fallback, desktop and
phone-size layouts, controls and fixed replay frames. The four new sprite
shader variants compiled and linked separately under Mesa OpenGL ES 3.2.
The preview did not expose WebGL 2. Browser GPU timing, sustained physical
phone performance and loudspeaker output remain unverified. Animation-frame
intervals and CPU draw submission are not GPU timings.

This is stylized arena lighting and projection, not path tracing, global
illumination, physical water simulation or neural upscaling. Outdoor foliage,
vehicle physics and open-world terrain systems do not belong in these fixed
arenas. Preserving fighter readability has priority over full-screen post FX.
