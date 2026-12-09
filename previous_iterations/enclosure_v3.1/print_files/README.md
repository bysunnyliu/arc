# Light ring fit test: clear PETG

The translucent ring around the power button, from enclosure v3.1. It's the same part as `../light_ring.stl`; only the outer diameter changes, so you can keep the one that fits the front panel best.

**Print one of these.** Both are laid out flange-down and ready to slice:
- `light_ring_fit_test_x6.3mf`: 6 rings, two of each size. Needs 128 × 84 mm of the plate.
- `light_ring_fit_test_x3.3mf`: 3 rings, one of each size, in a row. Needs 128 × 38 mm.

| Notches on the flange | Outer Ø (fits the panel's Ø36.0 hole) | |
|---|---|---|
| 1 | 35.4 mm | looser |
| 2 | 35.6 mm | v3.1 design size |
| 3 | 35.8 mm | tighter |

All six share the rest of the design:
- a Ø30.0 opening for the Ø29.0 power cap;
- a Ø38.0 × 1.0 mm flange behind the panel, where the LED ring glues on;
- a height of 3.4 mm, flush with the panel front.

The notches are 0.8 mm cuts in the flange rim. They sit behind the panel, so they don't show.

To print one size on its own, use `light_ring_OD35.x_Nnotch.stl`.

## Settings for clear PETG (0.4 mm nozzle)
- **Orientation:** as laid out, flange on the bed. No supports or brim.
- **Bed:** textured PEI, or glue stick on smooth PEI. PETG can bond too hard to bare smooth PEI.
- **Layers:** 0.16 mm. Thicker layers with full fill look clearer than thin ones.
- **Fill:** 100% infill, or 4 walls (on a 2.8 mm wall that's effectively solid). Set top and bottom to the concentric pattern, which follows the ring and glows evenly.
- **Temperature:** nozzle 245–250 °C, bed 75–80 °C. Fan 30–40%.
- **Speed:** slow, with outer walls about 40 mm/s. Ironing off.
- **Seam:** aligned, so it lands in one spot you can turn to the back.

## Picking the winner
1. Push each size into the front panel's Ø36.0 hole from behind. The right one slides in with light finger pressure and doesn't rattle.
2. The power cap should move freely in the Ø30.0 opening on all of them.
3. Glue the LED ring to the back of the flange you keep. Use clear glue or VHB tape on the flange only, so the glue doesn't show through.

Regenerate with `uv run make_light_ring_fit_test.py`. The sizes are set at the top of the script.
