/* arc live dashboard: reads the Google Sheet archive through its Apps Script URL
   (cloud/arc_telemetry.gs) and redraws every minute. */
(function () {
  const TZ = 'America/New_York';
  const REFRESH_MS = 60 * 1000;
  const LIVE_MIN = 10;                 // newest row younger than this = live
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- where the data is ---------- */
  const qs = new URLSearchParams(location.search);
  // the arc archive (Apps Script /exec URL; read-only without the write key). ?src= overrides it.
  const DEFAULT_SRC = 'https://script.google.com/macros/s/AKfycbxXgp940t9g-RZeeDi746u9COnWxlAFW7c1XFxog8RyUv-Cvps-FbZyGE7cdJ1Bj7wz/exec';
  let src = qs.get('src') || localStorage.getItem('arc-dash-src') || (() => {
    try { return (JSON.parse(localStorage.getItem('arc-cloud')) || {}).url; } catch (e) { return ''; }
  })() || DEFAULT_SRC;
  if (qs.get('src')) localStorage.setItem('arc-dash-src', src);
  let device = qs.get('device') || '';
  let hours = 24;
  let viewDay = qs.get('day') || '';   // '' = live; else an ET day 'YYYY-MM-DD'

  /* ---------- Eastern Time ---------- */
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const parts = t => { const o = {}; fmt.formatToParts(new Date(t)).forEach(p => { o[p.type] = p.value; }); return o; };
  const hourOf = t => +parts(t).hour;
  const dayOf = t => { const p = parts(t); return `${p.year}-${p.month}-${p.day}`; };
  const clock = t => { const p = parts(t); return `${p.hour}:${p.minute}`; };
  const isNight = t => { const h = hourOf(t); return h >= 22 || h < 6; };
  // 00:00 ET of an ET day, and the next one (05:00Z is 00:00 EST or 01:00 EDT)
  const dayStart = d => { const g = Date.parse(d + 'T05:00:00Z'); return g - hourOf(g) * 3600e3; };
  const dayEnd = d => dayStart(new Date(Date.parse(d + 'T12:00:00Z') + 86400e3).toISOString().slice(0, 10));
  const dayLabel = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

  /* ---------- fetch ---------- */
  async function get(params) {
    const u = new URL(src);
    Object.entries(params).forEach(([k, v]) => { if (v !== '' && v != null) u.searchParams.set(k, v); });
    const r = await fetch(u.toString());
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'archive error');
    return j;
  }

  let last = null;
  async function load() {
    if (!src) { $('setup').hidden = false; setLive(null); return; }
    try {
      const now = Date.now();
      const win = viewDay ? { from: dayStart(viewDay), to: dayEnd(viewDay) - 1 } : { from: now - 48 * 3600e3, to: now + 3600e3 };
      const [recent, sum, every] = await Promise.all([
        get({ ...win, device }),
        get({ summary: 'days', device }),
        device ? get({ summary: 'days' }) : null,   // the full sleeve list, not just the chosen one
      ]);
      recent.devices = (every || recent).devices;
      $('err').hidden = true;
      if (!device && recent.devices.length > 1) {            // several sleeves: a real one with the newest row,
        const real = recent.rows.filter(r => r.device !== 'sample'); //   else the sample
        const newest = (real.length ? real : recent.rows)[(real.length ? real : recent.rows).length - 1];
        device = newest ? newest.device : recent.devices.find(d => d !== 'sample') || recent.devices[0];
        return load();
      }
      last = { rows: recent.rows.map(norm), days: sum.days, devices: recent.devices, now: recent.now || now };
      draw();
    } catch (e) {
      $('err').hidden = false;
      $('err').textContent = 'Could not read the archive: ' + e.message + '. Check the /exec URL and that the web app is deployed for "Anyone".';
      setLive(null);
    }
  }
  const n = v => (v === '' || v == null || !isFinite(Number(v)) ? null : Number(v));
  const norm = r => ({ t: Number(r.t), avg: n(r.knee_avg), min: n(r.knee_min), max: n(r.knee_max), moves: Number(r.moves) || 0, cushion: r.cushion || '', device: r.device });

  /* ---------- draw ---------- */
  function setLive(t) {
    const el = $('live');
    if (!t) { el.className = 'pill'; el.lastElementChild.textContent = src ? 'No data yet' : 'Not connected'; return; }
    const m = Math.round((Date.now() - t) / 60000);
    const live = m <= LIVE_MIN;
    el.className = 'pill ' + (live ? 'live' : 'stale');
    el.lastElementChild.textContent = live ? 'Live · updated ' + (m < 1 ? 'just now' : m + ' min ago') : 'No new data for ' + ago(m);
  }
  const ago = m => (m < 60 ? m + ' min' : m < 48 * 60 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' days');

  function draw() {
    const { rows, days, devices } = last;
    const sel = $('device');
    if (devices.length > 1) {
      sel.hidden = false;
      sel.innerHTML = devices.map(d => `<option ${d === device ? 'selected' : ''}>${esc(d)}</option>`).join('');
    }
    const daySel = $('day');
    if (viewDay && !days.some(d => d.day === viewDay)) days.push({ day: viewDay, hours: 0, moves: 0, night_moves: 0, knee_avg: '', knee_min: '', knee_max: '' });
    daySel.innerHTML = '<option value="">Live</option>' + days.slice().reverse().map(d => `<option value="${d.day}" ${d.day === viewDay ? 'selected' : ''}>${dayLabel(d.day)}</option>`).join('');
    $('range').style.display = viewDay ? 'none' : '';
    const newest = rows.length ? rows[rows.length - 1] : null;
    if (viewDay) {
      const el = $('live'); el.className = 'pill'; el.lastElementChild.textContent = 'Past day · ' + dayLabel(viewDay);
      const from = dayStart(viewDay), to = dayEnd(viewDay);
      tiles(rows, newest, viewDay);
      kneeChart(rows, from, to);
      movesChart(rows, from, to);
    } else {
      setLive(newest && newest.t + 5 * 60e3);
      tiles(rows, newest, dayOf(Date.now()));
      const from = Date.now() - hours * 3600e3;
      kneeChart(rows.filter(r => r.t >= from), from, Date.now());
      movesChart(rows.filter(r => r.t >= from), from, Date.now());
    }
    table(days);
    dayCharts(days);
    $('foot').textContent = `Source: Google Sheet via Apps Script · refreshes every minute · last checked ${clock(Date.now())} ET`;
  }

  function tiles(rows, newest, today) {
    const live = today === dayOf(Date.now()), when = live ? 'today' : 'that day';
    const tr = rows.filter(r => dayOf(r.t) === today);
    let run = 0, best = 0, prev = null;
    tr.forEach(r => {
      const contiguous = prev && r.t - prev.t <= 5 * 60e3;
      run = r.moves === 0 ? (contiguous && run ? run + 5 : 5) : 0;
      best = Math.max(best, run);
      prev = r;
    });
    const t = [
      [live ? 'Knee now' : 'Knee, last row', newest && newest.avg != null ? newest.avg.toFixed(1) + '°' : '—', newest ? 'at ' + clock(newest.t) + ' ET' : 'no rows yet'],
      ['Moves ' + when, tr.reduce((s, r) => s + r.moves, 0), tr.length ? (tr.length * 5 / 60).toFixed(1) + ' h recorded ' + when : 'nothing ' + when + (live ? ' yet' : '')],
      ['Longest still ' + when, best ? (best >= 60 ? (best / 60).toFixed(1) + ' h' : best + ' min') : '—', 'no move counted'],
      ['Cushion', newest ? newest.cushion || '—' : '—', live ? 'latest 5 minutes' : 'last row of the day'],
    ];
    $('tiles').innerHTML = t.map(([a, b, c]) => `<div class="tile"><div class="small">${a}</div><div class="num">${esc(b)}</div><div class="small">${esc(c)}</div></div>`).join('');
  }

  const W = 900, H = 240, L = 44, R = 12, T = 12, B = 28;
  const ink = () => getComputedStyle(document.documentElement);
  function frame(from, to, yMin, yMax, yTicks, yFmt) {
    const x = t => L + (t - from) / (to - from) * (W - L - R);
    const y = v => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
    let s = '';
    // night shading
    for (let t = Math.floor(from / 3600e3) * 3600e3; t < to; t += 3600e3) {
      if (isNight(t)) s += `<rect x="${Math.max(L, x(t))}" y="${T}" width="${Math.max(0, Math.min(x(t + 3600e3), W - R) - Math.max(L, x(t)))}" height="${H - T - B}" fill="var(--night-bg)"/>`;
    }
    yTicks.forEach(v => { s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${yFmt(v)}</text>`; });
    const step = (to - from) / 3600e3 <= 6 ? 1 : (to - from) / 3600e3 <= 24 ? 3 : 6;
    for (let t = Math.ceil(from / 3600e3) * 3600e3; t <= to; t += 3600e3) {
      if (hourOf(t) % step) continue;
      s += `<text x="${x(t)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--muted)">${clock(t)}</text>`;
    }
    return { x, y, s };
  }
  const ticks = (lo, hi, k = 4) => {
    const raw = (hi - lo) / k, mag = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 5, 10].map(m => m * mag).find(m => m >= raw);
    // floor/ceil so the ticks always cover lo..hi (a scale that stops short lets bars run off the chart)
    const out = []; for (let v = Math.floor(lo / st + 1e-9) * st; v < hi + st - 1e-9; v += st) out.push(+v.toFixed(6)); return out;
  };

  function kneeChart(rows, from, to) {
    const box = $('knee');
    const vals = rows.flatMap(r => [r.min, r.max, r.avg]).filter(v => v != null);
    if (!vals.length) { box.innerHTML = '<p class="small">No knee data in this window.</p>'; return; }
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = Math.max(2, (hi - lo) * 0.1); lo -= pad; hi += pad;
    const tk = ticks(lo, hi); lo = Math.min(lo, tk[0]); hi = Math.max(hi, tk[tk.length - 1]);
    const f = frame(from, to, lo, hi, tk, v => v + '°');
    // split into runs where rows are contiguous (gap > 10 min = no line)
    const runs = []; let cur = [];
    rows.forEach((r, i) => { if (r.avg == null) return; if (cur.length && r.t - cur[cur.length - 1].t > 10 * 60e3) { runs.push(cur); cur = []; } cur.push(r); });
    if (cur.length) runs.push(cur);
    const cx = r => f.x(r.t + 2.5 * 60e3);
    let band = '', line = '';
    runs.forEach(run => {
      band += `<path d="M${run.map(r => `${cx(r)},${f.y(r.max ?? r.avg)}`).join('L')}L${run.slice().reverse().map(r => `${cx(r)},${f.y(r.min ?? r.avg)}`).join('L')}Z" fill="var(--band)" opacity=".8"/>`;
      line += run.length > 1 ? `<path d="M${run.map(r => `${cx(r)},${f.y(r.avg)}`).join('L')}" fill="none" stroke="var(--green)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
        : `<circle cx="${cx(run[0])}" cy="${f.y(run[0].avg)}" r="4" fill="var(--green)"/>`;
    });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Knee angle, ${viewDay ? dayLabel(viewDay) : 'last ' + hours + ' hours'}">${f.s}${band}${line}
      <line id="kx" y1="${T}" y2="${H - B}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>
      <circle id="kd" r="5" fill="var(--green)" stroke="#fff" stroke-width="2" visibility="hidden"/>
      <rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent" id="khit"/></svg><div class="tip" id="ktip"></div>`;
    const svg = box.querySelector('svg'), tip = $('ktip'), pts = rows.filter(r => r.avg != null);
    const hit = $('khit');
    hit.addEventListener('mousemove', e => {
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      let best = null; pts.forEach(r => { if (!best || Math.abs(cx(r) - p.x) < Math.abs(cx(best) - p.x)) best = r; });
      if (!best || Math.abs(cx(best) - p.x) > 30) { hide(); return; }
      const kx = $('kx'), kd = $('kd');
      kx.setAttribute('x1', cx(best)); kx.setAttribute('x2', cx(best)); kx.setAttribute('visibility', 'visible');
      kd.setAttribute('cx', cx(best)); kd.setAttribute('cy', f.y(best.avg)); kd.setAttribute('visibility', 'visible');
      tip.style.display = 'block';
      tip.innerHTML = `<b style="font-weight:500">${clock(best.t)}–${clock(best.t + 5 * 60e3)} ET</b><br>Knee ${best.avg.toFixed(1)}° (${best.min ?? '–'}° to ${best.max ?? '–'}°)<br>${best.moves} move${best.moves === 1 ? '' : 's'} · ${esc(best.cushion || '—')}`;
      const bw = box.clientWidth, px = cx(best) / W * bw;
      tip.style.left = Math.min(bw - tip.offsetWidth, Math.max(0, px + 12)) + 'px';
      tip.style.top = '8px';
    });
    const hide = () => { tip.style.display = 'none'; $('kx').setAttribute('visibility', 'hidden'); $('kd').setAttribute('visibility', 'hidden'); };
    hit.addEventListener('mouseleave', hide);
  }

  function movesChart(rows, from, to) {
    const box = $('moves');
    const h0 = Math.floor(from / 3600e3) * 3600e3;
    const bins = [];
    for (let t = h0; t < to; t += 3600e3) bins.push({ t, moves: 0, rec: 0 });
    rows.forEach(r => { const b = bins[Math.floor((r.t - h0) / 3600e3)]; if (b) { b.moves += r.moves; b.rec++; } });
    const maxM = Math.max(4, ...bins.map(b => b.moves));
    const tk = ticks(0, maxM, 3);
    const f = frame(h0, to, 0, tk[tk.length - 1], tk, v => v);
    const bw = Math.max(2, f.x(h0 + 3600e3) - f.x(h0) - 2);
    const bars = bins.map(b => {
      if (!b.rec) return '';
      const y = f.y(b.moves), x = f.x(b.t) + 1, h = f.y(0) - y;
      const label = `${clock(b.t)}–${clock(b.t + 3600e3)} ET: ${b.moves} move${b.moves === 1 ? '' : 's'} (${b.rec * 5} min recorded)`;
      return `<g><title>${label}</title><rect x="${x - 1}" y="${T}" width="${bw + 2}" height="${H - T - B}" fill="transparent"/>` +
        (b.moves ? `<path d="M${x},${f.y(0)}V${y + Math.min(4, h)}q0,-4 4,-4h${bw - 8}q4,0 4,4V${f.y(0)}Z" fill="var(--green)"/>` : `<rect x="${x}" y="${f.y(0) - 2}" width="${bw}" height="2" fill="var(--line)"/>`) + '</g>';
    }).join('');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Moves per hour">${f.s}<line x1="${L}" x2="${W - R}" y1="${f.y(0)}" y2="${f.y(0)}" stroke="var(--muted)" stroke-width="1"/>${bars}</svg>`;
  }

  function dayCharts(days) {
    const mBox = $('daymoves'), kBox = $('dayknee');
    if (!days.length) { mBox.innerHTML = kBox.innerHTML = '<p class="small">No days yet.</p>'; return; }
    const n = days.length, slot = (W - L - R) / n;
    const x = i => L + i * slot + slot / 2;
    const every = Math.ceil(n / 10);
    const xLabels = days.map((d, i) => (i % every && i !== n - 1 ? '' : `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--muted)">${dayLabel(d.day).replace(/^\w+, /, '')}</text>`)).join('');
    const grid = (tk, y, fmtV) => tk.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${fmtV(v)}</text>`).join('');
    // moves per day: day part + night part stacked, 2px gap between them
    const mt = ticks(0, Math.max(4, ...days.map(d => d.moves)), 3), mHi = mt[mt.length - 1];
    const my = v => T + (1 - v / mHi) * (H - T - B);
    const bw = Math.max(3, Math.min(28, slot - 4));
    const bars = days.map((d, i) => {
      const nm = d.night_moves, dm = d.moves - nm, x0 = x(i) - bw / 2;
      const tip = `<title>${dayLabel(d.day)}: ${d.moves} moves (${nm} at night), ${d.hours} h recorded</title>`;
      const nTop = my(nm), dTop = my(d.moves);
      return `<g>${tip}<rect x="${x0 - 2}" y="${T}" width="${bw + 4}" height="${H - T - B}" fill="transparent"/>` +
        (nm ? `<rect x="${x0}" y="${nTop}" width="${bw}" height="${my(0) - nTop}" fill="var(--night)"/>` : '') +
        (dm ? `<path d="M${x0},${(nm ? nTop - 2 : my(0))}V${dTop + 3}q0,-3 3,-3h${bw - 6}q3,0 3,3V${(nm ? nTop - 2 : my(0))}Z" fill="var(--green)"/>` : '') + '</g>';
    }).join('');
    mBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Moves per day">${grid(mt, my, v => v)}<line x1="${L}" x2="${W - R}" y1="${my(0)}" y2="${my(0)}" stroke="var(--muted)"/>${bars}${xLabels}</svg>`;
    // highest knee bend per day
    const kd = days.filter(d => d.knee_max !== '');
    if (!kd.length) { kBox.innerHTML = '<p class="small">No knee data yet.</p>'; return; }
    const vals = kd.map(d => +d.knee_max);
    const kt = ticks(Math.max(0, Math.min(...vals) - 5), Math.max(...vals) + 5, 4);
    const lo = kt[0], hi = kt[kt.length - 1], ky = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const pts = days.map((d, i) => (d.knee_max === '' ? null : [x(i), ky(+d.knee_max), d])).filter(Boolean);
    kBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Highest knee bend per day">${grid(kt, ky, v => v + '°')}
      <path d="M${pts.map(p => p[0] + ',' + p[1]).join('L')}" fill="none" stroke="var(--green)" stroke-width="2" stroke-linejoin="round"/>
      ${pts.map(p => `<g><title>${dayLabel(p[2].day)}: highest ${p[2].knee_max}°</title><circle cx="${p[0]}" cy="${p[1]}" r="10" fill="transparent"/><circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--green)" stroke="#fff" stroke-width="2"/></g>`).join('')}${xLabels}</svg>`;
  }

  function table(days) {
    const tb = $('days').tBodies[0];
    if (!days.length) { tb.innerHTML = '<tr><td colspan="6" class="small">No days in the archive yet.</td></tr>'; return; }
    tb.innerHTML = days.slice().reverse().map(d => `<tr data-day="${d.day}" style="cursor:pointer" title="Open this day"><td>${dayLabel(d.day)}</td><td>${d.hours}</td><td>${d.moves}</td><td>${d.night_moves}</td><td>${d.knee_avg === '' ? '—' : d.knee_avg}</td><td>${d.knee_min === '' ? '—' : d.knee_min + ' – ' + d.knee_max}</td></tr>`).join('');
  }

  async function csv() {
    const btn = $('csv'); btn.disabled = true; btn.textContent = 'Preparing…';
    try {
      const j = await get({ from: 1, to: Date.now() + 3600e3, device });
      const cols = ['t', 'time_et', 'device', 'knee_avg', 'knee_min', 'knee_max', 'thigh_tilt', 'calf_tilt', 'moves', 'cushion', 'night', 'stage', 'readings'];
      const q = v => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v);
      const text = '﻿' + [cols.join(',')].concat(j.rows.map(r => cols.map(c => q(r[c] ?? '')).join(','))).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      a.download = `arc-telemetry-${device || 'all'}-to-${dayOf(Date.now())}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { alert('Could not download: ' + e.message); }
    btn.disabled = false; btn.textContent = 'Download all rows (CSV)';
  }

  /* ---------- controls ---------- */
  $('range').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    hours = +b.dataset.h;
    $('range').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (last) draw();
  });
  $('device').addEventListener('change', e => { device = e.target.value; load(); });
  const openDay = d => { viewDay = d; load(); scrollTo({ top: 0, behavior: 'smooth' }); };
  $('day').addEventListener('change', e => openDay(e.target.value));
  $('days').addEventListener('click', e => { const tr = e.target.closest('tr[data-day]'); if (tr) openDay(tr.dataset.day); });
  $('csv').addEventListener('click', csv);
  $('go').addEventListener('click', () => {
    src = $('src').value.trim(); if (!src) return;
    localStorage.setItem('arc-dash-src', src);
    $('setup').hidden = true; load();
  });

  load();
  setInterval(load, REFRESH_MS);
})();
