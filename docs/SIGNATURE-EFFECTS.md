# Rift Rush signature effects

The game still uses the same collision, attack frames, hitstop, and damage. The visual timeline follows attack frames and confirmed projectile contacts; it does not create hits. Launch visuals can still appear on a miss. Sides are mirrored and the contact mark comes from the selected sprite cell when available.

- **Rift Storm:** warm fire gathers before a traveling shot, which has a distinct fire burst on contact.
- **Neon Cyclone:** each kick has its own paint stroke and debris; the original four-hit timing is intact.
- **Fault Breaker:** weight stays low, with a fractured ground flare, rock chips, and trailing dust.
- **Phantom Rush:** split-color arcs and branching electricity accent the successive strikes.
- **Normal attacks:** compact directional bursts distinguish lighter clean hits from heavy blows and counters. Guard and throw feedback stay visually distinct.

Art is original and rendered from bounded Canvas paths. No new texture downloads, live fighter rigs, or full-screen effects passes. The presentation caps simultaneous power cues and reduces detail on low settings. Reduced motion drops animated ornamental casts and preserves small contact markers.

[Play the move reel](https://rift-rush.benclawbot.chatgpt.site/signature-gallery.html) at full speed or half speed. It runs the same game simulation and rendering pipeline, with silent audio and controlled starting positions. The reel is not a prerecorded animation.

Tests: `node --test test/*.mjs`. Set `RIFT_BROWSER_EXECUTABLE` to a Chromium binary to include browser cases.
