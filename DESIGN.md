# Design

A story in full-screen sentences, acted out by one voxel Clawd. Everything is in `template/`.

## Rules

- **One sentence per screen.** A large serif line says the fact, a short paragraph gives the evidence, the footnote gives the period and the source.
- **Clawd stands on the data.** He is on the best month, the busiest day, the first step of the podium. Never beside a chart as decoration.
- **One world.** Scenes share the same cubes, light and camera. Between screens the old scene sinks and Clawd hops to the next (0.85 s); nothing fades through white.
- **Flat fields.** One colour per screen, no gradients, no glass, no panels except the summary card.
- **Every number has words.** Charts drawn in 3D have a hidden text list for screen readers.

## Tokens

| Use | Value |
|---|---|
| Ink, paper | `#141413`, `#faf9f5` |
| Clay (Clawd, focus of every scene) | `#d97757` |
| Fields | ivory `#f0eee6`, cactus `#bcd1ca`, oat `#e3dacc`, sky `#c3d6ea`, heather `#cbcadb`, coral `#ebcece`, olive `#d5dcc3`, fig `#e6c8d4`, slate `#1f1e1d` and `#2b2a27` |
| Badge colours | `PALETTE` in `scene.js` |
| Titles | Source Serif 4, 400, `clamp(2.15rem, 4.5vw, 4.1rem)`, line height 1.06 |
| Text | Hanken Grotesk, 1.14rem, 1.02rem on phones |

One world unit is one pixel of Clawd as the terminal draws it: body 12x8x7, eyes 1x2, legs 1x2.

## Images to share

`share.js` redraws a screen on a canvas with the same words, colours and 3D scene. Vertical formats stack words over the scene; landscape puts them side by side. Stories keep the top 250 and the bottom 330 pixels free, because the apps cover them. Project names and prompt text are off by default.

## Limits

- Up to 820 px wide, the text sits on top and the world takes the bottom 42% of the screen.
- With reduced motion there is no loop: each scene is drawn once, already settled.
- Without WebGL a flat pixel Clawd takes the place of the world and all the text stays.
