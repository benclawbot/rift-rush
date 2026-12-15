# Rift Rush

**[Play Rift Rush](https://rift-rush.benclawbot.chatgpt.site/)**

[![Kai and Vesper face off on the Neon Heights rooftop](docs/neon-heights.webp)](https://rift-rush.benclawbot.chatgpt.site/)

An original 2D arcade fighter for one or two players on the same computer. Pick Kai, Vesper, Onyx, or Rei and win two rounds to take the match.

- **Arcade** pits you against the three other fighters across Neon Heights, Ember Shrine, and Storm Harbor. Set the CPU difficulty in Options.
- **Versus** supports two gamepads, a keyboard and a joystick, or a shared keyboard with a number pad.
- **Training** gives you unlimited super meter, recovering health, and a dummy that can stand still, guard, or fight back. Pause to change its behavior. Press R to reset the fighters.

## Jump in

Use the arrow keys or stick to move around the menus. Press Enter or the bottom face button to choose, and Esc or the right face button to go back. A click or keypress may be needed to enable browser audio.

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

Press **C** for the move list, **M** for sound and **F** for fullscreen. In solo modes the arrow keys also control movement.

### Joystick setup

Connect a USB arcade stick or gamepad and press a button while the game is focused. Use **Controls → Controller → Map controller** to assign buttons. After custom mapping, Punch selects and Kick goes back. If you skip Throw or Super on a small stick, hold Guard and press Punch or Special respectively. If you skip Pause, use Esc. Mappings are saved in this browser by controller model.

In **Options → First stick in versus**, choose Player 2 to challenge a keyboard player with your stick. Browser Gamepad API support varies by device. Use the hosted HTTPS page or localhost.

## Practice a combo

Walk into punching range and tap **J → K → L → U → Space** in Training. Press each button as the previous strike connects. With Vesper, wait for the last kick before the super. The on-screen sequence lights up as you land each step.

| Fighter | Special | Super |
| --- | --- | --- |
| Kai | Rift Burst, a ground or air projectile | Rift Storm |
| Vesper | Afterimage, a rising three-kick string | Neon Cyclone |
| Onyx | Fault Line, an armored shoulder charge | Fault Breaker |
| Rei | Mirage Step, a phasing dash | Phantom Rush |

Double-tap a direction to dash. Crouch and kick to sweep. Crouch and press Heavy to launch, then jump and kick for an air juggle. Throws beat guard at close range. Two simultaneous throws break the grab.

## Art and soundtrack

All four fighters use the facial artwork from their roster portraits directly in the arena. Their bodies remain articulated, with longer legs and torsos, smaller heads and gloves, and distinct movement for each fighter. Each fighter animates in place with a different idle rhythm and planted feet. The fight camera tightens at close range while stage scenery and weather move at separate depths; the HUD stays put. Kai and Rei's split scarves trail, droop and settle independently, and each special has effects timed to its actual contact frames. Combat rules and input timings are unchanged.

Visual comparisons used publisher-supplied match frames from [Street Fighter 6](https://store.steampowered.com/app/1364780/Street_Fighter_6/) and [Mortal Kombat 1](https://store.steampowered.com/app/1971870/Mortal_Kombat_1/): planted feet, readable full-body silhouettes, and a camera that gives the fighters room without making them tiny. No reference art is used in Rift Rush.

The stages have separate stereo battle tracks by MintoDog: **Hard Battle 2** at Neon Heights, **Heavy Battle 2** at Ember Shrine, and **Hard Battle 1** at Storm Harbor. The fight tracks are bundled locally and licensed CC0. Menu music, fight announcements, and impact sounds are unchanged.

## Run locally

The game uses native ES modules, Canvas 2D, and Web Audio. All art, fonts, and sounds ship with the game. No build step or install is required.

```sh
python3 -m http.server 3000 --directory dist
```

Open [localhost on port 3000](http://localhost:3000/). Run `npm test` with a current Node.js version for the combat and controller tests.

## Credits

[Audio sources, artists, and licenses](CREDITS.md) cover Aimee Smith’s announcer recordings and Independent.nu’s hit sounds. Barlow and Barlow Condensed by Jeremy Tribby are included under the [SIL Open Font License](dist/assets/barlow-LICENSE.txt). The game uses original illustrations generated for Rift Rush, with portrait-based fighter heads, code-drawn bodies, and animated effects.

### 3D match presentation

Matches use original WebGL2 mesh fighters, independently turning feet, planted stances, and dimensional arenas in front of painted backdrops. The camera moves closer during exchanges and widens for jumps and corner-to-corner spacing. Side-view movement, frame data and hitboxes are unchanged. Canvas is available automatically if WebGL2 is unavailable or by appending `?render=2d`. The Screen Shake setting and system reduced-motion preference govern the brief camera kick on heavy hits and supers.

#### Match and production notes

The camera moves in the 3D scene itself while keeping effects anchored to combat coordinates. Impact light, the defensive flash and camera weight are all presentation; they don't change collision. **Options → Screen shake** and the device's reduced-motion preference still apply.

- Grounded normals have fighter-specific startup, reach and recovery. A normal can connect during its short active window, but it cannot hit twice. Confirmed hits, blocks and whiffs have separate cancel rules.
- **Training → Pause → Training controls** has input history, a frame display and dummy recording/replay. While recording, the first controller drives the dummy. Recordings last up to eight seconds.
- Automatic 3D settings give touch devices less GPU work. For troubleshooting add `?quality=low`, `?quality=medium` or `?quality=high`. Sustained slow frames reduce render resolution, not simulation rate. `?render=2d` bypasses WebGL entirely.
- All models, stages, effects and costumes are original. No reference game footage, characters, branding or code ship with the build.

#### V5 presentation

Close-range guards and throws share a visual contact point and release pose. Fighter turns use an animated 3D pivot without changing the simulator's facing rules. Opening and knockout cues keep out of the fight, and the camera budgets room for high attacks while settling more gently after landings. In **Options**, the graphics status distinguishes WebGL 3D from Canvas compatibility mode and shows why a fallback happened when known. Browser hardware support still controls which mode is available.

#### Sound and learning the game

- On a phone, tap the sound control if audio is interrupted or the browser requires another gesture. **Enable sound** is a retry; **Mute** is a separate choice. Backgrounding the page should not restart your preference or silently unmute it.
- Pick **Beginner** on the Arcade setup for slower, signposted attacks and time to reply. **Easy** keeps the more forgiving timing with a larger move set; **Normal** and **Hard** retain their existing behavior.
- **Options → Graphics quality** switches between Auto, Performance, Detail, and Canvas 2D. Detail requires WebGL 2 and can cost battery or frame rate. If the graphics status says Canvas compatibility, the same matches are playable, but the rendered fighters and scenery are 2D.
