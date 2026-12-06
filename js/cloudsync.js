/* Cloud archive: every minute, send the angle log's 5-minute rows to a Google Sheet
   (Apps Script web app, cloud/arc_telemetry.gs). The sheet keeps every row, and
   dashboard.html reads it, so anyone with the dashboard link sees the same data.
   The open block is re-sent until its 5 minutes are over (the sheet updates it). */
(function (ARC) {
  const KEY = 'arc-cloud';
  const EVERY_MS = 60 * 1000;
  const BATCH = 300;
  const BLOCK = 5 * 60 * 1000;

  // The team's archive is the default, so nobody has to paste the URL (the dashboard reads the same one).
  const DEFAULT_URL = 'https://script.google.com/macros/s/AKfycbxXgp940t9g-RZeeDi746u9COnWxlAFW7c1XFxog8RyUv-Cvps-FbZyGE7cdJ1Bj7wz/exec';
  // Write key built in on purpose (team decision): every copy of the web app uploads without set-up.
  // Note: this file is public, so anyone who reads it can write to the sheet.
  const DEFAULT_KEY = 'arc';   // <- paste the WRITE_KEY from Apps Script (Project settings -> Script properties) here
  const cfg = () => {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
    return { ...c, url: c.url || DEFAULT_URL, key: c.key || DEFAULT_KEY };
  };
  const setCfg = patch => { localStorage.setItem(KEY, JSON.stringify({ ...cfg(), ...patch })); };

  // one-time setup by link: index.html?cloud=<exec URL>&cloudkey=<key>
  const qs = new URLSearchParams(location.search);
  if (qs.get('cloud')) {
    setCfg({ url: qs.get('cloud'), key: qs.get('cloudkey') || cfg().key || '' });
    history.replaceState(null, '', location.pathname + location.hash);
  }

  const status = { lastOk: null, lastErr: null, sending: false, rowsSent: 0 };

  const CUSHION = { EMPTY: 'Empty', PUMP_ON: 'Filling', AIR_HOLD: 'Holding', DEFLATING: 'Letting out' };
  const f1 = v => (v == null || !isFinite(v) ? '' : Math.round(v * 10) / 10);
  const et = t => {
    const p = ARC.tzParts(t), z = n => String(n).padStart(2, '0');
    return `${p.y}-${z(p.m)}-${z(p.d)} ${z(p.h)}:${z(p.mi)}`;
  };
  const toRow = b => ({
    t: b.t, time_et: et(b.t),
    knee_avg: f1(b.kSum / b.n), knee_min: f1(b.kMin), knee_max: f1(b.kMax),
    thigh_tilt: b.thN ? f1(b.thSum / b.thN) : '', calf_tilt: b.shN ? f1(b.shSum / b.shN) : '',
    moves: b.moves, cushion: CUSHION[b.air] || b.air || '', night: !!b.night, stage: b.stage || '', readings: b.n,
  });

  async function syncNow() {
    const c = cfg();
    if (!c.url || !c.key || status.sending) return false;
    if (navigator.onLine === false) { status.lastErr = 'Offline'; return false; }
    status.sending = true;
    try {
      await ARC.angleLog.flush();
      const from = c.sentUpTo || 0;                       // last block sent: send it again (it may have grown)
      const saved = (await ARC.angleLog.range(from, Date.now() + BLOCK)).filter(b => b.n > 0);
      const cur = ARC.angleLog.current();
      const byT = new Map(saved.map(b => [b.t, b]));
      if (cur && cur.n > 0) byT.set(cur.t, cur);
      const blocks = [...byT.values()].sort((a, b) => a.t - b.t).slice(0, BATCH);
      if (!blocks.length) { status.lastOk = Date.now(); status.lastErr = null; return true; }
      const res = await fetch(c.url, {                    // text/plain body: no CORS preflight for Apps Script
        method: 'POST',
        body: JSON.stringify({ key: c.key, device: c.device || 'room12', rows: blocks.map(toRow) }),
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'not saved');
      status.rowsSent += blocks.length;
      setCfg({ sentUpTo: blocks[blocks.length - 1].t });
      status.lastOk = Date.now();
      status.lastErr = null;
      if (blocks.length === BATCH) setTimeout(syncNow, 2000); // more waiting: keep going
      return true;
    } catch (e) {
      status.lastErr = e.message || String(e);
      return false;
    } finally {
      status.sending = false;
    }
  }

  setInterval(syncNow, EVERY_MS);
  window.addEventListener('online', syncNow);
  setTimeout(syncNow, 5000);

  const dashboardUrl = () => {
    const c = cfg();
    return c.url ? `dashboard.html?src=${encodeURIComponent(c.url)}` : 'dashboard.html';
  };

  ARC.cloud = { cfg, setCfg, status, syncNow, dashboardUrl };
})(window.ARC);
