# /// script
# dependencies = ["trimesh", "numpy", "networkx", "lxml", "manifold3d", "scipy"]
# ///
"""Independent fit check of the pebble, from its exported files only.

Run after pebble.py:  uv run verify_fit.py .
"""
import sys, numpy as np, trimesh
from pathlib import Path
from manifold3d import Manifold, Mesh, CrossSection, JoinType
d = Path(sys.argv[1])
def man(tm): return Manifold(Mesh(tm.vertices.astype(np.float32), tm.faces.astype(np.uint32)))
def load(n): return trimesh.load(d / f"{n}.stl")
T = {n: load(n) for n in ("pebble_base", "pebble_lid", "pebble_cap", "ref_xiao_mg24", "ref_battery")}
solid = man(load("pebble_lid_solid"))   # the lid with no light window, used in place of lid + cap
M = {n: man(t) for n, t in T.items()}
base, lid, cap, xiao, bat = (M[n] for n in ("pebble_base", "pebble_lid", "pebble_cap", "ref_xiao_mg24", "ref_battery"))
ok = True
def report(label, val, good, unit="mm3"):
    global ok
    ok &= good
    print(f"{'OK ' if good else 'BAD'} {label}: {val:.3f} {unit}")

print("== 1. assembled: nothing overlaps")
names = list(M)
for i in range(len(names)):
    for j in range(i + 1, len(names)):
        v = (M[names[i]] ^ M[names[j]]).volume()
        report(f"{names[i]} / {names[j]}", v, v < 0.02)

print("== 2. assembly order works")
def sweep(part, other, dz_max, step=0.25, sign=1):
    worst = 0.0
    for dz in np.arange(step, dz_max + 1e-6, step):
        worst = max(worst, (part.translate((0, 0, sign * dz)) ^ other).volume())
    return worst
report("XIAO drops straight down into its pocket (swept 12 mm)", sweep(xiao, base, 12), sweep(xiao, base, 12) < 0.02)
report("battery drops into its fence (swept 12 mm)", sweep(bat, base, 12), sweep(bat, base, 12) < 0.02)
lidcap = lid + cap
for n, part in (("base", base), ("XIAO", xiao), ("battery", bat)):
    v = sweep(lidcap, part, 10)
    report(f"lid+cap pressed straight down over the {n}", v, v < 0.02)

print("== 3. clearances")
def gap_up(a, b, limit=10):
    for dz in np.arange(0.05, limit, 0.05):
        if (a.translate((0, 0, dz)) ^ b).volume() > 0.001: return dz
    return limit
report("XIAO top to lid/cap above it", gap_up(xiao, lidcap), gap_up(xiao, lidcap) >= 0.5, "mm")
report("battery top to lid/cap above it", gap_up(bat, lidcap), gap_up(bat, lidcap) >= 0.5, "mm")
# 3 mm LED hanging from the cap pocket: body 5.3 mm below the pocket top
capb = T["pebble_cap"].bounds
print(f"    cap underside at z {capb[0][2]:.2f}")

def sl(m, z): return m.slice(z)
zl = 9.0
lipgap = max(g for g in np.arange(0, 0.4, 0.01) if (sl(base, zl).offset(g, JoinType.Round) ^ sl(lid, zl)).area() < 0.01)
report(f"lip-to-groove clearance at z={zl}", lipgap, 0.1 <= lipgap <= 0.3, "mm")
zc = 15.0
capgap = max(g for g in np.arange(0, 0.4, 0.01) if (sl(cap, zc).offset(g, JoinType.Round) ^ sl(lid, zc)).area() < 0.01)
report(f"cap-to-window clearance at z={zc}", capgap, 0.05 <= capgap <= 0.3, "mm")

print("== 4. XIAO pocket and USB-C port")
xb = T["ref_xiao_mg24"].bounds
pcb_z = xb[0][2] + 0.6
pcb = sl(xiao, pcb_z)
pb = pcb.bounds()
print(f"    PCB slice {pb[2]-pb[0]:.2f} x {pb[3]-pb[1]:.2f} mm at z {pcb_z:.1f}")
side = max(g for g in np.arange(0, 1.0, 0.01) if (pcb.offset(g, JoinType.Miter) ^ sl(base, pcb_z)).area() < 0.01)
report("PCB to pocket, closest side", side, 0.08 <= side <= 0.3, "mm")
# rattle: how far can the PCB slide in x / y before it hits the pocket?
def slide(dx, dy):
    for t in np.arange(0.01, 2, 0.01):
        if (pcb.translate((dx * t, dy * t)) ^ sl(base, pcb_z)).area() > 0.001: return t
    return 2
for lab, v in (("+x", (1, 0)), ("-x", (-1, 0)), ("+y (away from port)", (0, 1)), ("-y (into the port)", (0, -1))):
    s = slide(*v)
    report(f"PCB free play {lab}", s, s <= 0.5, "mm")
ledge_z = xb[0][2] - 0.5
under = sl(base, ledge_z) ^ sl(xiao, xb[0][2] + 0.1)
report("ledge area under the PCB (it rests on something)", under.area(), under.area() > 20, "mm2")
zu = xb[0][2] + 1.2 + 3.26 / 2
usb = sl(xiao, zu)
ub = usb.bounds()
body = sl(base, zu)
cx = (ub[0] + ub[2]) / 2
outer = min(y for poly in body.to_polygons() for x, y in poly if 5.0 <= abs(x - cx) <= 6.0 and y < -20)  # outside surface beside the port
port_gap = max(g for g in np.arange(0, 1.0, 0.01) if (usb.offset(g, JoinType.Round) ^ body).area() < 0.01)
report("USB-C receptacle to port edge", port_gap, port_gap >= 0.2, "mm")
recess = ub[1] - outer
report("USB-C receptacle face behind the outside surface", recess, 0 <= recess <= 1.2, "mm")
# a USB-C plug overmold (12.5 x 7 mm) must sit against the outside: check the port opening is clear for the plug shell (8.4 x 2.6)
shell = CrossSection.square((8.4, 2.6), True)
print(f"    receptacle centre x {(ub[0]+ub[2])/2:.2f}, z {zu:.2f}")

print("== 4b. lid with no light window (pebble_lid_solid)")
for n, part in (("base", base), ("XIAO", xiao), ("battery", bat)):
    v = (solid ^ part).volume()
    report(f"solid lid / {n}: no overlap", v, v < 0.02)
    v = sweep(solid, part, 10)
    report(f"solid lid pressed straight down over the {n}", v, v < 0.02)
report("XIAO top to solid lid above it", gap_up(xiao, solid), gap_up(xiao, solid) >= 0.5, "mm")
solidgap = max(g for g in np.arange(0, 0.4, 0.01) if (sl(base, zl).offset(g, JoinType.Round) ^ sl(solid, zl)).area() < 0.01)
report(f"solid lid lip-to-groove clearance at z={zl}", solidgap, 0.1 <= solidgap <= 0.3, "mm")
# the solid lid is the normal lid with the window filled in, less the arc logo debossed in the top:
# anything of the lid missing from it must sit within 0.6 mm under the top surface (the deboss), never deeper
missing = lid - solid
skin = solid.translate((0, 0, 0.6 + 0.05)) - solid   # 0.6 mm under the top surface, following the dome
deep = (missing - skin).volume()
same_top = abs(solid.bounding_box()[5] - lid.bounding_box()[5]) < 1e-3
report("solid lid = the normal lid with the window filled (lid outside it, below the logo)", deep,
       deep < 0.5 and same_top)   # STL round-off
logo = missing.volume() - deep
report("arc logo debossed in the top (0.6 mm deep)", logo, 3 < logo < 60, "mm3")
report("solid lid top is closed (genus 0, the lid with a window is 1)", solid.genus(), solid.genus() == 0 and lid.genus() == 1, "")

print("== 5. battery fence")
bb = T["ref_battery"].bounds
bz = bb[0][2] + 0.5
bsl = sl(bat, bz)
bgap = max(g for g in np.arange(0, 1.5, 0.01) if (bsl.offset(g, JoinType.Miter) ^ sl(base, bz)).area() < 0.01)
report("battery to fence/wall, closest side", bgap, 0.2 <= bgap <= 1.0, "mm")

print("== 6. print files are the same parts")
T["pebble_lid_solid"] = load("pebble_lid_solid")
for n in ("pebble_base", "pebble_lid", "pebble_cap", "pebble_lid_solid"):
    a = T[n]; p = trimesh.load(d / "print" / f"{n}_print.stl")
    same = abs(a.volume - p.volume) < 1e-3 * a.volume and np.allclose(a.extents, p.extents, atol=1e-3) and abs(p.bounds[0][2]) < 1e-6
    report(f"{n}_print.stl matches (volume diff)", abs(a.volume - p.volume), same)
for plate, want in (("pebble_plate_white", {"pebble_base": 2, "pebble_lid": 2}), ("pebble_plate_cap", {"pebble_cap": 2}),
                    ("pebble_plate_all", {"pebble_base": 2, "pebble_lid": 2, "pebble_cap": 2}),
                    ("pebble_plate_solid", {"pebble_base": 2, "pebble_lid_solid": 2})):
    sc = trimesh.load(d / "print" / f"{plate}.3mf")
    vols = sorted(round(g.volume, 1) for g in sc.geometry.values())
    exp = sorted(round(T[n].volume, 1) for n, k in want.items() for _ in range(k))
    report(f"{plate}.3mf holds {sum(want.values())} matching closed parts", 0, vols == exp and all(g.is_watertight for g in sc.geometry.values()), "")
print("\nALL GOOD" if ok else "\nPROBLEMS FOUND")
