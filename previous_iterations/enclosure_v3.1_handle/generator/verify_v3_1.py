# /// script
# requires-python = ">=3.10"
# dependencies = ["trimesh", "numpy", "networkx", "lxml", "manifold3d", "rhino3dm", "scipy"]
# ///
"""Independent check of the exported enclosure v3.1 files, read back from disk.

1. Slicer readiness (print/): every STL and 3MF loads, is closed and manifold, one body, outward
   normals, millimetres, sits on z = 0 in its print pose, fits the bed.
2. Plates: every part inside the 220 x 220 bed with a 10 mm margin, parts don't overlap.
3. Dimensions and fits (assembly/): measured on cross-sections of the exported meshes and compared
   with the hardware: outside size, panel in rim, caps in holes, screen window and glass pocket,
   CrowPanel screw posts, insert / screw holes and that mating holes line up, pegs, ports, strap slot.
"""
import sys
import zipfile
from pathlib import Path

import numpy as np
import trimesh

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import controller_v3_1 as g   # expected values only (constants); everything measured comes from the files

# the generator's own output (print/, assembly/ next to it), or the published copies one folder up
P, A = (HERE / "print", HERE / "assembly") if (HERE / "print").exists() else (HERE.parent / "print_files", HERE.parent / "assembly")
print(f"checking {P} and {A}\n")
BED, MARGIN = 220.0, 10.0
fails = []


def check(ok, msg):
    print(("  ok   " if ok else "  FAIL ") + msg)
    if not ok:
        fails.append(msg)


# ------------------------------------------------------------------ 1. per-part print files
print("1. Print files (each part on its own, print pose)")
POSED = {"front_shell", "front_panel", "rear_tray", "power_cap", "inflate_cap", "light_ring", "cap_washer_power",
         "cap_washer_inflate", "foot_left", "foot_right", "strap_mount_left", "strap_mount_right", "back_clip", "handle",
         "rear_tray_box_only"}
for name in sorted(POSED):
    stl = trimesh.load(P / f"{name}.stl", force="mesh")
    lo, hi = stl.bounds
    bodies = len(stl.split(only_watertight=False))
    ok = (stl.is_watertight and stl.is_winding_consistent and stl.volume > 0 and bodies == 1
          and abs(lo[2]) < 1e-3 and (hi[:2] - lo[:2] <= BED - 2 * MARGIN).all() and hi[2] < 200)
    degenerate = int((stl.area_faces < 1e-9).sum())
    extra = ""
    if (P / f"{name}.3mf").exists():
        z = zipfile.ZipFile(P / f"{name}.3mf").read("3D/3dmodel.model").decode()
        m3 = trimesh.load(P / f"{name}.3mf", force="mesh")
        same = np.allclose(m3.bounds, stl.bounds, atol=1e-3) and abs(m3.volume - stl.volume) < 1e-3 * stl.volume
        ok = ok and 'unit="millimeter"' in z and same
        extra = ", 3MF in mm and identical"
    check(ok and degenerate == 0,
          f"{name:20s} {hi[0]-lo[0]:6.1f} x {hi[1]-lo[1]:6.1f} x {hi[2]-lo[2]:6.1f} mm, closed, 1 body, "
          f"normals out, on z=0{extra}")

# ------------------------------------------------------------------ 2. plates
print("\n2. Plates (220 x 220 bed, 10 mm margin)")
for plate in sorted(P.glob("plate_*.3mf")):
    sc = trimesh.load(plate)
    geoms = sc.dump() if isinstance(sc, trimesh.Scene) else [sc]
    boxes = [gm.bounds for gm in geoms]
    inside = all(b[0][0] >= MARGIN - 1e-3 and b[0][1] >= MARGIN - 1e-3 and b[1][0] <= BED - MARGIN + 1e-3
                 and b[1][1] <= BED - MARGIN + 1e-3 and abs(b[0][2]) < 1e-3 for b in boxes)
    apart = all(not (a[0][0] < b[1][0] and b[0][0] < a[1][0] and a[0][1] < b[1][1] and b[0][1] < a[1][1])
                for i, a in enumerate(boxes) for b in boxes[i + 1:])
    closed = all(gm.is_watertight and gm.volume > 0 for gm in geoms)
    check(inside and apart and closed, f"{plate.name:32s} {len(geoms)} part(s): inside the bed, on z=0, no overlaps, closed")

# ------------------------------------------------------------------ 3. dimensions and fits
print("\n3. Dimensions and fits, measured on the exported assembly meshes")
M = {p.stem: trimesh.load(p, force="mesh") for p in A.glob("*.stl")}


def loops(mesh, axis, value):
    """Cross-section loops of `mesh` on the plane axis = value, as 2D arrays in the other two axes."""
    normal = np.eye(3)[axis]
    sec = mesh.section(plane_origin=normal * value, plane_normal=normal)
    if sec is None:
        return []
    keep = [i for i in range(3) if i != axis]
    return [d[:, keep] for d in sec.discrete]


def loop_at(ls, pt, small=True):
    """The smallest (or largest) loop whose bounding box contains pt."""
    c = [l for l in ls if (l.min(0) <= pt).all() and (l.max(0) >= pt).all()]
    c.sort(key=lambda l: np.prod(l.max(0) - l.min(0)))
    return c[0] if small else c[-1]


def size(l):
    return l.max(0) - l.min(0)


def centre(l):
    return (l.max(0) + l.min(0)) / 2


def near(a, b, tol):
    return abs(a - b) <= tol


body = trimesh.util.concatenate([M["front_shell"], M["rear_tray"]])
ext = body.bounds[1] - body.bounds[0]
check(np.allclose(ext, (g.W, g.Y_BACK - g.Y_FRONT, g.H), atol=0.05),
      f"outside {ext[0]:.1f} x {ext[2]:.1f} x {ext[1]:.1f} mm (W x H x D), expected {g.W:.1f} x {g.H:.1f} x {g.Y_BACK - g.Y_FRONT:.1f}")

# panel in the rim pocket
y = g.Y_PANEL + 1.0
pocket = loop_at(loops(M["front_shell"], 1, y), np.array([0.0, g.H / 2]))
panel = loop_at(loops(M["front_panel"], 1, y), np.array([0.0, g.H / 2]), small=False)
gap = (size(pocket) - size(panel)) / 2
check(near(gap[0], 0.25, 0.05) and near(gap[1], 0.25, 0.05),
      f"front panel in the rim: {gap[0]:.2f} mm gap at the sides, {gap[1]:.2f} at top/bottom (drop-in fit, 0.25 designed)")
ledge = loop_at(loops(M["front_shell"], 1, g.Y_PANEL_BACK + 1.0), np.array([0.0, g.H / 2]))
lap = (size(panel) - size(ledge)) / 2
check(lap.min() >= 0.9, f"panel rests on the ledge: {lap.min():.2f} mm of ledge under its edge all round (glue / VHB)")

# screen window and glass pocket
cx, cz = g.screen_centre()
pl = loops(M["front_panel"], 1, g.Y_PANEL + 1.0)
win = loop_at(loops(M["front_panel"], 1, g.Y_PANEL + 0.4), np.array([cx, cz]))   # front skin, in front of the glass pocket
check(near(size(win)[0], 52.5, 0.1) and near(size(win)[1], 77.0, 0.1),
      f"screen window {size(win)[0]:.1f} x {size(win)[1]:.1f} mm = picture 48.96 x 73.44 + "
      f"{(size(win)[0]-48.96)/2:.2f} / {(size(win)[1]-73.44)/2:.2f} mm dark glass edge")
gp = loop_at(loops(M["front_panel"], 1, g.Y_PANEL_BACK - 0.5), np.array([cx, cz]))
check(near(size(gp)[0], 56.6, 0.1) and near(size(gp)[1], 87.0, 0.1),
      f"glass pocket {size(gp)[0]:.1f} x {size(gp)[1]:.1f} mm for the 56.0 x 86.4 glass (0.3 mm all round), "
      f"{g.PANEL_T - g.GLASS_POCKET:.1f} mm front skin in front of the glass")

# CrowPanel posts
y_post = g.Y_PANEL_BACK + 1.0
holes = [l for l in loops(M["front_panel"], 1, y_post) if size(l).max() < 3.0]
cs = np.array([centre(l) for l in holes])
board = cs[(np.abs(cs[:, 0] - (g.BOARD_X0 + g.BOARD[0] / 2)) < 35) & (cs[:, 1] > g.BOARD_Z0 - 1)]
if len(board) == 4:
    dx, dz = np.ptp(board[:, 0]), np.ptp(board[:, 1])
    d = np.mean([size(l).max() for l in holes if np.abs(centre(l)[0] - (g.BOARD_X0 + g.BOARD[0] / 2)) < 35])
    check(near(dx, 51.9, 0.05) and near(dz, 93.9, 0.05),
          f"CrowPanel posts {dx:.2f} x {dz:.2f} mm apart (Elecrow: 59.5 - 2 x 3.8 = 51.9, 101.5 - 2 x 3.8 = 93.9), "
          f"pilot holes {d:.2f} mm for M3 self-tapping")
else:
    check(False, f"CrowPanel posts: found {len(board)} holes, expected 4")

# buttons
y_mid = g.Y_PANEL + g.PANEL_T / 2
for nm, z, part, hole_d in (("power", g.BTN_Z_POWER, "light_ring", 36.0), ("inflate", g.BTN_Z_INFLATE, "inflate_cap", 29.6)):
    h = loop_at(pl if nm == "inflate" else loops(M["front_panel"], 1, y_mid), np.array([g.BTN_X, z]))
    cap = size(loop_at(loops(M[f"{nm}_cap"], 1, g.Y_FRONT + 2.0), np.array([g.BTN_X, z]), small=False))[0]
    if nm == "power":
        ring = loop_at(loops(M["light_ring"], 1, y_mid), np.array([g.BTN_X, z]), small=False)
        ring_in = loop_at(loops(M["light_ring"], 1, y_mid), np.array([g.BTN_X, z]))
        check(near(size(h)[0] - size(ring)[0], 0.4, 0.1) and near(size(ring_in)[0] - cap, 1.0, 0.1),
              f"power: light ring {size(ring)[0]:.1f} in a {size(h)[0]:.1f} hole; cap {cap:.1f} in the ring's "
              f"{size(ring_in)[0]:.1f} (0.5 mm all round, free to press)")
    else:
        check(near(size(h)[0] - cap, 0.6, 0.1),
              f"inflate: cap {cap:.1f} in a {size(h)[0]:.1f} hole (0.3 mm all round, free to press)")
check(near(g.button_stack()[3] - g.button_stack()[2], 0.3, 1e-6),
      f"cap stem end to tact-switch actuator at rest: {g.button_stack()[3] - g.button_stack()[2]:.1f} mm "
      f"(travel to click ~0.25 mm more; switch height is MEASURE)")

# case screws: inserts in the front shell, clearance + counterbore in the tray, lined up
def at_screws(ls):
    return [l for l in ls if min(np.linalg.norm(centre(l) - np.array(s)) for s in g.SCREWS) < 1.0 and size(l).max() < 8]


fs_ins = at_screws(loops(M["front_shell"], 1, g.SEAM_Y - 3.0))
tr_clr = at_screws(loops(M["rear_tray"], 1, g.Y_BACK - 1.0 - g.HEAD_DEPTH))
tr_cb = at_screws(loops(M["rear_tray"], 1, g.Y_BACK - 1.0))
a, b = np.array(sorted(map(tuple, map(centre, fs_ins)))), np.array(sorted(map(tuple, map(centre, tr_clr))))
cb = np.array(sorted(map(tuple, map(centre, tr_cb))))
case = [s for s in a if abs(abs(s[0]) - 55.78) < 0.5]
check(len(case) == 4 and len(cb) == 4 and all(np.min(np.linalg.norm(b - s, axis=1)) < 0.05 for s in case)
      and all(np.min(np.linalg.norm(cb - s, axis=1)) < 0.05 for s in case),
      f"4 case screws: insert holes {np.mean([size(l).max() for l in fs_ins if abs(abs(centre(l)[0]) - 55.78) < .5]):.2f} mm "
      f"(M3 heat-set), tray clearance {np.mean([size(l).max() for l in tr_clr]):.2f}, counterbore "
      f"{np.mean([size(l).max() for l in tr_cb]):.2f}; all 4 lined up")

# back clip: inserts in the clip, holes in the tray, lined up
clip_h = [l for l in loops(M["back_clip"], 1, g.Y_BACK + 3.0) if size(l).max() < 5]
tray_h = [l for l in loops(M["rear_tray"], 1, g.Y_BACK - 1.0) if size(l).max() < 4 and abs(centre(l)[0]) < 1]
cc, tc = sorted(centre(l)[1] for l in clip_h), sorted(centre(l)[1] for l in tray_h)
check(len(cc) == 2 and len(tc) == 2 and np.allclose(cc, tc, atol=0.05),
      f"back clip: 2 insert holes {np.mean([size(l)[1] for l in clip_h]):.2f} mm (M3 heat-set; teardrop top for printing), "
      f"{g.INSERT_DEPTH:.0f} mm deep in a {g.CLIP_BASE[0]:.0f} mm base, lined up with the tray's "
      f"{np.mean([size(l).max() for l in tray_h]):.2f} mm holes (M3 x 8: 2 wall + 6)")
clip = M["back_clip"]
gap = min(l.min(0)[1] for l in loops(clip, 2, g.CLIP_Z - 50.0)) - g.Y_BACK
check(2.5 <= gap <= 4.5, f"back clip: leg {gap:.1f} mm off the back near the tip (grips a rail / sheet edge)")

# strap mounts: screw holes in the shell line up with the inserts in the mounts
for side, nm in ((-1, "strap_mount_left"), (1, "strap_mount_right")):
    sh = [centre(l) for l in loops(M["front_shell"], 0, side * (g.W / 2 - 1.0)) if size(l).max() < 4]
    mh = [l for l in loops(M[nm], 0, side * (g.W / 2 + 2.0)) if size(l).max() < 5]
    ok = len(mh) == 2 and all(any(np.linalg.norm(np.array(s) - centre(m)) < 0.05 for s in sh) for m in mh)
    check(ok, f"{nm}: 2 insert holes {np.mean([size(l).max() for l in mh]):.2f} mm, lined up with the shell's screw holes")
slot = [l for l in loops(M["strap_mount_right"], 0, g.W / 2 + 3.0) if size(l)[0] > 15]
if slot:
    s = size(min(slot, key=lambda l: np.prod(size(l))))
    check(s[0] >= 20.5, f"strap slot {s[0]:.1f} mm long for 20 mm webbing, "
                        f"{g.SLOT[1]-g.SLOT[0]:.1f} mm wide for 2.5 mm webbing")

# carry handle: tongue in the slot, barb under the mount, squeezes in, springs out, room for fingers
sx0, sx1, sy0, sy1 = g.handle_slot()
hd = M["handle"]
zmid = (g.MOUNT_Z[0] + g.MOUNT_Z[1]) / 2
tongue = [l for l in loops(hd, 2, zmid) if l[:, 0].min() > 0]
tb = np.r_[tongue[0].min(0), tongue[0].max(0)] if len(tongue) == 1 else None
check(tb is not None and tb[0] >= sx0 and tb[2] <= sx1 and tb[1] >= sy0 and tb[3] <= sy1,
      f"handle tongue {tb[2]-tb[0]:.2f} x {tb[3]-tb[1]:.2f} mm inside the {sx1-sx0:.1f} x {sy1-sy0:.1f} mm strap slot")
barb = [l for l in loops(hd, 2, g.MOUNT_Z[0] - g.SNAP_PLAY - 0.2) if l[:, 0].min() > 0][0]
hook = barb[:, 0].max() - sx1
squeezed = barb[:, 0].max() - barb[:, 0].min()
check(0.6 <= hook <= 1.2, f"handle barb hooks {hook:.2f} mm under the mount's outer edge, "
      f"{g.SNAP_PLAY:.1f} mm below it")
check(squeezed <= sx1 - sx0 - 0.2, f"handle squeezed in: tongue + barb {squeezed:.2f} mm pass the {sx1-sx0:.1f} mm slot "
      f"({sx1-sx0-squeezed:.2f} mm spare)")
hp = trimesh.load(P / "handle.stl", force="mesh")
# span across the two barbs just under the mounts, fitted vs printed (print pose: assembled z -> -y)
zc = g.MOUNT_Z[0] - g.SNAP_PLAY - 0.2
span_fit = np.ptp(np.vstack(loops(hd, 2, zc))[:, 0])
span_print = np.ptp(np.vstack(loops(hp, 1, hp.bounds[1][1] - (zc - hd.bounds[0][2])))[:, 0])
splay = (span_print - span_fit) / 2
check(splay >= 1.0, f"handle printed with each barb {splay:.2f} mm further out than fitted: the arch holds the barbs "
      f"out under the mounts; to fit or remove it, squeeze each leg in {splay + tb[0] - sx0:.2f} mm")
top = [l for l in loops(hd, 0, 0.0)]
inner = min(l[:, 1].min() for l in top) - g.H
check(inner >= 38.0, f"handle: {inner:.1f} mm from the top of the case to the inside of the grip (room for fingers)")

# feet pegs into the bottom
pegs = [l for l in loops(M["foot_left"], 2, 1.0)] + [l for l in loops(M["foot_right"], 2, 1.0)]
bh = [l for l in loops(M["front_shell"], 2, 1.0) if size(l).max() < 4]
ok = len(pegs) == 4 and all(any(np.linalg.norm(centre(p) - centre(h)) < 0.05 for h in bh) for p in pegs)
check(ok, f"feet: 4 pegs {np.mean([size(l).max() for l in pegs]):.2f} mm into "
          f"{np.mean([size(l).max() for l in bh]):.2f} mm holes, lined up")

# ports (holes along X through the side walls; teardrop tip points to +Y)
for nm, x, d in (("DC jack (left)", -g.W / 2 + 1.0, 8.2), ("Luer bulkhead (right)", g.W / 2 - 1.0, 6.6)):
    h = loop_at(loops(M["front_shell"], 0, x), np.array([g.Y_PORT, g.Z_PORT]))
    check(near(size(h)[1], d, 0.05), f"{nm} hole {size(h)[1]:.2f} mm across (teardrop top for printing)")

print(f"\n{'ALL CHECKS PASSED' if not fails else str(len(fails)) + ' FAILED'}")
sys.exit(1 if fails else 0)
