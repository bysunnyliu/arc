# arc — Rhino files

| File | What it is |
|---|---|
| `arc_controller_enclosure.3dm` | Controller pod enclosure, in mm, organised in layers (below) |
| `QuickSketch_Inflatable-Silicone.3dm` | Quick sketch of the inflatable silicone cushion (53 objects, one layer) |

## arc_controller_enclosure.3dm
Its position matches the Blender fit model: X = width (+X = right side), Y = depth (−Y = front/screen), Z = up, with the table at Z = 0. The body sits 3.5 mm up on its feet.

| Layer | Contents |
|---|---|
| PRINT | Front shell (35.5 mm deep), rear shell (9.5 mm deep), front panel insert (6 mm) |
| OPTIONAL PRINT | Power and inflate buttons (cap + stem), light-pipe ring, strap mounts, strap release tabs, back clip, feet |
| REFERENCE - do not print | Screen glass + gasket, Luer port, USB-C receptacle, strap |
| REFERENCE - internal (hidden) | CrowPanel CAD, every internal part, tubing, plug keep-outs. Use these to design mounts. |

- **Meshes, not NURBS.** Every printable part is closed and watertight. To edit them as solids in Rhino, use QuadRemesh → ToSubD → ToNURBS, or remodel from the blueprint in `../diagrams`.
- **Made for the 2.8" CrowPanel Advance.** The build now uses the CrowPanel ESP32 3.5" (board 101.5 × 59.5 mm), which does not fit this version. Enclosure v2 is still to come.
- **Not designed yet:**
  - screw bosses, snap-fits or a lip at the parting line;
  - retention for the front panel;
  - internal mounts for the boards, pump and valve.
- **Fit tolerances:** the front panel has a 0.4 mm gap per side.
