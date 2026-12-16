# [![Rift Rush](docs/rift-rush.webp)](https://rift-rush.benclawbot.chatgpt.site/)

**[Play in your browser](https://rift-rush.benclawbot.chatgpt.site/)** · [Watch the four supers](https://rift-rush.benclawbot.chatgpt.site/signature-gallery.html) · [Compare hits and blocks](https://rift-rush.benclawbot.chatgpt.site/vesper-lab.html)

Rift Rush is a side-on arcade fighter for one or two players on the same device. Win two rounds to take the match. Play with touch controls, a keyboard, a gamepad or an arcade stick.

[![Rei lands a heavy punch on Onyx. Cyan lightning branches out at the point of contact on the Neon Heights rooftop.](docs/neon-heights.webp)](https://rift-rush.benclawbot.chatgpt.site/)

*Rei vs. Onyx at Neon Heights. All five screenshots come from in-game replays in Canvas 2D.*

## Pick a fighter

| Kai · Brawler | Vesper · Kickboxer |
| --- | --- |
| ![Kai's heavy punch bursts into orange flames against Vesper's jacket.](docs/kai-heavy.webp) | ![Vesper launches Kai into the air in a burst of pink ink.](docs/vesper-launcher.webp) |
| Fire **Rift Burst** from the ground or in midair to catch a jump. With a full meter, **Rift Storm** leaves a plume of fire on impact. | Close the gap with **Afterimage**. Let the third kick land, then go straight into **Neon Cyclone**. |
| **Onyx · Heavyweight** | **Rei · Shadow runner** |
| ![Onyx plants one foot and lands a kick on Rei in a shower of gold sparks.](docs/onyx-kick.webp) | ![Rei dashes through Onyx with a bright blue trail during Phantom Rush.](docs/rei-phantom-rush.webp) |
| Use **Fault Line** to power through a hit with an armored shoulder charge. If they guard, step in for a throw. **Fault Breaker** scatters rock and gold fragments. | **Mirage Step** slips through an incoming strike and launches the opponent. Branching lightning traces each strike in **Phantom Rush**. |

All four fighters use painted, full-body animation frames for movement, defense, attacks, knockdowns and victory poses. Each has 11 attacks. Watch Onyx at close range: he tucks in his stance and uses a shorter punch without changing the timing of the strike.

A clean hit shows the attacker's signature effect: fire, ink ribbons, shattered gold-edged stone or lightning. A block gets a separate guard flash. A miss can leave a trail, but it won't trigger a contact burst. Both replay links above offer half speed and run without sound.

## Play a match

- **Arcade:** Face the other three fighters across Neon Heights, Ember Shrine and Storm Harbor. Start with **Beginner** for attack warnings and longer openings, or choose **Easy**, **Normal** or **Hard**.
- **Local versus:** Choose both fighters and the stage. Use two controllers, share a keyboard with a number pad, or pair a keyboard with a stick. For that last setup, set **Options → First stick in versus → Player 2**.
- **Training:** Practice with full super meter and recovering health. Under **Pause → Training controls**, set the dummy to Stand, Guard or CPU. Turn on **Input & frame HUD** to see your timing. **Record dummy** lets you control the opponent for up to eight seconds. Use **Play recording** to loop the sequence and practice a response.

### Try your first combo

In Training, walk into punching range. Press **Punch → Kick → Heavy → Special → Super** as each hit lands. For Player 1, that's **J → K → L → U → Space**. Press **R** to reset positions.

- **Dash:** Double-tap left or right.
- **Sweep:** Crouch and kick against a standing guard. Crouch and hold Guard to block a sweep.
- **Air juggle:** Crouch and press Heavy. Jump as the launcher connects, then kick in midair.
- **Throw:** Get close to beat a guard. Throw at the same time as your opponent to break the grab.

## Controls

On a phone, steer with your left thumb and tap the labeled buttons with your right. In menus, use the arrows or stick to move. **Enter**, **Numpad Enter** or **Space** activates the focused button. On an unmapped standard controller, use the bottom face button to select and the right one to go back.

| Action | Player 1 | Player 2 | Standard controller |
| --- | --- | --- | --- |
| Move | A / D | ← / → | Stick or D-pad |
| Jump / crouch | W / S | ↑ / ↓ | Up / down |
| Punch | J | Num 1 | X |
| Kick | K | Num 2 | A |
| Heavy | L | Num 3 | Y |
| Special | U | Num 4 | B |
| Guard | I | Num 5 | LB |
| Throw | O | Num 6 | RB |
| Super | Space | Num 0 | RT |
| Pause | Esc or P | Esc or P | Start |

In solo modes, the arrow keys also move Player 1. Press **C** for controls and combos, **M** to mute or unmute and **F** for fullscreen where supported.

### Set up an arcade stick

Connect the stick and press a button while the game has focus. Open **Controls → Controller → Map controller**. After mapping, Punch selects and Kick goes back. If you skip Throw or Super, hold Guard and press Punch or Special, respectively. If you skip Pause, use Esc.

The browser saves layouts by controller model. If storage is unavailable, the game tells you the mapping is active only until reload. For gamepad support, use the hosted HTTPS page or localhost.

## Sound, motion and graphics

- **Audio:** Music starts at 50% on your first menu tap or keypress, unless you saved a mute or set music to 0%. Use **Play now** to start it manually or **Retry sound** after an interruption. Music and sound effects have separate volume controls.
- **Motion:** Screen shake and controller rumble have separate switches in **Options**. You can keep rumble on a supported controller without shaking the picture. The system's reduced-motion setting replaces flying impact particles with a small contact marker.
- **Graphics:** Under **Options → Graphics quality**, choose Auto, Performance, Balanced, Detail or Canvas 2D. WebGL 2 adds depth to the arenas. If it's unavailable, Canvas 2D keeps the same fighters and combat. To troubleshoot, append `?render=2d`, `?quality=low`, `?quality=medium` or `?quality=high` to the game URL.

## Run locally

Serve the bundled game from the repository root. It uses native JavaScript modules and Web Audio, with no build step or package installation required to play.

```sh
python3 -m http.server 3000 --directory dist
```

Open [localhost:3000](http://localhost:3000/). For development, use Node.js 24:

```sh
npm test
node scripts/fidelity-check.mjs
```

The default tests cover combat, controls, audio, fighter frames and effects. Browser tests are opt-in: install Playwright and set `RIFT_BROWSER_EXECUTABLE` to the path of a Chromium executable before running `npm test`. The fidelity check prints a deterministic gameplay hash across 2,400 simulation ticks. It measures consistency, not visual quality.

The browser loads animation sheets for the selected matchup. The combat clock chooses each frame, including pauses on impact, without a live skeleton. The four packs contain **1,625 timed frame entries** across **131 clips**, including range variants and reused drawings.

[Animation pipeline](docs/ROSTER-ANIMATION.md) · [Signature effects](docs/SIGNATURE-EFFECTS.md) · [Fidelity audit and replay guide](docs/fidelity-audit.md)

## Credits

MintoDog's three CC0 arena themes are bundled with the game: **Hard Battle 2** at Neon Heights, **Heavy Battle 2** at Ember Shrine and **Hard Battle 1** at Storm Harbor. See [audio sources and licenses](CREDITS.md) for the tracks, Aimee Smith's announcer recordings and Independent.nu's impact sounds.

The original characters, illustrations, painted frames and effects were created for Rift Rush. The game includes Jeremy Tribby's Barlow and Barlow Condensed under the [SIL Open Font License](dist/assets/barlow-LICENSE.txt) and Three.js under the [MIT license](dist/vendor/THREE-LICENSE.txt).
