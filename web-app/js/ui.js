/* Shared pieces: icons, knee drawing, nav, sheets, toast. */
(function (ARC) {
  const ic = (d, extra = '') =>
    `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

  ARC.icon = {
    home: ic('<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/>'),
    history: ic('<path d="M4 20h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/>'),
    play: ic('<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/>'),
    chat: ic('<path d="M5 18.5V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8.5z"/><path d="M9 9.5h6M9 12.5h4"/>'),
    sleeve: ic('<rect x="6" y="4" width="12" height="16" rx="4"/><circle cx="12" cy="10" r="2"/>'),
    bell: ic('<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    back: ic('<path d="m15 6-6 6 6 6"/>'),
    close: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    chev: ic('<path d="m9 6 6 6-6 6"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 'width="14" height="14"'),
    moon: ic('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', 'width="14" height="14"'),
    sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 'width="14" height="14"'),
    check: ic('<path d="m5 12 5 5 9-10"/>', 'width="14" height="14"'),
    bt: ic('<path d="m7 7 10 10-5 5V2l5 5L7 17"/>'),
    usb: ic('<path d="M12 3v14"/><path d="m9 6 3-3 3 3"/><path d="M7 11v2a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2"/><circle cx="12" cy="19" r="2"/>'),
    lock: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 'width="14" height="14"'),
    info: ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>', 'width="16" height="16"'),
  };

  ARC.logo = (size = 34, color = '#163F33', bg = '#FFFFFF') => `
    <svg width="${size}" height="${size * 0.96}" viewBox="8 14 100 96" aria-hidden="true">
      <path d="M100 22 C90 40 82 52 74 66 C64 84 56 94 46 94 C29.2 94 16 79.92 16 62 C16 44.08 29.2 30 46 30 C56 30 64 40 74 58 C82 72 90 84 100 102" fill="none" stroke="${color}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M62.7 40.37 C66.32 44.88 70 50.8 74 58 C77.76 64.58 81.52 70.72 85.49 77.25" fill="none" stroke="${bg}" stroke-width="25"/>
      <path d="M62.7 40.37 C66.32 44.88 70 50.8 74 58 C77.76 64.58 81.52 70.72 85.49 77.25" fill="none" stroke="${color}" stroke-width="15"/>
    </svg>`;

  /* Side view of the knee: thigh flat, shin bent down by `angle`. 0° right, 90° down.
     range = [lo, hi] today, drawn as a green arc. */
  ARC.kneeSvg = function ({ angle, range, w = 176, h = 124, label = true, last }) {
    const cx = 90, cy = 30, R = 165, L = 140;
    const pt = (deg, r) => {
      const a = Math.max(-10, Math.min(100, deg)) * Math.PI / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const arc = (a0, a1, r) => {
      const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
      return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    };
    const [sx, sy] = pt(angle, L);
    const [mx, my] = pt(angle, R);
    let rangeArc = '';
    if (range && range[1] > range[0]) {
      rangeArc = `<path d="${arc(range[0], range[1], R)}" fill="none" stroke="#7BE0A6" stroke-width="18" stroke-linecap="round"/>`;
    }
    let lastArc = '';
    if (last) lastArc = `<path d="${arc(last[0], last[1], R + 20)}" fill="none" stroke="#3466D6" stroke-width="5" stroke-linecap="round"/>`;
    const ghosts = range ? [0.18, 0.28, 0.42].map((o, i) => {
      const g = range[0] + (range[1] - range[0]) * (i + 1) / 4;
      const [gx, gy] = pt(g, L);
      return `<line x1="${cx}" y1="${cy}" x2="${gx.toFixed(1)}" y2="${gy.toFixed(1)}" stroke="#2FA58A" stroke-width="6" stroke-linecap="round" opacity="${o}"/>`;
    }).join('') : '';
    return `
    <svg width="${w}" height="${h}" viewBox="0 0 ${last ? 330 : 300} ${last ? 235 : 212}" role="img" aria-label="Knee bent ${Math.round(angle)} degrees">
      <path d="${arc(0, 90, R)}" fill="none" stroke="#E8EBEF" stroke-width="18" stroke-linecap="round"/>
      ${lastArc}${rangeArc}${ghosts}
      <line x1="14" y1="${cy}" x2="${cx}" y2="${cy}" stroke="#163F33" stroke-width="6" stroke-linecap="round"/>
      <line x1="${cx}" y1="${cy}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" stroke="#163F33" stroke-width="6" stroke-linecap="round"/>
      <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="11" fill="#fff" stroke="#163F33" stroke-width="5"/>
      <circle cx="${cx}" cy="${cy}" r="14" fill="#fff" stroke="#163F33" stroke-width="6"/>
      <circle cx="${cx}" cy="${cy}" r="5.5" fill="#2FA58A"/>
      ${label ? `<text x="276" y="37" font-size="20" fill="#5A6B63" font-family="Poppins, sans-serif">0°</text>
      <text x="56" y="${last ? 222 : 206}" font-size="20" fill="#5A6B63" font-family="Poppins, sans-serif">90°</text>` : ''}
    </svg>`;
  };

  ARC.nav = function (active) {
    const items = [
      ['home', 'Home', ARC.icon.home],
      ['history', 'History', ARC.icon.history],
      ['comm', 'Communication', ARC.icon.chat],
      ['sleeve', 'Sleeve', ARC.icon.sleeve],
    ];
    const dot = id => (id === 'comm' && ARC.commUnread && ARC.commUnread()) ? '<i class="nav-dot" aria-label="New"></i>' : '';
    return `<nav class="nav" aria-label="Main">${items.map(([id, label, icon]) =>
      `<a href="#/${id}" class="${active === id ? 'on' : ''}" ${active === id ? 'aria-current="page"' : ''}><span>${icon}${dot(id)}</span>${label}</a>`
    ).join('')}</nav>`;
  };

  ARC.progress = (n) => `<div class="progress">${[1, 2, 3, 4].map(i => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>`;

  ARC.topbar = (backTo, step) => `
    <div class="topbar">
      <a class="icon-btn sm" href="#/${backTo}" aria-label="Back">${ARC.icon.back}</a>
      ${step ? ARC.progress(step) : ''}
    </div>`;

  // Status look: colours from the design file
  ARC.LOOK = {
    moved:   { bg: '#EEFAF2', line: '#CDEFD9', label: '#1D7A64', pill: '#7BE0A6', pillText: '#163F33', name: 'Moved' },
    due:     { bg: '#FFF4E0', line: '#FBE3B8', label: '#8A5300', pill: '#FFB547', pillText: '#163F33', name: 'Due' },
    overdue: { bg: '#FDEDE6', line: '#F6CDBC', label: '#A33E17', pill: '#A33E17', pillText: '#FFFFFF', name: 'Overdue' },
    night:   { bg: '#EEF1FB', line: '#D9DFF5', label: '#3B4A8C', pill: '#C9D2F2', pillText: '#1F2A5C', name: 'Night' },
  };

  ARC.pill = (status, text) => {
    const l = ARC.LOOK[status];
    return `<span class="pill" style="background:${l.pill};color:${l.pillText}">${text || l.name}</span>`;
  };

  // Live clock with day / night, e.g. "3:24 am · Night · day in 2h 36m"
  ARC.clockChip = function () {
    const night = ARC.isNight();
    const left = ARC.dayNightLeft();
    const forced = ARC.store.get().clockOverride;
    const bg = night ? 'var(--night-bg)' : '#FFF7E6';
    const fg = night ? 'var(--night)' : '#8A5300';
    const title = forced ? 'Forced for a demo (Sleeve screen)' : left != null ? `${night ? 'Day starts' : 'Night starts'} in ${ARC.fmtDur(left)}` : '';
    return `<span class="chip" title="${title}" style="background:${bg};color:${fg};gap:6px;height:32px;font-size:12px;white-space:nowrap;flex:none">
      ${night ? ARC.icon.moon : ARC.icon.sun}<b style="font-weight:500">${night ? 'Night' : 'Day'}${forced ? '*' : ''}</b>${ARC.fmtTime(Date.now())} ${ARC.TZ_LABEL}</span>`;
  };

  /* ---------- overlay: sheet + toast ---------- */
  const overlay = () => document.getElementById('overlay');

  ARC.openSheet = function (html, onClose) {
    overlay().innerHTML = `<div class="scrim" data-close></div><div class="sheet" role="dialog" aria-modal="true"><span class="grab"></span>${html}</div>`;
    overlay().querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', () => { ARC.closeSheet(); onClose && onClose(); }));
    return overlay().querySelector('.sheet');
  };
  ARC.closeSheet = () => { overlay().innerHTML = ''; };
  ARC.sheetOpen = () => !!overlay().querySelector('.sheet');

  let toastTimer;
  ARC.toast = function (msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 3200);
  };

  /* "Usual" drawn the same way everywhere: a grey band for the person's usual
     (from the baseline weeks) and this week on top, amber when it changed. */
  ARC.usualBar = function (bar, status, opts = {}) {
    if (!bar) return '';
    const pc = v => Math.max(0, Math.min(100, v / bar.max * 100));
    const col = status === 'changed' ? 'var(--amber-d)' : 'var(--ink-3)';
    const inner = bar.kind === 'range'
      ? `<span class="ub-band" style="left:${pc(bar.usual[0])}%;width:${pc(bar.usual[1]) - pc(bar.usual[0])}%"></span>
         <span class="ub-seg" style="left:${pc(bar.now[0])}%;width:${Math.max(1, pc(bar.now[1]) - pc(bar.now[0]))}%;background:${col}"></span>`
      : `<span class="ub-band" style="left:${pc(bar.lo)}%;width:${Math.max(2, pc(bar.hi) - pc(bar.lo))}%"></span>
         <span class="ub-dot" style="left:${pc(bar.value)}%;background:${col}"></span>`;
    const ends = opts.ends && bar.kind === 'range'
      ? `<div class="ub-ends"><span>0° straight</span>${opts.mid ? `<span>${opts.mid}</span>` : ''}<span>${Math.round(bar.max)}°</span></div>` : '';
    // Names written right under the band and the mark, instead of a legend
    let names = '';
    if (opts.labels) {
      const uc = bar.kind === 'range' ? (pc(bar.usual[0]) + pc(bar.usual[1])) / 2 : (pc(bar.lo) + pc(bar.hi)) / 2;
      let nc = bar.kind === 'range' ? (pc(bar.now[0]) + pc(bar.now[1])) / 2 : pc(bar.value);
      // keep the two names apart when the mark sits on the band
      if (Math.abs(nc - uc) < 26) nc = nc >= uc ? Math.min(100, uc + 26) : Math.max(0, uc - 26);
      const at = c => `left:${Math.max(12, Math.min(88, c))}%`;
      names = `<div class="ub-names"><span style="${at(uc)}">${opts.labels[0]}</span><span style="${at(nc)};color:${col}">${opts.labels[1]}</span></div>`;
    }
    return `<div class="ub" aria-hidden="true"><span class="ub-line"></span>${inner}</div>${names}${ends}`;
  };

  ARC.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
})(window.ARC);
