/* App state, saved in this browser (localStorage). No server. */
window.ARC = window.ARC || {};

(function (ARC) {
  const KEY = 'arc.v1';
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  // Small seeded random so sample data looks the same every time.
  function rng(seed) {
    return function () {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
  }

  /* ---------- Eastern Time ----------
     Every clock in the app (day/night, "today", times shown, CSV) uses US Eastern
     Time, whatever time zone the computer is set to. America/New_York switches
     between EST and EDT by itself. */
  const TZ = 'America/New_York';
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });

  // { y, m, d, h, mi, s } of a moment, as read on a clock in Eastern Time
  function tzParts(t) {
    const p = {};
    fmt.formatToParts(new Date(t)).forEach(x => { p[x.type] = x.value; });
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
  }

  // The moment when the Eastern Time clock reads y-m-d h:mi
  function tzTime(y, m, d, h = 0, mi = 0) {
    const wall = Date.UTC(y, m - 1, d, h, mi);
    let t = wall;
    for (let i = 0; i < 2; i++) {
      const p = tzParts(t);
      const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
      t += wall - shown;
    }
    return t;
  }

  function startOfDay(t) {
    const p = tzParts(t);
    return tzTime(p.y, p.m, p.d);
  }

  ARC.TZ = TZ;
  ARC.TZ_LABEL = 'ET';
  ARC.tzParts = tzParts;
  ARC.tzTime = tzTime;

  // Sample history for the past 7 days so charts are not empty before a sleeve is used.
  function sampleEvents(now) {
    const r = rng(42);
    const events = [];
    const today0 = startOfDay(now);
    const wakesPerNight = [2, 2, 1, 2, 3, 2, 3]; // oldest -> last night
    for (let d = 7; d >= 0; d--) {
      const day0 = today0 - d * DAY;
      // day moves between 08:00 and 21:30
      const moves = 6 + Math.floor(r() * 5);
      for (let i = 0; i < moves; i++) {
        const t = day0 + 8 * HOUR + ((i + r() * 0.8) / moves) * 13.5 * HOUR;
        // about 4 in 10 daytime moves are turns by a carer
        const helped = r() < 0.4;
        if (t < now - 104 * MIN) events.push({ t, type: 'move', angle: Math.round(6 + r() * 40), ...(helped ? { helped: true } : {}) });
      }
      // night wakes: the night that starts at 22:00 on this day
      if (d >= 1) {
        const n = wakesPerNight[7 - d] ?? 2;
        const night0 = day0 + 22 * HOUR;
        for (let w = 0; w < n; w++) {
          const t = night0 + ((w + 0.3 + r() * 0.4) / n) * 8 * HOUR;
          events.push({ t, type: 'move', angle: Math.round(8 + r() * 10) });
          events.push({ t: t + (3 + r() * 8) * MIN, type: 'move', angle: Math.round(8 + r() * 10) });
        }
        // one night turn by a carer around 2 am (not a wake)
        events.push({ t: night0 + (3.5 + r()) * HOUR, type: 'assist', angle: Math.round(10 + r() * 8) });
      }
      // one guided session most days
      if (d >= 1 && r() > 0.3) {
        const t = day0 + 13 * HOUR + r() * HOUR;
        events.push({ t, type: 'session', min: 4, max: 46 + Math.round(r() * 8), dur: 360000 });
      }
    }
    events.sort((a, b) => a.t - b.t);
    return events.filter(e => e.t < now);
  }

  function fresh() {
    const now = Date.now();
    const events = sampleEvents(now);
    const lastMove = events.filter(e => e.t <= now).pop();
    return {
      onboarded: false,
      persona: null,            // id from ARC.PERSONAS
      role: 'family',           // family | nurse | clinician
      carer: 'Ana',
      patient: 'Alonso',
      knee: 'left',
      relation: 'Child',
      stage: 'C2',              // care stage, set by a clinician
      restingAngle: 14,
      calibratedAt: now - 2 * DAY,
      lastMoveAt: lastMove ? lastMove.t : now - 104 * MIN,
      snoozeUntil: 0,
      demoClock: false,         // 1 s counts as 1 min, for demos
      clockOverride: null,      // null = real clock; 'day' | 'night' to force for a demo
      events,
      sample: true,
    };
  }

  let state;
  try {
    state = JSON.parse(localStorage.getItem(KEY)) || fresh();
  } catch (e) {
    state = fresh();
  }

  const listeners = new Set();

  /* Demo identities. No real accounts: picking one just sets who is looking. */
  ARC.PERSONAS = [
    { id: 'ana', name: 'Ana', role: 'family', title: 'Family carer', sub: "Alonso's daughter · cares at home", home: 'home', color: '#E6F8EE' },
    { id: 'min', name: 'Min', role: 'nurse', title: 'Nurse', sub: 'Rosewood wing · day shift', home: 'ward', color: '#FFF4E0' },
    { id: 'lee', name: 'Dr. Lee', role: 'clinician', title: 'Physiotherapist', sub: 'Sets care stages · weekly review', home: 'clinician', color: '#EEF1FB' },
  ];
  ARC.persona = () => ARC.PERSONAS.find(p => p.id === state.persona) || null;

  ARC.MIN = MIN; ARC.HOUR = HOUR; ARC.DAY = DAY;
  ARC.startOfDay = startOfDay;

  ARC.store = {
    get: () => state,
    set(patch) {
      Object.assign(state, patch);
      this.save();
      listeners.forEach(fn => fn());
    },
    addEvent(ev) {
      state.events.push(ev);
      if (state.events.length > 5000) state.events.splice(0, state.events.length - 5000);
      this.save();
    },
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: keep in memory */ }
    },
    reset() {
      state = fresh();
      this.save();
      listeners.forEach(fn => fn());
    },
    on(fn) { listeners.add(fn); },
  };
})(window.ARC);
