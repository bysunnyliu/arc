# Review gates

Run every gate on the stills, then again on the finished mp4, before showing anyone a cut.

1. **Facts match the record.** For every row of the claims table, the on-screen value equals a fresh check of its source file. Counters land on the exact value.
2. **Nothing claims more than the prototype does.**
   - No outcome claims.
   - Sped-up time is labelled.
   - The demo-timing numbers aren't passed off as real ones.
   - No target knee angle appears until the team settles it.
3. **Current design only.** Every shot shows the garter. No sleeve-era renders, and no drafts where a final exists. Each shot is the latest approved file: compare its date against `CLAUDE.md`.
4. **On brand.**
   - Only kit colours appear.
   - Sun appears once at most.
   - Statements are in Feature Deck and any supporting text in General Sans Regular, with no fallback fonts and no trial files.
   - The only text on screen is the script. There are no eyebrows, labels, chips, counters or credits.
   - The background visibly changes at every scene.
   - "arc" is lowercase everywhere.
   - The end card is there.
5. **Readable in the room.**
   - Text stays inside the 96 px safe area and never sits on the product.
   - Sizes meet [stage.md](stage.md).
   - Each line stays on screen for at least its word count ÷ 2.4 seconds.
   - Check legibility from a still shown at about 1/4 size, which is roughly how it reads from the back of a room.
6. **Boundary seeks.** Seek each scene edge ±0.1 s. Crossfades pre-run the next scene, so scene-local time must be clamped (`Math.max(0, t - in)`).
7. **Loops cut cleanly.** Where a render loop is cut short or repeated, the cut doesn't land mid-bounce or on a visible seam.
8. **Contact sheet.** Run `ffmpeg -i video/out/<cut>.mp4 -vf "fps=1/2,scale=480:-2,tile=5x4" sheet.png`. It catches empty frames, missing-footage placeholders and stuck counters.
9. **It plays on the presentation laptop.** The file is H.264, yuv420p and faststart (what `assemble.mjs` writes). Insert it into the actual deck (Keynote, PowerPoint or Google Slides) and play it once from there before the review.
10. **Silent by design.** If a music bed was added, check that the fade-out ends with the video and that the level sits near −16 LUFS (`ffmpeg -i x.mp4 -af ebur128 -f null -`).
