# Stage authoring

Each cut is one self-contained HTML file in `video/stage/`. Start by copying `index.html`, the Arc starter written in the first-run setup (SKILL.md, Phase 2, step 0).

The rule: **`window.seek(t)` renders frame `t` from scratch.** No CSS animations, transitions, timers or `requestAnimationFrame` state. The renderer jumps around the timeline, so every frame must be reproducible on its own.

## Required globals

```js
window.SCENES = [{ id, in, out, copy }];   // the nominal timeline; copy feeds timing.txt
window.DUR    = SCENES.at(-1).out;
window.seek   = (t) => { … };
window.READY  = Promise.all([document.fonts.ready, …every image and frame preloaded]);
window.STILLS = [{ name: 's1-family', t: 3.6 }, …];   // one per scene, at its most legible moment
```

Give each scene object a `source` field (not exported) naming where its facts come from. See [claims.md](claims.md).

## Format

- **16:9 only:** a 1920×1080 viewport. `render.mjs` opens the stage with `?format=16x9`.
- **Keep the switch anyway.** Keep `data-format` on `<html>` and the per-format CSS custom properties, so a 9:16 cut stays possible. Don't lay one out unless asked.
- **Safe area:** keep text at least `--pad` (96 px) from every edge. Projectors and slide software crop the edges.
- **Size text for the back of the room** (sizes at 1080p):
  - headlines: 96–160 px;
  - body: at least 40 px.
- **On-screen text is the script and nothing else** (the user's decision, 2026-12-04). That rules out:
  - eyebrows ("The problem", "How it works");
  - labels, chips and source tags;
  - counters and axis or time labels;
  - credits.

  Imagery that has its own text, like the app screens and the controller screen, is fine. If a fact would normally need a source or a "shown faster" label, flag it once and put it in the deck or the presenter's notes, not in the video.

## Footage

- **Stills** are cover-fitted around a focus point per shot (`still(host, id, [fx, fy])`), with a slow push-in or drift of 2–4 % scale over the scene. The focus point is the product, so a crop never cuts the product out.
- **Frame sequences** come with `assets/shots/<id>/manifest.js`, which gives the frame count, fps and size.
  - Loops play at their capture fps: `frame = 1 + floor(localT * fps) % frames`.
  - Sweeps map scene time across their frames.
- **Keep copy off the product.** Each render has its own background: white, mint, green, or the warm hospital room. Put copy on a Linen or Forest card beside the render, or on the render's empty side.
- **Missing shots don't break the stage.** A missing shot renders a dashed placeholder naming its source file, and the stage still opens.

## Motion

From the Kite studio, kept:
- Something changes every ~2 s; never a dead-still frame (slow push-ins, a drift of a few px).
- One primary move per beat; everything else stays quiet.
- Things enter fast and decelerate (`cubicOut`); camera moves use `cubicInOut`; scenes crossfade over 0.5 s.
- Numbers count up to their exact sourced value and land on it before the scene's midpoint.
- Randomness is seeded only (`rng(seed)`), never `Math.random()` inside `seek`.

For Arc:
- **The background changes at every scene** (the user's decision, 2026-12-04).
  - Each scene has its own gradient arrangement and palette from the brand-v2 set (light, mint, dark). At each change, the masses sweep to the new layout over about a second.
  - Consecutive scenes should differ clearly in where the colour sits and how light or dark it is. A scene change must never look like the same background with new text.
- **The brand line is the transition.** The loop ribbon or the joint trace draws itself on (`stroke-dashoffset` from `t`) and carries one scene into the next. Use this at two or three joins at most, or it starts to look like a screensaver.
- **Joints are rings.** To point at a pebble or the knee, use the kit's ring marker (a Forest ring with a white centre), not arrows.
- **Sun appears once at most:** on the range-arc marker or the glow of a pebble window. The kit says to use it sparingly.
- **It's a calm care product.** Product shots move slowly: no whip pans or zoom punches, and no bounce except the cushion's own.
- **End on the end card:** a Forest background, the Mint supergraphic or the logo, and the script's last line. Nothing else.

## Tokens (colours from `BRAND/brand-kit/arc_brand_kit_01.png`; type updated by the user 2026-12-04)

| Token | Hex | Role |
|---|---|---|
| Forest | `#163F33` | Type, dark backgrounds |
| Mint | `#7BE0A6` | The signature colour: icon, lines |
| Teal | `#2FA58A` | Support |
| Clinic blue | `#3466D6` | Data and trust |
| Sun | `#FFB547` | Accent, used sparingly |
| Linen | `#F1EDE4` | Light background |

The type has two families. Brand kit 01's Bricolage Grotesque and Figtree are **out of date**; the pin-up deck still uses them, but the video must not.
- **Feature Deck** is the display face, for the script's statements.
  - Use the full `Feature Deck` (Regular; Light is also installed), from `~/Library/Fonts/FEATUREDECK-REGULAR.OTF`.
  - **Not** the `FeatureDeck-*-Trial.otf` files. The trial files are about 14 KB and hold only a few characters, so text set in them falls back to another font.
  - Feature Deck is a commercial font (Commercial Type). Load it with `local('Feature Deck')` in `@font-face`; don't copy it into the folder or the repo.
- **General Sans Regular** is the text face, for any smaller or supporting part of a script line.
  - It's installed locally and is also free from Fontshare.

The name is always lowercase: **arc**. Fonts load from `assets/fonts/fonts.css` or `local()`, never from the web at render time. Before trusting a still, check that the text really renders in Feature Deck and General Sans, not a fallback font.

The kit's own lines are copy references, not approved copy: "Movement, made visible." and "Care that knows when to move".

## Dev scrubber

Open `<slug>.html?dev` in Chrome with `--allow-file-access-from-files` to get a range input that drives `seek`. The browser preview isn't 1920×1080, so the headless stills are the ones to trust.
