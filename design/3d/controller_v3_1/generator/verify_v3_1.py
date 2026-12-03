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
POSED = {"front_shell", "front_panel", "rear_tray", "power_cap", "inflate_cap", "power_cup", "inflate_cup", "foot_left", "foot_right", "strap_mount_left", "strap_mount_right", "back_clip",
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

# buttons: MX switches in cups sunk behind the panel, keycaps flush with the panel face
y_top, y_under, y_socket, y_skirt = g.keycap_y()
yp = g.plate_y()
panel_face = M["front_panel"].bounds[0][1]
for nm, z in (("power", g.BTN_Z_POWER), ("inflate", g.BTN_Z_INFLATE)):
    p = np.array([g.BTN_X, z])
    cup, cap = M[f"{nm}_cup"], M[f"{nm}_cap"]
    hole = size(loop_at(loops(M["front_panel"], 1, g.Y_PANEL + 1.0), p))[0]
    cup_od = size(loop_at(loops(cup, 1, g.Y_PANEL + 1.0), p, small=False))[0]
    cup_id = size(loop_at(loops(cup, 1, g.Y_PANEL + 1.0), p))[0]
    cap_od = size(loop_at(loops(cap, 1, y_top + 2.0), p, small=False))[0]
    check(near(hole - cup_od, 0.4, 0.05) and near(cup_id - cap_od, 0.6, 0.05) and near(cap_od, 29.0, 0.05),
          f"{nm}: cup Ø{cup_od:.2f} in the panel's Ø{hole:.2f} hole (0.2 mm round); cap Ø{cap_od:.2f} in the "
          f"cup's Ø{cup_id:.2f} bore (0.3 mm round, free to press)")
    cap_face, cup_face = cap.bounds[0][1], cup.bounds[0][1]
    check(abs(cap_face - panel_face) < 0.01 and abs(cup_face - panel_face) < 0.01,
          f"{nm}: cap top {cap_face - panel_face:+.2f} mm and cup edge {cup_face - panel_face:+.2f} mm from the "
          f"panel face (flush)")
    flange = loops(cup, 1, g.Y_PANEL_BACK + 0.05)
    fl = size(loop_at(flange, p, small=False))[0]
    check(fl > hole + 1.5, f"{nm}: cup flange Ø{fl:.1f} on the panel back, {(fl - hole) / 2:.1f} mm lap round "
          f"the Ø{hole:.1f} hole (glue)")
    cut = size(loop_at(loops(cup, 1, yp + g.MX_PLATE / 2), p))
    floor = cup.bounds[1][1] - yp
    check(near(cut[0], 14.1, 0.05) and near(cut[1], 14.1, 0.05) and near(floor, g.MX_PLATE, 0.01),
          f"{nm}: MX cutout {cut[0]:.2f} x {cut[1]:.2f} mm (14.0 standard + 0.1 for printing) in a "
          f"{floor:.2f} mm floor (MX plate 1.5), {yp - panel_face:.1f} mm behind the panel face")
    round_ = [size(l) for l in loops(cap, 1, y_socket - 1.0) if (np.abs(centre(l) - p) < 0.2).all()]
    cross = [c for c in round_ if c.max() < 5.0]
    socket_od = max(c[0] for c in round_ if c.max() < 8.0)
    skirt_id = size(loop_at(loops(cap, 1, y_skirt - 0.5), p + np.array([13.5, 0])))   # the skirt ring
    # arm width from the cross's area: two L x w arms overlapping in a w x w square -> 2 L w - w^2
    xl = [l for l in loops(cap, 1, y_socket - 1.0) if size(l).max() < 5.0 and (np.abs(centre(l) - p) < 0.2).all()]
    L = size(xl[0]).max()
    x, y_ = xl[0][:, 0], xl[0][:, 1]
    area = abs(np.dot(x, np.roll(y_, 1)) - np.dot(y_, np.roll(x, 1))) / 2
    w = L - np.sqrt(L * L - area)
    check(near(L, 4.15, 0.05) and near(w, 1.35, 0.05) and socket_od > 5.4,
          f"{nm} cap: cross socket arms {L:.2f} long x {w:.2f} wide for the 4.0 x 1.2 MX stem "
          f"(0.15 mm play for a printed press fit), socket Ø{socket_od:.1f}")
    # stem: the socket's end sits on the slider, MX_STEM_CROSS behind the stem top
    sw = M[f"_ref_mx_switch_{nm}"]
    stem_top = M[f"_ref_mx_stem_{nm}"].bounds[0][1]
    check(near(y_socket - stem_top, g.MX_STEM_CROSS, 0.01) and near(sw.bounds[1][1] - yp, g.MX_BELOW, 0.01)
          and near(yp - sw.bounds[0][1], g.MX_TOP, 0.01),
          f"{nm} switch: housing {yp - sw.bounds[0][1]:.1f} mm in front of the floor, body {sw.bounds[1][1] - yp:.1f} "
          f"behind; cap socket {y_socket - stem_top:.1f} mm down the stem")
    # travel: press the cap MX_TRAVEL and check it still clears the switch housing and the cup floor
    pressed = cap.copy()
    pressed.apply_translation((0, g.MX_TRAVEL, 0))
    # the keycap socket rides down into the slider opening in the top housing, as with any MX keycap
    sw_open = sw.difference(
        trimesh.creation.cylinder(2.9, 40, transform=trimesh.transformations.translation_matrix((g.BTN_X, yp, z))
                                  @ trimesh.transformations.rotation_matrix(np.pi / 2, (1, 0, 0))))
    hit = pressed.intersection(sw_open).volume
    rub = pressed.intersection(cup).volume
    check(hit < 0.01 and rub < 0.01 and near(yp - pressed.bounds[1][1], 1.0, 0.01),
          f"{nm} cap pressed the full {g.MX_TRAVEL:.0f} mm: clears the switch housing and the cup, skirt stops "
          f"{yp - pressed.bounds[1][1]:.1f} mm short of the floor, top {g.MX_TRAVEL:.0f} mm into the panel")
check(g.SKIRT_ID > g.MX_HOUSING * 2 ** 0.5 + 1.5,
      f"skirt Ø{g.SKIRT_ID:.1f} inside vs the housing's {g.MX_HOUSING * 2 ** 0.5:.1f} mm across the corners")
led = M["_ref_led_ring"]
check(abs(led.bounds[0][1] - M["power_cup"].bounds[1][1]) < 0.01 and g.RING_ID > 14.0 * 2 ** 0.5 + 2,
      f"LED ring glued under the power cup floor, its Ø{g.RING_ID:.1f} hole round the 14 mm switch body "
      f"({14 * 2 ** 0.5:.1f} across the corners)")
pins = M["_ref_keepout_mx_wires_power"].bounds[1][1]
bb = M["_ref_breadboard"].bounds[0][1]
check(bb - pins >= g.BB_WIRES - 0.5,
      f"power switch pins + solder end {bb - pins:.1f} mm in front of the breadboard face "
      f"({g.BB_WIRES:.0f} mm kept for jumper wires)")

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
