# Vesper: baked animation experiment

The experimental `?art=vesper-baked` path shows ready-rendered images of Vesper.
The client chooses the image for the current simulation frame and places it at
the same fighter origin. Vesper has no skeleton, skinning, or live IK in that
path. The stage, opponent, collision and combat simulation are unchanged.

Compare the two versions in `/vesper-lab.html?art=vesper-baked`. The lab plays
the same blocked kick and received throw for both versions and offers half-speed
playback. Match effects are hidden so the support foot, silhouette, and landing
are visible. It uses the same Arena and Combat modules as ordinary play.

Use `/?art=vesper-baked` for regular play with the experimental Vesper. The
standard game and the earlier `?art=vesper-v8` preview remain unchanged. This
is a single-character prototype; frames are pre-lit rather than relit and
reposed by the current stage.

The six sequences (141 indexed frames, with some shared between kick variants)
are baked at 1.5 pixels per stage unit. The optional download is about 4.8 MB.
Source keys and offline tools are in `scripts/vesper-baked/`. With Playwright
and Sharp installed, run `node scripts/vesper-baked/bake.cjs` (set
`CHROMIUM` if using a separately installed Chromium), then run
`node scripts/vesper-baked/compact.cjs`. Keep the manifest and only its
listed atlas pages together with `fallback.webp`.

The current comparison also includes a blocked kick, a clean jab, a heavy
counter and a received throw. **Hit effects on/off** changes presentation
only; both settings replay the same live game events. The FX-off view is
still useful for checking the animation by itself.
