// Builds the arc motion-data graphics as Figma-friendly SVG strings.
// Runs in a browser page (build.py) so every text width is measured with the real fonts:
// all text is start-anchored at a computed x (Figma's SVG import ignores text-anchor),
// no CSS classes, no filters; group ids become Figma layer names.
window.buildCharts = async function (rows, summary) {
  const C = { forest: '#163F33', teal: '#2FA58A', blue: '#3466D6', mint: '#7BE0A6', sun: '#FFB547' };
  const INK = { primary: '#163F33', secondary: '#5C7970', muted: '#7F958F' };
  const GS = 'General Sans', FD = 'Feature Deck';
  await Promise.all([document.fonts.load(`20px "${GS}"`), document.fonts.load(`20px "${FD}"`)]);
  const cv = document.createElement('canvas').getContext('2d');
  const tw = (s, size, fam = GS) => { cv.font = `${size}px "${fam}"`; return cv.measureText(s).width; };
  const f = n => (Math.round(n * 100) / 100).toString();
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const T = (s, x, y, o = {}) => {
    const size = o.size || 20, fam = o.fam || GS, w = tw(s, size, fam);
    const x0 = o.anchor === 'end' ? x - w : o.anchor === 'middle' ? x - w / 2 : x;
    return `<text x="${f(x0)}" y="${f(y)}" font-family="${fam}" font-size="${size}" fill="${o.fill || INK.primary}">${esc(s)}</text>`;
  };
  const svg = (id, w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">\n<g id="${nid(id)}">\n${body}\n</g>\n</svg>\n`;
  const nid = s => s.replace(/[\s·]+/g, '_');
  const PAD = 48;   // white card behind a chart so it reads on the brand gradients (delete the Card layer on a plain slide)
  const carded = (id, w, h, body) => svg(id, w + 2 * PAD, h + 2 * PAD,
    `<rect id="Card" x="0.5" y="0.5" width="${w + 2 * PAD - 1}" height="${h + 2 * PAD - 1}" rx="28" fill="#FFFFFF" fill-opacity="0.86" stroke="${C.forest}" stroke-opacity="0.08"/>\n<g id="Chart" transform="translate(${PAD} ${PAD})">\n${body}\n</g>`);
  const G = (id, parts) => `<g id="${nid(id)}">\n${[].concat(parts).join('\n')}\n</g>`;
  // bar with a 4px rounded data-end, square at the baseline
  const bar = (x, y0, w, y1, fill, r = 4) => {
    r = Math.min(r, (y1 - y0) / 2, w / 2);
    return `<path d="M${f(x)} ${f(y1)}V${f(y0 + r)}A${r} ${r} 0 0 1 ${f(x + r)} ${f(y0)}H${f(x + w - r)}A${r} ${r} 0 0 1 ${f(x + w)} ${f(y0 + r)}V${f(y1)}Z" fill="${fill}"/>`;
  };
  const rect = (x, y, w, h, fill) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"/>`;
  const hair = (x0, x1, y, op = 0.14) => `<line x1="${f(x0)}" y1="${f(y)}" x2="${f(x1)}" y2="${f(y)}" stroke="${C.forest}" stroke-opacity="${op}" stroke-width="1"/>`;

  const W = 1600, L = 60, N = rows.length, slot = (W - L) / N, BW = 24, LAST = N - 7;
  const cx = i => L + slot * (i + 0.5);
  const DATES = [[0, 'Nov 8'], [7, 'Nov 15'], [14, 'Nov 22'], [21, 'Nov 29']];
  const out = {};

  // shared plot frame: last-7-days band, period labels, grid, y ticks, date ticks
  function frame(pt, pb, max, step, unit = '') {
    const y = v => pb - (v / max) * (pb - pt);
    const bandX = L + slot * LAST;
    const band = G('Last 7 days band', [
      `<rect x="${f(bandX)}" y="${f(pt - 48)}" width="${f(W - bandX)}" height="${f(pb - pt + 48)}" rx="12" fill="${C.mint}" fill-opacity="0.16"/>`,
    ]);
    const periods = G('Period labels', [
      T('Baseline · Nov 8–27', L, pt - 18, { size: 18, fill: INK.secondary }),
      T('Last 7 days · Nov 28–Dec 4', bandX + 14, pt - 18, { size: 18, fill: INK.secondary }),
    ]);
    const grid = [], ticks = [];
    for (let v = 0; v <= max + 1e-9; v += step) {
      grid.push(hair(L, W, y(v), v === 0 ? 0.32 : 0.12));
      ticks.push(T(`${v}${unit}`, L - 14, y(v) + 6, { size: 18, fill: INK.secondary, anchor: 'end' }));
    }
    const dates = DATES.map(([i, s]) => T(s, cx(i), pb + 36, { size: 18, fill: INK.secondary, anchor: 'middle' }));
    return { y, parts: [band, periods, G('Grid', grid), G('Y axis', ticks), G('Dates', dates)] };
  }
  const swatch = (x, yb, fill) => `<rect x="${f(x)}" y="${f(yb - 14)}" width="14" height="14" rx="3" fill="${fill}"/>`;
  function legend(items, yb) {          // items: [mark(x, yb) -> svg, label]
    let x = 0; const parts = [];
    for (const [mark, label] of items) { parts.push(mark(x, yb)); parts.push(T(label, x + 22, yb, { size: 18, fill: INK.primary })); x += 22 + tw(label, 18) + 32; }
    return G('Legend', parts);
  }

  // 01 · stat tiles
  {
    const tiles = [], TWd = (W - 3 * 24) / 4, TH = 214;
    summary.tiles.forEach((t, k) => {
      const x = k * (TWd + 24), p = [];
      p.push(`<rect x="${f(x)}" y="0" width="${f(TWd)}" height="${TH}" rx="20" fill="#FFFFFF" fill-opacity="0.78" stroke="${C.forest}" stroke-opacity="0.1"/>`);
      p.push(T(t.label, x + 28, 50, { size: 20, fill: INK.secondary }));
      p.push(T(t.value, x + 28, 136, { size: 76, fam: FD }));
      const dw = tw(t.delta, 18), pw = 14 + 10 + 8 + dw + 14, py = 158;
      p.push(`<rect x="${f(x + 28)}" y="${py}" width="${f(pw)}" height="34" rx="17" fill="${C.sun}" fill-opacity="0.34"/>`);
      const ax = x + 28 + 14, ay = py + 17;
      p.push(t.up ? `<path d="M${f(ax)} ${f(ay + 4)}L${f(ax + 5)} ${f(ay - 4)}L${f(ax + 10)} ${f(ay + 4)}Z" fill="${C.forest}"/>`
                  : `<path d="M${f(ax)} ${f(ay - 4)}L${f(ax + 5)} ${f(ay + 4)}L${f(ax + 10)} ${f(ay - 4)}Z" fill="${C.forest}"/>`);
      p.push(T(t.delta, ax + 18, py + 23, { size: 18 }));
      p.push(T(t.vs, x + 28 + pw + 12, py + 23, { size: 18, fill: INK.secondary }));
      tiles.push(G(t.label, p));
    });
    const note = T('Last 7 days (Nov 28–Dec 4) vs baseline (Nov 8–27). Daily averages.', 0, TH + 36, { size: 16, fill: INK.muted });
    out['01_stat_tiles'] = svg('Stat tiles', W, TH + 44, [G('Tiles', tiles), G('Note', note)].join('\n'));
  }

  // 02 · knee moves per day, own vs with help (stacked)
  {
    const pt = 156, pb = 526, fr = frame(pt, pb, 12, 2), y = fr.y, bars = [];
    rows.forEach((r, i) => {
      const x = cx(i) - BW / 2, top = r.own + r.helped, p = [];
      if (r.helped > 0) {
        p.push(rect(x, y(r.own), BW, pb - y(r.own), C.teal));
        p.push(bar(x, y(top), BW, y(r.own) - 2, C.blue));
      } else p.push(bar(x, y(r.own), BW, pb, C.teal));
      bars.push(G(r.date, p));
    });
    const lg = legend([[(x, yb) => swatch(x, yb, C.teal), 'Own move'], [(x, yb) => swatch(x, yb, C.blue), 'Moved with help']], 78);
    out['02_moves_per_day'] = carded('Knee moves per day', W, pb + 48, [
      G('Title', T('Knee moves per day: own vs with help', 0, 32, { size: 28 })), lg, ...fr.parts, G('Bars', bars)].join('\n'));
  }

  // 03 · night wakes per night
  {
    const pt = 122, pb = 362, fr = frame(pt, pb, 4, 1), y = fr.y, bars = [];
    rows.forEach((r, i) => { if (r.wakes > 0) bars.push(G(r.date, bar(cx(i) - BW / 2, y(r.wakes), BW, pb, C.teal))); });
    out['03_night_wakes'] = carded('Night wakes per night', W, pb + 48, [
      G('Title', T('Night wakes per night', 0, 32, { size: 28 })), ...fr.parts, G('Bars', bars)].join('\n'));
  }

  // 04 · knee angle in each day's stretches, start to reached
  {
    const pt = 196, pb = 536, fr = frame(pt, pb, 40, 10, '°'), y = fr.y, marks = [];
    const ring = (x, yy) => `<circle cx="${f(x)}" cy="${f(yy)}" r="5" stroke="${C.teal}" stroke-width="2"/>`;
    const dot = (x, yy) => `<circle cx="${f(x)}" cy="${f(yy)}" r="6" fill="${C.teal}"/>`;
    rows.forEach((r, i) => {
      const x = cx(i), ys = y(r.start), yr = y(r.reached);
      marks.push(G(r.date, [`<line x1="${f(x)}" y1="${f(yr + 6)}" x2="${f(x)}" y2="${f(ys - 6)}" stroke="${C.teal}" stroke-width="2" stroke-linecap="round"/>`, ring(x, ys), dot(x, yr)]));
    });
    const lg = legend([[(x, yb) => ring(x + 7, yb - 7), 'Angle the knee started at'], [(x, yb) => dot(x + 7, yb - 7), 'Bend it reached']], 112);
    out['04_knee_angle'] = carded('Knee angle in stretches', W, pb + 48, [
      G('Title', [T('Knee angle in each day’s stretches: start to reached', 0, 32, { size: 28 }),
                  T('Average over the day’s cushion stretches. The line runs from the angle the knee started at to the bend it reached.', 0, 66, { size: 18, fill: INK.secondary })]),
      lg, ...fr.parts, G('Stretches', marks)].join('\n'));
  }

  // 05 · week by week table
  {
    const COLS = [['Days', ''], ['Own moves', 'per day'], ['Helped moves', 'per day'], ['Night wakes', 'per night'], ['Awake min', 'per night'], ['Bend gained', 'per stretch']];
    const WK = 440, colR = k => WK + (k + 1) * ((W - WK) / COLS.length) - 20, y0 = 144, RH = 64, parts = [];
    const head = [T('Week', 20, 116, { size: 18, fill: INK.secondary })];
    COLS.forEach(([a, b], k) => { head.push(T(a, colR(k), b ? 92 : 116, { size: 18, fill: INK.secondary, anchor: 'end' })); if (b) head.push(T(b, colR(k), 116, { size: 18, fill: INK.secondary, anchor: 'end' })); });
    summary.weeks.forEach((w, r) => {
      const top = y0 + r * RH, p = [];
      if (w.latest) p.push(`<rect x="0" y="${top}" width="${W}" height="${RH}" rx="12" fill="${C.mint}" fill-opacity="0.18"/>`);
      else p.push(hair(0, W, top + RH, 0.12));
      p.push(T(w.name, 20, top + 41, { size: 24 }));
      p.push(T(w.range, 20 + tw(w.name, 24) + 14, top + 41, { size: 20, fill: INK.secondary }));
      w.vals.forEach((v, k) => p.push(T(v, colR(k), top + 41, { size: 24, anchor: 'end' })));
      parts.push(G(`${w.name} ${w.range}`, p));
    });
    out['05_week_by_week'] = carded('Week by week', W, y0 + summary.weeks.length * RH + 8, [
      G('Title', T('Week by week', 0, 32, { size: 28 })), G('Header', [...head, hair(0, W, y0, 0.32)]), G('Rows', parts)].join('\n'));
  }

  // 06 · data note
  out['06_sample_data_note'] = svg('Sample data note', 1200, 28,
    T('Sample data simulated by the arc web app for one demo patient, Nov 8 to Dec 4 2026. Not a real patient.', 0, 20, { size: 18, fill: INK.muted }));
  return out;
};
