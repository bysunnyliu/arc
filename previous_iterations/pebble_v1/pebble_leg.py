"""Scale-reference leg for the pebble renders (used by pebble_scene.py).

A simple mannequin leg, seated: the thigh runs along +X into the knee at the
origin, the knee bends ~80 deg and the shin runs down (-Z), slightly forward.
The lateral (outer) side faces -Y. Built as one lofted tube along a bent spine,
with adult proportions (thigh ~150 mm across, knee ~105 mm, calf ~110 mm).

Also gives the two strap bands and the pebble mounting frames: one pebble on
the outer thigh, one on the outer shin, the pair an IMU needs for knee angle.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

BEND_DEG = 80.0          # knee flexion; 0 = straight leg
BEND_R = 48.0            # spine radius through the knee (keeps the back of the knee clean)
THIGH_LEN = 650.0        # spine length before / after the knee arc (runs out of frame)
SHIN_LEN = 560.0

# cross-section half-sizes along the spine, by distance from the knee (mm, - = thigh):
# lateral half-width, front depth (outside of the bend), back depth (inside)
PROFILE = [
    (-650, 88, 72, 80),
    (-380, 84, 70, 76),
    (-220, 74, 64, 64),
    (-110, 60, 56, 50),
    (-30, 52, 50, 42),
    (20, 50, 46, 40),
    (80, 48, 42, 50),
    (150, 47, 38, 64),       # calf, mostly behind the shin bone
    (230, 42, 34, 58),
    (330, 34, 30, 40),
    (440, 28, 26, 30),       # toward the ankle (out of frame)
    (560, 27, 25, 28),
]
KNEECAP = (-14.0, 9.0, 26.0)   # (position, height, spread) of the bump on the front of the knee

STRAP_W = 28.0           # strap band width
STRAP_T = 2.5            # strap thickness
# pebble mounts: (distance from knee along the spine, angle from lateral toward front, deg)
MOUNTS = {"thigh": (-165.0, 42.0), "shin": (165.0, 30.0)}

SEG = 128                # around the leg
STEP = 4.0               # along the leg


def _spine(s):
    """Point, tangent, front normal at arc length s (knee arc centred on s = 0)."""
    th = math.radians(BEND_DEG)
    half = BEND_R * th / 2
    if s <= -half:   # thigh, along +X
        p = Vector((s + half, 0, 0))
        t = Vector((1, 0, 0))
    elif s >= half:  # shin
        a = -th
        start = Vector((BEND_R * math.sin(th), 0, -BEND_R * (1 - math.cos(th))))
        t = Vector((math.cos(a), 0, math.sin(a)))
        p = start + t * (s - half)
    else:            # arc around a centre below the thigh line
        a = (s + half) / BEND_R
        p = Vector((BEND_R * math.sin(a), 0, -BEND_R * (1 - math.cos(a))))
        t = Vector((math.cos(a), 0, -math.sin(a)))
    n = Vector((-t.z, 0, t.x))   # front: up on the thigh, forward on the shin
    return p, t, n


def _section(s):
    k = np.array(PROFILE, dtype=float)
    w, f, b = (np.interp(s, k[:, 0], k[:, i]) for i in (1, 2, 3))
    pos, height, spread = KNEECAP
    f += height * math.exp(-((s - pos) / spread) ** 2)
    return w, f, b


LATERAL = Vector((0, -1, 0))


def surface(s, phi, offset=0.0):
    """Point and outward normal on the leg. phi: 0 = lateral, 90 = front, -90 = back."""
    p, t, n = _spine(s)
    w, f, b = _section(s)
    d = f if math.sin(phi) >= 0 else b
    c, si = math.cos(phi), math.sin(phi)
    normal = (LATERAL * (c / w) + n * (si / d)).normalized()
    return p + LATERAL * (w * c) + n * (d * si) + normal * offset, normal, t


def _tube(name, s0, s1, offset):
    ss = np.arange(s0, s1 + 1e-6, STEP)
    verts = []
    for s in ss:
        for j in range(SEG):
            verts.append(surface(s, 2 * math.pi * j / SEG, offset)[0])
    faces = []
    for i in range(len(ss) - 1):
        for j in range(SEG):
            a, b = i * SEG + j, i * SEG + (j + 1) % SEG
            faces.append((a, a + SEG, b + SEG, b))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)   # outward
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    mesh.shade_smooth()
    return mesh


def make_leg(material, strap_material):
    th = math.radians(BEND_DEG)
    half = BEND_R * th / 2
    leg = bpy.data.objects.new("leg_reference", _tube("leg_reference", -half - THIGH_LEN, half + SHIN_LEN, 0.0))
    leg.data.materials.append(material)
    bpy.context.collection.objects.link(leg)
    straps = []
    for name, (s, _) in MOUNTS.items():
        mesh = _tube(f"strap_{name}", s - STRAP_W / 2, s + STRAP_W / 2, 0.4)
        obj = bpy.data.objects.new(f"strap_{name}", mesh)
        bpy.context.collection.objects.link(obj)
        mod = obj.modifiers.new("thickness", "SOLIDIFY")
        mod.thickness = STRAP_T
        mod.offset = 1.0                  # grows outward from the skin
        bev = obj.modifiers.new("soft_edges", "BEVEL")
        bev.width = 0.8
        bev.segments = 3
        obj.data.materials.append(strap_material)
        straps.append(obj)
    return leg, straps


def mounts():
    """World matrices for the pebble roots: flat back on the strap, apex toward the knee."""
    out = {}
    for name, (s, phi_deg) in MOUNTS.items():
        p, normal, t = surface(s, math.radians(phi_deg), 0.4 + STRAP_T)
        toward_knee = -t if s > 0 else t
        y = (toward_knee - normal * toward_knee.dot(normal)).normalized()
        x = y.cross(normal)
        m = Matrix((x, y, normal)).transposed().to_4x4()
        m.translation = p
        out[name] = m
    return out
