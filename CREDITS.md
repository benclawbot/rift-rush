# RIFT RUSH audio credits

## Fighting announcer

**Announcer Voice Pack – Fighting (Female)** by Aimee Smith. Smith performed and recorded the voice clips, and WinterWalrus posted the source pack on OpenGameArt. The recordings are licensed under Creative Commons Attribution 4.0 International. RIFT RUSH trimmed and faded the clips, adjusted their levels, filtered low and high frequencies, and encoded them as mono MP3 files. [Source pack](https://opengameart.org/content/announcer-voice-pack-fighting-female) · [Aimee Smith](https://www.aimeesmithva.com/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

| Original recording | Game asset |
| --- | --- |
| `ready.wav` | `voice-ready.mp3` |
| `fight.wav` | `voice-fight.mp3` |
| `ko.wav` | `voice-ko.mp3` |
| `round_1.wav` | `voice-round-1.mp3` |
| `round_2.wav` | `voice-round-2.mp3` |
| `round_3.wav` | `voice-round-3.mp3` |

## Combat impacts

**37 Hits/Punches** by Independent.nu, submitted to OpenGameArt by qubodup under the CC0 1.0 Universal public domain dedication. RIFT RUSH trimmed and faded the selected clips, adjusted their levels, filtered them for the different impact types, and encoded them as mono MP3 files. [Source pack](https://opengameart.org/content/37-hitspunches) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

| Original recording | Game asset |
| --- | --- |
| `hit11.mp3.flac` | `hit-1.mp3` |
| `hit15.mp3.flac` | `hit-2.mp3` |
| `hit17.mp3.flac` | `hit-3.mp3` |
| `hit02.mp3.flac` | `heavy-1.mp3` |
| `hit07.mp3.flac` | `heavy-2.mp3` |
| `hit18.mp3.flac` | `block.mp3` |
| `hit04.mp3.flac` | `throw.mp3` |

## Arena music

[MintoDog](https://opengameart.org/users/mintodog) released these three fight themes on OpenGameArt under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Each track was re-encoded as a stereo VBR MP3 with 100 ms of wraparound audio at each end to keep codec padding outside its loop. The files are bundled in `dist/assets/music/` and play from the game’s own host.

| Stage | Track and source | Tempo |
| --- | --- | --- |
| Neon Heights | [Hard Battle 2](https://opengameart.org/content/hard-battle-2) | 140 BPM |
| Ember Shrine | [Heavy Battle 2](https://opengameart.org/content/heavy-battle-2) | 185 BPM |
| Storm Harbor | [Hard Battle 1](https://opengameart.org/content/hard-battle-1) | 170 BPM |

The menu and selection music, fallback scores, interface cues, and synthesized combat layers are original to RIFT RUSH. The bundled samples and deployment credits are in `dist/assets/sfx/`.

## 3D review draft

The new fighter meshes are built for Rift Rush from its four original character sheets. The canvas, leather, painted-metal and ripstop base-color swatches are original generated material art, wrapped onto the meshes rather than used as character cutouts.

The opt-in browser renderer uses [Three.js r180](https://github.com/mrdoob/three.js/releases/tag/r180), included under the [MIT license](dist/vendor/THREE-LICENSE.txt). [IRONBLOOD](https://github.com/RaulJaspal/ironblood) was a reference for separating animation from combat timing, the [Ozz Foot IK sample](https://github.com/guillaumeblanc/ozz-animation/blob/master/samples/foot_ik/README.md) for planted-foot constraints, and [Not Mortal Kombat](https://github.com/jc-able/not-mortal-kombat/blob/main/mk_camera.gd) for keeping jumps in view. No characters, animations, or code were imported from those examples.
