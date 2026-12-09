"""Three print files for a 210 x 220 mm bed: front shell, rear tray, and the front panel nested inside the
arch of the printed handle (the handle is open at the bottom, so the panel sits between its legs).
The small parts are the same as v3.1 (reuse them).

Run after controller_v3_2.py and make_handle.py: geo-venv python make_print_three_files.py
"""
from pathlib import Path
import numpy as np
import trimesh
from shapely.ops import unary_union

HERE = Path(__file__).parent
PRINT = HERE / "print"
OUT = HERE / "print_three_files"
BED_X, BED_Y = 210.0, 220.0
MARGIN, CLEAR = 3.0, 4.0           # to the bed edge; between the panel and the handle


def load(name):
    m = trimesh.load(PRINT / f"{name}.stl")
    m.apply_translation(-m.bounds[0])
    return m


def footprint(m):
    p = trimesh.path.polygons.projected(m, normal=[0, 0, 1], apad=0, precise=True)
    return unary_union(p) if not hasattr(p, "exterior") else p


def nest_panel_in_handle():
    handle, panel = load("handle"), load("front_panel")
    if handle.extents[0] < handle.extents[1]:          # span along X
        handle.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [0, 0, 1]))
        handle.apply_translation(-handle.bounds[0])
    # arch top at +Y? the print pose has the legs at y = 0 and the grip at the top
    hx = (BED_X - handle.extents[0]) / 2
    handle.apply_translation([hx, BED_Y - MARGIN - handle.extents[1], 0])
    hf = footprint(handle)
    # panel centred under the arch, raised until it is CLEAR mm from the handle
    panel.apply_translation([(BED_X - panel.extents[0]) / 2, MARGIN, 0])
    pf = footprint(panel)
    best = 0.0
    for dy in np.arange(0, BED_Y, 0.5):
        moved = trimesh.transformations.translation_matrix([0, dy, 0])
        from shapely.affinity import translate
        if hf.distance(translate(pf, 0, dy)) < CLEAR or panel.bounds[1][1] + dy > BED_Y - MARGIN:
            break
        best = dy
    panel.apply_translation([0, best, 0])
    gap = hf.distance(footprint(panel))
    return [("front_panel", panel), ("handle", handle)], gap


def flat(name):
    m = load(name)
    m.apply_translation([(BED_X - m.extents[0]) / 2, (BED_Y - m.extents[1]) / 2, 0])
    return [(name, m)]


def main():
    OUT.mkdir(exist_ok=True)
    nested, gap = nest_panel_in_handle()
    plates = {"1_front_shell": flat("front_shell"), "2_rear_tray": flat("rear_tray"),
              "3_front_panel_and_handle": nested}
    for name, parts in plates.items():
        for n, m in parts:
            lo, hi = m.bounds
            assert lo[0] >= MARGIN - 0.01 and lo[1] >= MARGIN - 0.01 and hi[0] <= BED_X - MARGIN + 0.01 \
                and hi[1] <= BED_Y - MARGIN + 0.01 and hi[2] <= 250, (name, n, lo, hi)
        scene = trimesh.Scene()
        for n, m in parts:
            scene.add_geometry(m, node_name=n, geom_name=n)
        scene.export(OUT / f"{name}.3mf")
        print(f"{name}.3mf: {', '.join(n for n, _ in parts)}, {sum(m.volume for _, m in parts) / 1000:.0f} cm3, "
              f"height {max(m.bounds[1][2] for _, m in parts):.1f} mm")
    print(f"panel to handle: {gap:.1f} mm")
    render(plates)


def render(plates):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    cols = {"front_shell": "#E5673A", "rear_tray": "#2FA58A", "front_panel": "#FFB547", "handle": "#3E6FD8"}
    fig, axs = plt.subplots(1, 3, figsize=(15, 6), dpi=110)
    for a, (name, parts) in zip(axs, plates.items()):
        a.add_patch(plt.Rectangle((0, 0), BED_X, BED_Y, fill=False, ec="#888", lw=1))
        for n, m in parts:
            f = footprint(m)
            for pg in getattr(f, "geoms", [f]):
                x, y = pg.exterior.xy
                a.fill(x, y, color=cols[n], lw=0)
                for h in pg.interiors:
                    hx, hy = h.xy
                    a.fill(hx, hy, color="white", lw=0)
            cx, cy = m.bounds[:, :2].mean(axis=0)
            if n == "handle":
                cy = m.bounds[1][1] - 6
            a.text(cx, cy, n.replace("_", " "), ha="center", va="center", fontsize=10)
        a.set_xlim(-5, BED_X + 5); a.set_ylim(-5, BED_Y + 5); a.set_aspect("equal"); a.axis("off")
        a.set_title(f"File {name[0]}: {name[2:].replace('_', ' ')}", fontsize=12)
    fig.suptitle("v3.2 print files, 210 x 220 mm bed (small parts: reuse v3.1)", fontsize=13)
    fig.tight_layout()
    fig.savefig(OUT / "three_files.png")
    print("picture", OUT / "three_files.png")


if __name__ == "__main__":
    main()
