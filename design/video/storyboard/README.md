# Explainer video: storyboard (draft 1, 4 Dec 2026)

This is the storyboard for the final-presentation explainer: 16:9, 51 s, on-screen text only, no voice. Every image is a real frame of the stage `../stage/arc-explainer.html`, so the storyboard and the video always match.

| File | What it is |
|---|---|
| `arc_explainer_storyboard_draft1.pdf` | **The storyboard.** 11 pages, one per scene, plus an overview cover. Each scene page has its key frame, three progression frames, the copy, the visual and motion notes, and the source |
| `pages/page_NN.png` | The same pages as images |
| `PREVIEW_arc_explainer_animatic_960x540_draft1.mp4` | A low-resolution animatic: the whole cut playing, to judge the motion |
| `frames/` | The full-size frames used on the pages (JPEG) |
| `build_storyboard.py` | Captures the frames from the stage and builds the pages and the PDF |
| `capture_frames.py` | Captures any frame, the stills, or every frame of the stage (`--fps 24 --scale 0.5 --jpg` makes the animatic frames) |

## Rebuild

Both scripts need Playwright and Pillow. They use the installed Chrome.

```bash
python build_storyboard.py
python capture_frames.py <out> --fps 24 --scale 0.5 --jpg
ffmpeg -framerate 24 -i <out>/f_%05d.jpg -c:v libx264 -crf 20 -pix_fmt yuv420p PREVIEW.mp4
```

## Still open

- **Copy:** it's the script word for word. The suggested fixes are still open: "living at home", "can lead to", dropping "entirely", "the knee", and lowercase "arc".
- **Small labels:** "The problem", "How it works", "Still for", "Illustrative day" and "Shown faster" aren't in the script. Keep or drop each one.
- **Scene 8:** the final uses View 12's realistic animation (still rendering). The storyboard cross-fades the two approved in-situ renders instead.
- **Scene 3:** needs a source.
- **Sound:** music or silent.

## Review of draft 1 (user, 4 Dec 2026): changes for draft 2

**Applied in draft 2 (5 Dec 2026):**
- **Files:**
  - `../stage/arc-explainer.html` is the stage (draft 1 is kept as `arc-explainer_draft1.html`);
  - `../out/PREVIEW_arc_explainer_draft2_640x360.mp4` is the preview, with a `_silent` version alongside.
- **Placeholder music:** "First Light Particles" by Yoiyami (CC0, `../music/`). It starts at 0:38 of the track, so its rise lands on "Arc changes this" at 0:20. It fades in over 1.5 s and out over 3 s, at −16 LUFS.

1. **Type:**
   - Use Feature Deck (the full Regular installed in `~/Library/Fonts`, not the trial files) and General Sans Regular.
   - Brand kit 01's Bricolage and Figtree are out of date.
   - The vendored Bricolage and Figtree files in `../stage/assets/fonts/` can go once draft 2 is built.
2. **Script text only:** remove every eyebrow, label, chip and counter:
   - "The problem" and "How it works";
   - the source chip in scene 1;
   - the hour labels and "Illustrative day" in scene 4;
   - "Still for" and the 2h 00m counter in scene 7;
   - "Shown faster" in scene 8;
   - the footer and team names on the end card.
3. **A bigger background change at every scene:** each scene gets its own gradient arrangement and palette, and the masses sweep to the new layout at each cut.
4. **Music:** wanted. A calm bed; options sent to the user.
5. **The logo for "arc":** wherever the script says "arc", show the logo, not the word. That's scenes 5, 6 and 10.
6. **Scene 5:** two lines, the logo on top and "changes this." below.
7. **Opening text:** centred on the screen, in scene 1 only (user's choice). Scenes 2–4 keep their text on the left.
8. **Scene 8 copy:** a capital A: "A cushion passively flexes the joint, then lets it rest."
9. **Scene 1 graphic: "Flatline"** (user's choice), replacing the moving wave. The joint trace is pulled perfectly straight, with six ring markers on it; the 1-in-6 ring fills Mint. The line draws itself on, then nothing moves; only the background drifts.
