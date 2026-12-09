# /// script
# dependencies = ["manifold3d", "trimesh", "numpy", "lxml", "networkx"]
# ///
"""Light ring fit-test plate (enclosure v3.1): 6 translucent rings for the power button, in clear PETG.

uv run make_light_ring_fit_test.py

Same part as print_files/light_ring.stl (v3.1 generator: HALO_OD 35.6, HALO_ID 30.0, flange 38.0 x 1.0, panel 2.4),
printed the same way: flange down on the bed, ring up, 3.4 mm tall, no supports.
Only the outer diameter of the ring that sits in the front panel's 36.0 mm hole changes:
    1 notch  -> OD 35.4  (looser)
    2 notches -> OD 35.6  (the v3.1 design size)
    3 notches -> OD 35.8  (tighter)
Two of each (rows A and B). The notches are cut into the flange rim (behind the panel, outside the LED ring's
glue area), 0.8 mm deep, so they never touch the ring wall. The 30.0 mm opening for the 29.0 mm cap is the same on all.
"""
from pathlib import Path
import numpy as np
import trimesh
from manifold3d import Manifold

HERE = Path(__file__).resolve().parent
SEG = 256
FLANGE_R, FLANGE_T = 38.0 / 2, 1.0
PANEL_T = 2.4
HOLE_R = 30.0 / 2
SIZES = [(35.4, 1), (35.6, 2), (35.8, 3)]          # (ring OD, notches)
NOTCH_W, NOTCH_D, NOTCH_STEP = 1.2, 0.8, 9.0        # mm, mm, degrees between notches


def ring(od, notches):
    flange = Manifold.cylinder(FLANGE_T, FLANGE_R, FLANGE_R, SEG)
    tube = Manifold.cylinder(PANEL_T, od / 2, od / 2, SEG).translate([0, 0, FLANGE_T])
    part = (flange + tube) - Manifold.cylinder(10, HOLE_R, HOLE_R, SEG).translate([0, 0, -2])
    for k in range(notches):
        cut = Manifold.cube([NOTCH_D + 1.0, NOTCH_W, FLANGE_T + 1.0]).translate([FLANGE_R - NOTCH_D, -NOTCH_W / 2, -0.5])
        part = part - cut.rotate([0, 0, k * NOTCH_STEP])
    return part


def to_trimesh(m):
    mesh = m.to_mesh()
    return trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3], np.asarray(mesh.tri_verts), process=True)


if __name__ == "__main__":
    placed, single = {}, {}
    for col, (od, n) in enumerate(SIZES):
        tm = to_trimesh(ring(od, n))
        assert tm.is_watertight, od
        assert od / 2 < FLANGE_R - NOTCH_D, "notch would cut the ring wall"
        tm.export(HERE / f"light_ring_OD{od:.1f}_{n}notch.stl")
        for row, tag in enumerate("AB"):
            t = tm.copy()
            t.apply_translation([(col - 1) * 45.0, (0.5 - row) * 46.0, 0])
            placed[f"light_ring_OD{od:.1f}_{n}notch_{tag}"] = t
        t = tm.copy(); t.apply_translation([(col - 1) * 45.0, 0, 0])
        single[f"light_ring_OD{od:.1f}_{n}notch"] = t
        print(f"OD {od}: {n} notch(es), volume {tm.volume:.0f} mm3, size {np.round(tm.extents, 2).tolist()}")
    trimesh.Scene(placed).export(HERE / "light_ring_fit_test_x6.3mf")       # two of each size
    trimesh.Scene(single).export(HERE / "light_ring_fit_test_x3.3mf")       # one of each size
    print("WROTE light_ring_fit_test_x6.3mf, light_ring_fit_test_x3.3mf +", len(SIZES), "single STLs")
