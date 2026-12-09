/* Care stages, reminder status and sleep. All numbers are starting values to test. */
(function (ARC) {
  const { MIN, HOUR, DAY } = ARC;

  // Night is read from the clock: 22:00 to 06:00.
  const NIGHT_START = 22;
  const NIGHT_END = 6;

  // One device, three stages. A clinician sets the stage.
  ARC.STAGES = {
    C1: {
      code: 'C1', name: 'Still moves',
      short: 'Moves on their own. Reminders in the day; at night arc watches for waking.',
      dueMin: 90, overdueMin: 120,
      nightReminders: false,     // rest is expected at night
      guided: true,
    },
    C2: {
      code: 'C2', name: 'Barely moves',
      short: 'Needs help to move. Reminders day and night.',
      dueMin: 90, overdueMin: 120,
      nightReminders: true,
      guided: true,
    },
    C3: {
      code: 'C3', name: 'Comfort focus',
      short: 'Comfort first. Only urgent reminders, none at night.',
      dueMin: null, overdueMin: 180,
      nightReminders: false,
      guided: false,
    },
  };

  ARC.stage = () => ARC.STAGES[ARC.store.get().stage] || ARC.STAGES.C2;

  // Day or night from the real clock. With no time given it means "right now",
  // and a demo override (Sleeve screen) can force day or night for showing the app.
  ARC.isNight = function (t) {
    if (t == null) {
      const o = ARC.store.get().clockOverride;
      if (o === 'day') return false;
      if (o === 'night') return true;
      t = Date.now();
    }
    const h = ARC.tzParts(t).h;
    return h >= NIGHT_START || h < NIGHT_END;
  };
  ARC.NIGHT_LABEL = '22:00–06:00 ET';

  // "Good morning" etc. from the Eastern Time clock; "Good night" inside night hours.
  ARC.greeting = function () {
    if (ARC.isNight()) return 'Good night';
    const h = ARC.tzParts(Date.now()).h;
    if (h >= NIGHT_START || h < NIGHT_END) return 'Good afternoon'; // forced day at night
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  };

  // Time until night starts or ends, for the clock chip.
  ARC.dayNightLeft = function () {
    const now = Date.now();
    const p = ARC.tzParts(now);
    const realNight = p.h >= NIGHT_START || p.h < NIGHT_END;
    if (ARC.isNight() !== realNight) return null; // forced for a demo
    if (realNight) {
      // morning of today, or of tomorrow if it is still before midnight
      const base = p.h >= NIGHT_START ? ARC.tzParts(now + 6 * HOUR) : p;
      return ARC.tzTime(base.y, base.m, base.d, NIGHT_END) - now;
    }
    return ARC.tzTime(p.y, p.m, p.d, NIGHT_START) - now;
  };

  // Minutes the knee has been still. Demo clock: 1 real second counts as 1 minute.
  ARC.stillMs = function () {
    const s = ARC.store.get();
    const real = Math.max(0, Date.now() - s.lastMoveAt);
    return s.demoClock ? real * 60 : real;
  };

  // moved | due | overdue | night
  ARC.status = function () {
    const st = ARC.stage();
    const m = ARC.stillMs() / MIN;
    if (ARC.isNight() && !st.nightReminders) return 'night';
    if (m >= st.overdueMin) return 'overdue';
    if (st.dueMin != null && m >= st.dueMin) return 'due';
    return 'moved';
  };

  ARC.fmtDur = function (ms) {
    const m = Math.floor(ms / MIN);
    if (m < 1) return '0m';
    if (m < 60) return m + 'm';
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h}h ${String(r).padStart(2, '0')}m` : `${h}h`;
  };

  ARC.fmtTime = function (t) {
    return new Date(t).toLocaleTimeString('en-US', { timeZone: ARC.TZ, hour: 'numeric', minute: '2-digit' }).toLowerCase();
  };

  /* ---------- day stats ---------- */
  const isMove = e => e.type === 'move' || e.type === 'assist' || e.type === 'session';

  /* Own vs helped. A move the carer logs ('assist'), a knee check, and any
     sensor move within HELP_WINDOW of either (or during a session) counts as
     helped; every other sensor move is the person's own. Rhythm and night-wake
     measures use own moves only, so they reflect the person, not the care
     schedule. */
  const HELP_WINDOW = 2 * MIN;
  ARC.HELP_WINDOW = HELP_WINDOW;
  ARC.isHelped = e => e.type === 'assist' || e.type === 'session' || (e.type === 'move' && !!e.helped);
  ARC.isOwn = e => e.type === 'move' && !e.helped;

  ARC.dayStats = function (day0) {
    const s = ARC.store.get();
    const end = Math.min(day0 + DAY, Date.now());
    const evs = s.events.filter(e => isMove(e) && e.t >= day0 && e.t < end);
    // longest still stretch inside this day
    let longest = 0;
    let prev = day0;
    const before = s.events.filter(e => isMove(e) && e.t < day0).pop();
    if (before) prev = before.t;
    for (const e of evs) {
      longest = Math.max(longest, e.t - Math.max(prev, day0));
      prev = e.t;
    }
    longest = Math.max(longest, end - Math.max(prev, day0));
    const angles = evs.filter(e => typeof e.angle === 'number').map(e => e.angle);
    const sess = evs.filter(e => e.type === 'session');
    sess.forEach(x => { angles.push(x.min, x.max); });
    return {
      moves: evs.length,
      own: evs.filter(ARC.isOwn).length,
      helped: evs.filter(ARC.isHelped).length,
      longest,
      straightest: angles.length ? Math.min(...angles) : null,
      mostBent: angles.length ? Math.max(...angles) : null,
    };
  };

  /* ---------- sleep ----------
     A night runs 22:00 -> 06:00 by the clock. Movement during the night means awake.
     The night is cut into 10-minute blocks; a block with movement is "awake".
     Each run of awake blocks counts as one wake. */
  const BLOCK = 10 * MIN;

  // 22:00 ET of the evening this night began on
  ARC.nightStart = function (t) {
    let p = ARC.tzParts(t);
    if (p.h < NIGHT_END) p = ARC.tzParts(ARC.startOfDay(t) - HOUR); // after midnight: use yesterday
    return ARC.tzTime(p.y, p.m, p.d, NIGHT_START);
  };

  // 22:00 ET on the evening of the day that starts at day0
  ARC.nightStartOf = function (day0) {
    const p = ARC.tzParts(day0 + 12 * HOUR);
    return ARC.tzTime(p.y, p.m, p.d, NIGHT_START);
  };

  // Moves during the daytime (06:00–22:00 ET) of the day that starts at day0: { all, own, helped }
  ARC.dayMoves = function (day0) {
    const p = ARC.tzParts(day0 + 12 * HOUR);
    const a = ARC.tzTime(p.y, p.m, p.d, NIGHT_END), b = ARC.tzTime(p.y, p.m, p.d, NIGHT_START);
    const evs = ARC.store.get().events.filter(e => isMove(e) && e.t >= a && e.t < b);
    const own = evs.filter(ARC.isOwn).length;
    return { all: evs.length, own, helped: evs.length - own };
  };

  // Longest stretch without any move (own or helped) during the daytime (06:00–22:00 ET)
  ARC.dayLongestStill = function (day0) {
    const p = ARC.tzParts(day0 + 12 * HOUR);
    const a = ARC.tzTime(p.y, p.m, p.d, NIGHT_END);
    const b = Math.min(ARC.tzTime(p.y, p.m, p.d, NIGHT_START), Date.now());
    if (b <= a) return null;
    const ts = ARC.store.get().events.filter(e => isMove(e) && e.t >= a && e.t < b).map(e => e.t).sort((x, y) => x - y);
    let prev = a, longest = 0;
    ts.forEach(t => { longest = Math.max(longest, t - prev); prev = t; });
    return Math.max(longest, b - prev);
  };

  // 06:00 ET the morning after a night that started at n0
  ARC.nightEnd = function (n0) {
    const p = ARC.tzParts(n0 + 6 * HOUR);
    return ARC.tzTime(p.y, p.m, p.d, NIGHT_END);
  };

  // The night that ended most recently, or the one happening now.
  ARC.lastNightStart = function (now = Date.now()) {
    if (ARC.isNight(now)) return ARC.nightStart(now);
    return ARC.nightStart(ARC.startOfDay(now) - HOUR); // last evening's night
  };

  ARC.nightSummary = function (n0) {
    const s = ARC.store.get();
    const n1 = ARC.nightEnd(n0);
    const until = Math.min(n1, Date.now());
    const inNight = s.events.filter(e => isMove(e) && e.t >= n0 && e.t < until);
    const moves = inNight.filter(ARC.isOwn);             // a night-time turn by the carer is not a wake
    const helpedTurns = inNight.filter(ARC.isHelped).length;
    const blocks = [];
    for (let t = n0; t < n1; t += BLOCK) {
      const future = t >= until;
      const awake = !future && moves.some(e => e.t >= t && e.t < t + BLOCK);
      blocks.push(future ? 'future' : awake ? 'awake' : 'asleep');
    }
    let wakes = 0;
    blocks.forEach((b, i) => { if (b === 'awake' && blocks[i - 1] !== 'awake') wakes++; });
    const awakeMs = blocks.filter(b => b === 'awake').length * BLOCK;
    const asleepMs = blocks.filter(b => b === 'asleep').length * BLOCK;
    return { start: n0, end: n1, blocks, wakes, awakeMs, asleepMs, helpedTurns, ownMoves: moves, inProgress: until < n1 };
  };

  ARC.recentNights = function (count = 7) {
    const last = ARC.lastNightStart();
    const out = [];
    for (let i = count - 1; i >= 0; i--) out.push(ARC.nightSummary(ARC.nightStart(last - i * DAY + 2 * HOUR))); // +2h stays inside that night across DST
    return out;
  };

  /* ---------- recording a movement ---------- */
  // type: 'move' (sensor), 'assist' (carer logged it) or 'session' (knee check)
  ARC.recordMove = function (type, angle) {
    const s = ARC.store.get();
    const now = Date.now();
    const ev = { t: now, type, angle: angle == null ? undefined : Math.round(angle) };
    if (type === 'move') {
      // helped if a session is running or the carer logged help in the last 2 minutes
      const lastHelp = s.events.filter(e => e.type === 'assist' || e.type === 'session').pop();
      if (ARC.sessionActive || (lastHelp && now - lastHelp.t <= HELP_WINDOW)) ev.helped = true;
    } else {
      // the carer logged help: sensor moves in the 2 minutes before were that help
      s.events.forEach(e => { if (e.type === 'move' && now - e.t <= HELP_WINDOW && e.t <= now) e.helped = true; });
    }
    const last = s.events[s.events.length - 1];
    // one entry per minute while the leg keeps moving (merge, keeping "helped" if either was)
    if (type === 'move' && last && last.type === 'move' && now - last.t < MIN) {
      if (ev.helped) last.helped = true;
    } else {
      ARC.store.addEvent(ev);
    }
    ARC.store.set({ lastMoveAt: now, snoozeUntil: 0 });
  };

  /* ---------- passive stretch (one cushion cycle) ----------
     { t: start, type: 'stretch', from, reached, dur, auto }
     Not a move: it does not reset "Last moved", because bending the knee is not
     a change of position for the rest of the body. */
  ARC.recordStretch = function (x) {
    const s = ARC.store.get();
    const ev = { t: x.t, type: 'stretch', from: x.from, reached: x.reached, dur: x.dur, auto: !!x.auto };
    let i = s.events.length;
    while (i > 0 && s.events[i - 1].t > ev.t) i--;
    s.events.splice(i, 0, ev);
    ARC.store.set({ events: s.events });
  };
  ARC.stretchesOn = function (day0) {
    return ARC.store.get().events.filter(e => e.type === 'stretch' && e.t >= day0 && e.t < day0 + ARC.DAY);
  };
})(window.ARC);
