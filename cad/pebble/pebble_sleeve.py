"""Knit knee sleeve for the sleeve renders (used by pebble_scene.py).

A ghost-mannequin sleeve: the knit tube keeps the shape of a bent knee, but
there is no leg inside, so the openings show the hollow inside. Built on the
same bent spine and girths as pebble_leg.py (the leg itself is never added).

The sleeve runs from mid-thigh to mid-shin, with ribbed cuffs at both ends, a
raised ring around the kneecap and soft bunching behind the knee. Each pebble
sits on a low silicone saddle sewn onto the sleeve: one on the outer thigh,
one on the outer shin, at the same mounts as the leg render.

The knit (rib, stitch, heather yarn) is a shader on UVs in mm: U around the
sleeve, V along it (V = 0 at the knee).
"""
import math
import struct
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import pebble_leg
from pebble_leg import BEND_DEG, KNEECAP, LATERAL, MOUNTS

GIRTH = 1.25             # the sleeve is fuller than the scale-reference leg
BEND = BEND_DEG          # knee flexion of the sleeve; the cushion view sets a gentler lying-down bend
BEND_R = 66.0            # wider bend to suit (keeps the inside of the knee from folding through)
S0, S1 = -225.0, 215.0   # sleeve ends, distance from the knee along the spine
T = 2.2                  # knit thickness
CUFF = 24.0              # ribbed cuff length at each end
CUFF_T = 3.0             # cuffs are a little thicker
CUFF_GRIP = 1.2          # and pull in a little (compression band)
RING = (35.0, 27.0, 1.8, 3.6)  # kneecap ring: radius along / around, height, half-width
FOLDS = (1.5, 21.0, 32.0, 50.0)  # behind the knee: height, pitch, spread along, spread around (deg)
PAD_LIFT = 1.0           # silicone saddle thickness under the middle of the pebble
PAD_MARGIN = 3.5        # saddle reaches this far past the pebble's outline
PAD_EDGE = 4.5           # then tapers into the knit over this width

SEG = 256                # around the sleeve
STEP = 1.5               # along the sleeve
U_LEN = 2 * math.pi * 58.0   # UV length around the sleeve, mm (knit pitch stretches with girth)


def _spine(s):
    """pebble_leg's bent spine, with the sleeve's own bend angle and radius."""
    saved = pebble_leg.BEND_DEG, pebble_leg.BEND_R
    pebble_leg.BEND_DEG, pebble_leg.BEND_R = BEND, BEND_R
    try:
        return pebble_leg._spine(s)
    finally:
        pebble_leg.BEND_DEG, pebble_leg.BEND_R = saved


def _section(s):
    return tuple(GIRTH * x for x in pebble_leg._section(s))


def surface(s, phi, offset=0.0):
    """Point, outward normal and spine tangent on the sleeve's base shape. phi: 0 = lateral, 90 = front."""
    p, t, n = _spine(s)
    w, f, b = _section(s)
    d = f if math.sin(phi) >= 0 else b
    c, si = math.cos(phi), math.sin(phi)
    normal = (LATERAL * (c / w) + n * (si / d)).normalized()
    return p + LATERAL * (w * c) + n * (d * si) + normal * offset, normal, t


def _bump(s, phi):
    """Sleeve offset from the (absent) skin at (s, phi), not counting the knit thickness."""
    off = 0.0
    # cuffs grip a little tighter, with a short step where the cuff starts
    d = min(s - S0, S1 - s)
    off -= CUFF_GRIP * min(max((CUFF - d) / 3.0, 0.0), 1.0)
    # raised ring around the kneecap (front, phi = 90)
    w, f, _ = _section(s)
    along = (s - KNEECAP[0]) / RING[0]
    around = (phi - math.pi / 2) * f / RING[1]
    r = math.hypot(along, around)
    off += RING[2] * math.exp(-(((r - 1) * RING[0]) / RING[3]) ** 2)
    # bunching on the inside of the bend (back, phi = -90)
    h, pitch, spread_s, spread_phi = FOLDS
    h *= BEND / BEND_DEG                   # less bunching in a gentler bend
    dphi = math.atan2(math.sin(phi + math.pi / 2), math.cos(phi + math.pi / 2))
    off += h * (0.5 + 0.5 * math.cos(2 * math.pi * s / pitch)) \
        * math.exp(-(s / spread_s) ** 2) * math.exp(-(math.degrees(dphi) / spread_phi) ** 2)
    return off


def _thick(s):
    d = min(s - S0, S1 - s)
    return CUFF_T if d < CUFF else T


def _point(s, phi, extra):
    p, n, _ = surface(s, phi, _bump(s, phi) + extra)
    return p


def make_sleeve(knit, knit_inside):
    ss = np.arange(S0, S1 + 1e-6, STEP)
    ss[-1] = S1
    phis = [2 * math.pi * j / SEG for j in range(SEG)]
    # ring order: outer surface S0 -> S1, rolled edge, inner surface S1 -> S0, rolled edge
    rings = []   # (s, extra offset, inside?)
    for s in ss:
        rings.append((s, _thick(s), False))
    rings.append((S1 + 0.9, _thick(S1) * 0.5, False))
    for s in ss[::-1]:
        rings.append((s, 0.0, True))
    rings.append((S0 - 0.9, _thick(S0) * 0.5, False))

    verts = [_point(s, phi, extra) for s, extra, _ in rings for phi in phis]
    bm = bmesh.new()
    bv = [bm.verts.new(v) for v in verts]
    uv_layer = bm.loops.layers.uv.new("knit")
    n = len(rings)
    for i in range(n):
        i2 = (i + 1) % n
        inside = rings[i][2] and rings[i2][2]
        for j in range(SEG):
            j2 = (j + 1) % SEG
            face = bm.faces.new((bv[i * SEG + j], bv[i * SEG + j2], bv[i2 * SEG + j2], bv[i2 * SEG + j]))
            face.material_index = 1 if inside else 0
            face.smooth = True
            for loop, (ii, jj) in zip(face.loops, ((i, j), (i, j + 1), (i2, j + 1), (i2, j))):
                loop[uv_layer].uv = (U_LEN * jj / SEG, rings[ii][0])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("knee_sleeve")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(knit)
    mesh.materials.append(knit_inside)
    obj = bpy.data.objects.new("knee_sleeve", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def make_solid(sink=1.0):
    """The sleeve's outer surface as a closed solid (ends capped), sunk by `sink` mm, for cutting
    the knee seat into the cushion. Not rendered."""
    phis = [2 * math.pi * j / SEG for j in range(SEG)]
    ss = np.arange(S0, S1 + 1e-6, STEP * 2)
    ss[-1] = S1
    verts = [_point(s, phi, _thick(s) - sink) for s in ss for phi in phis]
    faces = [(i * SEG + j, i * SEG + (j + 1) % SEG, (i + 1) * SEG + (j + 1) % SEG, (i + 1) * SEG + j)
             for i in range(len(ss) - 1) for j in range(SEG)]
    for ring, s in ((0, ss[0]), (len(ss) - 1, ss[-1])):
        verts.append(_spine(s)[0])
        c = len(verts) - 1
        faces += [(ring * SEG + j, ring * SEG + (j + 1) % SEG, c) for j in range(SEG)]
    mesh = bpy.data.meshes.new("sleeve_solid")
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("sleeve_solid", mesh)
    bpy.context.collection.objects.link(obj)
    obj.hide_render = True
    obj.display_type = "WIRE"
    return obj


def _mount_frame(s, phi):
    """Pebble frame on the sleeve: origin on the saddle, Z out of the sleeve, Y toward the knee."""
    p, normal, t = surface(s, phi, _bump(s, phi) + T + PAD_LIFT)
    toward_knee = -t if s > 0 else t
    y = (toward_knee - normal * toward_knee.dot(normal)).normalized()
    x = y.cross(normal)
    m = Matrix((x, y, normal)).transposed().to_4x4()
    m.translation = p
    return m


def mounts():
    return {name: _mount_frame(s, math.radians(phi)) for name, (s, phi) in MOUNTS.items()}


def _footprint():
    """Convex outline of the pebble's flat back (pebble_base.stl, local XY), counter-clockwise."""
    data = (Path(__file__).resolve().parent / "pebble_base.stl").read_bytes()
    n = struct.unpack("<I", data[80:84])[0]
    pts = set()
    for i in range(n):
        v = struct.unpack("<9f", data[84 + 50 * i + 12:84 + 50 * i + 48])
        for k in range(3):
            if v[3 * k + 2] < 0.3:
                pts.add((round(v[3 * k], 2), round(v[3 * k + 1], 2)))
    pts = sorted(pts)

    def half(seq):
        out = []
        for p in seq:
            while len(out) >= 2 and ((out[-1][0] - out[-2][0]) * (p[1] - out[-2][1])
                                     - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0])) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]
    return np.array(half(pts) + half(pts[::-1]))


def _outside(poly, x, y):
    """Distance outside a convex CCW polygon (negative inside; edge distance, good near the outline)."""
    a, b = poly, np.roll(poly, -1, axis=0)
    e = b - a
    nrm = np.stack([e[:, 1], -e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]
    return float(np.max(np.einsum("ij,ij->i", np.array([x, y]) - a, nrm)))


def make_pads(silicone):
    """Silicone saddles: flat on top where the pebble's flat back sits, tapering into the knit."""
    poly = _footprint()
    reach = PAD_MARGIN + PAD_EDGE + 3
    pads = []
    for name, (s_c, phi_deg) in MOUNTS.items():
        m = _mount_frame(s_c, math.radians(phi_deg))
        o, x_ax, y_ax, z_ax = m.translation, m.col[0].xyz, m.col[1].xyz, m.col[2].xyz
        w, f, _ = _section(s_c)
        size = float(np.max(np.abs(poly))) + reach
        dphi = size / ((w + f) / 2)
        ss = np.linspace(s_c - size, s_c + size, 90)
        ps = np.linspace(math.radians(phi_deg) - dphi, math.radians(phi_deg) + dphi, 90)
        verts = []
        for s in ss:
            for phi in ps:
                base, normal, _ = surface(s, phi, _bump(s, phi) + T)
                rel = base - o
                d = _outside(poly, rel.dot(x_ax), rel.dot(y_ax)) - PAD_MARGIN
                gap = -rel.dot(z_ax) / max(normal.dot(z_ax), 0.3)   # fill up to the pebble's flat back
                k = min(max(d / PAD_EDGE, 0.0), 1.0)
                k = k * k * (3 - 2 * k)
                h = gap * (1 - k) - 0.5 * k        # edge dives just under the knit surface
                verts.append(base + normal * h)
        mesh = bpy.data.meshes.new(f"saddle_{name}")
        nn = len(ps)
        faces = [(i * nn + j, i * nn + j + 1, (i + 1) * nn + j + 1, (i + 1) * nn + j)
                 for i in range(len(ss) - 1) for j in range(nn - 1)]
        mesh.from_pydata([tuple(v) for v in verts], [], faces)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.shade_smooth()
        mesh.materials.append(silicone)
        obj = bpy.data.objects.new(f"saddle_{name}", mesh)
        bpy.context.collection.objects.link(obj)
        pads.append(obj)
    return pads


def _rotation(bisector_angle):
    """Turn the sleeve about Y so the bisector of thigh and shin (from the knee) points at bisector_angle in XZ."""
    th = math.radians(BEND)
    b = (Vector((-1, 0, 0)) + Vector((math.cos(-th), 0, math.sin(-th)))).normalized()
    return Matrix.Rotation(math.atan2(b.z, b.x) - bisector_angle, 4, "Y")


def display_rotation():
    """Floating display: the bend opens to -X and the knee points to +X (both limbs equally tilted)."""
    return _rotation(math.pi)


def lying_rotation():
    """Lying down: thigh to -X, shin to +X, knee raised (+Z), outer side still facing -Y."""
    return _rotation(-math.pi / 2)


def knee_point():
    """Middle of the knee arc, for camera targets."""
    p, _, _ = surface(0.0, 0.0)
    return Vector((p.x, 0, p.z))
