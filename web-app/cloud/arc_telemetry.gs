/**
 * arc telemetry archive: Google Apps Script bound to a Google Sheet.
 *
 * The web app uploads its 5-minute angle-log rows here (POST), and the live dashboard
 * (dashboard.html) reads them back (GET). The sheet is the archive: one row per
 * 5 minutes per sleeve, never deleted by the app.
 *
 * Setup (once, in your own Google account):
 *   1. New Google Sheet -> Extensions -> Apps Script. Replace Code.gs with this file. Save.
 *   2. Project Settings -> Script properties -> add WRITE_KEY = any long random word.
 *      Only uploads that carry this key are saved.
 *   3. Deploy -> New deployment -> type "Web app".
 *      Execute as: Me.  Who has access: Anyone.  Deploy, allow access.
 *   4. Copy the Web app URL (ends in /exec). Put it and the WRITE_KEY into the web app:
 *      Clinician -> Research data -> Cloud archive.
 *   After editing this script, Deploy -> Manage deployments -> edit -> New version
 *   (the URL stays the same).
 *
 * GET  ?from=<ms>&to=<ms>[&device=<id>]   rows in that time range (default: last 48 h)
 * GET  ?summary=days[&device=<id>]        one row per day (US Eastern), all days
 * POST {key, device, rows:[...]}          add or update rows (same t + device = update)
 *
 * Anyone with the /exec URL can read the rows (no names in them: device id, angles,
 * moves, cushion state). Only holders of WRITE_KEY can add rows.
 */

const SHEET = 'blocks';
const HEAD = ['t', 'time_et', 'device', 'knee_avg', 'knee_min', 'knee_max', 'thigh_tilt', 'calf_tilt',
  'moves', 'cushion', 'night', 'stage', 'readings', 'uploaded_at'];
const TZ = 'America/New_York';
const MAX_ROWS_PER_POST = 500;

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    sh.getRange('B:B').setNumberFormat('@');          // keep "2026-12-06 09:05" as text
    sh.setFrozenRows(1);
  }
  return sh;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

const num_ = v => (v === '' || v == null || !isFinite(Number(v)) ? '' : Math.round(Number(v) * 10) / 10);

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'not JSON' }); }
  const key = PropertiesService.getScriptProperties().getProperty('WRITE_KEY');
  if (!key || body.key !== key) return out_({ ok: false, error: 'wrong key' });
  const device = String(body.device || 'sleeve').slice(0, 40);
  const rows = (body.rows || []).slice(0, MAX_ROWS_PER_POST);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_();
    const last = sh.getLastRow();
    const index = {};
    if (last > 1) {
      sh.getRange(2, 1, last - 1, 3).getValues().forEach((r, i) => { index[r[0] + '|' + r[2]] = i + 2; });
    }
    const now = new Date().toISOString();
    const add = [];
    let updated = 0;
    rows.forEach(r => {
      const t = Number(r.t);
      if (!isFinite(t)) return;
      const row = [t, String(r.time_et || ''), device, num_(r.knee_avg), num_(r.knee_min), num_(r.knee_max),
        num_(r.thigh_tilt), num_(r.calf_tilt), Number(r.moves) || 0, String(r.cushion || ''),
        r.night ? 'Night' : 'Day', String(r.stage || ''), Number(r.readings) || 0, now];
      const at = index[t + '|' + device];
      if (at) { sh.getRange(at, 1, 1, HEAD.length).setValues([row]); updated++; }
      else { add.push(row); index[t + '|' + device] = -1; }
    });
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, HEAD.length).setValues(add);
    return out_({ ok: true, added: add.length, updated: updated });
  } finally {
    lock.releaseLock();
  }
}

function readAll_(device) {
  const sh = sheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, HEAD.length).getValues()
    .filter(r => !device || r[2] === device)
    .map(r => {
      const o = {};
      HEAD.forEach((h, i) => { o[h] = r[i] instanceof Date ? r[i].toISOString() : r[i]; });
      return o;
    });
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  const device = p.device || '';
  const rows = readAll_(device);
  const devices = Array.from(new Set(rows.map(r => r.device)));
  if (p.summary === 'days') return out_({ ok: true, now: Date.now(), devices: devices, days: days_(rows) });
  const now = Date.now();
  const from = Number(p.from) || now - 48 * 3600 * 1000;
  const to = Number(p.to) || now + 3600 * 1000;
  const sel = rows.filter(r => r.t >= from && r.t <= to).sort((a, b) => a.t - b.t);
  return out_({ ok: true, now: now, devices: devices, rows: sel });
}

function days_(rows) {
  const by = {};
  rows.forEach(r => {
    const d = Utilities.formatDate(new Date(Number(r.t)), TZ, 'yyyy-MM-dd');
    const a = by[d] || (by[d] = { day: d, blocks: 0, moves: 0, night_moves: 0, knee_sum: 0, knee_n: 0, knee_min: '', knee_max: '' });
    a.blocks++;
    a.moves += Number(r.moves) || 0;
    if (r.night === 'Night') a.night_moves += Number(r.moves) || 0;
    if (r.knee_avg !== '') { a.knee_sum += Number(r.knee_avg); a.knee_n++; }
    if (r.knee_min !== '' && (a.knee_min === '' || r.knee_min < a.knee_min)) a.knee_min = Number(r.knee_min);
    if (r.knee_max !== '' && (a.knee_max === '' || r.knee_max > a.knee_max)) a.knee_max = Number(r.knee_max);
  });
  return Object.keys(by).sort().map(k => {
    const a = by[k];
    return { day: a.day, hours: Math.round(a.blocks * 5 / 6) / 10, moves: a.moves, night_moves: a.night_moves,
      knee_avg: a.knee_n ? Math.round(a.knee_sum / a.knee_n * 10) / 10 : '', knee_min: a.knee_min, knee_max: a.knee_max };
  });
}
