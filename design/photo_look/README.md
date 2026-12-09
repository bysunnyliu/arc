# arc look: white balance and grade for product photos and video

The settings used on the hero product photo (DSCF7449, Dec 2026), saved so the other photos and the videos from the shoot match it.

## What's in this folder

| File | Use it for |
|---|---|
| `arc_look_session.cube` | **Photos and video from the Dec 6 shoot.** It neutralises that shoot's warm light, then applies the arc grade. One click. |
| `arc_look_grade.cube` | **Any other footage.** It is the grade only: white balance first, then add this. |
| `arc_tone_curve.acv` | A Photoshop Curves preset with the arc tone curve. |
| `arc_polish.py` | **Best result for stills.** It runs the full clean-up done on DSCF7449: an even white backdrop, the light spill removed and the products neutralised. |
| `example_*.jpg` | Before and after examples. |

## The look in numbers

- **White balance for the Dec 6 shoot (session LUT only).** The shoot's light ran red-heavy (R/G 1.107) and blue-light (B/G 0.919). The correction is linear-light gains of R ×0.903, G ×1.0 and B ×1.088. Near-pure whites are left white.
  - This is the median of 7 clips plus the hero photo. Individual clips varied between R/G 1.04 and 1.17, so a clip can still look slightly warm or cool. If it does, nudge its temperature.
- **Tone curve (RGB, input → output):** 0 → 0, 58 → 52, 128 → 128, 200 → 206, 255 → 252.
  - The effect is a gentle S-curve. The shadows get a little deeper, the highlights lift slightly, and pure white stops at 252, so white plastic keeps its detail.
- **Vibrance:** +10 (Saturation 0).
- **Backdrop (stills script only):**
  - The average backdrop brightness is set to 245, keeping 30% of the original light falloff.
  - The backdrop is fully neutral, and contact shadows are kept.
- **Targets on the finished hero image:**
  - backdrop about 243 (corners about 233);
  - white case about 235 and pebbles about 237;
  - all of them neutral (R = G = B).

The two LUTs were made by running a colour-test image through the actual Photoshop Tone curve and Vibrance layers, so they match Photoshop exactly. Both are 33-point, sRGB / Rec.709 in and out.

## How to apply

### Photos

**Best: run the script.** It takes about 20 s per photo and needs `numpy` and `opencv-python-headless`.
```
python arc_polish.py ../DSCF7450.JPG ../DSCF7451.JPG --grade --out ../edited
```
- **Output:** `<name>_arc.tif`, plus `<name>_arc_mask.jpg`. The mask file shows in magenta what the script treated as backdrop; check it.
- **Leave out `--grade`** if you'll add the Tone curve and Vibrance as layers in Photoshop yourself.
- **Use `--masks DIR`** (better for hands, cables and tubes) to read `<name>_subject.png` masks, white = products and hands. Make them with Photoshop's Select Subject: it only decides where the edits go and creates no pixels.
- **Use `--offpaper`** to fill hard-edged dark areas at the frame edge, beyond the paper, with clean backdrop.
- **Use `--seed X,Y`** for backdrop that a product encloses, such as the space inside the controller's handle loop. X and Y are fractions of the frame's width and height: `--seed 0.645,0.31` worked for the DSCF7449 framing.

**Quick: Photoshop.**
1. Add a Color Lookup adjustment layer, choose **3DLUT File → Load 3D LUT**, and pick `arc_look_session.cube`.
2. Alternatively: white-balance first, then load `arc_tone_curve.acv` in a Curves layer and set Vibrance to +10.

The quick route is global only. It won't even out the backdrop or remove light spill; use the script for that.

**Lightroom / Camera Raw** can't load a `.cube` as a preset. Instead:
1. Set the white balance with the eyedropper on the white backdrop.
2. In the Tone curve, use the point curve with the points above.
3. Set Vibrance to +10.

### Video

The Dec 6 clips are 1080p H.264, 8-bit Rec.709. They aren't log, so apply the LUT directly, with no conversion first. Use `arc_look_session.cube`; for footage from any other shoot, white-balance first and use `arc_look_grade.cube`.

| App | Where to load the LUT |
|---|---|
| Premiere Pro | Lumetri Color → Basic Correction → Input LUT (or Creative → Look) |
| DaVinci Resolve | Right-click a node → LUTs, or put it in the LUT folder |
| Final Cut Pro | Effects → Custom LUT |
| CapCut | Adjust → LUT → Import |

A LUT changes every pixel the same way wherever it is in the frame. It can't fix the mixed light, which was cooler at the top-left of the backdrop and warmer at the bottom-right; on stills the script does that. For a locked-off (tripod) clip that needs the same backdrop clean-up, the same maths can run on every frame. That needs a small extra script.

## What the script also does (added Dec 7, for the green-tagged batch)

- **Product white balance:** each photo's brightest low-colour product pixels (the white case and pebbles) are made neutral, and hands and the other parts get the same gains. The backdrop gets its own detailed correction.
- **Skin-safe rules:** the coral sleeve, skin, the sage cushion, the olive strap and the pale-blue buttons are left out of the neutralising rules.
- **Pale warm tints are neutralised:** this covers the clear tube and cream plastic.

## Not part of the look

The other two edits on DSCF7449 are one-off layers in that photo's PSD:
- the screen UI composited onto the display (from `RENDERS/renders/01_hero_float/assets/screen_v2.png`);
- the fix for the seam at the top of the controller.
