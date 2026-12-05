/* A pretend Arduino for demos and testing without hardware.
   It prints exactly the lines airhold1116.ino prints and answers the same
   one-letter commands, and its output goes through the same parser as a real
   board. Timings are shortened so a demo does not take minutes. */
(function (ARC) {
  const AIR_CODE = { EMPTY: 0, PUMP_ON: 1, AIR_HOLD: 2, DEFLATING: 3 };
  const BOOT_DEFLATE_MS = 6000;   // real sketch: 15 s
  const INFLATE_MS = 5000;        // real sketch: 30 s
  const DEFLATE_MS = 4000;        // real sketch: 15 s
  const HOLD_MS = 15000;          // real sketch: 30 s demo / 20 min real

  function FakeBoard(print) {
    const b = {
      thighTilt: 38, shinTilt: 38 - 26 - 14, kneeZero: 26,
      angle: 14, target: 14,
      plotter: false, demoTiming: true,
      air: 'DEFLATING', airStart: Date.now(),
      lastMoveAngle: 14, lastMoveMs: Date.now(),
      nextMoveAt: Date.now() + 12000, moveBackAt: 0,
      timers: [],
    };

    const enterAir = s => {
      b.air = s; b.airStart = Date.now();
      if (!b.plotter) print('Air State -> ' + (s === 'AIR_HOLD' ? 'AIR_HOLD' : s));
    };

    // boot, like setup(), after the short reset delay a real UNO has
    let lastText = 0;
    let tick = null;
    const boot = setTimeout(() => {
      print('');
      print('Booting Knee Sleeve v3.4 [Enhanced Air Hold]');
      print('Thigh IMU 0x68: OK');
      print('Shin IMU 0x69: OK');
      enterAir('DEFLATING');
      print('Venting after boot reset (15 s). Keep leg straight.');
      print('i inflate & hold | d deflate now | b re-arm | p pump test | o valve test');
      print('l LED test | c re-zero | t demo/real timing | v text/plotter | s status | ? help');
      tick = setInterval(loop, 50);
    }, 800);

    function loop() {
      const now = Date.now();
      // the knee: rest, then every so often someone bends it and lays it back
      const session = ARC.device.simTarget;
      if (session != null) {
        b.target = session;
      } else if (now > b.nextMoveAt && !b.moveBackAt && b.air === 'EMPTY') {
        b.target = 30 + Math.random() * 15;
        b.moveBackAt = now + 3000;
      } else if (b.moveBackAt && now > b.moveBackAt) {
        b.target = 12 + Math.random() * 5;
        b.moveBackAt = 0;
        b.nextMoveAt = now + 20000 + Math.random() * 15000;
      }
      // the filled cell under the calf bends the knee about 20 deg
      const lift = b.air === 'PUMP_ON' || b.air === 'AIR_HOLD' ? 20 : 0;
      b.angle += (b.target + lift - b.angle) * 0.08 + (Math.random() - 0.5) * 0.3;
      b.thighTilt = 38 + Math.sin(now / 4000) * 0.6 + (Math.random() - 0.5) * 0.2;
      b.shinTilt = b.thighTilt - b.kneeZero - b.angle;
      const knee = b.thighTilt - b.shinTilt - b.kneeZero;

      // movement + air state machine, simplified from loop()
      if (Math.abs(knee - b.lastMoveAngle) > 3) { b.lastMoveAngle = knee; b.lastMoveMs = now; }
      if (b.air === 'DEFLATING' && now - b.airStart > (b.booted ? DEFLATE_MS : BOOT_DEFLATE_MS)) { b.booted = true; enterAir('EMPTY'); }
      if (b.air === 'PUMP_ON' && now - b.airStart > INFLATE_MS) enterAir('AIR_HOLD');
      if (b.air === 'AIR_HOLD' && now - b.airStart > HOLD_MS) enterAir('DEFLATING');

      if (b.plotter) {
        print(`knee:${knee.toFixed(1)},thigh:${b.thighTilt.toFixed(1)},shin:${b.shinTilt.toFixed(1)},air:${AIR_CODE[b.air] * 10}`);
      } else if (now - lastText >= 500) {
        lastText = now;
        const st = b.air === 'AIR_HOLD' ? 'AIR_HOLD' : b.air;
        print(`knee ${knee.toFixed(1)} deg | still ${Math.floor((now - b.lastMoveMs) / 1000)} s | System Status: ${st}`);
      }
    }

    b.receive = ch => {
      if (ch === 'v') b.plotter = !b.plotter;
      if (ch === 'i' && b.air !== 'PUMP_ON') enterAir('PUMP_ON');
      if (ch === 'd') enterAir('DEFLATING');
      if (ch === 'b') { b.lastMoveMs = Date.now(); print('Re-armed. Timer reset.'); }
      if (ch === 't') { b.demoTiming = !b.demoTiming; b.lastMoveMs = Date.now(); print(b.demoTiming ? 'DEMO timing (seconds)' : 'REAL timing (minutes)'); }
      if (ch === 'c') { b.kneeZero = b.thighTilt - b.shinTilt; b.angle = 0; b.target = 0; b.lastMoveAngle = 0; print('Re-zeroed.'); setTimeout(() => { b.target = 14; }, 4000); }
    };
    b.stop = () => { clearTimeout(boot); clearInterval(tick); };
    return b;
  }

  ARC.FakeBoard = FakeBoard;
})(window.ARC);
