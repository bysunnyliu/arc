/* Angle log: one row per 5 minutes.
   Every reading from a connected sleeve (up to 20 a second) is folded into the
   current 5-minute block: knee average / min / max, thigh and calf tilt
   averages, how many movements, the cushion state and day/night. Blocks are
   saved in this browser's IndexedDB (288 rows a day) and downloaded as a CSV
   from the Research data screen. */
(function (ARC) {
  const DB = 'arc-log';
  const STORE = 'blocks5';
  const BLOCK = 5 * 60 * 1000;
  const SAVE_MS = 15000;          // save the open block this often

  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 2);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (d.objectStoreNames.contains('angles')) d.deleteObjectStore('angles'); // old every-reading log
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 't' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const stats = { todayCount: null, total: null, firstT: null, lastSaved: null, error: null };

  function tx(mode, fn) {
    return db().then(d => new Promise((resolve, reject) => {
      const t = d.transaction(STORE, mode);
      const out = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out);
      t.onerror = () => reject(t.error);
    }));
  }

  /* ---------- the open 5-minute block ---------- */
  let cur = null;        // block being filled
  let saveTimer = null;

  const blockStart = t => Math.floor(t / BLOCK) * BLOCK; // 5-minute marks line up in every time zone

  function emptyBlock(t) {
    return { t, n: 0, kSum: 0, kMin: Infinity, kMax: -Infinity, thSum: 0, thN: 0, shSum: 0, shN: 0, moves: 0, air: '', night: false, stage: '' };
  }

  function merge(a, b) { // fold saved block b into a (after a page reload in the same 5 minutes)
    a.n += b.n; a.kSum += b.kSum; a.kMin = Math.min(a.kMin, b.kMin); a.kMax = Math.max(a.kMax, b.kMax);
    a.thSum += b.thSum; a.thN += b.thN; a.shSum += b.shSum; a.shN += b.shN; a.moves += b.moves;
    return a;
  }

  async function save(block) {
    if (!block || !block.n) return;
    try {
      await tx('readwrite', s => s.put({ ...block }));
      stats.lastSaved = Date.now();
      stats.error = null;
    } catch (e) {
      stats.error = e.message;
    }
  }

  async function startBlock(t) {
    const b = emptyBlock(t);
    cur = b;
    try { // a block already saved for these 5 minutes (page was reloaded): keep its numbers
      const old = await tx('readonly', s => s.get(t));
      if (old && cur === b) merge(b, old);
      else if (!old) { stats.todayCount = (stats.todayCount || 0) + 1; stats.total = (stats.total || 0) + 1; if (!stats.firstT) stats.firstT = t; }
    } catch (e) { /* first run: nothing saved yet */ }
  }

  // r: { t, angle, thigh?, shin?, air, moved, night, stage }
  function add(r) {
    const t0 = blockStart(r.t);
    if (!cur || cur.t !== t0) {
      save(cur);
      startBlock(t0);
    }
    const b = cur;
    if (typeof r.angle === 'number' && !isNaN(r.angle)) {
      b.n++; b.kSum += r.angle; b.kMin = Math.min(b.kMin, r.angle); b.kMax = Math.max(b.kMax, r.angle);
    }
    if (typeof r.thigh === 'number') { b.thSum += r.thigh; b.thN++; }
    if (typeof r.shin === 'number') { b.shSum += r.shin; b.shN++; }
    if (r.moved) b.moves++;
    b.air = r.air || b.air;
    b.night = r.night;
    b.stage = r.stage;
    if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; save(cur); }, SAVE_MS);
  }

  const flush = () => save(cur);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('pagehide', flush);

  function range(from, to) {
    return db().then(d => new Promise((resolve, reject) => {
      const out = [];
      const req = d.transaction(STORE).objectStore(STORE).openCursor(IDBKeyRange.bound(from, to));
      req.onsuccess = () => { const c = req.result; if (c) { out.push(c.value); c.continue(); } else resolve(out); };
      req.onerror = () => reject(req.error);
    }));
  }

  async function refreshStats() {
    try {
      const now = Date.now();
      stats.todayCount = await tx('readonly', s => s.count(IDBKeyRange.bound(ARC.startOfDay(now), now + BLOCK)));
      stats.total = await tx('readonly', s => s.count());
      const first = await range(0, Infinity).then(r => r[0]);
      stats.firstT = first ? first.t : null;
    } catch (e) {
      stats.error = e.message;
    }
  }

  /* ---------- CSV ---------- */
  const COLS = ['Time (ET)', 'Knee avg', 'Knee min', 'Knee max', 'Thigh tilt', 'Calf tilt', 'Moves', 'Cushion', 'Day/Night', 'Care stage'];
  const CUSHION = { EMPTY: 'Empty', PUMP_ON: 'Filling', AIR_HOLD: 'Holding', DEFLATING: 'Letting out' };
  const f1 = v => (v == null || !isFinite(v) ? '' : (Math.round(v * 10) / 10).toFixed(1));
  const et = t => {
    const p = ARC.tzParts(t), z = n => String(n).padStart(2, '0');
    return `${p.y}-${z(p.m)}-${z(p.d)} ${z(p.h)}:${z(p.mi)}`; // minute precision: Excel reads it as a date-time
  };

  async function download(from, to, name) {
    await flush();
    const rows = (await range(from, to)).filter(b => b.n > 0);
    if (!rows.length) return 0;
    const lines = [COLS.join(',')];
    for (const b of rows) {
      lines.push([
        et(b.t), f1(b.kSum / b.n), f1(b.kMin), f1(b.kMax),
        b.thN ? f1(b.thSum / b.thN) : '', b.shN ? f1(b.shSum / b.shN) : '',
        b.moves, CUSHION[b.air] || b.air, b.night ? 'Night' : 'Day', b.stage,
      ].join(','));
    }
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }); // BOM so Excel reads UTF-8
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return rows.length;
  }

  async function clear() {
    cur = null;
    await tx('readwrite', s => s.clear());
    stats.todayCount = 0; stats.total = 0; stats.firstT = null;
  }

  ARC.angleLog = { add, flush, download, clear, refreshStats, range, stats, BLOCK_MIN: 5, current: () => cur };
  refreshStats();
})(window.ARC);
