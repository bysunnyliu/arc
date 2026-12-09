// Builds the Arc controller Phygital project from fit/layout.json and validates it
// with the repo's own engine. Usage: node build_project.mjs <repoRoot> <layout.json> <outDir>
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
setTimeout(() => { console.error('TIMEOUT'); process.exit(2); }, 60000);

const [root, layoutPath, outDir] = process.argv.slice(2);
const imp = p => import(pathToFileURL(path.join(root, p)).href);
const { validateState, checks } = await imp('src/engine.js');
const { connectionCsv, connectionIssues, activeConnections } = await imp('src/connections.js');
const { Euler, Matrix4 } = await import(pathToFileURL(path.join(root, 'node_modules/three/build/three.module.js')).href);

const L = JSON.parse(fs.readFileSync(layoutPath, 'utf8'));
const comp = Object.fromEntries(L.components.map(c => [c.id, c]));

// ---- coordinate mapping (documented in WIRING.md) ----------------------------------
// Blender layout (cm): X right, Y depth (-Y = front/screen), Z up, table Z=0.
// Phygital (mm): X width, Y up (floor Y=0), Z depth; the app's "front" camera sits at -Z,
// so device front = -Z. Proper rotation (det +1) that keeps the device's right side on
// the right in Phygital's front view:  X_p = -10·X_b,  Y_p = 10·Z_b,  Z_p = 10·Y_b.
const r1 = v => Math.round(v * 10) / 10;
const pos = ([x, y, z]) => [r1(-10 * x), r1(10 * z), r1(10 * y)];
const dim = ([sx, sy, sz]) => [r1(10 * sx), r1(10 * sz), r1(10 * sy)];

// CrowPanel GLB local axes: X = 81 mm long edge (antenna end at -X), +Y = display face, Z = 54 mm.
// Target: antenna at top (+Y_p), display toward front (-Z_p).
const m = new Matrix4().set(0, 0, 1, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 1);
const eul = new Euler().setFromRotationMatrix(m, 'XYZ');
const crowRot = [eul.x, eul.y, eul.z].map(a => Math.round(a * 180 / Math.PI * 1000) / 1000).map(a => Object.is(a, -0) ? 0 : a);

const CONF = { cad: 'manufacturer', datasheet: 'listing', measured: 'sourced', estimate: 'estimate' };
const conf = ev => CONF[(ev || 'estimate').split(' ')[0]] || 'estimate';
const P = (id, label, signal, group, anchor, rail) => ({ id, label, signal, group, anchor, rail });

const parts = [];
const instances = [];
const custom = (p, center, dims, rotation = [0, 0, 0]) => {
  parts.push({ links: [], purchaseLinks: [], procurementLinks: [], procurementLabel: 'Buy', ...p });
  instances.push({ id: p.id, position: pos(center), rotation, dimensions: dims });
};

// ---- CrowPanel ESP32 3.5" HMI (OWNED) — custom part; no CAD in the Phygital catalog --------
// Elecrow outline drawing: board 101.5 × 59.5 mm, 4 × Ø3.2 holes on 94.5 × 52.5 mm. Thickness estimated.
// Portrait: landscape-left edge (USB-C) at the bottom, so J10/J6/J7 (landscape top edge) face the left (button column).
const CP35 = 'custom-crowpanel-35';
custom({
  id: CP35, name: 'Elecrow CrowPanel ESP32 3.5" HMI (ESP32-WROVER-B, DIS05035H) · owned', short: 'CrowPanel 3.5" · owned',
  dimensions: [59.5, 101.5, 12], owned: true, kind: 'screen', color: '#1b1e20', confidence: 'listing',
  dimensionNote: 'Elecrow outline drawing: 101.5 × 59.5 mm board, 4 × Ø3.2 mounting holes on 94.5 × 52.5 mm. Active area 48.96 × 73.44 mm. Thickness incl. connectors (~12 mm) is an estimate — measure. Does NOT fit the v1 enclosure corners (designed for the 2.8"): enclosure v2 needed.',
  interface: 'ESP32-WROVER-B · Wi-Fi + BLE · 480×320 ILI9488 SPI TFT · resistive touch · LiPo charger · USB-C (CH340 serial)',
  summary: 'Screen + main controller in one, powered with 5 V through its USB-C. BLE central for the pebbles. Its battery charger (J5) is unused in the wall-power build.',
  placement: 'Portrait behind the front panel window, USB-C edge down; ESP32 antenna end at the top — keep ~10 mm clear behind it.',
  electrical: 'Free I/O: J6 I2C (IO21 SCL, IO22 SDA), J7 GPIO_D (IO25, IO32). J8 SPK has an on-board amplifier (IO26). J10 UART0 = USB serial, leave free. Board v2.0 vs v2.2 swaps TFT MISO / touch CS (12 ↔ 33) — code only.',
  links: [['Elecrow wiki', 'https://elecrow.com/wiki/esp32-display-352727-intelligent-touch-screen-wi-fi26ble-320480-hmi-display.html']],
  ports: [P('bat-pos', 'J5 · BAT + (unused)', 'power', 'J5 BAT (PH2.0-2P)', [-0.6, -1, 1], 'cell'), P('bat-neg', 'J5 · BAT − (unused)', 'ground', 'J5 BAT (PH2.0-2P)', [-0.4, -1, 1], '0'),
          P('j6-scl', 'J6 · IO21 SCL', 'scl', 'J6 I2C (HY2.0-4P)', [-1, 0.3, 1], '3.3'), P('j6-sda', 'J6 · IO22 SDA', 'sda', 'J6 I2C (HY2.0-4P)', [-1, 0.25, 1], '3.3'),
          P('j6-3v3', 'J6 · 3V3', 'power', 'J6 I2C (HY2.0-4P)', [-1, 0.2, 1], '3.3'), P('j6-gnd', 'J6 · GND', 'ground', 'J6 I2C (HY2.0-4P)', [-1, 0.15, 1], '0'),
          P('j7-io25', 'J7 · IO25', 'gpio', 'J7 GPIO_D (HY2.0-4P)', [-1, -0.2, 1], '3.3'), P('j7-io32', 'J7 · IO32 (RTC, wake)', 'gpio', 'J7 GPIO_D (HY2.0-4P)', [-1, -0.25, 1], '3.3'),
          P('j7-3v3', 'J7 · 3V3 (unused)', 'power', 'J7 GPIO_D (HY2.0-4P)', [-1, -0.3, 1], '3.3'), P('j7-gnd', 'J7 · GND', 'ground', 'J7 GPIO_D (HY2.0-4P)', [-1, -0.35, 1], '0'),
          P('j8-p', 'J8 · SPK VOP+', 'motor', 'J8 SPK (PH2.0-2P)', [0.6, -1, 1], 'unknown'), P('j8-n', 'J8 · SPK VON−', 'motor', 'J8 SPK (PH2.0-2P)', [0.8, -1, 1], 'unknown'),
          P('usb', 'USB-C · 5 V in / program', 'power', 'USB-C', [0, -1, 0.5], '5')]
}, [2.47, -1.12, 5.55], [59.5, 101.5, 12]);

// ---- custom parts from layout.json ---------------------------------------------------
const gx = comp.gpio_expander;
const qt = (prefix, grp, ax) => [P(prefix + 'sda', 'SDA', 'sda', grp, [ax, 0, 1], '3.3'), P(prefix + 'scl', 'SCL', 'scl', grp, [ax, 0.2, 1], '3.3'),
  P(prefix + 'vcc', '3.3 V', 'power', grp, [ax, 0.4, 1], '3.3'), P(prefix + 'gnd', 'GND', 'ground', grp, [ax, 0.6, 1], '0')];
custom({
  id: 'custom-mcp23017', name: 'MCP23017 I²C GPIO expander module (0x20, dual 3.3/5 V)', short: 'MCP23017 expander · in cart',
  dimensions: dim(gx.size), owned: false, kind: 'board', color: '#1f6f8b', confidence: conf(gx.evidence),
  dimensionNote: 'Envelope estimate until a specific breakout is chosen.',
  interface: 'I²C 0x20 · 16 push-pull GPIO · two 4-pin I²C connectors (pass-through)',
  summary: 'Adds inputs/outputs: the CrowPanel 3.5 only exposes two free GPIO (IO25, IO32) plus I²C. Generic dual-voltage module, header pins pre-soldered. A pressure sensor can be added later on the same I²C bus.',
  placement: 'Behind the CrowPanel, centred.',
  electrical: 'Chosen over PCF8574: MCP23017 pins power up as high-Z inputs, so the 100 k gate pull-downs keep pump and valve OFF at boot. CrowPanel J6 is HY2.0-4P: use the included Crowtail→DuPont cable onto soldered header pins.',
  ports: [...qt('in-', 'I²C in (from CrowPanel J6)', -1), ...qt('out-', 'I²C out (to MPRLS)', 1),
          P('gpa0', 'GPA0 · inflate button in', 'gpio', 'GPIO', [0, -1, -0.6], '3.3'), P('gpa1', 'GPA1 · pump gate', 'gpio', 'GPIO', [0, -1, -0.2], '3.3'),
          P('gpa2', 'GPA2 · valve gate', 'gpio', 'GPIO', [0, -1, 0.2], '3.3'), P('gpa3', 'GPA3 · spare', 'gpio', 'GPIO', [0, -1, 0.6], '3.3'),
          P('gnd2', 'GND (button / logic return)', 'ground', 'GPIO', [0.4, -1, 0.8], '0')]
}, gx.center, dim(gx.size));

const pu = comp.pump;
const pumpTop = pu.center[2] + pu.length / 2, pumpBot = pu.nozzle.center[2] - pu.nozzle.length / 2;
const pumpCenter = [pu.center[0], pu.center[1], (pumpTop + pumpBot) / 2];
const pumpDims = [r1(10 * pu.diameter), r1(10 * (pumpTop - pumpBot)), r1(10 * pu.diameter)];
custom({
  id: 'custom-pump-6v', name: 'Micro air pump DC 6 V (owned, 2 pcs)', short: 'Air pump 6 V · owned',
  dimensions: pumpDims, owned: true, kind: 'motor', color: '#b8bcc2', confidence: conf(pu.evidence),
  dimensionNote: 'User-measured: body 2.2 × 1 in (56 × 25.4 mm) + 0.2 in (5 mm) nozzle. Envelope includes the nozzle (pointing down).',
  interface: 'DC 6 V diaphragm pump · run from the 5 V rail (~80 % flow, to verify)',
  summary: 'Inflates the knee cushion through the 3-way valve.',
  placement: 'Upright in the left column behind the button PCB; nozzle down.',
  electrical: 'Switched by the owned IRF520 module (gate driven at 5 V). Kit diode soldered across the leads (stripe to +). Measure start/stall current at 5 V.',
  ports: [P('pos', 'Motor + (red)', 'motor', 'Pump leads', [0, 1, 0], '5'), P('neg', 'Motor − (black)', 'motor', 'Pump leads', [0.3, 1, 0], '5')]
}, pumpCenter, pumpDims);

const va = comp.valve;
custom({
  id: 'custom-valve-3way', name: 'uxcell 2-position 3-way solenoid valve 12 V 0.2 A (FA0520E) · owned', short: '3-way valve 12 V · owned',
  dimensions: dim(va.size), owned: true, kind: 'motor', color: '#2b2b2b', confidence: 'estimate',
  dimensionNote: 'Body envelope estimated; ports measured by user: 3.5 mm OD barbs (fit 3 mm ID tube).',
  interface: '2/3 valve · P (pump), A (cushion), R (exhaust) · 12 V coil',
  summary: 'Unpowered: pump → cushion, exhaust closed (holds air through power loss). Powered: cushion → exhaust (controlled deflate only). Owned valve kept: powered from a small MT3608 12 V boost instead of buying a 6 V valve.',
  placement: 'Left column, beside the pump; P and A barbs down, R up.',
  electrical: 'Coil 12 V / 0.2 A from the MT3608, switched by the second IRF520 module. Kit diode across the coil. Confirm which port pair connects unpowered (blow test) before plumbing.',
  ports: [P('pos', 'Coil +', 'motor', 'Coil leads', [0, 1, 0], '12'), P('neg', 'Coil −', 'motor', 'Coil leads', [0.3, 1, 0], '12')]
}, va.center, dim(va.size));

custom({
  id: 'custom-mt3608', name: 'MT3608 adjustable boost module, set to 12 V (valve supply)', short: '12 V boost MT3608 · in cart',
  dimensions: [37, 17, 6], owned: false, kind: 'board', color: '#1f4e9c', confidence: 'listing',
  dimensionNote: 'Common MT3608 module ≈ 37 × 17 × 6 mm (listing; varies by seller).',
  interface: '2–24 V in → adjustable out (pot) · ~2 A switch',
  summary: 'Lets you keep the owned 12 V valve. Fed from the 5 V bus.',
  placement: 'Behind the CrowPanel, upper-left, above the 5 V boost.',
  electrical: 'Turn the pot to 12.0 V with a multimeter BEFORE connecting the valve (modules ship at random voltages). Valve draw ≈ 0.5 A from the 5 V rail while deflating.',
  ports: [P('in-pos', 'IN+ (5 V)', 'power', 'Input', [-1, 0.3, 0], '5'), P('in-neg', 'IN−', 'ground', 'Input', [-1, -0.3, 0], '0'),
          P('out-pos', 'OUT+ (12 V)', 'power', 'Output', [1, 0.3, 0], '12'), P('out-neg', 'OUT−', 'ground', 'Output', [1, -0.3, 0], '0')]
}, [-0.25, -0.1, 7.5], [37, 17, 6]);

// Logic board (to build) + 2 × IRF520 modules (owned) replace the MOSFET driver board.
custom({
  id: 'custom-logic-board', name: 'Logic board: 74AHCT125 + 100 k pull-downs + 330 Ω + 1000 µF (perfboard)', short: 'Logic board · to build (74AHCT125N in cart)',
  dimensions: [22, 22, 6], owned: false, kind: 'board', color: '#3d6b35', confidence: 'estimate',
  dimensionNote: 'Planning envelope, behind the battery, bottom-right.',
  interface: '5 V in · 3 × 3.3 V → 5 V buffered outputs (pump gate, valve gate, LED data)',
  summary: 'Also the 5 V distribution point (screw terminals or a header block). Lifts the MCP23017 gate signals to 5 V so your IRF520 modules switch properly, and level-shifts the NeoPixel data. Resistors from your Elegoo kit.',
  placement: 'Behind the CrowPanel, bottom-right, above the cushion tube.',
  electrical: '74AHCT125 powered from the 5 V rail; OE pins to GND. 100 k pull-downs on the two gate inputs keep pump/valve OFF while the MCP23017 is high-Z at boot. 330 Ω in series with the LED data; 1000 µF across the ring supply.',
  ports: [P('v5-in', '5 V in (from DC jack via PTC)', 'power', '5 V input', [-1, 1, 0], '5'), P('gnd', 'GND', 'ground', '5 V input', [-1, 0.8, 0], '0'),
          P('in-pump', 'Pump in (3.3 V)', 'gpio', 'Logic in', [-1, 0, 0], '3.3'), P('in-valve', 'Valve in (3.3 V)', 'gpio', 'Logic in', [-1, -0.2, 0], '3.3'),
          P('din-in', 'LED data in (3.3 V)', 'gpio', 'Logic in', [-1, -0.4, 0], '3.3'), P('gnd-logic', 'Logic GND', 'ground', 'Logic in', [-1, -0.6, 0], '0'),
          P('sig-pump', 'Pump SIG out (5 V)', 'gpio', 'Outputs', [1, 0.6, 0], '5'), P('sig-valve', 'Valve SIG out (5 V)', 'gpio', 'Outputs', [1, 0.4, 0], '5'),
          P('sig-gnd', 'GND to modules', 'ground', 'Outputs', [1, 0.2, 0], '0'),
          P('v5-cp', '5 V out → CrowPanel (USB-C pigtail)', 'power', '5 V distribution', [-0.4, 1, 0], '5'), P('gnd-cp', 'GND → CrowPanel', 'ground', '5 V distribution', [-0.2, 1, 0], '0'),
          P('v5-pump', '5 V out → pump module VIN', 'power', '5 V distribution', [0, 1, 0], '5'), P('gnd-pump', 'GND → pump module', 'ground', '5 V distribution', [0.2, 1, 0], '0'),
          P('v5-mt', '5 V out → MT3608 IN+', 'power', '5 V distribution', [0.4, 1, 0], '5'), P('gnd-mt', 'GND → MT3608 IN−', 'ground', '5 V distribution', [0.6, 1, 0], '0'),
          P('led-5v', 'LED ring 5 V', 'power', 'LED output', [1, -0.5, 0], '5'), P('led-gnd', 'LED ring GND', 'ground', 'LED output', [1, -0.7, 0], '0'),
          P('din-out', 'LED data out (5 V)', 'gpio', 'LED output', [1, -0.9, 0], '5')]
}, comp.driver_board.center, dim(comp.driver_board.size));

for (const [key, label, x, rail] of [['pump', 'pump', 0.45, '5'], ['valve', 'valve', 3.8, '12']]) {
  custom({
    id: 'custom-irf520-' + key, name: `IRF520 MOSFET driver module (${label}) · owned`, short: `IRF520 · ${label} · owned`,
    dimensions: [33, 24, 13], owned: true, kind: 'board', color: '#7a1f2b', confidence: 'estimate',
    dimensionNote: 'Common IRF520 module ≈ 33 × 24 mm board; ~13 mm tall with the TO-220 and screw terminals (estimate — measure yours).',
    interface: 'SIG / VCC / GND header · screw terminals VIN, GND (load supply) and V+, V− (load)',
    summary: `Switches the ${label} on its low side. Uses the modules you own instead of buying logic-level MOSFETs.`,
    placement: 'Upper area, behind the CrowPanel — NOTE: close to the ESP32 antenna end; re-place in enclosure v2.',
    electrical: `IRF520 is not logic-level: its gate is driven at 5 V from the 74AHCT125 (never straight from 3.3 V). Fine for this <1 A load; measure the voltage drop on the bench. Load supply ${rail} V. Add the kit diode across the load.`,
    ports: [P('sig', 'SIG (gate, 5 V)', 'gpio', 'Header', [-1, 0.6, 0], '5'), P('sig-gnd', 'GND (header)', 'ground', 'Header', [-1, 0.4, 0], '0'),
            P('vin', `VIN (${rail} V load supply)`, 'power', 'Screw terminal in', [-1, -0.4, 0], rail), P('gnd', 'GND (load supply)', 'ground', 'Screw terminal in', [-1, -0.6, 0], '0'),
            P('vplus', 'V+ (to load +)', 'motor', 'Screw terminal out', [1, -0.4, 0], rail), P('vminus', 'V− (to load −, switched)', 'motor', 'Screw terminal out', [1, -0.6, 0], rail)]
  }, [x, 1.3, 9.0], [33, 24, 13]);
}

const bp = comp.button_pcb;
custom({
  id: 'custom-button-pcb', name: 'Button carrier PCB (mounts both 6 × 6 mm switches)', short: 'Button PCB · Phase B',
  dimensions: dim(bp.size), owned: false, kind: 'board', color: '#2e7d32', confidence: 'estimate',
  dimensionNote: 'Mechanical carrier, envelope estimate.', interface: 'Mechanical only (switch leads wired directly)',
  summary: 'Holds both switches at identical height so both caps share the same travel and feel.',
  placement: 'Behind the front panel, left column; NeoPixel ring sits in front of it around the power switch.',
  electrical: 'No active parts.', ports: []
}, bp.center, dim(bp.size));

const lr = comp.led_ring;
const ringDims = [r1(10 * lr.outer_d), r1(10 * lr.outer_d), r1(10 * lr.thickness)];
custom({
  id: 'custom-neopixel-ring', name: 'DIYmall WS2812B RGB LED ring, 12 LEDs (5050, 5 V)', short: 'WS2812B LED ring · in cart',
  dimensions: ringDims, owned: false, kind: 'board', color: '#111111', confidence: conf(lr.evidence),
  dimensionNote: 'ID 0.9 in (22.9 mm, user); OD ~37 mm and thickness ~3.3 mm assumed — confirm OD on arrival (LEDs must sit under the Ø30–35.6 mm light pipe). Annulus — the power switch sits inside its hole, so the box check reports a false overlap.',
  interface: 'WS2812B RGB (GRB order) · 5 V · single-wire data · pads 5V, GND, DI, DO',
  summary: 'Status halo behind the light pipe around the power button. RGB only: warm white is mixed (≈ R255 G120 B30) and tuned in firmware.',
  placement: 'Directly behind the panel, concentric with the power button.',
  electrical: '5 V supply from the logic board; data from CrowPanel IO25 through the 74AHCT125 (3.3 V data is marginal for a 5 V ring). Budget up to ~60–80 mA/pixel at full white (estimate); firmware caps brightness. Your kit RGB LED is fine for bench tests, but cannot make the warm-white halo.',
  ports: [P('v5', '5V', 'power', 'Ring pads', [0, 0, 1], '5'), P('gnd', 'GND', 'ground', 'Ring pads', [0.2, 0, 1], '0'), P('din', 'Data in', 'gpio', 'Ring pads', [0.4, 0, 1], '5')]
}, lr.center, ringDims);

for (const [key, label, extra] of [['switch_power', 'power', 'Wakes the ESP32 from deep sleep (IO32 is RTC-capable).'], ['switch_inflate', 'inflate', 'Read through the MCP23017.']]) {
  const s = comp[key];
  custom({
    id: 'custom-switch-' + label, name: `6 × 6 mm tact switch (${label}) · owned (Elegoo kit)`, short: `Switch · ${label}`,
    dimensions: dim(s.size), owned: true, kind: 'other', color: '#444444', confidence: 'listing',
    dimensionNote: 'Standard 6 × 6 mm tact switch envelope incl. actuator.', interface: 'SPST momentary',
    summary: `${label === 'power' ? 'Power' : 'Inflate'} button. ${extra}`,
    placement: 'On the button PCB behind the cap stem.', electrical: 'Switch to GND; internal pull-up on the input.',
    ports: [P('a', 'Contact A (input)', 'gpio', 'Switch', [-1, 0, 0], '3.3'), P('b', 'Contact B (GND)', 'ground', 'Switch', [1, 0, 0], '0')]
  }, s.center, dim(s.size));
}

// Wall power (owned adapter) replaces the LiPo, Y-harness, Pololu boost and USB-C extension.
custom({
  id: 'custom-adapter-5v', name: 'BTF-LIGHTING 5 V 6 A 30 W power adapter (ETL listed, Class 2) · owned', short: '5 V 6 A wall adapter · owned',
  dimensions: [100, 32, 48], owned: true, kind: 'battery', color: '#2b2b2b', confidence: 'estimate',
  dimensionNote: 'Brick size estimated — it sits OUTSIDE the controller (by the outlet), so the fit check flags it as outside on purpose.',
  interface: '100–240 V AC in → 5 V DC 6 A out · 5.5 × 2.1 mm barrel plug (confirm)',
  summary: 'Powers the whole controller from the wall. No battery to charge or run flat. On a power cut the valve stays shut, so the cushion keeps its air.',
  placement: 'Plugged into the wall outlet; cable runs up to the controller hanging above the bed.',
  electrical: 'Regulated 5 V, far more current than needed (~2 A peak with the pump). Check the barrel size and centre-positive marking on the label.',
  ports: [P('plus', 'DC + (centre pin)', 'power', 'Barrel plug', [1, 0, 0], '5'), P('minus', 'DC − (sleeve)', 'ground', 'Barrel plug', [1, -0.4, 0], '0')]
}, [-14.5, 0, 8.0], [100, 32, 48]);

custom({
  id: 'custom-dc-jack', name: 'Panel-mount DC barrel jack 5.5 × 2.1 mm', short: 'DC jack · in cart',
  dimensions: [14, 12, 12], owned: false, kind: 'connector', color: '#444444', confidence: 'estimate',
  dimensionNote: 'Typical panel-mount barrel jack, nut outside the wall (estimate). Uses the left-side port opening instead of USB-C.',
  interface: '5.5 × 2.1 mm socket · solder tabs', summary: 'Where the wall adapter plugs into the controller (left side).',
  placement: 'Left wall at air-port height (the old USB-C opening, enlarged to ~8 mm).', electrical: 'Solder two wires to the tip (+) and sleeve (−) tabs.',
  ports: [P('tip', 'Tip + (from adapter)', 'power', 'Outside', [-1, 0.2, 0], '5'), P('sleeve', 'Sleeve − (from adapter)', 'ground', 'Outside', [-1, -0.2, 0], '0'),
          P('tip-out', 'Tip + tab', 'power', 'Inside', [1, 0.2, 0], '5'), P('sleeve-out', 'Sleeve − tab', 'ground', 'Inside', [1, -0.2, 0], '0')]
}, comp.usb_c_breakout.center, [14, 12, 12]);

custom({
  id: 'custom-ptc-5v', name: 'PTC resettable fuse ~2 A hold (5 V input)', short: 'PTC fuse · still to buy',
  dimensions: [8, 8, 5], owned: false, kind: 'other', color: '#c0392b', confidence: 'estimate',
  dimensionNote: 'Radial polyfuse (estimate).', interface: 'Inline on the 5 V lead',
  summary: 'Protects the thin internal wires if something shorts: the adapter could otherwise push 6 A into them.',
  placement: 'Inline on the + wire just after the DC jack.', electrical: '~2 A hold / ~4 A trip, ≥ 6 V rating. Heat-shrink it.',
  ports: [P('in', 'In (from jack +)', 'power', 'Leads', [-1, 0, 0], '5'), P('out', 'Out (to 5 V bus)', 'power', 'Leads', [1, 0, 0], '5')]
}, comp.battery_harness.center, [8, 8, 5]);

custom({
  id: 'custom-usbc-pigtail', name: 'Right-angle USB-C plug pigtail (power only) → CrowPanel', short: 'USB-C power pigtail · in cart',
  dimensions: [12, 8, 8], owned: false, kind: 'connector', color: '#555555', confidence: 'estimate',
  dimensionNote: 'Right-angle plug so the cable turns behind the board. The board edge still needs ~8 mm extra clearance — enclosure v2.',
  interface: 'USB-C male · VBUS + GND wires', summary: 'Feeds the 5 V bus into the CrowPanel, which only takes 5 V through its USB-C.',
  placement: 'CrowPanel USB-C edge (bottom), cable folded behind the board.',
  electrical: 'Power only: to program, unplug it and use a laptop cable (case open), or flash over Wi-Fi (OTA).',
  ports: [P('in-pos', '+5 V wire', 'power', 'Wires', [1, 0, 0], '5'), P('in-neg', 'GND wire', 'ground', 'Wires', [1, -0.4, 0], '0'), P('plug', 'USB-C plug', 'power', 'Plug', [-1, 0, 0], '5')]
}, [2.47, -0.1, 0.95], [12, 8, 8]);

// Optional alert buzzer: the kit's passive buzzer on the CrowPanel speaker amplifier (J8).
custom({
  id: 'custom-buzzer', name: 'Passive buzzer from the Elegoo kit (optional alert chime) · owned', short: 'Buzzer · owned · optional',
  dimensions: [12, 12, 9], owned: true, kind: 'other', color: '#222222', confidence: 'estimate',
  dimensionNote: 'Typical 12 mm passive buzzer (estimate).', interface: 'Driven by the CrowPanel speaker amplifier (J8, IO26)',
  summary: 'Optional audible alerts (e.g. turn reminders). Saves buying a speaker.', placement: 'Upper-left behind the panel; a few small holes in the shell if used.',
  electrical: 'Solder its leads to a PH2.0 2-pin pigtail for J8. Keep volume low in firmware.',
  ports: [P('a', 'Lead +', 'motor', 'Leads', [0, 0, 1], 'unknown'), P('b', 'Lead −', 'motor', 'Leads', [0.3, 0, 1], 'unknown')]
}, [-1.25, 0.1, 9.3], [12, 12, 9]);

// Luer: only the interior barb/nut portion is inside the cavity (exterior face is part of the shell).
custom({
  id: 'custom-luer-port', name: 'Nordson female Luer panel mount, 1/4-28 UNF → 1/8" (3.2 mm) barb (FTLLB230)', short: 'Luer air port · Phase B',
  dimensions: [8, 9.5, 9.5], owned: false, kind: 'connector', color: '#f2f2f2', confidence: 'listing',
  dimensionNote: 'Interior portion only (barb + nut, x = 57.5–65.5 mm). Exterior Luer face ~7 mm proud of the right wall is part of the enclosure model. Nut size estimated.',
  interface: 'Female Luer lock (cushion side) · 1/8" barb inside (3 mm ID silicone tube)',
  summary: 'Cushion connection. Twisting the tube off lets the cushion deflate manually.',
  placement: 'Right wall at air-port height.', electrical: 'Pneumatic only.',
  links: [['Nordson Luer fittings', 'https://fluid-components.nordsonmedical.com/shop/fluid-components/Luer%20Fitting/FTLLB210-J2A']],
  ports: []
}, [6.15, 0, 3.28], [8, 9.5, 9.5]);

// Pebbles: wireless, live on the leg — placed outside the controller on purpose.
for (const [side, x] of [['thigh', -1], ['shin', 1]]) {
  custom({
    id: 'custom-pebble-' + side, name: `Pebble (${side}): Seeed XIAO MG24 Sense (owned) + small LiPo`, short: `Pebble · ${side} · owned`,
    dimensions: [21, 8, 17.8], owned: true, kind: 'board', color: '#7be0a6', confidence: 'partial',
    dimensionNote: 'XIAO is 21 × 17.8 mm; height includes an estimated 100–150 mAh cell. Placed OUTSIDE the controller on purpose — it is worn on the leg, so the fit check flags it as outside.',
    interface: 'EFR32MG24 · BLE 5.3 · on-board LSM6DS3TR-C 6-axis IMU · on-board LiPo charger · mic unused',
    summary: `Wireless ${side} sensor. Advertises segment angle/motion; the CrowPanel ESP32 is the BLE central for both pebbles. No cable to the controller.`,
    placement: `On the ${side}, outer side of the leg.`, electrical: 'Cell on BAT+/BAT− pads (solder); verify charge current vs the chosen cell. Small LiPo still to buy.',
    ports: []
  }, [x * 11, 0, 2], [21, 8, 17.8]);
}

// ---- connections -------------------------------------------------------------------
const C = CP35;
const posOf = Object.fromEntries(instances.map(i => [i.id, i.position]));
const len = (a, b) => { const p = posOf[a.split(':')[0]], q = posOf[b.split(':')[0]]; return Math.round((Math.hypot(...p.map((v, i) => v - q[i])) * 1.4 + 30) / 5) * 5; };
const conns = [];
const W = (id, from, to, type, bundle, color, note) => conns.push({ id, from, to, type, bundle, length: len(from, to), color, status: 'Planned', note });
const RED = '#d32f2f', BLK = '#222222', YEL = '#f2c94c', BLU = '#2f6fdb', GRN = '#2fa58a', WHT = '#dddddd', ORG = '#f2994a', PUR = '#7a3fb8', MAG = '#a61e4d';
// Power: BTF-LIGHTING 5 V 6 A adapter (owned) → panel DC jack → PTC → 5 V bus on the logic board
W('dc-pos', 'custom-adapter-5v:plus', 'custom-dc-jack:tip', '5.5 × 2.1 mm DC barrel plug (adapter cable)', 'Wall power', RED, 'Centre-positive — confirm on the adapter label.');
W('dc-neg', 'custom-adapter-5v:minus', 'custom-dc-jack:sleeve', '5.5 × 2.1 mm DC barrel plug (adapter cable)', 'Wall power', BLK, '');
W('jack-to-ptc', 'custom-dc-jack:tip-out', 'custom-ptc-5v:in', '20 AWG', '5 V input', RED, 'Polyfuse protects the internal wiring: the adapter can deliver 6 A.');
W('ptc-to-logic', 'custom-ptc-5v:out', 'custom-logic-board:v5-in', '20 AWG', '5 V input', RED, '5 V bus: CrowPanel, LED ring, pump module, MT3608.');
W('jack-gnd-to-logic', 'custom-dc-jack:sleeve-out', 'custom-logic-board:gnd', '20 AWG', '5 V input', BLK, 'Common ground for everything.');
W('5v-to-crowpanel', 'custom-logic-board:v5-cp', 'custom-usbc-pigtail:in-pos', '22 AWG', '5 V bus', RED, 'CrowPanel can only take 5 V through its USB-C.');
W('gnd-to-crowpanel', 'custom-logic-board:gnd-cp', 'custom-usbc-pigtail:in-neg', '22 AWG', '5 V bus', BLK, '');
W('pigtail-to-cp', 'custom-usbc-pigtail:plug', C + ':usb', 'Right-angle USB-C plug', '5 V bus', WHT, 'Unplug this and plug in a laptop to program (case open), or update over Wi-Fi (OTA).');
W('5v-to-pump-mod', 'custom-logic-board:v5-pump', 'custom-irf520-pump:vin', '22 AWG', '5 V bus', RED, 'Pump load supply into the IRF520 screw terminal.');
W('gnd-to-pump-mod', 'custom-logic-board:gnd-pump', 'custom-irf520-pump:gnd', '22 AWG', '5 V bus', BLK, '');
W('5v-to-mt3608', 'custom-logic-board:v5-mt', 'custom-mt3608:in-pos', '22 AWG', '5 V bus', RED, '');
W('gnd-to-mt3608', 'custom-logic-board:gnd-mt', 'custom-mt3608:in-neg', '22 AWG', '5 V bus', BLK, '');
W('12v-to-valve-mod', 'custom-mt3608:out-pos', 'custom-irf520-valve:vin', '22 AWG', '12 V valve rail', MAG, 'Set MT3608 to 12.0 V BEFORE connecting.');
W('12v-gnd-valve-mod', 'custom-mt3608:out-neg', 'custom-irf520-valve:gnd', '22 AWG', '12 V valve rail', BLK, '');
// I²C + 3.3 V
W('i2c-scl', C + ':j6-scl', 'custom-mcp23017:in-scl', 'HY2.0-4P → DuPont (included Crowtail cable)', 'I²C bus', YEL, 'J6 IO21 = SCL. Check pin order on the silkscreen.');
W('i2c-sda', C + ':j6-sda', 'custom-mcp23017:in-sda', 'HY2.0-4P → DuPont', 'I²C bus', BLU, 'J6 IO22 = SDA.');
W('i2c-3v3', C + ':j6-3v3', 'custom-mcp23017:in-vcc', 'HY2.0-4P → DuPont', 'I²C bus', RED, 'Meter 3.3 V before connecting the breakouts.');
W('i2c-gnd', C + ':j6-gnd', 'custom-mcp23017:in-gnd', 'HY2.0-4P → DuPont', 'I²C bus', BLK, '');
// GPIO / control
W('led-data-in', C + ':j7-io25', 'custom-logic-board:din-in', 'HY2.0-4P → DuPont (2nd cable)', 'LED ring', PUR, 'IO25 = NeoPixel data (3.3 V), shifted to 5 V on the logic board.');
W('led-data-out', 'custom-logic-board:din-out', 'custom-neopixel-ring:din', '26 AWG', 'LED ring', PUR, '330 Ω series resistor (kit) on the logic board.');
W('led-5v', 'custom-logic-board:led-5v', 'custom-neopixel-ring:v5', '26 AWG', 'LED ring', RED, '1000 µF across 5 V/GND at the ring; firmware brightness cap.');
W('led-gnd', 'custom-logic-board:led-gnd', 'custom-neopixel-ring:gnd', '26 AWG', 'LED ring', BLK, '');
W('pwr-btn-sig', C + ':j7-io32', 'custom-switch-power:a', 'HY2.0-4P → DuPont (2nd cable)', 'Buttons', ORG, 'IO32 (RTC GPIO): ext0 wake from deep sleep, internal pull-up.');
W('pwr-btn-gnd', C + ':j7-gnd', 'custom-switch-power:b', 'HY2.0-4P → DuPont (2nd cable)', 'Buttons', BLK, '');
W('inf-btn-sig', 'custom-mcp23017:gpa0', 'custom-switch-inflate:a', '26 AWG', 'Buttons', ORG, 'MCP23017 GPA0 input with pull-up enabled.');
W('inf-btn-gnd', 'custom-mcp23017:gnd2', 'custom-switch-inflate:b', '26 AWG', 'Buttons', BLK, '');
W('gate-pump', 'custom-mcp23017:gpa1', 'custom-logic-board:in-pump', '26 AWG', 'Drivers', WHT, '100 k pull-down on the logic board: pump OFF at boot. On/off only.');
W('gate-valve', 'custom-mcp23017:gpa2', 'custom-logic-board:in-valve', '26 AWG', 'Drivers', WHT, '100 k pull-down: valve unpowered = holds air.');
W('logic-gnd', 'custom-mcp23017:gnd2', 'custom-logic-board:gnd-logic', '26 AWG', 'Drivers', BLK, 'Common ground between 3.3 V logic and the 5 V / 12 V power stage.');
W('sig-pump', 'custom-logic-board:sig-pump', 'custom-irf520-pump:sig', 'DuPont jumper', 'Drivers', WHT, '5 V gate drive from the 74AHCT125.');
W('sig-pump-gnd', 'custom-logic-board:sig-gnd', 'custom-irf520-pump:sig-gnd', 'DuPont jumper', 'Drivers', BLK, '');
W('sig-valve', 'custom-logic-board:sig-valve', 'custom-irf520-valve:sig', 'DuPont jumper', 'Drivers', WHT, '5 V gate drive from the 74AHCT125.');
W('sig-valve-gnd', 'custom-logic-board:sig-gnd', 'custom-irf520-valve:sig-gnd', 'DuPont jumper', 'Drivers', BLK, '');
// Loads
W('pump-pos', 'custom-irf520-pump:vplus', 'custom-pump-6v:pos', '22 AWG pair → screw terminal', 'Pump', RED, 'Kit diode across the pump leads (stripe to +).');
W('pump-neg', 'custom-irf520-pump:vminus', 'custom-pump-6v:neg', '22 AWG pair → screw terminal', 'Pump', BLK, 'Low-side switched.');
W('valve-pos', 'custom-irf520-valve:vplus', 'custom-valve-3way:pos', '22 AWG pair → screw terminal', 'Valve', MAG, 'Kit diode across the coil (stripe to +).');
W('valve-neg', 'custom-irf520-valve:vminus', 'custom-valve-3way:neg', '22 AWG pair → screw terminal', 'Valve', BLK, 'Low-side switched.');
W('buzzer-p', C + ':j8-p', 'custom-buzzer:a', 'PH2.0 2-pin pigtail', 'Buzzer (optional)', GRN, 'Optional alert chime from the on-board amplifier.');
W('buzzer-n', C + ':j8-n', 'custom-buzzer:b', 'PH2.0 2-pin pigtail', 'Buzzer (optional)', BLK, '');

// ---- assemble + validate ---------------------------------------------------------
const now = new Date('2026-11-18T18:00:00Z').toISOString();
const note = (part, text) => ({ part, text, at: now });
const state = {
  version: 1, name: 'Arc controller pod · final cart build v4', preset: 'blank',
  brief: 'Arc controller pod, v4 (final cart): wall-powered by the owned BTF-LIGHTING 5 V 6 A adapter, timed vent-then-fill inflation (no pressure sensor yet), WS2812B ring. Owned parts: CrowPanel ESP32 3.5" HMI, XIAO MG24 Sense pebbles, 6 V pump, uxcell 12 V valve (via MT3608), IRF520 modules, Elegoo kit switches/diodes/resistors/buzzer. Positions provisional until enclosure v2.',
  instances, enclosure: [131, 106.5, 45], enclosureVisible: true, lockCore: false,
  notes: [
    note(CP35, 'OWNED. Powered through its USB-C by a right-angle pigtail. Board 101.5 × 59.5 mm plus the plug does not fit the v1 enclosure: positions are provisional until enclosure v2.'),
    note('custom-adapter-5v', 'OWNED. Wall power replaces the LiPo, Y-harness, 5 V boost and USB-C extension. Power cut = device off, valve shut, cushion keeps its air. Sits outside the case on purpose.'),
    note('custom-ptc-5v', 'Keep this fuse: the adapter can push 6 A into thin internal wires if anything shorts.'),
    note('custom-irf520-pump', 'Owned IRF520 modules: gates driven at 5 V via the 74AHCT125 on the logic board.'),
    note('custom-mt3608', 'Keeps the owned 12 V valve. Set to 12.0 V before connecting the valve.'),
    note('custom-neopixel-ring', 'WS2812B (RGB): set NEO_GRB in code; warm white is mixed. Ring overlap with the power switch is a false positive (switch sits in the hole).'),
    note('custom-usbc-pigtail', 'Power-only: program with the case open or over Wi-Fi (OTA).'),
    note('custom-pebble-thigh', 'Owned XIAO MG24 Sense. Pebbles are worn on the leg — outside-enclosure warnings are expected. BLE only. They still need their own small LiPos.'),
    note('custom-valve-3way', 'NO PRESSURE SENSOR in v4: inflation is timed. Firmware does vent-then-fill (valve open a few s to empty, then pump a calibrated time) plus a hard cap on total pump time. Supervised prototype only until a ~1 psi relief valve (or the MPRLS) is added.'),
    note('custom-luer-port', 'Air path: pump nozzle → valve P; valve A → Luer barb (inside) → Hynec female Luer bulkhead → MEETOOT male Luer-to-barb → tube → cushion. Valve R = exhaust inside the case. No tee needed.')
  ],
  decisions: {
    [CP35]: 'Approve', 'custom-adapter-5v': 'Approve', 'custom-dc-jack': 'Investigate', 'custom-ptc-5v': 'Approve', 'custom-usbc-pigtail': 'Investigate',
    'custom-pump-6v': 'Approve', 'custom-valve-3way': 'Investigate', 'custom-mt3608': 'Investigate', 'custom-mcp23017': 'Investigate',
    'custom-logic-board': 'Investigate', 'custom-irf520-pump': 'Investigate', 'custom-irf520-valve': 'Investigate', 'custom-neopixel-ring': 'Investigate',
    'custom-luer-port': 'Investigate', 'custom-buzzer': 'Investigate', 'custom-pebble-thigh': 'Approve', 'custom-pebble-shin': 'Approve'
  },
  custom: parts, connections: conns,
  assumptions: { current: 200, usable: 80 }
};

for (const p of parts) if (p.name.length > 100 || p.short.length > 100) throw Error('long name: ' + p.id);
const clean = validateState(JSON.parse(JSON.stringify(state)));
const out = { ...clean, updatedAt: now };
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'arc-controller.phygital.json'), JSON.stringify(out, null, 2));
fs.writeFileSync(path.join(outDir, 'arc-controller-cables.csv'), connectionCsv(clean));
// round trip
const again = validateState(JSON.parse(fs.readFileSync(path.join(outDir, 'arc-controller.phygital.json'), 'utf8')));
console.log('ROUNDTRIP equal instances/connections/custom:',
  JSON.stringify(again.instances) === JSON.stringify(clean.instances), JSON.stringify(again.connections) === JSON.stringify(clean.connections), again.custom.length === clean.custom.length);
console.log('instances', clean.instances.length, 'custom', clean.custom.length, 'connections', clean.connections.length);
const res = checks(clean);
const by = {};
for (const c of res) (by[c.level] ||= []).push(`[${c.type}] ${c.title}`);
for (const [k, v] of Object.entries(by)) console.log(`CHECKS ${k} (${v.length}):\n  ` + v.join('\n  '));
let hard = 0;
for (const c of activeConnections(clean)) {
  const iss = connectionIssues(clean, c).filter(x => !/Planned wiring|unverified|Unassigned|Cable is short/.test(x));
  if (iss.length) { hard++; console.log('CONN', c.id, '→', iss.join(' | ')); }
}
console.log('connections with non-routine issues:', hard);
process.exit(0);
