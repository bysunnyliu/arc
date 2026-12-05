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
    // 4 weeks of sample history. The last 7 days show a change against the
    // 3 weeks before, so the weekly signals have something to report:
    // fewer own moves, more night wakes, and the knee straightening less.
    for (let d = 27; d >= 0; d--) {
      const day0 = today0 - d * DAY;
      const recent = d <= 6;
      // day moves between 08:00 and 21:30
      const moves = 6 + Math.floor(r() * 5);
      for (let i = 0; i < moves; i++) {
        const t = day0 + 8 * HOUR + ((i + r() * 0.8) / moves) * 13.5 * HOUR;
        // turns by a carer: about 3 in 10 moves before, 6 in 10 this week
        const helped = r() < (recent ? 0.6 : 0.3);
        if (t < now - 104 * MIN) events.push({ t, type: 'move', angle: Math.round(6 + r() * 40), ...(helped ? { helped: true } : {}) });
      }
      // night wakes: the night that starts at 22:00 on this day
      if (d >= 1) {
        const n = recent ? 3 + Math.floor(r() * 2) : 1 + Math.floor(r() * 2);
        const night0 = day0 + 22 * HOUR;
        for (let w = 0; w < n; w++) {
          const t = night0 + ((w + 0.3 + r() * 0.4) / n) * 8 * HOUR;
          events.push({ t, type: 'move', angle: Math.round(8 + r() * 10) });
          events.push({ t: t + (3 + r() * 8) * MIN, type: 'move', angle: Math.round(8 + r() * 10) });
        }
        // one night turn by a carer around 2 am (not a wake)
        events.push({ t: night0 + (3.5 + r()) * HOUR, type: 'assist', angle: Math.round(10 + r() * 8) });
      }
      // a knee check most days
      if (d >= 1 && r() > 0.3) {
        const t = day0 + 13 * HOUR + r() * HOUR;
        const min = recent ? 9 + Math.round(r() * 2) : 4 + Math.round(r() * 2); // straightest in the session
        events.push({ t, type: 'session', min, max: 46 + Math.round(r() * 8), dur: 360000 });
      }
    }
    // passive stretches (cushion cycles), from their own random stream so the
    // moves above stay the same as before
    const rs = rng(7);
    for (let d = 27; d >= 0; d--) {
      const day0 = today0 - d * DAY;
      [9.5, 13.75, 17.5].forEach((h, k) => {
        if (k === 2 && rs() < 0.4) return;
        const t = day0 + (h + rs() * 0.5) * HOUR;
        const from = 6 + Math.round(rs() * 6);
        const dur = (12 + Math.round(rs() * 8)) * MIN;
        // this week the cushion bends the knee less (stiffer), so the range signal has something to show
        const bend = d <= 6 ? 14 + Math.round(rs() * 6) : 22 + Math.round(rs() * 6);
        if (t + dur < now) events.push({ t, type: 'stretch', from, reached: from + bend, dur, auto: rs() < 0.7 });
      });
    }
    events.sort((a, b) => a.t - b.t);
    return events.filter(e => e.t < now);
  }

  // Monday (ET) of the week n weeks back, as { key: 'YYYY-MM-DD', t }
  function mondayBack(now, n) {
    const p = tzParts(now);
    const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    const mon = new Date(Date.UTC(p.y, p.m - 1, p.d - ((dow + 6) % 7) - 7 * n));
    const y = mon.getUTCFullYear(), m = mon.getUTCMonth() + 1, d = mon.getUTCDate();
    return { key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t: tzTime(y, m, d) };
  }

  // Two closed weeks for the arc, so the Communication timeline is not empty
  function samplePastWeeks(now) {
    const w1 = mondayBack(now, 1), w2 = mondayBack(now, 2);
    const plan = { t: w1.t + 3 * DAY + 15 * HOUR, by: 'Dr. Lee', text: 'Two stretches a day with the calf cushion. Turn every 2 hours in the day.', because: [{ care: 'Own moves a day', family: 'Moving less on their own' }, { care: 'Family: resisted moving', family: 'You noticed: refused to move' }], week: w1.key, seenAt: w1.t + 3 * DAY + 20 * HOUR };
    return {
      signalLog: { [w2.key]: [], [w1.key]: ['Moving less on their own'] },
      contextAnswers: { [w2.key]: ['none'], [w1.key]: ['refused'] },
      visitNotes: [{ t: w1.t + DAY + 18 * HOUR, text: 'He did not want to be turned on Tuesday' }],
      checks: {
        [w1.key]: [
          { id: `${w1.key}-0`, text: 'Care stage: stay C2 or move to C3?', family: 'Whether the care stage still fits', from: 'Own moves a day', status: 'done', result: 'Stay at C2, look again next week', by: 'Dr. Lee', t: w1.t + 3 * DAY + 14 * HOUR },
          { id: `${w1.key}-1`, text: 'Passive knee range of motion', family: 'How far the knee moves', from: 'Knee range in stretches', status: 'done', result: '8°–33°, no new stiffness', by: 'Dr. Lee', t: w1.t + 3 * DAY + 14 * HOUR },
        ],
      },
      plan,
    };
  }

  function fresh() {
    const now = Date.now();
    const events = sampleEvents(now);
    const past = samplePastWeeks(now);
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
      careNote: past.plan,      // { text, t, by, because, week, seenAt } the latest plan from the care team
      contextAnswers: past.contextAnswers, // { [weekKey]: ['pain', 'confused', ...] } what the family noticed that week (weekKey = Monday, ET)
      visitNotes: past.visitNotes, // [{ text, t }] the family's notes to the care team
      checks: past.checks,      // { [weekKey]: [{ id, text, family, from, status, result, by, t }] } what the care team checked
      // Long-term record for the arc timeline (sample entries so it is not empty)
      stageLog: [
        { t: now - 74 * DAY, code: 'C1', by: 'Dr. Lee' },
        { t: now - 19 * DAY, code: 'C2', by: 'Dr. Lee', why: 'Own moves down over 4 weeks' },
      ],
      notesLog: [
        { t: now - 18 * DAY, by: 'Dr. Lee', text: 'Turn every 2 hours in the day, once at night. Use the calf cushion overnight.' },
        past.plan,
      ],
      signalLog: past.signalLog, // { [weekKey]: ['The knee bends a little less in stretches', ...] } what changed each week
      commSeen: {},             // { family: t, care: t } when each side last opened Communication
      checkEveryDays: 3,        // knee check: about twice a week; 0 = off (set by the clinician)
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
