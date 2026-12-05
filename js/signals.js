/* Weekly signals: the last 7 days against this person's own baseline (the 3
   weeks before). Each signal is said twice, once for the clinician (numbers and
   a suggested check) and once for the family (plain words). None of them is a
   diagnosis: they point at something worth a look.

   Starting thresholds below are hypotheses to tune with the care team. */
(function (ARC) {
  const { HOUR, DAY } = ARC;
  const RECENT_DAYS = 7;
  const BASE_DAYS = 21;
  const MIN_BASE_DAYS = 7;

  const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const median = a => {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  // day starts (ET) for finished days: i = 1 is yesterday
  function dayStarts(fromAgo, count) {
    const today0 = ARC.startOfDay(Date.now());
    const out = [];
    for (let i = fromAgo; i < fromAgo + count; i++) out.push(ARC.startOfDay(today0 - i * DAY + 2 * HOUR));
    return out;
  }

  // Only days the app actually has events for count toward the baseline
  function daysWithData(starts) {
    const ev = ARC.store.get().events;
    return starts.filter(d0 => ev.some(e => e.t >= d0 && e.t < d0 + DAY));
  }

  /* ---------- rest-activity rhythm (Van Someren 1999) ----------
     From hourly counts of the person's own moves.
     IS 0..1: how alike the days are.  IV 0..~2: how broken up each day is.
     RA 0..1: contrast between the most active 10 h and the quietest 5 h. */
  ARC.rhythm = function (days = 14) {
    const ev = ARC.store.get().events.filter(ARC.isOwn);
    const starts = dayStarts(1, days).reverse();
    const used = daysWithData(starts);
    if (used.length < 7) return null;
    const x = [];
    used.forEach(d0 => {
      for (let h = 0; h < 24; h++) {
        const a = d0 + h * HOUR;
        x.push(ev.filter(e => e.t >= a && e.t < a + HOUR).length);
      }
    });
    const N = x.length;
    const m = avg(x);
    const ss = x.reduce((s, v) => s + (v - m) ** 2, 0);
    if (!ss) return null;
    const prof = Array.from({ length: 24 }, (_, h) => avg(x.filter((_, i) => i % 24 === h)));
    const IS = (N * prof.reduce((s, v) => s + (v - m) ** 2, 0)) / (24 * ss);
    let d2 = 0;
    for (let i = 1; i < N; i++) d2 += (x[i] - x[i - 1]) ** 2;
    const IV = (N * d2) / ((N - 1) * ss);
    const win = (len, pick) => {
      let best = null;
      for (let s = 0; s < 24; s++) {
        let sum = 0;
        for (let k = 0; k < len; k++) sum += prof[(s + k) % 24];
        const v = sum / len;
        if (best === null || pick(v, best)) best = v;
      }
      return best;
    };
    const M10 = win(10, (a, b) => a > b);
    const L5 = win(5, (a, b) => a < b);
    const RA = M10 + L5 ? (M10 - L5) / (M10 + L5) : null;
    return { IS, IV, RA, days: used.length };
  };

  /* ---------- the signals ----------
     "Usual" is the 3 weeks before the last 7 days, without days that were not
     usual: weeks the family marked Unwell and the day of a calibration. The grey
     band is the middle half of those days. A signal is "changed" when this
     week's median sits outside that band AND differs from the usual median by
     at least a set amount, so what the screen shows and the verdict agree.

     Each signal carries what the screens need:
       bar: { kind: 'dot', lo, hi, value, max } or { kind: 'range', usual: [a, b], now: [c, d], max }
       now / usual: short labels.  primary: one of the three main signals. */
  const q = (a, p) => {
    const s = a.slice().sort((x, y) => x - y);
    const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return s[lo] + (s[hi] - s[lo]) * (i - lo);
  };
  const band = vals => (vals.length ? { lo: q(vals, 0.25), hi: q(vals, 0.75), mid: median(vals) } : null);
  const niceMax = (...v) => {
    const m = Math.max(...v.filter(x => x != null)) * 1.25;
    return m <= 0 ? 1 : m;
  };
  // 'up' | 'down' | null: outside the band and far enough from the usual median
  const verdict = (b, r, minDiff) => {
    if (r > b.hi && r - b.mid >= minDiff) return 'up';
    if (r < b.lo && b.mid - r >= minDiff) return 'down';
    return null;
  };

  // Stretches long enough to compare (a carer can stop one early)
  ARC.stretchUsable = e => e.type === 'stretch' && e.dur >= ARC.MIN && e.reached != null && e.from != null;

  // Days that were not usual and stay out of the baseline
  function unusualDays() {
    const s = ARC.store.get();
    const out = new Set();
    Object.entries(s.contextAnswers || {}).forEach(([k, ids]) => {
      if (!ids.includes('ill')) return;
      const [y, m, d] = k.split('-').map(Number);
      const mon = ARC.tzTime(y, m, d); // the week's Monday
      for (let i = 0; i < 7; i++) out.add(ARC.startOfDay(mon + i * DAY + 2 * HOUR));
    });
    if (s.calibratedAt) out.add(ARC.startOfDay(s.calibratedAt));
    return out;
  }
  ARC.baselineDays = function () {
    const skip = unusualDays();
    return daysWithData(dayStarts(1 + RECENT_DAYS, BASE_DAYS)).filter(d0 => !skip.has(d0));
  };

  ARC.signals = function () {
    const s = ARC.store.get();
    const recentDays = daysWithData(dayStarts(1, RECENT_DAYS));
    const baseDays = ARC.baselineDays();
    const learning = baseDays.length < MIN_BASE_DAYS || recentDays.length < 3;
    const out = [];
    const fmt1 = v => (v == null ? '–' : v.toFixed(1));
    const inDays = (days, e) => days.some(d0 => e.t >= d0 && e.t < d0 + DAY);
    const usualText = b => `${fmt1(b.lo)}–${fmt1(b.hi)}`;

    // 1) Knee range in stretches. Judged on the bend (reached - start) per day;
    //    the start angle depends on how the leg was placed.
    const bendOfDay = d0 => {
      const l = ARC.stretchesOn(d0).filter(ARC.stretchUsable);
      return l.length ? median(l.map(e => e.reached - e.from)) : null;
    };
    const bendB = baseDays.map(bendOfDay).filter(v => v != null);
    const bendR = recentDays.map(bendOfDay).filter(v => v != null);
    if (bendB.length >= 5 && bendR.length >= 3) {
      const b = band(bendB), r = median(bendR);
      const dir = verdict(b, r, 5);
      const stB = s.events.filter(e => ARC.stretchUsable(e) && inDays(baseDays, e));
      const stR = s.events.filter(e => ARC.stretchUsable(e) && inDays(recentDays, e));
      const usual = [median(stB.map(e => e.from)), median(stB.map(e => e.reached))].map(Math.round);
      const now = [median(stR.map(e => e.from)), median(stR.map(e => e.reached))].map(Math.round);
      out.push({
        key: 'range', group: 'motion', primary: true, title: 'Knee range in stretches', status: dir ? 'changed' : 'steady', dir,
        now: `${now[0]}°–${now[1]}°`, usual: `${usual[0]}°–${usual[1]}°`,
        bar: { kind: 'range', usual, now, max: Math.max(60, usual[1], now[1]) * 1.1 },
        clinician: `Bend in stretches ${Math.round(b.mid)}° → ${Math.round(r)}° (median a day; usual ${Math.round(b.lo)}°–${Math.round(b.hi)}°)`,
        todo: dir === 'down' ? [{ text: 'Passive knee range of motion', family: 'How far the knee moves' }] : [],
        check: dir === 'down' ? 'Assess passive knee range of motion' : dir === 'up' ? 'The knee bends further than usual' : 'No change in range',
        family: dir === 'down' ? 'Knee bends less in stretches' : dir === 'up' ? 'Knee bends more in stretches' : null,
        basis: 'Bend in each stretch (furthest − start), median per day. Stretches under 1 min left out.', min: '5°',
      });
    }

    // 2) Own moves in the day
    const ownOf = d0 => ARC.dayMoves(d0).own;
    const ownB = baseDays.map(ownOf), ownR = recentDays.map(ownOf);
    if (ownB.length && ownR.length) {
      const b = band(ownB), r = median(ownR);
      const dir = verdict(b, r, 1);
      const st = ARC.stage();
      const next = st.code === 'C1' ? 'C2' : st.code === 'C2' ? 'C3' : null;
      out.push({
        key: 'own', group: 'motion', primary: true, title: 'Own moves a day', status: dir ? 'changed' : 'steady', dir,
        now: fmt1(r), usual: usualText(b), bar: { kind: 'dot', lo: b.lo, hi: b.hi, value: r, max: niceMax(b.hi, r) },
        clinician: `Own daytime moves ${fmt1(b.mid)} → ${fmt1(r)} a day (median)`,
        todo: dir === 'down' ? [{ text: next ? `Care stage: stay ${st.code} or move to ${next}?` : 'Review the care plan', family: 'Whether the care stage still fits' }]
          : dir === 'up' ? [{ text: 'Ask the family: recovery, pain or restlessness?', family: 'Why they are moving more' }] : [],
        check: dir === 'down' ? (next ? `Decide the care stage: keep ${st.code} ${st.name} or move to ${next} ${ARC.STAGES[next].name}` : 'Review the care plan')
          : dir === 'up' ? 'Ask the family whether the extra movement looks like recovery, pain or restlessness'
          : 'No change in own moves',
        family: dir === 'down' ? 'Moving less on their own' : dir === 'up' ? 'Moving more on their own' : null,
        basis: 'Sensor moves not logged as help.', min: '1 a day',
      });
    }

    // 3) Night: own night moves (a carer's turn is not a wake)
    const wakesOf = d0 => ARC.nightSummary(ARC.nightStartOf(d0)).wakes;
    const wakeB = baseDays.map(wakesOf), wakeR = recentDays.map(wakesOf);
    if (wakeB.length && wakeR.length) {
      const b = band(wakeB), r = median(wakeR);
      const dir = verdict(b, r, 1);
      out.push({
        key: 'night', group: 'night', primary: true, title: 'Night wakes', status: dir ? 'changed' : 'steady', dir,
        now: fmt1(r), usual: usualText(b), bar: { kind: 'dot', lo: b.lo, hi: b.hi, value: r, max: niceMax(b.hi, r) },
        clinician: `Night wakes (own moves) ${fmt1(b.mid)} → ${fmt1(r)} a night (median)`,
        todo: dir === 'up' ? [{ text: 'Pain: 0–10, or PAINAD', family: 'Pain' }, { text: 'Delirium: 4AT', family: 'Confusion' }] : [],
        check: dir === 'up' ? 'Assess pain (0–10 scale, or PAINAD if they cannot answer). Screen for delirium with the 4AT' : dir === 'down' ? 'Fewer wakes than usual' : 'No change at night',
        family: dir === 'up' ? 'More restless nights' : dir === 'down' ? 'Calmer nights' : null,
        basis: 'Own moves 22:00–06:00 ET, in 10-min blocks. An estimate, not a sleep study.', min: '1 a night',
      });
    }

    // 4) Stillness: longest still stretch per day
    const stillB = baseDays.map(ARC.dayLongestStill), stillR = recentDays.map(ARC.dayLongestStill);
    if (stillB.length && stillR.length) {
      const b = band(stillB), r = median(stillR);
      const dir = verdict(b, r, 30 * ARC.MIN);
      out.push({
        key: 'still', group: 'motion', title: 'Longest still', status: dir ? 'changed' : 'steady', dir,
        now: ARC.fmtDur(r), usual: `${ARC.fmtDur(b.lo)}–${ARC.fmtDur(b.hi)}`, bar: { kind: 'dot', lo: b.lo, hi: b.hi, value: r, max: niceMax(b.hi, r) },
        clinician: `Longest daytime still stretch ${ARC.fmtDur(b.mid)} → ${ARC.fmtDur(r)} (median)`,
        todo: dir === 'up' ? [{ text: 'Is the turning schedule kept?', family: 'Turning schedule' }] : [],
        check: dir === 'up' ? 'Check the repositioning schedule is being kept' : dir === 'down' ? 'Moved more often than usual' : 'No change in stillness',
        family: dir === 'up' ? 'Still for longer stretches' : dir === 'down' ? 'Turned more often' : null,
        basis: 'Longest gap between moves, 06:00–22:00 ET.', min: '30 min',
      });
    }

    // 5) Knee check: straightest angle (same task each time)
    const sessMin = days => s.events.filter(e => e.type === 'session' && inDays(days, e)).map(e => e.min);
    const exR = sessMin(recentDays), exB = sessMin(baseDays);
    if (exR.length >= 2 && exB.length >= 2) {
      const b = band(exB), r = median(exR);
      const dir = verdict(b, r, 3); // up = less straight
      out.push({
        key: 'extension', group: 'motion', title: 'Knee check', status: dir ? 'changed' : 'steady', dir,
        now: `${Math.round(r)}°`, usual: `${Math.round(b.lo)}°–${Math.round(b.hi)}°`, bar: { kind: 'dot', lo: b.lo, hi: b.hi, value: r, max: niceMax(b.hi, r) },
        clinician: `Straightest angle in knee checks ${Math.round(b.mid)}° → ${Math.round(r)}° (median)`,
        todo: dir === 'up' ? [{ text: 'Passive knee extension', family: 'How far the knee straightens' }] : [],
        check: dir === 'up' ? 'Assess passive knee extension' : dir === 'down' ? 'Straightens further than usual' : 'No change in extension',
        family: dir === 'up' ? 'Knee straightens less' : dir === 'down' ? 'Knee straightens more' : null,
        basis: 'Straightest angle in the 1-minute check. 0° = straight.', min: '3°',
      });
    }

    // 6) Rhythm: reference numbers, never a "changed" flag on their own
    const rh = ARC.rhythm(14);
    if (rh) {
      out.push({
        key: 'rhythm', group: 'night', title: 'Day–night rhythm', status: 'reference',
        now: `RA ${rh.RA == null ? '–' : rh.RA.toFixed(2)}`, usual: null, bar: null,
        clinician: `IS ${rh.IS.toFixed(2)} · IV ${rh.IV.toFixed(2)} · RA ${rh.RA == null ? '–' : rh.RA.toFixed(2)}`,
        check: 'Reference only: read with the other signals',
        family: null,
        basis: `Own moves per hour, ${rh.days} days (Van Someren 1999). IS: days alike · IV: broken up · RA: day–night contrast. Reference only.`, min: null,
      });
    }

    // Long view for the care team: this week against the first two weeks of the current care stage
    let sinceStage = null;
    const log = s.stageLog || [];
    const start = log.length ? log[log.length - 1] : null;
    if (start) {
      const refDays = daysWithData(Array.from({ length: 14 }, (_, i) => ARC.startOfDay(ARC.startOfDay(start.t) + i * DAY + 2 * HOUR)))
        .filter(d0 => d0 < Math.min(...recentDays.concat(Infinity)));
      if (refDays.length >= 5) {
        const parts = [];
        const bRef = refDays.map(bendOfDay).filter(v => v != null);
        if (bRef.length >= 3 && bendR.length >= 3) parts.push(`bend ${Math.round(median(bRef))}° → ${Math.round(median(bendR))}°`);
        parts.push(`own moves ${fmt1(median(refDays.map(ownOf)))} → ${fmt1(median(ownR))}`);
        parts.push(`night wakes ${fmt1(median(refDays.map(wakesOf)))} → ${fmt1(median(wakeR))}`);
        sinceStage = { code: start.code, t: start.t, text: parts.join(' · ') };
      }
    }

    // The two windows as dates, and how far the app is in learning the baseline
    const span = list => (list.length ? [Math.min(...list), Math.max(...list)] : null);
    const allDays = daysWithData(dayStarts(0, RECENT_DAYS + BASE_DAYS));
    const first = allDays.length ? Math.min(...allDays) : ARC.startOfDay(Date.now());
    const since = Math.round((ARC.startOfDay(Date.now()) - first) / DAY);
    const NEED = RECENT_DAYS + MIN_BASE_DAYS;
    return {
      learning, baseDays: baseDays.length, recentDays: recentDays.length, list: out, sinceStage,
      window: { recent: span(recentDays), base: span(baseDays) },
      progress: { done: Math.min(since, NEED), need: NEED, readyAt: ARC.startOfDay(first + NEED * DAY + 2 * HOUR) },
    };
  };

  /* ---------- what the family noticed (context for the signals) ---------- */
  ARC.CONTEXT = [
    { id: 'pain', family: 'In pain', clinician: 'seemed in pain' },
    { id: 'confused', family: 'Confused', clinician: 'seemed confused' },
    { id: 'refused', family: 'Refused to move', clinician: 'resisted moving' },
    { id: 'ill', family: 'Unwell', clinician: 'seemed unwell' },
    { id: 'none', family: 'Nothing new', clinician: 'nothing new noticed' },
  ];

  // One key per weekly window: the ET date of yesterday (the last day in the window)
  // Weeks run Monday to Sunday (ET); the key is the Monday's date.
  ARC.weekStart = function (t = Date.now()) {
    const p = ARC.tzParts(t);
    const dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); // 0 = Sunday
    const back = (dow + 6) % 7;
    const mon = new Date(Date.UTC(p.y, p.m - 1, p.d - back));
    return ARC.tzTime(mon.getUTCFullYear(), mon.getUTCMonth() + 1, mon.getUTCDate());
  };
  ARC.weekKeyOf = function (t) {
    const p = ARC.tzParts(ARC.weekStart(t) + HOUR);
    return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
  };
  ARC.weekKey = () => ARC.weekKeyOf(Date.now());
  ARC.weekStartOfKey = k => { const [y, m, d] = k.split('-').map(Number); return ARC.tzTime(y, m, d); };
  ARC.weekAnswers = () => (ARC.store.get().contextAnswers || {})[ARC.weekKey()] || [];
  ARC.toggleAnswer = function (id) {
    const s = ARC.store.get();
    const all = { ...(s.contextAnswers || {}) };
    let cur = (all[ARC.weekKey()] || []).slice();
    if (id === 'none') cur = cur.includes('none') ? [] : ['none'];
    else {
      cur = cur.filter(x => x !== 'none');
      cur = cur.includes(id) ? cur.filter(x => x !== id) : cur.concat(id);
    }
    all[ARC.weekKey()] = cur;
    ARC.store.set({ contextAnswers: all });
  };
  ARC.answersText = (who = 'clinician') => ARC.weekAnswers().map(id => (ARC.CONTEXT.find(c => c.id === id) || {})[who]).filter(Boolean);

  // Plain-words lines for the family home: changed signals only
  ARC.familyWeek = function () {
    const sg = ARC.signals();
    if (sg.learning) return { learning: true, lines: [] };
    return { learning: false, lines: sg.list.filter(x => x.status === 'changed' && x.primary && x.family).map(x => x.family) };
  };
})(window.ARC);
