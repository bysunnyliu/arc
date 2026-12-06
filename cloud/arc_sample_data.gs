/**
 * Sample data for the arc telemetry sheet (device "sample"), so the live dashboard has
 * something to show before a real sleeve is uploading. Add this as a second script file
 * next to arc_telemetry.gs (Apps Script editor: + -> Script), then pick a function in the
 * toolbar and press Run:
 *
 *   loadSampleData()   writes 5-minute rows from Dec 5 (SAMPLE_FROM) to now.
 *                      Each day follows the last week of the daily motion sample
 *                      (arc_motion_sample_daily.csv, table below): moves, night wakes,
 *                      stretches, and the knee angle each stretch started at and reached.
 *   startSampleLive()  adds the next sample row every 5 minutes, so the dashboard stays "Live".
 *   stopSampleLive()   stops that.
 *   clearSampleData()  deletes every "sample" row. Real sleeve rows are never touched.
 *
 * Same rows every time for the same 5 minutes (seeded random), so running it twice is safe.
 */

const SAMPLE_DEVICE = 'sample';
const SAMPLE_FROM = '2026-12-05';   // first sample day (rows run from here to now)
const BLOCK_MS = 5 * 60 * 1000;

// date, moves_total, night_wakes, carer_night_turns, stretches, stretch_start_deg, stretch_reached_deg
const SAMPLE_DAYS = [
  ['2026-11-08', 8, 2, 1, 3, 9, 35], ['2026-11-09', 10, 2, 1, 2, 8, 35], ['2026-11-10', 10, 1, 1, 3, 10, 33],
  ['2026-11-11', 7, 2, 1, 3, 9, 35], ['2026-11-12', 10, 2, 1, 3, 10, 35], ['2026-11-13', 7, 2, 1, 3, 6.5, 34],
  ['2026-11-14', 7, 2, 1, 3, 11, 35], ['2026-11-15', 8, 1, 1, 3, 10, 36], ['2026-11-16', 7, 1, 1, 3, 12, 38],
  ['2026-11-17', 9, 1, 1, 2, 7, 30.5], ['2026-11-18', 8, 1, 1, 3, 7, 30], ['2026-11-19', 7, 2, 1, 3, 10, 35],
  ['2026-11-20', 8, 2, 1, 3, 12, 34], ['2026-11-21', 9, 2, 1, 3, 9, 33], ['2026-11-22', 7, 1, 1, 3, 10, 33],
  ['2026-11-23', 6, 1, 1, 3, 11, 35], ['2026-11-24', 10, 1, 1, 3, 11, 37], ['2026-11-25', 8, 2, 1, 3, 8, 34],
  ['2026-11-26', 8, 2, 1, 3, 6.5, 33], ['2026-11-27', 6, 1, 1, 3, 9, 33], ['2026-11-28', 11, 1, 1, 3, 9, 35],
  ['2026-11-29', 8, 3, 2, 3, 8, 27], ['2026-11-30', 7, 4, 2, 3, 6, 25], ['2026-12-01', 8, 3, 2, 3, 8.5, 28],
  ['2026-12-02', 10, 4, 2, 3, 8, 24], ['2026-12-03', 10, 4, 2, 3, 8.5, 27.5], ['2026-12-04', 8, 4, 2, 3, 10.5, 27.5],
];
const STRETCH_HOURS = [10, 15, 19];     // when the calf cushion stretches start (ET)

/* ---------- seeded random ---------- */
function rng_(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash_ = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/* ---------- Eastern Time ---------- */
const etDay_ = t => Utilities.formatDate(new Date(t), 'America/New_York', 'yyyy-MM-dd');
const etHM_ = t => Utilities.formatDate(new Date(t), 'America/New_York', 'HH:mm');
function dayStart_(day) {             // first ms of that ET day
  const p = day.split('-').map(Number);
  let t = Date.UTC(p[0], p[1] - 1, p[2], 5, 0);          // EST guess, then correct for EDT
  const hm = etHM_(t);
  if (hm !== '00:00') t -= (Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))) * 60000;
  return t;
}

/* ---------- one day's plan ---------- */
const plans_ = {};
function dayPlan_(day) {
  if (plans_[day]) return plans_[day];
  const r = rng_(hash_('plan' + day));
  let row = SAMPLE_DAYS.find(d => d[0] === day);
  if (!row) {                          // after the table: like the last 7 days, with a little noise
    const last = SAMPLE_DAYS.slice(-7);
    const avg = i => last.reduce((s, d) => s + d[i], 0) / last.length;
    row = [day, Math.round(avg(1) + (r() - 0.5) * 4), Math.round(avg(2) + (r() - 0.5) * 2), 2, 3,
      Math.round((avg(5) + (r() - 0.5) * 3) * 2) / 2, Math.round((avg(6) + (r() - 0.5) * 4) * 2) / 2];
  }
  const [, moves, wakes, carerTurns, stretches, startDeg, reachDeg] = row;
  const t0 = dayStart_(day);
  const blocks = 288;
  const moveAt = {};                   // block index -> moves
  const nightMoves = Math.min(moves, wakes + carerTurns);
  const nightSlots = [];
  for (let b = 0; b < blocks; b++) { const h = b / 12; if (h < 6 || h >= 22) nightSlots.push(b); }
  for (let i = 0; i < nightMoves; i++) { const b = nightSlots[Math.floor(r() * nightSlots.length)]; moveAt[b] = (moveAt[b] || 0) + 1; }
  for (let i = 0; i < moves - nightMoves; i++) { const b = 7 * 12 + Math.floor(r() * 14 * 12); moveAt[b] = (moveAt[b] || 0) + 1; }
  const stretchAt = {};
  STRETCH_HOURS.slice(0, stretches).forEach(h => { stretchAt[h * 12 + Math.floor(r() * 4)] = true; });
  const gap = r() < 0.15 ? 12 * (9 + Math.floor(r() * 8)) : -1;   // some days the sleeve was off 1 h
  plans_[day] = { t0, moveAt, stretchAt, startDeg, reachDeg, gap };
  return plans_[day];
}

/* ---------- one 5-minute row ---------- */
function sampleRow_(t) {
  const day = etDay_(t);
  const p = dayPlan_(day);
  const b = Math.floor((t - p.t0) / BLOCK_MS);
  if (p.gap >= 0 && b >= p.gap && b < p.gap + 12) return null;           // sleeve off
  const r = rng_(hash_('row' + t));
  const rest = p.startDeg + 2 + Math.sin(b / 30) * 1.5;                   // resting knee bend drifts a little
  const h = b / 12;
  const night = h < 6 || h >= 22;
  let avg = rest + (r() - 0.5) * 1.2, min = avg - 0.6 - r() * 0.8, max = avg + 0.6 + r() * 0.8;
  let cushion = 'Empty';
  const moves = p.moveAt[b] || 0;
  if (moves) { max += 4 + r() * 5; avg += 1.5 + r() * 2; min -= r() * 2; }   // a move: wider range, still below a stretch
  if (p.stretchAt[b]) { cushion = 'Filling'; min = p.startDeg + (r() - 0.5); max = p.reachDeg + (r() - 0.5); avg = (min + max) / 2 + 3; }
  else if (p.stretchAt[b - 1]) { cushion = 'Holding'; avg = p.reachDeg - 1 - r(); min = avg - 1.5; max = p.reachDeg + (r() - 0.5) * 0.6; }
  else if (p.stretchAt[b - 2]) { cushion = 'Letting out'; max = p.reachDeg - 4 - r() * 3; min = rest - 0.5; avg = (min + max) / 2 - 2; }
  const f = v => Math.round(v * 10) / 10;
  return [t, Utilities.formatDate(new Date(t), 'America/New_York', 'yyyy-MM-dd HH:mm'), SAMPLE_DEVICE,
    f(avg), f(Math.min(min, avg)), f(Math.max(max, avg)), f(12 + (r() - 0.5) * 2), f(12 + avg - 1 + (r() - 0.5) * 2),
    moves, cushion, night ? 'Night' : 'Day', 'C2', 5400 + Math.floor(r() * 600), new Date().toISOString()];
}

/* ---------- run these ---------- */
function loadSampleData() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    removeSampleRows_();
    const sh = sheet_();
    const from = dayStart_(SAMPLE_FROM), to = Math.floor(Date.now() / BLOCK_MS) * BLOCK_MS;
    const rows = [];
    for (let t = from; t <= to; t += BLOCK_MS) { const row = sampleRow_(t); if (row) rows.push(row); }
    for (let i = 0; i < rows.length; i += 2000) {
      const part = rows.slice(i, i + 2000);
      sh.getRange(sh.getLastRow() + 1, 1, part.length, HEAD.length).setValues(part);
    }
    Logger.log('Sample rows written: ' + rows.length);
  } finally {
    lock.releaseLock();
  }
}

function sampleTick() {                  // every 5 minutes while startSampleLive is on
  const t = Math.floor(Date.now() / BLOCK_MS) * BLOCK_MS - BLOCK_MS;      // the block that just ended
  const row = sampleRow_(t);
  if (!row) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();
    const last = sh.getLastRow();
    const recent = last > 1 ? sh.getRange(Math.max(2, last - 50), 1, Math.min(51, last - 1), 3).getValues() : [];
    if (recent.some(r => r[0] === t && r[2] === SAMPLE_DEVICE)) return;
    sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}

function startSampleLive() {
  stopSampleLive();
  ScriptApp.newTrigger('sampleTick').timeBased().everyMinutes(5).create();
  sampleTick();
  Logger.log('Sample live on: a new row every 5 minutes. Run stopSampleLive() to stop.');
}

function stopSampleLive() {
  ScriptApp.getProjectTriggers().filter(tr => tr.getHandlerFunction() === 'sampleTick').forEach(tr => ScriptApp.deleteTrigger(tr));
}

function clearSampleData() {
  stopSampleLive();
  removeSampleRows_();
  Logger.log('Sample rows deleted.');
}

function removeSampleRows_() {
  const sh = sheet_();
  const last = sh.getLastRow();
  if (last < 2) return;
  const all = sh.getRange(2, 1, last - 1, HEAD.length).getValues();
  const keep = all.filter(r => r[2] !== SAMPLE_DEVICE);
  if (keep.length === all.length) return;
  sh.getRange(2, 1, last - 1, HEAD.length).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, HEAD.length).setValues(keep);
}
