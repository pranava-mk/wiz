# Wiz

Wiz is a 3D wizard game that runs in a web browser. You throw five types of orb in four realms.

![The Sylvan Deep](docs/forest.png)

| Realm | Setting | Guardian | Weak to |
| --- | --- | --- | --- |
| The Sylvan Deep | Elven forest | The Hollow Stag | Fire |
| Emberfall | Lava land | The Cinder Colossus | Water |
| Neon Arcana | Cyberpunk city | Warden Zero | Earth |
| The Halcyon Isles | Sky temple | The Blind Seraph | Gravity, Fire |

## Start the game

The game has no build step and no dependencies to install. It uses JavaScript modules, thus it needs a web server.

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. You can also put the folder on any static host.

## How to play

1. Find the wardstones. A marker shows the direction, the distance and the necessary element.
2. Hit each wardstone with its element until it wakes.
3. Defeat the guardian that comes.
4. Go into the portal to the next realm. Free all four realms to win.

| Control | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| Mouse | Aim. Hold the left button to cast |
| `1` to `5`, or wheel | Select fire, water, wind, earth or gravity |
| Right button | Cast gravity |
| `Space` | Jump. Push again in the air for a second jump |
| `Shift` | Blink |
| `R` | Elemental burst, when the ring is full |
| `Esc` or `P` | Pause |
| `M` | Sound on or off |

On a touch screen, the left thumb moves, the right thumb aims, and buttons do the other actions.

### Characters

Select a character on the title screen, or push `C` there.

- **The Mage** uses the five elements.
- **The Umbral Regent** floats above a dark sea, with shadow clouds and the five orbs around them. The powers are the same elements with other names: Ashfire, Blackwater, Gravewind, Ruinstone and Reversal. Reversal is gravity that also turns creatures. A turned creature fights for you for 16 seconds. You can have five at the same time. Guardians resist it.

### Bursts

Each hit fills the ring. When the ring is full, push `R`. The selected element sets the burst.

| Element | Burst | Result |
| --- | --- | --- |
| Fire | Starfall | Ten meteors fall on the largest group |
| Water | Tidal Crown | A wave pushes all creatures away and heals you |
| Wind | Tempest Eye | A tornado follows creatures and pulls them in |
| Earth | Worldbreaker | Four rings of stone come up around you |
| Gravity | Event Horizon | A black hole pulls all things in, then collapses |

### Perfect dodge

Blink immediately before a hit. Time becomes slow for the world, but not for you.

### Reactions

| Do this | Result |
| --- | --- |
| Water and fire | Steam burst: damage to all near creatures |
| Water, then wind | The creature freezes |
| Earth on a frozen creature | Shatter: very high damage |
| Fire, then wind | Firestorm: the fire spreads |
| Gravity | Pulls creatures and objects together. Held creatures take more damage |
| Fire on a loose object | The object explodes |
| Wind on a loose object | The object flies, and explodes when it hits a creature |

## Performance

The game draws approximately 60 frames each second, also on faster screens. It draws the scene with 1.25 million pixels at most, then makes the image sharp at screen size. If the computer is too slow, the game decreases the resolution. If your system asks for reduced motion, the game does not use slow motion, films or camera shake.

## Code

| File | Contents |
| --- | --- |
| `src/main.js` | Loop, player, camera, rules, screens |
| `src/realms.js` | Terrain, scenery, sky and light of the four realms |
| `src/foes.js` | Creatures, guardians and elemental states |
| `src/spells.js` | Cast, flight and impact of orbs, and loose objects |
| `src/orbs.js` | Values and shaders of the five elements |
| `src/bursts.js` | The five elemental bursts |
| `src/wizard.js` | The two characters: skeleton, animation and cloth |
| `src/sculpt.js` | Makes smooth meshes from blended shapes |
| `src/textures.js` | Surface textures, made at start |
| `src/post.js` | Bloom, light shafts, focus blur, color and distortion |
| `src/fx.js` | Particles, blasts, decals and lights |
| `src/kit.js` | Geometry, noise and material functions |
| `src/audio.js`, `src/input.js` | Sound synthesis and controls |

All models, textures and sounds are made in code. The `vendor` folder holds three.js 0.180 (MIT) and two fonts (SIL Open Font License).
