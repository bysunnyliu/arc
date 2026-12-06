/* Link to the knee sleeve (Arduino UNO, airhold1116.ino) over USB with Web Serial.
   Without a sleeve, a simulated one keeps the screens alive. */
(function (ARC) {
  // Movement rule, same as the sketch (MOVE_THRESHOLD_DEG / MOVE_HOLD_MS):
  // the knee angle must change by more than moveDeg and stay changed for moveHoldS.
  // Defaults 8 deg / 2 s; adjustable on Clinician -> Research data for calibration.
  ARC.MOVE_DEFAULTS = { moveDeg: 8, moveHoldS: 2 };
  const moveRule = () => {
    const s = ARC.store.get();
    return { deg: s.moveDeg ?? ARC.MOVE_DEFAULTS.moveDeg, holdMs: (s.moveHoldS ?? ARC.MOVE_DEFAULTS.moveHoldS) * 1000 };
  };
  const SETTLE_MS = 3000;      // ignore angle changes caused by the air cell

  const AIR_NAMES = { 0: 'EMPTY', 1: 'PUMP_ON', 2: 'AIR_HOLD', 3: 'DEFLATING' };

  const dev = {
    mode: 'sim',               // 'sim' | 'serial' (a real board, over USB or Bluetooth)
    transport: null,           // 'usb' | 'ble' while connected
    connected: false,
    angle: ARC.store.get().restingAngle,
    air: 'EMPTY',
    boardDemoTiming: true,     // the sketch boots in DEMO timing
    lastLineAt: 0,
    plotter: false,
    pods: { thigh: null, shin: null },   // from the boot lines: true = OK, false = NOT FOUND, null = unknown
    thigh: null,                         // latest tilt from the thigh pod (deg)
    shin: null,                          // latest tilt from the calf pod (deg)
    log: [],
    raw: [],                             // last lines exactly as the board sent them
    supported: 'serial' in navigator,
    bleSupported: 'bluetooth' in navigator,
  };

  let port = null, reader = null, writer = null;
  let bleDevice = null, bleRx = null;   // Bluetooth link (controller_crowpanel35_uno_dark_ble)
  let refAngle = null;          // angle at the last detected movement
  let outSince = 0;             // when the angle first left the band around refAngle (0 = inside)
  let airChangedAt = 0;
  const subs = new Set();
  const emit = () => subs.forEach(fn => fn());

  function pushLog(line) {
    dev.log.push(line);
    if (dev.log.length > 40) dev.log.shift();
  }

  function setAir(name) {
    if (name && name !== dev.air) {
      const was = dev.air;
      dev.air = name;
      airChangedAt = Date.now();
      stretchOnAir(was, name);
    }
  }

  /* ---------- passive stretch ----------
     A stretch is one cushion cycle: the cell fills under the calf, holds, then
     lets the air out. The sketch starts one by itself after a long still
     stretch; a carer can start one with 'i'. The app saves each cycle with the
     knee angle at the start and the angle furthest from it while the air was in. */
  const MIN_STRETCH_MS = 3000;
  let manualAt = 0;            // when the app last asked for air ('i')
  dev.stretch = null;          // { start, from, reached, manual } while the cell holds air
  function stretchOnAir(was, now) {
    const filling = now === 'PUMP_ON' || now === 'AIR_HOLD';
    const wasFilling = was === 'PUMP_ON' || was === 'AIR_HOLD';
    if (filling && !dev.stretch) {
      dev.stretch = { start: Date.now(), from: Math.round(dev.angle), reached: Math.round(dev.angle), manual: Date.now() - manualAt < 10000 };
    } else if (!filling && wasFilling && dev.stretch) {
      const x = dev.stretch;
      dev.stretch = null;
      const dur = Date.now() - x.start;
      if (dur >= MIN_STRETCH_MS) ARC.recordStretch({ t: x.start, from: x.from, reached: x.reached, dur, auto: !x.manual });
    }
  }
  // follow the knee while the air is in, whatever the source (sleeve, simulated board, sim)
  setInterval(() => {
    const x = dev.stretch;
    if (!x) return;
    const a = Math.round(dev.angle);
    if (Math.abs(a - x.from) > Math.abs(x.reached - x.from)) x.reached = a;
  }, 250);

  // Returns true when this reading counts as a movement.
  // Spread of the knee angle over the last 10 s, to see the sensor noise while the leg is still.
  const recent = [];
  dev.spread10s = function () {
    const cut = Date.now() - 10000;
    while (recent.length && recent[0].t < cut) recent.shift();
    if (recent.length < 5) return null;
    const v = recent.map(r => r.a);
    return Math.max(...v) - Math.min(...v);
  };

  function onAngle(a) {
    dev.angle = a;
    const now = Date.now();
    recent.push({ t: now, a });
    if (recent.length > 400) recent.shift();
    if (refAngle === null) { refAngle = a; return false; }
    const settling = dev.air === 'PUMP_ON' || dev.air === 'DEFLATING' || now - airChangedAt < SETTLE_MS;
    if (settling) { refAngle = a; outSince = 0; return false; }
    const rule = moveRule();
    if (Math.abs(a - refAngle) <= rule.deg) { outSince = 0; return false; } // noise or a twitch that came back
    if (!outSince) outSince = now;
    if (now - outSince < rule.holdMs) return false;                         // not held long enough yet
    outSince = 0;
    refAngle = a;
    ARC.recordMove('move', a);
    return true;
  }

  // Every reading from the real sleeve goes into the angle log.
  function logReading(extra, moved) {
    if (dev.mode !== 'serial' || dev.fake) return; // pretend-board readings are never saved
    const t = Date.now();
    ARC.angleLog.add({
      t,
      angle: dev.angle,
      air: dev.air,
      moved,
      status: ARC.status(),
      night: ARC.isNight(t),
      stage: ARC.store.get().stage,
      ...extra,
    });
  }

  /* The thigh pod (above the knee) and calf pod (below) each measure a tilt;
     knee angle = thigh tilt - shin tilt - zero. Only the sketch's plotter mode
     prints the two tilts, so the app switches the board to plotter mode ('v')
     as soon as it has booted, and back again if it ever sees text mode. */
  let vSentAt = 0;
  function wantPlotter() {
    if (dev.mode !== 'serial' || Date.now() - vSentAt < 3000) return;
    vSentAt = Date.now();
    dev.send('v');
  }

  // Lines the sketch prints:
  //   Thigh IMU 0x68: OK / NOT FOUND,  Shin IMU 0x69: OK / NOT FOUND   (at boot)
  //   knee:12.3,thigh:40.1,shin:27.8,air:20                    (plotter mode, every 50 ms)  <- used
  //   knee 12.3 deg | still 45 s | System Status: AIR_HOLD     (text mode, every 0.5 s; no tilts)
  //   Air State -> DEFLATING
  //   DEMO timing (seconds) / REAL timing (minutes)
  // Firmware versions name the hold state differently (AIR_HOLD / PUMP_OFF).
  const airName = s => (s === 'PUMP_OFF' ? 'AIR_HOLD' : s);

  function parse(line) {
    line = line.trim();
    dev.lastLineAt = Date.now();
    dev.raw.push(line);
    if (dev.raw.length > 8) dev.raw.shift();
    let m;
    if (/^knee\s*:/i.test(line)) {
      // plotter mode: knee:12.3,thigh:40.1,shin:27.8,air:20  (read every name:value pair)
      const kv = {};
      line.replace(/(\w+)\s*:\s*(-?[\d.]+)/g, (_, k, v) => { kv[k.toLowerCase()] = parseFloat(v); });
      dev.plotter = true;
      if ('thigh' in kv) dev.thigh = kv.thigh;
      if ('shin' in kv) dev.shin = kv.shin;
      if ('air' in kv) setAir(AIR_NAMES[Math.round(kv.air / 10)]);
      const moved = onAngle(kv.knee);
      logReading({ thigh: kv.thigh, shin: kv.shin }, moved);
    } else if ((m = line.match(/^knee\s+(-?[\d.]+)/i))) {
      // text mode: knee 12.3 deg | still 45 s | System Status: AIR_HOLD  (parts after the angle are optional)
      dev.plotter = false;
      const still = line.match(/still\s+(\d+)/i);
      const status = line.match(/(?:status|air)\s*:?\s*([A-Z_]{4,})/);
      if (status) setAir(airName(status[1]));
      const moved = onAngle(parseFloat(m[1]));
      logReading({ still: still ? parseInt(still[1], 10) : undefined }, moved);
      wantPlotter();
    } else if ((m = line.match(/^(Thigh|Shin) IMU[^:]*:\s*(OK|NOT FOUND)/i))) {
      dev.pods[m[1].toLowerCase()] = /OK/i.test(m[2]);
      pushLog(line);
    } else if (/text\/plotter|^i\s+(inflate|pump)/i.test(line)) {
      pushLog(line);
      wantPlotter(); // help text is the last thing printed at boot
    } else if ((m = line.match(/Air State -> (\w+)/))) {
      setAir(airName(m[1]));
      pushLog(line);
    } else if (/DEMO timing/.test(line)) {
      dev.boardDemoTiming = true; pushLog(line);
    } else if (/REAL timing/.test(line)) {
      dev.boardDemoTiming = false; pushLog(line);
    } else if (line.trim()) {
      pushLog(line);
    }
    emit();
  }

  dev.connect = async function () {
    if (!dev.supported) throw new Error('This browser cannot open USB serial ports. Use Chrome or Edge on a computer.');
    port = await navigator.serial.requestPort();
    if (bleDevice || bleWanted) cleanup();   // one board link at a time
    await port.open({ baudRate: 115200 });
    dev.mode = 'serial';
    dev.transport = 'usb';
    dev.connected = true;
    dev.boardDemoTiming = true; // opening the port restarts the UNO
    dev.plotter = false;        // ...in text mode
    dev.pods = { thigh: null, shin: null };
    dev.thigh = dev.shin = null;
    vSentAt = 0;
    refAngle = null;
    writer = port.writable.getWriter();
    emit();
    readLoop();
  };

  async function readLoop() {
    const decoder = new TextDecoderStream();
    const closed = port.readable.pipeTo(decoder.writable).catch(() => {});
    reader = decoder.readable.getReader();
    let buf = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          parse(buf.slice(0, i).replace('\r', ''));
          buf = buf.slice(i + 1);
        }
      }
    } catch (e) {
      pushLog('Read stopped: ' + e.message);
    }
    await closed;
    cleanup();
  }

  // Bluetooth: the CrowPanel sketch controller_crowpanel35_uno_dark_ble sends the same lines as
  // USB serial over the Nordic UART Service, and takes the same one-letter commands.
  const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const NUS_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';   // app -> board
  const NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';   // board -> app
  // Once the user has picked the board, the app keeps it: if the link drops (board restarted,
  // out of range) it reconnects by itself while this tab stays open, until Disconnect is pressed.
  let bleWanted = null, bleRetry = null;
  dev.reconnecting = false;

  async function bleAttach(device) {
    const timeout = new Promise((_, no) => setTimeout(() => no(new Error('Bluetooth connect timed out')), 10000));
    const server = await Promise.race([device.gatt.connect(), timeout]);
    const svc = await server.getPrimaryService(NUS);
    const tx = await svc.getCharacteristic(NUS_TX);
    const rx = await svc.getCharacteristic(NUS_RX);
    if (bleWanted !== device) { try { device.gatt.disconnect(); } catch (e) {} return; }
    bleRx = rx;
    bleDevice = device;
    dev.mode = 'serial';
    dev.transport = 'ble';
    dev.connected = true;
    dev.reconnecting = false;
    dev.plotter = false;
    dev.pods = { thigh: null, shin: null };
    dev.thigh = dev.shin = null;
    vSentAt = 0;
    refAngle = null;
    const decoder = new TextDecoder();
    let buf = '';
    tx.addEventListener('characteristicvaluechanged', e => {
      buf += decoder.decode(e.target.value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        parse(buf.slice(0, i).replace('\r', ''));
        buf = buf.slice(i + 1);
      }
      if (buf.length > 400) buf = '';
    });
    await tx.startNotifications();   // the board then sends its timing, air state and pebble lines
    emit();
  }

  function onBleLost(device) {
    if (bleDevice !== device) return;
    pushLog('Bluetooth disconnected');
    bleDevice = bleRx = null;
    cleanup(true);
    if (bleWanted === device) scheduleReconnect(device, 1);
  }

  function scheduleReconnect(device, n) {
    dev.reconnecting = true;
    emit();
    clearTimeout(bleRetry);
    bleRetry = setTimeout(async () => {
      if (bleWanted !== device) return;
      try {
        await bleAttach(device);
        if (bleDevice === device) pushLog('Bluetooth reconnected');
      } catch (e) {
        scheduleReconnect(device, n + 1);
      }
    }, Math.min(2000 * n, 15000));   // 2 s, 4 s, ... then every 15 s
  }

  dev.connectBle = async function () {
    if (!dev.bleSupported) throw new Error('This browser has no Bluetooth. Use Chrome or Edge on a computer or Android, or the Bluefy browser on iPhone.');
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [NUS] }, { namePrefix: 'arc' }], optionalServices: [NUS] });
    if (!device._arcWatch) { device._arcWatch = true; device.addEventListener('gattserverdisconnected', () => onBleLost(device)); }
    stopReconnect();
    bleWanted = device;
    try { await bleAttach(device); }
    catch (e) { bleWanted = null; throw e; }
  };

  function stopReconnect() {
    clearTimeout(bleRetry);
    bleRetry = null;
    bleWanted = null;
    dev.reconnecting = false;
  }

  // Simulated Arduino: same lines, same parser, nothing saved to the angle log.
  let fake = null;
  dev.fake = false;
  dev.connectFake = function () {
    dev.mode = 'serial';
    dev.connected = true;
    dev.fake = true;
    dev.boardDemoTiming = true;
    dev.plotter = false;
    dev.pods = { thigh: null, shin: null };
    dev.thigh = dev.shin = null;
    dev.log = [];
    vSentAt = 0;
    refAngle = null;
    emit();
    fake = ARC.FakeBoard(line => parse(line));
  };

  function cleanup(keepReconnecting) {
    if (!keepReconnecting) stopReconnect();
    if (fake) { fake.stop(); fake = null; }
    dev.fake = false;
    try { writer && writer.releaseLock(); } catch (e) {}
    port && port.close().catch(() => {});
    port = reader = writer = null;
    if (bleDevice) { const d = bleDevice; bleDevice = bleRx = null; try { d.gatt.connected && d.gatt.disconnect(); } catch (e) {} }
    dev.mode = 'sim';
    dev.transport = null;
    dev.connected = false;
    emit();
  }

  dev.disconnect = async function () {
    try { reader && await reader.cancel(); } catch (e) {}
    cleanup();
  };

  // One-letter commands understood by the sketch:
  // c re-zero · b re-arm · i inflate & hold · d deflate · t demo/real timing · v plotter · s status
  dev.send = async function (ch) {
    pushLog('> ' + ch);
    if (ch === 'i') manualAt = Date.now();
    if (fake) {
      setTimeout(() => fake && fake.receive(ch), 30);
    } else if (dev.mode === 'serial' && bleRx) {
      try { await bleRx.writeValue(new TextEncoder().encode(ch)); } catch (e) { pushLog('Could not send: ' + e.message); }
    } else if (dev.mode === 'serial' && writer) {
      await writer.write(new TextEncoder().encode(ch));
    } else {
      simCommand(ch);
    }
    emit();
  };

  /* ---------- simulated sleeve ---------- */
  function simCommand(ch) {
    if (ch === 'c') { dev.angle = 0; refAngle = 0; }
    if (ch === 'i' && dev.air !== 'PUMP_ON' && dev.air !== 'AIR_HOLD') {
      setAir('PUMP_ON');
      setTimeout(() => {
        if (dev.air !== 'PUMP_ON') return;
        setAir('AIR_HOLD'); emit();
        // demo hold, then let the air out like the sketch's max hold
        simHoldTimer = setTimeout(() => { if (dev.air === 'AIR_HOLD') simCommand('d'); emit(); }, 15000);
      }, 3000);
    }
    if (ch === 'd' && dev.air !== 'EMPTY') { clearTimeout(simHoldTimer); setAir('DEFLATING'); setTimeout(() => { setAir('EMPTY'); emit(); }, 3000); }
    if (ch === 't') dev.boardDemoTiming = !dev.boardDemoTiming;
  }
  let simHoldTimer = null;

  // Simulated: small jitter around the resting angle; the filled cushion bends the knee a little.
  let simLift = 0;
  setInterval(() => {
    if (dev.mode !== 'sim' || dev.simTarget != null) return;
    const rest = ARC.store.get().restingAngle;
    const goal = dev.air === 'PUMP_ON' || dev.air === 'AIR_HOLD' ? 20 : 0;
    simLift += (goal - simLift) * 0.35;
    dev.angle = Math.round((rest + simLift + (Math.random() - 0.5) * 1.2) * 10) / 10;
    emit();
  }, 1000);

  // For the knee check in sim mode: move the simulated knee toward a target.
  dev.simTarget = null;
  setInterval(() => {
    if (dev.mode !== 'sim' || dev.simTarget == null) return;
    const step = (dev.simTarget - dev.angle) * 0.25;
    onAngle(Math.round((dev.angle + step) * 10) / 10);
    emit();
  }, 200);

  dev.simulateMove = function () {
    ARC.recordMove('move', dev.angle + 20);
    emit();
  };

  dev._feed = parse; // for testing without a board: ARC.device._feed('knee 12.0 deg | still 3 s | System Status: EMPTY')

  dev.on = fn => subs.add(fn);
  dev.airLabel = function () {
    return { EMPTY: 'Empty', PUMP_ON: 'Filling', AIR_HOLD: 'Holding', DEFLATING: 'Letting air out' }[dev.air] || dev.air;
  };

  ARC.device = dev;
})(window.ARC);
