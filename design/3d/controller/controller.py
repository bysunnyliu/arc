# /// script
# requires-python = ">=3.10"
# dependencies = ["manifold3d", "trimesh", "numpy", "rhino3dm"]
# ///
"""Controller pod enclosure v2: parametric generator.

Fits the v4 build (see ../../phygital/WIRING.md and ../../diagrams/arc_controller_wiring_v4.pdf):
CrowPanel ESP32 3.5" (portrait), power + inflate buttons on a button board, WS2812B ring
behind a light bezel, 6 V pump, 12 V valve, 2 x IRF520 modules, logic perfboard (4 x 6 cm),
MCP23017 module, MT3608, 5.5 x 2.1 mm panel DC jack, Luer bulkhead. No battery.

Two shells that close with 4 x M3 screws:
    front_shell   screen window, button holes, CrowPanel and button-board standoffs,
                  4 corner bosses with M3 heat-set inserts
    rear_tray     back wall with every other part on it, DC jack and Luer holes,
                  exhaust vents, 4 screw tubes
    strap_rail_left/right   two strips on the back, each with a strap loop; the case
                  screws (M3 x 35 from the back) pass through them and clamp them
plus three small parts: power_cap, inflate_cap, light_bezel (translucent).

Printing: two plates, each part flat on its widest face, no supports:
    plate_1_front.3mf   front shell (face down), 2 caps (face down), light bezel (flange down)
    plate_2_back.3mf    rear tray (back down), 2 strap rails
Each plate fits a 220 x 220 mm bed (BED below).

Build order: parts go into the rear tray and front shell, wires run between them,
then the tray closes onto the front shell. Programming: open the case and plug a
laptop into the CrowPanel's USB-C (or update over Wi-Fi), as WIRING.md says.

Run:  uv run controller.py      (writes STL + 3MF per part, ../arc_controller_enclosure_v2.3dm,
                                 and prints a fit report: every overlap between parts)

Coordinates: mm. X = width (+X right, seen from the front), Y = depth (-Y = front/screen),
Z = up, table at Z = 0. Same axes as the v1 file.

Numbers marked MEASURE are from datasheets or the v1 model, not from the parts on the bench.
Check them against the real parts ("Start now" sheet, step 4) before printing.
"""
from pathlib import Path

import numpy as np
import rhino3dm
import trimesh
from manifold3d import CrossSection, Manifold

# ---------------------------------------------------------------- body
W, H = 140.0, 128.0            # outside width (X) and height (Z)
Y_FRONT, Y_BACK = -26.0, 26.0  # outside front and back faces
SEAM_Y = 1.5                   # where the front shell meets the rear tray: both print about 27.5 mm tall
WALL = 2.0                     # side, top, bottom walls
FACE = 2.0                     # front face
BACK = 2.0                     # back wall
CORNER_R = 9.0                 # rounded corners seen from the front
LIP_T, LIP_H, LIP_GAP = 1.2, 3.0, 0.2   # tray lip slides into the front shell

# ---------------------------------------------------------------- CrowPanel ESP32 3.5" (DIS05035H)
BOARD = (59.5, 101.5)          # PCB, X x Z (portrait, USB-C edge up)
BOARD_X0, BOARD_Z0 = 4.5, 12.0 # lower-left corner of the PCB, seen from the front
PCB_T = 1.6
LCD_T = 4.0                    # MEASURE: PCB front face to screen glass front
LCD = (56.0, 86.4)             # glass outline, X x Z (Elecrow overview drawing, scaled from 101.5 x 59.5)
LCD_Z0 = 7.6                   # glass bottom edge above the PCB bottom edge (same drawing)
ACTIVE = (49.5, 74.0)          # visible area (datasheet 48.96 x 73.44) + 0.5 mm
ACTIVE_DZ = -3.1               # visible area sits 3.1 mm off-centre, away from the USB end (same drawing)
BACK_KEEP = 10.0               # parts + plugs behind the PCB
HOLES_IN = 3.8                 # mounting holes: centre this far in from each edge (same drawing)
BOARD_SCREW_R = 1.3            # M3 self-tapping into the standoff
SIDE_PLUGS = 12.0              # J6 / J7 plugs stick out of the left edge (seen from the front)
USB_PLUG = 12.0                # 90 deg USB-C power pigtail above the top edge
USB_X = 0.27                   # USB-C centre across the board width, from the left, front view (same drawing)

# ---------------------------------------------------------------- buttons, ring, bezel
BTN_X = -38.0                  # button column centre
BTN_PITCH = 43.18              # 17 holes apart on the button board (WIRING / build sheet S5)
BTN_Z_INFLATE = 38.0
BTN_Z_POWER = BTN_Z_INFLATE + BTN_PITCH
CAP_D, CAP_FLANGE_D = 20.0, 22.6
CAP_PROUD = 1.0                # cap face sits 1 mm proud of the front
BEZEL_D, BEZEL_FLANGE_D, BEZEL_ID = 34.0, 38.0, 21.0   # translucent ring around the power button
RING_OD, RING_ID, RING_T = 37.0, 23.0, 1.6              # MEASURE: WS2812B 12-LED ring
BTN_BOARD = (30.0, 70.0)       # 3 x 7 cm perfboard, X x Z
SWITCH = (6.0, 6.0, 3.5)       # 6 x 6 mm tact switch body; actuator 1.5 mm above it
BTN_BOARD_HOLE_IN = 2.0        # MEASURE: perfboard corner holes, in from each edge
M2_PILOT_R = 0.8               # M2 self-tapping

# ---------------------------------------------------------------- rear tray parts (on the back wall)
# (name, x0, z0, size_x, size_z, height off the back wall)   MEASURE all of them
# Pump (v1 model, "re-check 56 x 25.4 mm + 5 mm nozzle"): square head, round motor, axis vertical, nozzle down
PUMP_HEAD, PUMP_HEAD_L = 25.4, 25.2    # head: square across, length
PUMP_MOTOR_D, PUMP_MOTOR_L = 24.6, 30.8
NOZZLE_L = 5.0
PUMP_X, PUMP_Z0 = -35.0, 14.0          # axis, bottom of the head (right of the left strap rail: its ties pass through the back wall)
PUMP_BACK_GAP = 0.5                    # head to back wall
TIE = (2.0, 4.0)                       # cable-tie channel: thickness x width (for ties up to 3.6 mm wide)
VALVE = ("valve", -65.0, 12.0, 15.0, 35.0, 15.0)           # 0520-type mini 3-way valve: 35 x 15 x 15 mm; fence + foam tape
IRF_PUMP = ("irf520_pump", 2.0, 8.0, 26.0, 34.0, 18.0)     # IRF520 module: 34 x 26 x 18 mm, holes 28.6 mm apart
IRF_VALVE = ("irf520_valve", 30.0, 8.0, 26.0, 34.0, 18.0)
MT3608 = ("mt3608", 28.0, 96.0, 36.0, 17.0, 8.0)          # lying across, above the logic board
MCP = ("mcp23017", 2.0, 94.0, 21.0, 26.0, 9.0)
LOGIC = ("logic_board", 2.0, 48.0, 60.0, 40.0, 12.0)    # 4 x 6 cm perfboard, parts side toward the front
LOGIC_STANDOFF = 3.0
LOGIC_HOLE_IN = 2.0            # MEASURE: ELEGOO 4 x 6 cm corner holes
FENCE_T, FENCE_H, FENCE_GAP = 1.2, 2.5, 0.5

DC_JACK = (-68.0, 12.0, 98.0)   # left wall: hole centre (wall, y, z)
DC_HOLE_D, DC_BODY = 8.2, (15.0, 11.0)   # MEASURE: M8 panel jack; body length, nut across flats
LUER = (68.0, 11.0, 20.0)       # right wall
LUER_HOLE_D, LUER_BODY = 6.6, (11.0, 12.4)   # MEASURE: bulkhead thread; inside length, flange

SCREWS = [(-63.5, 6.5), (63.5, 6.5), (-63.5, 121.5), (63.5, 121.5)]   # x, z
BOSS_R = 4.0
INSERT_R, INSERT_DEPTH = 2.0, 6.0      # M3 heat-set insert (4.0 mm hole)
SCREW_R, HEAD_R, HEAD_DEPTH = 1.7, 3.1, 3.0   # M3 x 35 cap screw from the back, through a strap rail

STRAP_W, STRAP_GAP = 26.0, 4.0  # strap loop opening (25 mm strap)
RAIL_W, RAIL_T = 16.0, 5.0      # strap rails on the back (separate parts, so the tray prints flat on its back)
BED = (220.0, 220.0)           # printer bed, X x Y
GAP = 6.0                      # space between parts on a plate
BED_MARGIN = 10.0              # keep parts at least this far inside the bed edge

SEG = 64
OUT = Path(__file__).resolve().parent
RHINO_FILE = OUT.parent / "arc_controller_enclosure_v2.3dm"


# ---------------------------------------------------------------- helpers
def box(x0, y0, z0, x1, y1, z1):
    return Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))


def cyl_y(x, z, y0, y1, r):
    return Manifold.cylinder(y1 - y0, r, circular_segments=SEG).rotate((90, 0, 0)).translate((x, y1, z))


def cyl_x(y, z, x0, x1, r):
    return Manifold.cylinder(x1 - x0, r, circular_segments=SEG).rotate((0, 90, 0)).translate((x0, y, z))


def cone_y(x, z, y0, y1, r0, r1):
    """Cone along Y: radius r0 at y0, r1 at y1."""
    return Manifold.cylinder(y1 - y0, r1, r0, circular_segments=SEG).rotate((90, 0, 0)).translate((x, y1, z))


def cyl_z(x, y, z0, z1, r):
    return Manifold.cylinder(z1 - z0, r, circular_segments=SEG).translate((x, y, z0))


def rounded_xz(x0, z0, x1, z1, r, y0, y1):
    """Rounded rectangle in the XZ plane (front view), extruded from y0 to y1."""
    cs = CrossSection.square((x1 - x0 - 2 * r, z1 - z0 - 2 * r)).translate((x0 + r, z0 + r)) \
        .offset(r, circular_segments=SEG) if r > 0 else CrossSection.square((x1 - x0, z1 - z0)).translate((x0, z0))
    return cs.extrude(y1 - y0).rotate((90, 0, 0)).translate((0, y1, 0))


def union(parts):
    return Manifold.batch_boolean(list(parts), 0)


def body_xz(inset, y0, y1):
    """The outline seen from the front, shrunk by `inset`, between y0 and y1."""
    r = max(CORNER_R - inset, 0.5)
    return rounded_xz(-W / 2 + inset, inset, W / 2 - inset, H - inset, r, y0, y1)


# ---------------------------------------------------------------- reference parts
def board_ref():
    bx, bz = BOARD
    x0, z0 = BOARD_X0, BOARD_Z0
    y_glass = Y_FRONT + FACE
    y_pcb = y_glass + LCD_T
    lcd_x0 = x0 + (bx - LCD[0]) / 2
    parts = {
        "crowpanel_pcb": box(x0, y_pcb, z0, x0 + bx, y_pcb + PCB_T, z0 + bz),
        "crowpanel_lcd": box(lcd_x0, y_glass, z0 + LCD_Z0, lcd_x0 + LCD[0], y_pcb, z0 + LCD_Z0 + LCD[1]),
        "crowpanel_back_parts": box(x0 + 1, y_pcb + PCB_T, z0 + 1, x0 + bx - 1, y_pcb + PCB_T + BACK_KEEP, z0 + bz - 1),
        # UART0, I2C (J6), GPIO_D (J7) sit 36, 58 and 78 mm from the USB end, along the left edge
        "keepout_j6_j7_plugs": box(x0 - SIDE_PLUGS, y_pcb + PCB_T, z0 + 17, x0, y_pcb + PCB_T + 8, z0 + 72),
        "keepout_usb_pigtail": box(x0 + bx * USB_X - 6, y_pcb - 1, z0 + bz, x0 + bx * USB_X + 6,
                                   y_pcb + PCB_T + 8, z0 + bz + USB_PLUG),
    }
    return parts


def holes_xz():
    bx, bz = BOARD
    return [(BOARD_X0 + dx, BOARD_Z0 + dz) for dx in (HOLES_IN, bx - HOLES_IN) for dz in (HOLES_IN, bz - HOLES_IN)]


def pump_axis_y():
    """Pump axis: the square head sits PUMP_BACK_GAP in front of the back wall."""
    return Y_BACK - BACK - PUMP_BACK_GAP - PUMP_HEAD / 2


def button_board_holes():
    """Bottom two corner holes, plus two at the middle of the long sides: the LED ring
    (37 mm) overhangs the top end of the 30 mm board, so posts at the top corners
    would hit it. Drill those two with 2.2 mm."""
    bx, bz = BTN_BOARD
    z_mid = (BTN_Z_INFLATE + BTN_Z_POWER) / 2
    dx = bx / 2 - BTN_BOARD_HOLE_IN
    return [(BTN_X - dx, z_mid - bz / 2 + BTN_BOARD_HOLE_IN), (BTN_X + dx, z_mid - bz / 2 + BTN_BOARD_HOLE_IN),
            (BTN_X - dx, z_mid), (BTN_X + dx, z_mid)]


def button_stack():
    """y positions from the front: face, bezel flange, ring, cap flange, switch, button board."""
    y_face_in = Y_FRONT + FACE
    y_ring0 = y_face_in + 1.0             # bezel flange is 1 mm thick behind the face
    y_act = y_ring0 + RING_T + 1.0 + 0.5  # switch actuator top (0.5 mm travel gap to the stem)
    y_board = y_act + 1.5 + SWITCH[2]     # button board front face
    return y_face_in, y_ring0, y_act, y_board


def tray_ref():
    yb = Y_BACK - BACK
    parts = {}
    for name, x0, z0, sx, sz, h in (VALVE, IRF_PUMP, IRF_VALVE, MT3608, MCP):
        parts[name] = box(x0, yb - h, z0, x0 + sx, yb, z0 + sz)
    n, x0, z0, sx, sz, h = LOGIC
    parts[n] = box(x0, yb - LOGIC_STANDOFF - 1.6 - h, z0, x0 + sx, yb - LOGIC_STANDOFF, z0 + sz)
    yc, h = pump_axis_y(), PUMP_HEAD / 2
    z_motor = PUMP_Z0 + PUMP_HEAD_L
    parts["pump_head"] = box(PUMP_X - h, yc - h, PUMP_Z0, PUMP_X + h, yc + h, z_motor)
    parts["pump_motor"] = cyl_z(PUMP_X, yc, z_motor, z_motor + PUMP_MOTOR_L, PUMP_MOTOR_D / 2)
    parts["pump_nozzle"] = cyl_z(PUMP_X, yc, PUMP_Z0 - NOZZLE_L, PUMP_Z0, 2.5)
    wx, y, z = DC_JACK
    parts["dc_jack_body"] = cyl_x(y, z, wx, wx + DC_BODY[0], DC_BODY[1] / 2)
    wx, y, z = LUER
    parts["luer_inside"] = cyl_x(y, z, wx - LUER_BODY[0], wx, LUER_BODY[1] / 2)
    return parts


def front_ref():
    y_face_in, y_ring0, y_act, y_board = button_stack()
    bx, bz = BTN_BOARD
    z_mid = (BTN_Z_INFLATE + BTN_Z_POWER) / 2
    parts = {
        "button_board": box(BTN_X - bx / 2, y_board, z_mid - bz / 2, BTN_X + bx / 2, y_board + 1.6 + 2.0, z_mid + bz / 2),
        "led_ring": cyl_y(BTN_X, BTN_Z_POWER, y_ring0, y_ring0 + RING_T, RING_OD / 2)
        - cyl_y(BTN_X, BTN_Z_POWER, y_ring0 - 1, y_ring0 + RING_T + 1, RING_ID / 2),
    }
    for z in (BTN_Z_POWER, BTN_Z_INFLATE):
        s = SWITCH
        parts[f"switch_{'power' if z == BTN_Z_POWER else 'inflate'}"] = box(
            BTN_X - s[0] / 2, y_board - s[2], z - s[1] / 2, BTN_X + s[0] / 2, y_board, z + s[1] / 2)
    return parts


# ---------------------------------------------------------------- printed parts
def build(box_only=False):
    """box_only: the rear tray without the holders inside (fences, pump saddles, logic-board
    standoffs, tie slots), for a first test print of the box itself."""
    shell = body_xz(0, Y_FRONT, Y_BACK) - body_xz(WALL, Y_FRONT + FACE, Y_BACK - BACK)
    front_half = box(-100, Y_FRONT - 1, -10, 100, SEAM_Y, 200)
    rear_half = box(-100, SEAM_Y, -10, 100, Y_BACK + 1, 200)
    cavity = body_xz(WALL, Y_FRONT + FACE, Y_BACK - BACK)
    y_face_in, y_ring0, y_act, y_board = button_stack()

    # ---------------- front shell
    front = shell ^ front_half
    # screen window, chamfered 45 deg toward the viewer
    ax, az = ACTIVE
    cx = BOARD_X0 + BOARD[0] / 2
    cz = BOARD_Z0 + LCD_Z0 + LCD[1] / 2 + ACTIVE_DZ
    win = rounded_xz(cx - ax / 2, cz - az / 2, cx + ax / 2, cz + az / 2, 1.5, Y_FRONT - 1, Y_FRONT + FACE + 0.01)
    chamfer = Manifold.batch_boolean([
        rounded_xz(cx - ax / 2 - k, cz - az / 2 - k, cx + ax / 2 + k, cz + az / 2 + k, 1.5 + k,
                   Y_FRONT - 1, Y_FRONT + (1.2 - k))
        for k in np.linspace(0.1, 1.2, 6)], 0)
    front = front - win - chamfer
    # buttons: bezel hole (power), cap hole (inflate)
    front = front - cyl_y(BTN_X, BTN_Z_POWER, Y_FRONT - 1, y_face_in + 0.01, BEZEL_D / 2 + 0.2)
    front = front - cyl_y(BTN_X, BTN_Z_INFLATE, Y_FRONT - 1, y_face_in + 0.01, CAP_D / 2 + 0.3)
    k = (CAP_FLANGE_D - CAP_D) / 2 + 0.3     # countersink for the cap's 45 deg step
    front = front - cone_y(BTN_X, BTN_Z_INFLATE, y_face_in - k, y_face_in + 0.01, CAP_D / 2 + 0.3, CAP_D / 2 + 0.3 + k + 0.01)
    # CrowPanel standoffs (screen glass rests on the inside of the face)
    y_pcb = y_face_in + LCD_T
    posts = [cyl_y(x, z, y_face_in - 0.5, y_pcb, 2.7) for x, z in holes_xz()]
    # button-board standoffs
    bx, bz = BTN_BOARD
    z_mid = (BTN_Z_INFLATE + BTN_Z_POWER) / 2
    bb_holes = button_board_holes()
    posts += [cyl_y(x, z, y_face_in - 0.5, y_board, 2.6) for x, z in bb_holes]
    # corner bosses for the case screws, fused to the walls, up to the seam
    bosses = [cyl_y(x, z, y_face_in - 0.5, SEAM_Y, BOSS_R) for x, z in SCREWS]
    front = front + (union(posts + bosses) ^ (cavity ^ front_half))
    for x, z in holes_xz():
        front = front - cyl_y(x, z, y_face_in, y_pcb + 1, BOARD_SCREW_R)
    for x, z in bb_holes:
        front = front - cyl_y(x, z, y_face_in, y_board + 1, M2_PILOT_R)
    for x, z in SCREWS:
        front = front - cyl_y(x, z, SEAM_Y - INSERT_DEPTH, SEAM_Y + 1, INSERT_R)
        front = front - cyl_y(x, z, SEAM_Y - INSERT_DEPTH - 6, SEAM_Y, SCREW_R)   # room for the screw tip past the insert
    # lip groove is the gap between the shell wall and the tray lip: the tray lip sits inside the wall

    # ---------------- rear tray
    tray = shell ^ rear_half
    lip = body_xz(WALL + LIP_GAP, SEAM_Y - LIP_H, SEAM_Y + 0.01) - body_xz(WALL + LIP_GAP + LIP_T, SEAM_Y - LIP_H - 1, SEAM_Y + 1)
    # steep ledge under the lip (about 27 deg from vertical), so it doesn't start in mid-air
    # when the tray prints back-down
    w = LIP_GAP + LIP_T
    ledge_h = 2 * w
    steps = 10
    for i in range(steps):
        inner = WALL + w * (1 - i / steps)
        # every step starts at the seam, so neighbouring steps overlap instead of touching;
        # the widest step is the shortest, giving a slope that leans into the wall
        y1 = SEAM_Y + (i + 1) * ledge_h / steps
        lip = lip + (body_xz(WALL - 0.3, SEAM_Y - 0.2, y1) - body_xz(inner, SEAM_Y - 1, y1 + 1))
    tray = tray + lip
    yb = Y_BACK - BACK
    tubes = [cyl_y(x, z, SEAM_Y, yb + 0.5, BOSS_R) for x, z in SCREWS]
    tray = tray + (union(tubes) ^ cavity)
    for x, z in SCREWS:
        tray = tray - cyl_y(x, z, SEAM_Y - 1, Y_BACK + 1, SCREW_R)
    # the lip must clear the corner bosses of the front shell
    # (cut 0.5 mm past the seam so the tube front and the cut never share a face)
    tray = tray - union([cyl_y(x, z, SEAM_Y - LIP_H - 1, SEAM_Y + 0.5, BOSS_R + 0.4) for x, z in SCREWS])

    # fences around the flat parts, M2 standoffs for the logic board
    adds, cuts = [], []
    for name, x0, z0, sx, sz, h in (VALVE, IRF_PUMP, IRF_VALVE, MT3608, MCP):
        g, t = FENCE_GAP, FENCE_T
        outer = box(x0 - g - t, yb - FENCE_H, z0 - g - t, x0 + sx + g + t, yb + 0.5, z0 + sz + g + t)
        inner = box(x0 - g, yb - FENCE_H - 1, z0 - g, x0 + sx + g, yb + 1, z0 + sz + g)
        # open the fence in the middle of each long side so wires and fingers get in
        gaps = box(x0 + sx * 0.3, yb - FENCE_H - 1, z0 - 5, x0 + sx * 0.7, yb + 1, z0 + sz + 5)
        adds.append(outer - inner - gaps)
    n, x0, z0, sx, sz, h = LOGIC
    lh = [(x0 + dx, z0 + dz) for dx in (LOGIC_HOLE_IN, sx - LOGIC_HOLE_IN) for dz in (LOGIC_HOLE_IN, sz - LOGIC_HOLE_IN)]
    adds += [cyl_y(x, z, yb - LOGIC_STANDOFF, yb + 0.5, 2.6) for x, z in lh]
    cuts += [cyl_y(x, z, yb - LOGIC_STANDOFF - 1, yb - 0.6, M2_PILOT_R) for x, z in lh]
    # pump: two saddles on the round motor (the square head would not fit a round cradle),
    # each with a cable-tie slot through the back wall on either side. The pump sits right
    # of the left strap rail, so the ties' run across the outside of the back stays clear of it.
    yc, r = pump_axis_y(), PUMP_MOTOR_D / 2 + 0.3
    z_motor = PUMP_Z0 + PUMP_HEAD_L
    for z in (z_motor + 10, z_motor + PUMP_MOTOR_L - 10):
        adds.append(box(PUMP_X - r - 3, yc, z, PUMP_X + r + 3, yb + 0.5, z + 6) - cyl_z(PUMP_X, yc, z - 1, z + 7, r))
        for sx in (-1, 1):
            xs = PUMP_X + sx * (r + 4.5)
            cuts.append(box(xs - TIE[1] / 2 + 0.5, yb - 1, z + 1, xs + TIE[1] / 2 - 0.5, Y_BACK + 1, z + 1 + TIE[1]))
    if box_only:
        adds, cuts = [], []
    tray = tray + (union(adds) ^ cavity)
    # DC jack (left wall) and Luer bulkhead (right wall)
    wx, y, z = DC_JACK
    cuts.append(cyl_x(y, z, -W / 2 - 1, -W / 2 + WALL + 1, DC_HOLE_D / 2))
    wx, y, z = LUER
    cuts.append(cyl_x(y, z, W / 2 - WALL - 1, W / 2 + 1, LUER_HOLE_D / 2))
    # exhaust vents in the bottom, under the valve
    for i in range(5):
        x = -34 + i * 5
        cuts.append(box(x, -2, -1, x + 2.2, 18, WALL + 1))
    tray = tray - union(cuts)
    # strap rails: flat strips on the back, one strap loop each. The case screws pass
    # through them, so they need no fasteners of their own, and the tray's back stays flat.
    rails = {}
    back = body_xz(0, Y_BACK - 0.01, Y_BACK + RAIL_T)
    for side, name in ((-1, "strap_rail_left"), (1, "strap_rail_right")):
        x0, x1 = sorted((side * W / 2, side * (W / 2 - RAIL_W)))
        xc = (x0 + x1) / 2
        z0 = H / 2 - STRAP_W / 2 - 3
        strip = box(x0, Y_BACK, 0, x1, Y_BACK + RAIL_T, H) ^ back
        loop = box(xc - 4, Y_BACK + RAIL_T - 0.5, z0, xc + 4, Y_BACK + RAIL_T + STRAP_GAP + 2.5, z0 + STRAP_W + 6) \
            - box(xc - 5, Y_BACK + RAIL_T, z0 + 3, xc + 5, Y_BACK + RAIL_T + STRAP_GAP, z0 + STRAP_W + 3)
        part = strip + loop
        for x, z in SCREWS:
            part = part - cyl_y(x, z, Y_BACK - 1, Y_BACK + RAIL_T + 1, SCREW_R)
            part = part - cyl_y(x, z, Y_BACK + RAIL_T - HEAD_DEPTH, Y_BACK + RAIL_T + 1, HEAD_R)
        rails[name] = part

    # ---------------- small parts
    caps = {}
    for name, z in (("power_cap", BTN_Z_POWER), ("inflate_cap", BTN_Z_INFLATE)):
        y_front = Y_FRONT - CAP_PROUD
        y_back_of_face = y_face_in + (1.0 if name == "power_cap" else 0.0)  # behind the bezel flange
        k = (CAP_FLANGE_D - CAP_D) / 2           # 45 deg step from the head out to the flange (prints without support)
        head = cyl_y(BTN_X, z, y_front, y_back_of_face - k, CAP_D / 2)             + cone_y(BTN_X, z, y_back_of_face - k - 0.01, y_back_of_face, CAP_D / 2, CAP_FLANGE_D / 2)
        flange = cyl_y(BTN_X, z, y_back_of_face, y_back_of_face + 1.0, CAP_FLANGE_D / 2)
        stem = cyl_y(BTN_X, z, y_back_of_face + 1.0, y_act - 0.5, 2.0)
        caps[name] = head + flange + stem
    bezel = cyl_y(BTN_X, BTN_Z_POWER, Y_FRONT, y_face_in, BEZEL_D / 2) \
        + cyl_y(BTN_X, BTN_Z_POWER, y_face_in, y_ring0, BEZEL_FLANGE_D / 2) \
        - cyl_y(BTN_X, BTN_Z_POWER, Y_FRONT - 1, y_ring0 + 1, BEZEL_ID / 2)         - cone_y(BTN_X, BTN_Z_POWER, y_ring0 - (CAP_FLANGE_D - BEZEL_ID) / 2 - 0.3, y_ring0 + 0.01,
                 BEZEL_ID / 2, CAP_FLANGE_D / 2 + 0.31)
    # the inflate cap's flange sits right behind the face; the power cap's behind the bezel flange
    printed = {"front_shell": front, "rear_tray": tray, "power_cap": caps["power_cap"],
               "inflate_cap": caps["inflate_cap"], "light_bezel": bezel, **rails}
    refs = {**board_ref(), **front_ref(), **tray_ref()}
    return printed, refs


# ---------------------------------------------------------------- fit report
MOVING = {"power_cap", "inflate_cap"}


def fit_report(printed, refs):
    """Every pair of solids that overlap by more than a sliver. Plug keep-outs and the
    button caps may overlap nothing; parts may not overlap each other or the shells."""
    names = list(printed) + list(refs)
    solids = {**printed, **refs}
    problems = []
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if a in printed and b in printed and {a, b} <= {"front_shell", "rear_tray"}:
                continue
            v = (solids[a] ^ solids[b]).volume()
            if v > 0.5:
                problems.append((v, a, b))
    # every reference part must sit inside the case
    inside = body_xz(0, Y_FRONT - 2, Y_BACK)
    for n, s in refs.items():
        out = s.volume() - (s ^ inside).volume()
        if n not in ("dc_jack_body",) and out > 0.5:
            problems.append((out, n, "outside the case"))
    # nothing may open through the back wall under a strap rail (a cable-tie knot there
    # would lift the rail); only the two screw holes are allowed
    tray = printed["rear_tray"]
    for name in ("strap_rail_left", "strap_rail_right"):
        x0, _, z0, x1, _, z1 = printed[name].bounding_box()
        wall = box(x0, Y_BACK - BACK, z0, x1, Y_BACK, z1) ^ body_xz(0, Y_BACK - BACK, Y_BACK)
        holes = 2 * np.pi * SCREW_R ** 2 * BACK
        missing = wall.volume() - (wall ^ tray).volume() - holes
        if missing > 1.0:
            problems.append((missing, "rear_tray back wall", f"opening under {name}"))
    return sorted(problems, reverse=True)


# ---------------------------------------------------------------- export (same as pebble.py)
def to_trimesh(m):
    mesh = m.to_mesh()
    tris = np.asarray(mesh.tri_verts).copy()
    remap = np.arange(len(mesh.vert_properties))
    remap[np.asarray(mesh.merge_from_vert, dtype=int)] = np.asarray(mesh.merge_to_vert, dtype=int)
    tm = trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3], remap[tris], process=False)
    tm.merge_vertices()
    tm.update_faces(tm.nondegenerate_faces())
    tm.update_faces(tm.unique_faces())
    tm.remove_unreferenced_vertices()
    return tm


def to_rhino(tm, dx=0.0, dy=0.0, dz=0.0):
    rm = rhino3dm.Mesh()
    for x, y, z in tm.vertices:
        rm.Vertices.Add(float(x + dx), float(y + dy), float(z + dz))
    for a, b, c in tm.faces:
        rm.Faces.AddFace(int(a), int(b), int(c))
    rm.Normals.ComputeNormals()
    rm.Compact()
    return rm


# Print orientation: rotation about X (degrees) that puts each part's widest flat face
# on the bed. +90 turns the front (-Y) face down, -90 turns the back (+Y) face down.
PRINT_POSE = {"front_shell": 90, "power_cap": 90, "inflate_cap": 90, "light_bezel": -90,
              "rear_tray": -90, "strap_rail_left": 90, "strap_rail_right": 90}
PLATES = [("plate_1_front", ["front_shell", "power_cap", "inflate_cap", "light_bezel"]),
          ("plate_2_back", ["rear_tray", "strap_rail_left", "strap_rail_right"])]


def print_pose(tm, rx):
    t = tm.copy()
    t.apply_transform(trimesh.transformations.rotation_matrix(np.radians(rx), (1, 0, 0)))
    t.apply_translation(-t.bounds[0])          # lowest corner at the origin, flat on Z = 0
    return t


def bed_contact(t):
    """Area (mm2) of downward faces lying on Z = 0."""
    down = t.face_normals[:, 2] < -0.99
    return t.area_faces[down & (t.triangles_center[:, 2] < 0.05)].sum()


def layout_plate(meshes, names):
    """Big part in the corner, small parts in rows beside it. Checks that the plate fits
    the bed and that every part lies on its largest downward face."""
    placed = {}
    big = print_pose(meshes[names[0]], PRINT_POSE[names[0]])
    placed[names[0]] = big
    x0 = big.bounds[1][0] + GAP
    x, y, row_h = x0, 0.0, 0.0
    for n in names[1:]:
        t = print_pose(meshes[n], PRINT_POSE[n])
        w, d = t.bounds[1][0], t.bounds[1][1]
        if x + w > BED[0]:
            x, y, row_h = x0, y + row_h + GAP, 0.0
        t.apply_translation((x, y, 0))
        placed[n] = t
        x += w + GAP
        row_h = max(row_h, d)
    # centre the whole group on the bed
    lo = np.min([t.bounds[0] for t in placed.values()], axis=0)
    hi = np.max([t.bounds[1] for t in placed.values()], axis=0)
    shift = ((BED[0] - (hi[0] - lo[0])) / 2 - lo[0], (BED[1] - (hi[1] - lo[1])) / 2 - lo[1], 0)
    for t in placed.values():
        t.apply_translation(shift)
    for n, t in placed.items():
        lo, hi = t.bounds
        assert lo[0] >= BED_MARGIN and lo[1] >= BED_MARGIN and hi[0] <= BED[0] - BED_MARGIN             and hi[1] <= BED[1] - BED_MARGIN, f"{n} is closer than {BED_MARGIN:.0f} mm to the bed edge"
        # compare with the best of the six axis-aligned poses
        best = 0.0
        for rx, ry in ((0, 0), (90, 0), (-90, 0), (180, 0), (0, 90), (0, -90)):
            u = meshes[n].copy()
            u.apply_transform(trimesh.transformations.euler_matrix(np.radians(rx), np.radians(ry), 0))
            u.apply_translation((0, 0, -u.bounds[0][2]))
            best = max(best, bed_contact(u))
        assert bed_contact(t) >= 0.99 * best, f"{n}: {bed_contact(t):.0f} mm2 on the bed, best pose has {best:.0f}"
    return placed


def write_rhino(meshes, refs, plates):
    model = rhino3dm.File3dm()
    model.Settings.ModelUnitSystem = rhino3dm.UnitSystem.Millimeters

    def layer(name, rgb):
        lay = rhino3dm.Layer()
        lay.Name = name
        lay.Color = (*rgb, 255)
        return model.Layers.Add(lay)

    assembled = layer("ASSEMBLED", (60, 60, 60))
    reference = layer("REFERENCE - do not print", (178, 184, 190))

    def add(tm, name, idx, dx=0.0, dy=0.0):
        attr = rhino3dm.ObjectAttributes()
        attr.LayerIndex = idx
        attr.Name = name
        model.Objects.AddMesh(to_rhino(tm, dx, dy), attr)

    for name, tm in meshes.items():
        add(tm, name, assembled)
    for name, tm in refs.items():
        add(tm, name, reference)
    # each plate on its own layer, to the right of the assembly, inside its bed outline
    x = 120.0
    for plate, placed in plates.items():
        idx = layer(f"PRINT - {plate}", (47, 165, 138))
        for name, t in placed.items():
            add(t, f"{name} (print)", idx, dx=x)
        pl = rhino3dm.Polyline(5)
        for px, py in ((0, 0), (BED[0], 0), (BED[0], BED[1]), (0, BED[1]), (0, 0)):
            pl.Add(x + px, py, 0)
        attr = rhino3dm.ObjectAttributes()
        attr.LayerIndex = idx
        attr.Name = f"bed {BED[0]:.0f} x {BED[1]:.0f} mm"
        model.Objects.AddCurve(pl.ToPolylineCurve(), attr)
        x += BED[0] + 40
    model.Write(str(RHINO_FILE), 7)


def main():
    printed, refs = build()
    printed = {k: v.simplify(0.005) for k, v in printed.items()}
    meshes = {k: to_trimesh(v) for k, v in printed.items()}
    for name, tm in meshes.items():
        tm.export(OUT / f"{name}.stl")
        tm.export(OUT / f"{name}.3mf")
        lo, hi = tm.bounds
        print(f"{name:12s} {hi[0]-lo[0]:6.1f} x {hi[1]-lo[1]:5.1f} x {hi[2]-lo[2]:6.1f} mm  "
              f"watertight={tm.is_watertight}  vol={tm.volume/1000:.1f} cm3")
    ref_meshes = {k: to_trimesh(v) for k, v in refs.items()}
    plates = {}
    for plate, names in PLATES:
        placed = layout_plate(meshes, names)
        plates[plate] = placed
        trimesh.Scene(dict(placed)).export(OUT / f"{plate}.3mf")
        print(f"{plate}: {', '.join(names)} -> fits {BED[0]:.0f} x {BED[1]:.0f} mm, each part on its widest face")
    write_rhino(meshes, ref_meshes, plates)
    print("wrote", RHINO_FILE.name)
    # first test print: the box without the holders inside
    box, _ = build(box_only=True)
    box_meshes = {**meshes, "rear_tray": to_trimesh(box["rear_tray"].simplify(0.005))}
    box_meshes["rear_tray"].export(OUT / "rear_tray_box_only.stl")
    placed = layout_plate(box_meshes, dict(PLATES)["plate_2_back"])
    trimesh.Scene(dict(placed)).export(OUT / "plate_2_back_box_only.3mf")
    print(f"plate_2_back_box_only: tray without the inside holders, watertight={box_meshes['rear_tray'].is_watertight}")
    problems = fit_report(printed, refs)
    print("\nFit report:", "no overlaps" if not problems else f"{len(problems)} overlap(s)")
    for v, a, b in problems:
        print(f"  {v:8.1f} mm3  {a}  x  {b}")
    return meshes, ref_meshes, problems


if __name__ == "__main__":
    main()
