"""Printed handle for the v3.3 box, in place of the 20 mm webbing strap.

It uses the strap mounts as they are (same parts as v3.1). Each leg is a 2.2 mm tongue that slides down
into the mount's webbing slot (4 x 21 mm) from the top. A barb at its tip clicks under the mount's
outer wall, and a shoulder rests on the mount top, so the handle can't pull out when you lift the box.
To take it off, press the barb toward the box with a fingernail and pull the leg up.

The whole handle is one 2D side profile extruded 20 mm (the slot is 21 mm), so it prints lying flat
with every layer along the arc: no supports, strong in the direction it is pulled, and the tongues
flex in the layer plane when they click in. PETG is best (springier); PLA works.

Run: geo-venv python make_handle.py   (needs controller_v3_3.py next to it; changes none of its files)
"""
import numpy as np
import trimesh
from manifold3d import CrossSection, Manifold

import controller_v3_3 as box

W, H = box.W, box.H
XW = W / 2                                   # outside of the side wall
Z0, Z1 = box.MOUNT_Z                         # mount bottom / top
SLOT_IN, SLOT_OUT = XW + box.SLOT[0], XW + box.SLOT[1]
Y1 = box.MOUNT_Y[1]
S0 = Y1 - 3.5 - (box.STRAP_W + 1.0)          # slot, same numbers as strap_mount()
SLOT_YC = S0 + (box.STRAP_W + 1.0) / 2
WIDTH = 20.0                                 # across Y; slot is 21

TONGUE_T = 2.2                               # in the 4 mm slot: 1.5 mm room to flex toward the box
TONGUE_X = (SLOT_OUT - 0.3 - TONGUE_T, SLOT_OUT - 0.3)
BARB = 1.3                                   # sticks out past the tongue: 1.0 mm under the 2.5 mm outer slot wall
SHOULDER_GAP, BARB_GAP = 0.5, 0.3            # vertical play: shoulder over the mount top, barb under its bottom
LEG = (XW + 1.0, XW + 8.0)                   # leg above the mount: 7 mm thick
Z_ARC = H + 6.0                              # legs go straight up to here, then the arch
ARCH_H = 40.0                                # arch height above Z_ARC (room for four fingers)
T_LEG, T_TOP = 7.0, 10.0                     # thickness at the leg and at the grip
SEG = 64


def poly(pts):
    return CrossSection([np.asarray(pts, float)])


def right_half():
    x0, x1 = TONGUE_X
    tongue = poly([(x0, Z0 - 5.0), (x1, Z0 - 5.0), (x1, Z1 + SHOULDER_GAP), (x0, Z1 + SHOULDER_GAP)])
    zb = Z0 - BARB_GAP
    barb = poly([(x1 - 0.5, zb - 1.0 - BARB * 1.8), (x1 + BARB, zb - 1.0), (x1 + BARB, zb), (x1 - 0.5, zb)])   # counter-clockwise
    leg = poly([(LEG[0], Z1 + SHOULDER_GAP), (LEG[1], Z1 + SHOULDER_GAP), (LEG[1], Z_ARC), (LEG[0], Z_ARC)])
    # lead from the tongue into the leg (keeps the corner strong)
    neck = poly([(x0, Z1 + SHOULDER_GAP - 0.01), (x1, Z1 + SHOULDER_GAP - 0.01), (LEG[1], Z1 + SHOULDER_GAP + 4.0),
                 (LEG[0], Z1 + SHOULDER_GAP + 4.0)])
    # arch: half ellipse through the leg centre line, thickness growing toward the grip
    a = (LEG[0] + LEG[1]) / 2
    arch = CrossSection()
    ts = np.linspace(0, np.pi / 2, 40)
    for t0, t1 in zip(ts, ts[1:]):
        c = []
        for t in (t0, t1):
            r = (T_LEG + (T_TOP - T_LEG) * np.sin(t)) / 2
            c.append(CrossSection.circle(r, SEG).translate((a * np.cos(t), Z_ARC + ARCH_H * np.sin(t))))
        arch = arch + (c[0] + c[1]).hull()
    base = CrossSection.circle(T_LEG / 2, SEG).translate((a, Z_ARC))
    return tongue + barb + leg + neck + arch + base


def profile():
    r = right_half()
    return r + r.mirror((1, 0))


def assembled():
    """Handle in place on the box: profile in X-Z, extruded across Y, centred on the slots."""
    m = profile().extrude(WIDTH)                      # (u, v, w) = (x, z, y)
    return m.transform([[1, 0, 0, 0], [0, 0, 1, SLOT_YC - WIDTH / 2], [0, 1, 0, 0]])


def as_manifold(tm):
    return Manifold(trimesh_to_mesh(tm))


def trimesh_to_mesh(tm):
    from manifold3d import Mesh
    return Mesh(vert_properties=np.asarray(tm.vertices, np.float32), tri_verts=np.asarray(tm.faces, np.uint32))


def main():
    out_asm, out_print = box.ASM_DIR, box.PRINT_DIR
    h = assembled()
    # fit check against the parts it sits next to
    report = []
    for n in ["front_shell", "rear_tray", "strap_mount_left", "strap_mount_right", "front_panel", "back_clip"]:
        other = as_manifold(trimesh.load(out_asm / f"{n}.stl"))
        v = (h ^ other).volume()
        report.append((n, v))
        print(f"overlap with {n:18s} {v:8.3f} mm3")
    # barb really sits under the outer slot wall
    print(f"barb overlap under the mount's outer slot wall: {TONGUE_X[1] + BARB - SLOT_OUT:.1f} mm; "
          f"tongue flex room {TONGUE_X[0] - SLOT_IN:.1f} mm; play {BARB_GAP + SHOULDER_GAP:.1f} mm")
    tm = box.to_trimesh(h)
    tm.export(out_asm / "handle.stl")
    # print pose: lying flat on its side, the 200 mm span along the bed's 220 mm side
    p = box.to_trimesh(profile().extrude(WIDTH))
    p.apply_translation(-p.bounds[0])
    p.export(out_print / "handle.stl")
    scene = trimesh.Scene()
    q = p.copy()
    q.apply_translation([(220 - q.extents[0]) / 2, (210 - q.extents[1]) / 2, 0])
    scene.add_geometry(q, node_name="handle", geom_name="handle")
    scene.export(out_print / "plate_5_handle.3mf")
    print(f"handle: {p.extents.round(1)} mm print box, {p.volume / 1000:.1f} cm3, watertight {p.is_watertight}")
    assert all(v < 0.01 for _, v in report), report
    render(tm, p)


def render(tm, p):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from mpl_toolkits.mplot3d.art3d import Poly3DCollection
    asm = box.ASM_DIR
    fig = plt.figure(figsize=(16, 8), dpi=110)
    ax = fig.add_subplot(1, 2, 1, projection="3d")
    cols = {"front_shell": "#E5673A", "rear_tray": "#2FA58A", "front_panel": "#FFB547",
            "strap_mount_left": "#8A97A3", "strap_mount_right": "#8A97A3", "back_clip": "#8A97A3"}
    for n, c in cols.items():
        m = trimesh.load(asm / f"{n}.stl")
        ax.add_collection3d(Poly3DCollection(m.triangles, facecolor=c, edgecolor="none", alpha=0.9))
    ax.add_collection3d(Poly3DCollection(tm.triangles, facecolor="#3E6FD8", edgecolor="none", alpha=0.95))
    lo, hi = np.array([-110, -110, 0]), np.array([110, 110, 130])
    c, r = (lo + hi) / 2, (hi - lo).max() / 2
    ax.set_xlim(c[0] - r, c[0] + r); ax.set_ylim(c[1] - r, c[1] + r); ax.set_zlim(c[2] - r, c[2] + r)
    ax.view_init(elev=18, azim=-60); ax.set_axis_off()
    ax.set_title("Printed handle (blue) on the v3.3 box", fontsize=13)

    # side detail: cut through the slot centre, right mount
    a2 = fig.add_subplot(1, 2, 2)
    for n, col in [("front_shell", "#E5673A"), ("rear_tray", "#2FA58A"), ("strap_mount_right", "#8A97A3")]:
        m = trimesh.load(asm / f"{n}.stl")
        s = m.section(plane_origin=[0, SLOT_YC, 0], plane_normal=[0, 1, 0])
        if s is None:
            continue
        for e in s.discrete:
            a2.fill(e[:, 0], e[:, 2], color=col, alpha=0.85, lw=0)
    s = tm.section(plane_origin=[0, SLOT_YC, 0], plane_normal=[0, 1, 0])
    for e in s.discrete:
        a2.fill(e[:, 0], e[:, 2], color="#3E6FD8", lw=0)
    a2.set_xlim(XW - 12, XW + 16); a2.set_ylim(Z0 - 10, Z_ARC + 8); a2.set_aspect("equal")
    a2.set_title("Right leg in the strap mount slot (cut through the slot)", fontsize=12)
    a2.annotate("barb clicks under\nthe mount", xy=(TONGUE_X[1] + 0.8, Z0 - 1.0), xytext=(XW + 9, Z0 - 8),
                arrowprops=dict(arrowstyle="->"), fontsize=10)
    a2.annotate("shoulder rests\non the mount", xy=(LEG[1] - 1, Z1 + 0.6), xytext=(XW + 9.5, Z1 + 8),
                arrowprops=dict(arrowstyle="->"), fontsize=10)
    a2.annotate("box wall", xy=(XW - 1, Z0 + 10), xytext=(XW - 11, Z0 + 16), arrowprops=dict(arrowstyle="->"), fontsize=10)
    a2.set_xlabel("mm"); a2.grid(alpha=0.2)
    fig.tight_layout()
    f = box.OUT / "handle.png"
    fig.savefig(f)
    print("picture", f)


if __name__ == "__main__":
    main()
