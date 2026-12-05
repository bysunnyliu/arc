"""Split the v3.2 print parts over two printers, two runs each (the three box parts each fill a bed),
with about the same plastic per printer. One 3MF per run, plus a picture of the assembly and the four beds.
Screen window and buttons are the same as v3.1 (same size and same place from the panel centre).

Bed assumed: 220 x 210 mm or bigger (the box halves are 184 x 172 mm). In the slicer you can still press
Arrange; the parts are laid out so they already fit.
Run: geo-venv python make_three_printers.py
"""
from pathlib import Path
import numpy as np
import trimesh

HERE = Path(__file__).parent
PRINT = HERE / "print"
ASM = HERE / "assembly"
OUT = HERE / "print_two_printers"
BED_W, BED_H, MARGIN, GAP = 220.0, 210.0, 3.0, 6.0

GROUPS = {   # printer_run: parts (first = the big one in the corner)
    "printer1_run1": ["rear_tray"],
    "printer1_run2": ["back_clip", "strap_mount_left", "strap_mount_right", "power_cap", "inflate_cap",
                      "cap_washer_power", "cap_washer_inflate", "foot_left", "foot_right", "light_ring"],
    "printer2_run1": ["front_shell"],
    "printer2_run2": ["front_panel"],
}


def load(name):
    m = trimesh.load(PRINT / f"{name}.stl")
    m.apply_translation(-m.bounds[0])          # min corner to 0,0,0
    return m


def pack(names):
    """Big part in the corner, small parts on shelves in the strip to its right and the strip above it."""
    parts = [(n, load(n)) for n in names]
    big_name, big = parts[0]
    placed = [(big_name, big)]
    W, H = big.extents[:2]
    strips = [  # x0, y0, x1, y1
        [MARGIN + W + GAP, MARGIN, BED_W - MARGIN, BED_H - MARGIN],
        [MARGIN, MARGIN + H + GAP, MARGIN + W, BED_H - MARGIN],
    ]
    cursor = [[s[0], s[1], 0.0] for s in strips]          # x, y, shelf height per strip
    for name, m in sorted(parts[1:], key=lambda p: -p[1].extents[1]):
        done = False
        for rot in (False, True):
            mm = m.copy()
            if rot:
                mm.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [0, 0, 1]))
                mm.apply_translation(-mm.bounds[0])
            w, h = mm.extents[:2]
            for si, s in enumerate(strips):
                x, y, sh = cursor[si]
                if x + w > s[2]:                           # next shelf
                    x, y, sh = s[0], y + sh + GAP, 0.0
                if x + w <= s[2] and y + h <= s[3]:
                    mm.apply_translation([x, y, 0])
                    cursor[si] = [x + w + GAP, y, max(sh, h)]
                    placed.append((name, mm))
                    done = True
                    break
            if done:
                break
        if not done:
            raise SystemExit(f"{name} does not fit next to {big_name} on a {BED_W} x {BED_H} bed")
    big.apply_translation([MARGIN, MARGIN, 0])
    return placed


def main():
    OUT.mkdir(exist_ok=True)
    beds = {}
    for g, names in GROUPS.items():
        placed = pack(names)
        scene = trimesh.Scene()
        for n, m in placed:
            scene.add_geometry(m, node_name=n, geom_name=n)
        f = OUT / f"{g}_{names[0]}.3mf"
        scene.export(f)
        vol = sum(m.volume for _, m in placed) / 1000
        print(f"{f.name:44s} {len(placed):2d} parts  {vol:6.1f} cm3  ~{vol * 1.24:5.0f} g PLA (100% solid, real is less)")
        beds[g] = (names, placed, vol)
    render(beds)


def render(beds):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from mpl_toolkits.mplot3d.art3d import Poly3DCollection

    cols = {"printer1_run1": "#2FA58A", "printer1_run2": "#7BE0A6", "printer2_run1": "#E5673A", "printer2_run2": "#FFB547"}
    fig = plt.figure(figsize=(16, 10), dpi=110)
    # assembly, coloured by printer
    ax = fig.add_subplot(1, 3, 1, projection="3d")
    owner = {n: g for g, (names, _, _) in beds.items() for n in names}
    allpts = []
    for f in sorted(ASM.glob("*.stl")):
        n = f.stem
        ref = n.startswith("_ref")
        if n == "rear_tray_box_only" or (ref and "keepout" in n):
            continue
        m = trimesh.load(f)
        col = "#B8C1CA" if ref else cols.get(owner.get(n), "#999999")
        pc = Poly3DCollection(m.triangles, facecolor=col, edgecolor="none", alpha=0.35 if ref else 0.9)
        ax.add_collection3d(pc)
        allpts.append(m.bounds)
    b = np.array(allpts)
    lo, hi = b[:, 0].min(axis=0), b[:, 1].max(axis=0)
    c, r = (lo + hi) / 2, (hi - lo).max() / 2
    ax.set_xlim(c[0] - r, c[0] + r); ax.set_ylim(c[1] - r, c[1] + r); ax.set_zlim(c[2] - r, c[2] + r)
    ax.view_init(elev=22, azim=-58)
    ax.set_axis_off()
    ax.set_title("arc controller v3.2\ngreen = printer 1, orange = printer 2", fontsize=13)
    # four beds, top view: printer 1 in the middle column, printer 2 on the right
    for i, (g, (names, placed, vol)) in enumerate(beds.items()):
        a = fig.add_subplot(2, 3, [2, 5, 3, 6][i])
        a.add_patch(plt.Rectangle((0, 0), BED_W, BED_H, fill=False, ec="#888", lw=1))
        for n, m in placed:
            poly = trimesh.path.polygons.projected(m, normal=[0, 0, 1], apad=0, precise=True)   # top-view footprint
            for pg in getattr(poly, "geoms", [poly]):
                x, y = pg.exterior.xy
                a.fill(x, y, color=cols[g], lw=0)
                for hole in pg.interiors:
                    hx, hy = hole.xy
                    a.fill(hx, hy, color="white", lw=0)
            cx, cy = m.bounds[:, :2].mean(axis=0)
            a.text(cx, cy, n.replace("_", " "), ha="center", va="center", fontsize=7 if m.extents[0] < 60 else 9)
        a.set_xlim(-5, BED_W + 5); a.set_ylim(-5, BED_H + 5); a.set_aspect("equal"); a.axis("off")
        a.set_title(f"Printer {g[7]}, run {g[-1]}: {len(placed)} part{'s' if len(placed) > 1 else ''}, {vol:.0f} cm3", fontsize=11, loc="left")
    fig.tight_layout()
    fig.savefig(OUT / "two_printers.png")
    print("picture", OUT / "two_printers.png")


if __name__ == "__main__":
    main()
