# Wiz

Wiz is a dark 3D action game that runs in a web browser. It contains blood and horror. This is a private project.

Four gods were nailed to the land and bled for three hundred years. You carry stolen powers. Break the nails, then kill what comes down.

![The Weeping Wood](docs/forest.png)

| Land | Setting | Guardian | Nails |
| --- | --- | --- | --- |
| The Weeping Wood | Forest of the hanged | Mother of Antlers | 3 |
| The Slaughter Forge | Lava kitchen | The Butcher King | 3 |
| Carrion City | Dead neon city | Saint Zero | 3 |
| The Drowned Heaven | Ruined sky temple | The Eye That Begged | 4 |

## Start the game

The game has no build step and no dependencies to install. It uses JavaScript modules, thus it needs a web server.

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. You can also put the folder on any static host.

## How to play

1. Find the nails. A marker shows the direction and the distance.
2. Hit the heart on each nail with any power until the nail breaks.
3. Kill the guardian that comes down. At half health it becomes faster and calls more creatures.
4. Go through the portal to the next land. Kill all four guardians to see the ending. Each character has a different one.

Story pages show before each land. Click or push a key to go on. Push `Esc` to skip.

| Control | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| Mouse | Look |
| Left button | Strike |
| Right button, or `F` | Use the selected power |
| `1` to `5` | Use that power at once |
| Wheel | Select a power |
| `Shift` | Roll. Hold it to run |
| `Space` | Jump. Push again in the air for a second jump |
| `E` | Launch, and finish a kneeling god |
| `T`, or middle button | Lock the camera on a target |
| `C` | Drink |
| `R` | Burst, when the ring is full |
| `Q` | Speak, use, rest at a lit lantern |
| `Tab` | Sea chart |
| `Esc` or `P` | Pause |
| `M` | Sound on or off |

A lit lantern is a place to rest. Rest fills your life and your flask. If you fall, you get up at the last lantern that you lit.

On a touch screen, the left thumb moves, the right thumb aims, and buttons do the other actions.

### Characters

Select a character on the title screen, under **Figure**.

The two characters have different powers and tell different sides of the story.

**The Gravewright** dug the graves.

| Power | Effect | Burst |
| --- | --- | --- |
| Unquiet Ash | Black fire at the aim point. It burns until the creature dies, and it spreads | Rain of Names |
| Thousand Teeth | A lunge through the target, then lightning to near creatures | Every Tooth at Once |
| Worldcrack | Breaks the air in front of you and throws creatures back | The Floor Remembers |
| Grindstone | A disc that opens where it lands and cuts | Abattoir |
| Hollow Moon | Pulls creatures and rocks together, then closes | Moonfall |

**The Umbral Regent** drove the nails.

| Power | Effect | Burst |
| --- | --- | --- |
| Red Theatre | Cuts all things in a dome | Curtain Call |
| The Long Arm | Fast, large fists | A Hundred Hands |
| Eight Mirrors | Fast rays. Each eighth ray goes from creature to creature | Dawn, Uninvited |
| White Silence | A line of ice that freezes | The Long Winter |
| Reversal | Turns creatures to your side for 16 seconds. Guardians resist it | World Reversed |

Each hit fills the ring. When the ring is full, push `R` for the burst of the selected power.

### Perfect dodge

Blink immediately before a hit. Time becomes slow for the world, but not for you.

### Wounds

| Do this | Result |
| --- | --- |
| Five cuts | Rupture: high damage |
| Thousand Teeth on a bleeding creature | The blood boils: more damage for each cut |
| Grindstone on a burning creature | The fire goes to near creatures |
| Worldcrack or Grindstone on a held creature | Crushed: more damage |
| The Long Arm on a frozen creature | Shattered: very high damage |
| Eight Mirrors on a frozen creature | The ray divides into three |
| Any power on a loose sac | It explodes |

## Performance

The game draws approximately 60 frames each second, also on faster screens. It draws the scene with 1.25 million pixels at most, then makes the image sharp at screen size. If the computer is too slow, the game decreases the resolution. If your system asks for reduced motion, the game does not use slow motion, films or camera shake.

## Code

| File | Contents |
| --- | --- |
| `src/main.js` | Loop, player, camera, rules, screens |
| `src/realms.js` | Terrain, scenery, nails, sky and light of the four lands |
| `src/foes.js` | How creatures behave, wounds and death |
| `src/gods.js`, `src/brood.js` | The bodies of the four gods, and of the small creatures |
| `src/rig.js` | Skinned bodies: flesh, bones, poses, feet that find the ground, loose parts |
| `src/moves.js` | Every move of the gods as a timeline |
| `src/aura.js` | Weapon wakes, black lightning and chains |
| `src/spells.js` | The ten powers, and loose objects |
| `src/orbs.js` | Values, icons and shaders of the ten powers |
| `src/bursts.js` | The ten bursts |
| `src/rites.js` | Visual effects of the powers: cuts, rays, domes, fists, ice |
| `src/flesh.js`, `src/gore.js` | Body parts, corpses, blood and torn limbs |
| `src/story.js` | All story text, and the story pages |
| `src/wizard.js` | The two characters: skeleton, animation and cloth |
| `src/sculpt.js` | Makes smooth meshes from blended shapes |
| `src/textures.js` | Surface textures, made at start |
| `src/post.js` | Bloom, light shafts, focus blur, color and distortion |
| `src/fx.js` | Particles, blasts, decals and lights |
| `src/kit.js` | Geometry, noise and material functions |
| `src/audio.js`, `src/input.js` | Sound synthesis and controls |

All models, textures and sounds are made in code. The `vendor` folder holds three.js 0.180 (MIT) and two fonts (SIL Open Font License).
