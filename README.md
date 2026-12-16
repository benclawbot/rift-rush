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

Kai, Vesper, Onyx, and Rei use pre-rendered, character-specific frame sequences. Each of the 44 selectable attacks has a dedicated clip timed to the existing combat state. No live fighter rig or skinning is needed on the player's device. The 3D arena, distance-sensitive camera, stage weather and local hit effects remain. Covers the same matches in Canvas compatibility mode.

Confirmed hits carry the attacker's signature: Kai's flames, Vesper's ribbons, Onyx's gold-edged stone and Rei's cyan lightning. Blocks use a separate guard effect. The [impact replay](https://rift-rush.benclawbot.chatgpt.site/vesper-lab.html) has a hit-effects switch and half-speed playback. System reduced motion uses a small, stationary contact marker instead of flying particles or a flash.

The stages have separate stereo battle tracks by MintoDog: **Hard Battle 2** at Neon Heights, **Heavy Battle 2** at Ember Shrine, and **Hard Battle 1** at Storm Harbor. The fight tracks are bundled locally and licensed CC0. Menu music, fight announcements, and impact sounds are unchanged.

## Run locally

The game uses native ES modules, WebGL2 with Canvas 2D fallback, and Web Audio. All art, fonts, and sounds ship with the game. No build step or install is required.

```sh
python3 -m http.server 3000 --directory dist
```

Open [localhost on port 3000](http://localhost:3000/). Run `npm test` with a current Node.js version for the combat and controller tests.

## Credits

[Audio sources, artists, and licenses](CREDITS.md) cover Aimee Smith’s announcer recordings and Independent.nu’s hit sounds. Barlow and Barlow Condensed by Jeremy Tribby are included under the [SIL Open Font License](dist/assets/barlow-LICENSE.txt). The game uses original illustrations generated for Rift Rush, with originally authored characters, pre-rendered fighter frames and animated effects.

### 3D match presentation

Matches use pre-rendered fighters in dimensional arenas in front of painted backdrops. The camera moves closer during exchanges and widens for jumps and corner-to-corner spacing. Side-view movement, frame data and hitboxes are unchanged. Canvas is available automatically if WebGL2 is unavailable or by appending `?render=2d`. The Screen Shake setting and system reduced-motion preference govern the brief camera kick on heavy hits and supers.

#### Match and production notes

The camera moves in the 3D scene itself while keeping effects anchored to combat coordinates. Impact light, the defensive flash and camera weight are all presentation; they don't change collision. **Options → Screen shake** and the device's reduced-motion preference still apply.

- Grounded normals have fighter-specific startup, reach and recovery. A normal can connect during its short active window, but it cannot hit twice. Confirmed hits, blocks and whiffs have separate cancel rules.
- **Training → Pause → Training controls** has input history, a frame display and dummy recording/replay. While recording, the first controller drives the dummy. Recordings last up to eight seconds.
- Automatic 3D settings give touch devices less GPU work. For troubleshooting add `?quality=low`, `?quality=medium` or `?quality=high`. Sustained slow frames reduce render resolution, not simulation rate. `?render=2d` bypasses WebGL entirely.
- All models, stages, effects and costumes are original. No reference game footage, characters, branding or code ship with the build.

#### Fight presentation
[Read the fidelity audit and replay instructions](docs/fidelity-audit.md) for corner framing, motion, stage lighting, contact feedback, audio, and quality settings.

[Signature move reel](https://rift-rush.benclawbot.chatgpt.site/signature-gallery.html): replay all four supers with the actual game renderer, at full or half speed.

Fighter frames are selected deterministically from the combat clock and reverse with the simulator’s facing rules. Opening and knockout cues stay clear of the fight, and the camera makes room for high attacks and landings. In **Options**, the graphics status distinguishes WebGL 3D from Canvas compatibility mode and shows why a fallback happened when known. Browser hardware support still controls which mode is available.

#### Sound and learning the game

- Music is on at 50% by default. Your first menu tap or keypress starts it, or use **Play now**. If the browser interrupts sound, tap **Retry sound**. A saved mute or 0% music level stays off.
- Pick **Beginner** on the Arcade setup for slower, signposted attacks and time to reply. **Easy** keeps the more forgiving timing with a larger move set; **Normal** and **Hard** retain their existing behavior.
- **Options → Graphics quality** switches between Auto, Performance, Balanced, Detail, and Canvas 2D. Detail requires WebGL 2 and can cost battery or frame rate. If the graphics status says Canvas compatibility, the same matches are playable, but the rendered fighters and scenery are 2D.
