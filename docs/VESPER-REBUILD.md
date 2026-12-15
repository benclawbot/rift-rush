# Vesper full-body prototype

This pass changes the presentation of one fighter, not the cast or the rules. The
design target is Vesper's original Rift Rush sheet: a raspberry cropped moto
jacket, high-waisted cargo trousers, wraps and boots, hoops, and a dark ponytail
with magenta in it. The quality reference is a real match at the normal side
camera, not a model-viewer close-up.

## Pose review

The first experimental rig preserved contact but did not make the action look
grounded. Review the new standing kick as a sequence (load, chamber, contact,
retraction, guard) and the received throw as a different sequence (catch,
release, air, landing, recovery) with hit effects off. Compare at the same
regular match camera, with the same combat inputs and stage. Improvements to
pose should be visible with no extra camera zoom or scene effects.

## Boundary between art and gameplay

The new asset is a weighted glTF character. Existing simulation frames, hit
records and world placement remain authoritative. Animation can add a
preparation, weight shift, and recovery but must not cause a hit, move a root,
or finish an action. Validate attack frames against the existing visual contact
points, and test both sides and mirror matches. Preserve the legacy rig whenever
an asset cannot load, and the existing Canvas fallback when WebGL is unavailable.

## Provenance

Vesper design, Blender construction, and motion for this prototype are original
Rift Rush work. The offline pipeline was informed by the public IRONBLOOD
implementation, but no IRONBLOOD code or assets are included. The Three.js r180
glTF tools are distributed under the existing Three.js MIT notice in
`dist/vendor/THREE-LICENSE.txt`.

## Try it

Open Rift Rush with `?art=vesper-v8`, then pick **Training → Vesper →
Onyx → Neon Heights**. With WebGL2, Vesper uses the new art. With Canvas
or if the new asset cannot load, the existing model still works. Without the
query flag the game doesn't fetch the preview asset.

The former `?art=vesper-v7` preview URL also opens the current prototype.
This is an opt-in art trial, not a physical-phone performance claim or a
replacement for any of the other fighters.

The pass revises head scale, jacket structure, hips and varied cargo-leg shapes
while retaining the same 24-joint bind pose. The standing kick now starts over
a world-pinned support foot. When Vesper receives a throw, the new keyed
reaction turns the chest and pelvis through the existing flight and catches the
floor with one boot before the other settles. The game keeps its original
attack frames, damage, launch duration and recovery rules.
