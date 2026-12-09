"""Render enclosure v3.1 in the v4 hero studio (same lights, camera angle/distance, materials).
Blender -b -P render_v3_1.py -- <out.png> <res_pct> <samples> <screen.png> <view> <parts_dir> <v4_build_controller.py> [hq]
"""
import bpy, math, os, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
OUT, RES, SAMPLES, SCREEN, VIEW, PARTS, V4 = argv[:7]
HQ = len(argv) > 7 and argv[7] == "hq"

os.environ["ARC_NO_RENDER"] = "1"
sys.argv = [sys.argv[0], "--", OUT, RES, SAMPLES, SCREEN, VIEW] + (["hq"] if HQ else [])
ns = {"__name__": "__main__", "__file__": V4}
exec(open(V4).read(), ns)
scene = ns["scene"]

# drop the v4 body, keep the studio (backdrop, bounce card, lights, camera, empties)
for ob in list(bpy.data.objects):
    if ob.type in ("MESH", "CURVE") and ob.name not in ("cyclorama", "bounce_card"):
        bpy.data.objects.remove(ob, do_unlink=True)

# v3.1 is 1.55 cm taller than v4 and its strap arch higher: lift the whole rig by the difference in centre height
LIFT = Vector((0, 0, 0.78))
for ob in bpy.data.objects:
    if ob.type in ("LIGHT", "CAMERA", "EMPTY") or ob.name == "bounce_card":
        ob.location += LIFT

M = ns
mats = {
    "front_shell": M["M_WHITE"], "rear_tray": M["M_WHITE"], "front_panel": M["M_PANEL"],
    "power_cap": M["M_ACCENT"], "inflate_cap": M["M_GREEN"], "light_ring": M["M_RING"],
    "foot_left": M["M_ACCENT"], "foot_right": M["M_ACCENT"],
    "strap_mount_left": M["M_ACCENT"], "strap_mount_right": M["M_ACCENT"], "back_clip": M["M_BTN_G"],
    "_ref_strap": M["M_STRAP"], "_ref_luer_outside": M["M_NYLON"], "_ref_dc_jack_outside": M["M_BLACK"],
    "_ref_crowpanel_lcd": M["M_BLACK"],
}
FOOT_LIFT = 0.35   # body bottom 3.5 mm above the table (feet), as in v4

for name, m in mats.items():
    path = os.path.join(PARTS, name + ".stl")
    if not os.path.exists(path):
        print("missing", path); continue
    before = set(bpy.data.objects)
    bpy.ops.wm.stl_import(filepath=path)
    ob = [o for o in bpy.data.objects if o not in before][0]
    ob.name = name
    ob.scale = (0.1, 0.1, 0.1)
    ob.location = (0, 0, FOOT_LIFT)
    me = ob.data
    me.materials.clear(); me.materials.append(m)
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(32))

# screen: the picture area, just behind the window (glass front = panel back)
import json
sc = json.load(open(os.path.join(PARTS, "_screen.json")))
cx, cz, ax, az = sc["cx"], sc["cz"], sc["ax"], sc["az"]
pax, paz = sc["pic_ax"], sc["pic_az"]

def plane(name, w, h, y, material):
    bpy.ops.mesh.primitive_plane_add(size=1)
    ob = bpy.context.active_object; ob.name = name
    ob.rotation_euler = (math.radians(90), 0, 0)
    ob.scale = (w / 10, h / 10, 1)
    ob.location = (cx / 10, y / 10, cz / 10 + FOOT_LIFT)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(material)
    return ob

glass = M["mat"]("glass_black", "#060908", 0.05, coat=1.0)
plane("glass", ax + 2, az + 2, sc["y"] - 0.02, glass)          # dark glass edge round the picture
sm = M["M_SCREEN"]
for n in sm.node_tree.nodes:
    if n.type == "VECT_MATH":
        n.inputs[1].default_value = (1 / (pax / 10), 1, 1 / (paz / 10))
plane("screen", pax, paz, sc["y"] - 0.05, sm)

scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(OUT)[0] + ".blend")
print("DONE", OUT)
