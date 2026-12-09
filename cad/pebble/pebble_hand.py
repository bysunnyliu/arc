"""Scale-reference hand for the pebble renders (used by pebble_scene.py).

A simple mannequin hand built from metaballs: right hand, palm down, flat on
the floor, fingers toward +Y, thumb toward -X, wrist crease at Y = 0. Sized to
an average adult hand (~190 mm wrist crease to middle fingertip, palm ~85 mm
wide) so it reads as a scale reference, not as a likeness.
"""
import math

import bpy
from mathutils import Euler, Vector

# surface radius / element radius at stiffness 8, threshold 0.6 (measured). Stiff
# elements keep neighbouring fingers from melting into a mitten.
STIFF, K = 8.0, 0.76
# Blender caps metaball element sizes (a capsule is at most 40 units long), so the
# hand is built at quarter scale and the finished mesh is scaled back up.
S = 0.25

# finger: knuckle (x, y), splay angle (deg, + toward +X), segment lengths, segment radii
FINGERS = {
    "index": ((-25, 98), -7, (36, 22, 18), (9.0, 8.3, 7.6)),
    "middle": ((-6, 102), 0, (40, 25, 19), (9.2, 8.5, 7.8)),
    "ring": ((13, 99), 6, (37, 24, 18), (8.8, 8.1, 7.4)),
    "little": ((30, 90), 14, (29, 18, 16), (7.8, 7.1, 6.6)),
}
FINGER_Z = (11.5, 7.6)   # bone line height at the knuckle and at the fingertip
FINGER_ROOT = 14.0       # fingers start this far back inside the palm so they blend in
# thumb: joint chain (x, y, z) and segment radii
THUMB = ([(-24, 28, 12), (-48, 62, 11), (-67, 108, 8.5)], (12.0, 9.4))
# palm and wrist: ellipsoids (centre, surface half-extents)
BODY = [((0, 52, 12.5), (40, 50, 12))]
FOREARM = ((0, 12, 20), (0, -140, 23), 22.0)    # wrist + forearm (runs out of frame): start, end, radius


def _capsule(mb, a, b, r):
    a, b = Vector(a) * S, Vector(b) * S
    e = mb.elements.new()
    e.type = "CAPSULE"
    e.co = (a + b) / 2
    e.radius = r * S / K
    e.size_x = (b - a).length / 2
    e.rotation = Vector((1, 0, 0)).rotation_difference(b - a)
    e.stiffness = STIFF


def _ellipsoid(mb, co, half):
    e = mb.elements.new()
    e.type = "ELLIPSOID"
    e.co = Vector(co) * S
    e.radius = 10.0 * S
    e.size_x, e.size_y, e.size_z = (h / (K * 10.0) for h in half)
    e.stiffness = STIFF


def make_hand(material, location=(0, 0, 0), rotation_z=0.0, name="hand_reference"):
    mb = bpy.data.metaballs.new(name)
    mb.resolution = mb.render_resolution = 0.8 * S
    mb.threshold = 0.6
    for co, half in BODY:
        _ellipsoid(mb, co, half)
    for (kx, ky), angle, lengths, radii in FINGERS.values():
        d = Vector((0, 1, 0))
        d.rotate(Euler((0, 0, -math.radians(angle))))
        # one smooth capsule per finger (chained capsules bulge at the joints)
        p = Vector((kx, ky, FINGER_Z[0])) - d * FINGER_ROOT
        q = Vector((kx, ky, 0)) + d * sum(lengths)
        q.z = FINGER_Z[1]
        _capsule(mb, p, q, sum(radii) / len(radii))
    _capsule(mb, *FOREARM)
    joints, radii = THUMB
    for a, b, r in zip(joints, joints[1:], radii):
        _capsule(mb, a, b, r)

    tmp = bpy.data.objects.new(name + "_mb", mb)
    bpy.context.collection.objects.link(tmp)
    mesh = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    bpy.data.metaballs.remove(mb)
    mesh.name = name
    mesh.shade_smooth()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (0, 0, rotation_z)
    obj.scale = (1 / S,) * 3
    return obj
