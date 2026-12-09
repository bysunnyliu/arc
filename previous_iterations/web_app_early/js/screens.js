/* Every screen: render() returns HTML, mount(root) wires buttons. live: re-render every second. */
(function (ARC) {
  const S = ARC.screens = {};
  const st = () => ARC.store.get();
  const go = (r) => { location.hash = '#/' + r; };
  const { MIN, HOUR, DAY } = ARC;

  /* =============== onboarding =============== */

  S.splash = {
    render: () => `<div class="splash" data-go="intro" role="button" aria-label="Open arc"><span class="word">arc</span></div>`,
    mount(root) {
      const t = setTimeout(() => go('intro'), 1600);
      root.querySelector('[data-go]').addEventListener('click', () => { clearTimeout(t); go('intro'); });
    },
  };

  S.intro = {
    render: () => `
      <div class="screen">
        <div style="margin:-20px -20px 0;overflow:hidden">
          <div style="padding:0 20px"><span style="font-size:56px;letter-spacing:-.03em;color:#2FA58A">arc</span></div>
          <svg viewBox="0 0 390 170" width="100%" aria-hidden="true">
            <defs><linearGradient id="lg" x1="0" x2="1"><stop offset="0" stop-color="#7BE0A6"/><stop offset=".6" stop-color="#2F8FA5"/><stop offset="1" stop-color="#3466D6"/></linearGradient></defs>
            <path d="M0 140 C40 140 70 132 95 125 C120 118 110 30 135 30 C160 30 150 110 125 112 C110 113 140 130 175 128 C210 126 230 115 245 100 C260 85 255 45 270 45 C290 45 290 110 270 112 C255 113 300 128 335 135 C350 138 370 140 390 140" fill="none" stroke="url(#lg)" stroke-width="12" stroke-linecap="round"/>
            <g fill="#fff" stroke="#163F33" stroke-width="4"><circle cx="60" cy="137" r="9"/><circle cx="165" cy="128" r="9"/><circle cx="305" cy="131" r="9"/></g>
            <g fill="#163F33"><circle cx="60" cy="137" r="3"/><circle cx="165" cy="128" r="3"/><circle cx="305" cy="131" r="3"/></g>
          </svg>
        </div>
        <div class="grow"></div>
        <h1 class="h1">Movement history made visible.</h1>
        <p class="lead">Arc keeps track of limb movement and reminds users when it's time to move.</p>
        <div class="stack" style="margin-top:12px">
          <a class="btn primary" href="#/login">Choose who you are</a>
          <a class="btn" href="#/signup">Set up a new sleeve</a>
        </div>
      </div>`,
  };

  /* Demo identities instead of a real login. */
  S.login = {
    render: () => {
      const cur = st().persona;
      return `
      <div class="screen">
        ${ARC.topbar(st().onboarded && ARC.persona() ? ARC.persona().home : 'intro')}
        <h1 class="h1">Who is using arc?</h1>
        <p class="lead">Demo people, no real accounts. Each one sees the screens made for their role.</p>
        <div class="stack">
          ${ARC.PERSONAS.map(p => `
            <button class="card white row" data-persona="${p.id}" style="text-align:left;padding:16px;${p.id === cur ? 'border-color:var(--green);border-width:2px' : ''}">
              <span style="width:48px;height:48px;border-radius:24px;background:${p.color};display:grid;place-items:center;font-weight:500;flex:none">${p.name.replace('Dr. ', '')[0]}</span>
              <span class="grow stack-sm"><b style="font-weight:500">${p.name} · ${p.title}</b><span class="small">${p.sub}</span></span>
              ${ARC.icon.chev}
            </button>`).join('')}
        </div>
        <div class="grow"></div>
        <p class="small" style="text-align:center">${ARC.icon.lock} No cameras, audio or location. Ever.</p>
      </div>`;
    },
    mount(root) {
      root.querySelectorAll('[data-persona]').forEach(b => b.onclick = () => {
        const p = ARC.PERSONAS.find(x => x.id === b.dataset.persona);
        const patch = { persona: p.id, role: p.role, onboarded: true };
        if (p.role === 'family') patch.carer = p.name;
        ARC.store.set(patch);
        go(p.home);
      });
    },
  };

  // Small "who am I" button for headers: opens the persona picker.
  ARC.meButton = () => {
    const p = ARC.persona();
    const letter = p ? p.name.replace('Dr. ', '')[0] : '?';
    return `<a class="icon-btn" href="#/login" aria-label="Switch person (now ${p ? p.name : 'nobody'})" style="background:${p ? p.color : '#fff'};font-weight:500;font-size:15px">${letter}</a>`;
  };

  S.signup = {
    render: () => `
      <div class="screen">
        ${ARC.topbar('intro', 1)}
        <h1 class="h1">Create your account</h1>
        <p class="lead">You can invite family or other carers to share the care later.</p>
        <form class="stack" data-form>
          <div class="field"><label for="nm">Your name</label><input id="nm" class="input" value="${ARC.esc(st().carer)}" autocomplete="given-name"></div>
          <div class="field"><label for="em">Email</label><input id="em" class="input" type="email" autocomplete="email" placeholder="ana@example.com"></div>
          <div class="field"><label for="pw">Password</label><input id="pw" class="input" type="password" placeholder="At least 8 characters" autocomplete="new-password"></div>
          <label class="check"><input type="checkbox" checked> I agree to arc's terms and privacy policy.</label>
          <div style="height:40px"></div>
          <button class="btn primary" type="submit">Continue</button>
        </form>
        <p class="small" style="text-align:center">Already have an account? <a class="link green" href="#/login">Log in</a></p>
      </div>`,
    mount(root) {
      root.querySelector('[data-form]').addEventListener('submit', e => {
        e.preventDefault();
        const name = root.querySelector('#nm').value.trim();
        if (name) ARC.store.set({ carer: name });
        go('who');
      });
    },
  };

  S.who = {
    render() {
      const s = st();
      const rel = ['Child', 'Partner', 'Sibling', 'Friend', 'Other'];
      return `
      <div class="screen">
        ${ARC.topbar('signup', 2)}
        <h1 class="h1">Who are you caring for?</h1>
        <p class="lead">A first name or nickname is enough. arc never needs a full name.</p>
        <div class="field"><label for="pn">Name or nickname</label><input id="pn" class="input" value="${ARC.esc(s.patient)}"></div>
        <div class="field"><label>Which knee wears the sleeve?</label>
          <div class="knee-pick">
            <button type="button" data-knee="left" class="${s.knee === 'left' ? 'on' : ''}">Left knee</button>
            <button type="button" data-knee="right" class="${s.knee === 'right' ? 'on' : ''}">Right knee</button>
          </div>
        </div>
        <div class="field"><label>You are their…</label>
          <div class="choice-row">${rel.map(r => `<button type="button" class="choice ${s.relation === r ? 'on' : ''}" data-rel="${r}">${r}</button>`).join('')}</div>
        </div>
        <div class="grow"></div>
        <button class="btn primary" data-next>Continue</button>
      </div>`;
    },
    mount(root) {
      const save = () => ARC.store.set({ patient: root.querySelector('#pn').value.trim() || 'Alonso' });
      root.querySelectorAll('[data-knee]').forEach(b => b.onclick = () => { save(); ARC.store.set({ knee: b.dataset.knee }); ARC.render(); });
      root.querySelectorAll('[data-rel]').forEach(b => b.onclick = () => { save(); ARC.store.set({ relation: b.dataset.rel }); ARC.render(); });
      root.querySelector('[data-next]').onclick = () => { save(); go('pods'); };
    },
  };

  S.pods = {
    render() {
      const d = ARC.device;
      const on = d.connected;
      const pod = (name, where) => `
        <div class="row" style="justify-content:flex-start">
          <span class="dot" style="width:22px;height:22px;border-radius:11px;background:${on ? '#2FA58A' : '#DDE2E7'};display:grid;place-items:center;color:#fff">${on ? ARC.icon.check : ''}</span>
          <div><b style="font-weight:500">${name}</b><div class="small">${on ? 'Clicked in · ' + where : 'Waiting for the sleeve'}</div></div>
        </div>`;
      return `
      <div class="screen">
        ${ARC.topbar('who', 3)}
        <h1 class="h1">Click the pods into the sleeve</h1>
        <p class="lead">Both pods sit on the front of the leg, never the side, so ${ARC.esc(st().patient)} won't lie on them when he's turned.</p>
        <div class="card" style="display:flex;gap:18px;align-items:center">
          <svg width="70" height="170" viewBox="0 0 70 170" aria-hidden="true"><rect x="12" y="4" width="46" height="162" rx="14" fill="#E6F8EE" stroke="#7BE0A6" stroke-width="2"/><rect x="22" y="34" width="26" height="18" rx="6" fill="#163F33"/><rect x="22" y="108" width="26" height="18" rx="6" fill="#163F33"/><circle cx="35" cy="80" r="7" fill="none" stroke="#2FA58A" stroke-width="2"/></svg>
          <div class="stack" style="gap:18px">${pod('Thigh pod', 'knows it\'s on the thigh')}${pod('Calf pod', 'knows it\'s on the shin')}</div>
        </div>
        <div class="banner info">${ARC.icon.info}<span>Pods only fit one way. Twist to release, and take them out before washing the sleeve.</span></div>
        ${on ? '' : `<button class="btn" data-connect>${ARC.icon.usb} Connect sleeve (USB)</button>
        <p class="small" style="text-align:center">No sleeve yet? You can continue with a simulated one.</p>`}
        <div class="grow"></div>
        <p class="small">Next: lay the leg out straight so arc can learn its 0°.</p>
        <button class="btn primary" data-next>Continue to calibration</button>
      </div>`;
    },
    mount(root) {
      const c = root.querySelector('[data-connect]');
      if (c) c.onclick = () => ARC.connectSleeve();
      root.querySelector('[data-next]').onclick = () => go('calibrate');
    },
  };

  S.calibrate = {
    busy: false,
    render() {
      const s = st();
      const done = this.done;
      return `
      <div class="screen">
        ${ARC.topbar(s.onboarded ? 'sleeve' : 'pods', s.onboarded ? 0 : 4)}
        <h1 class="h1">Lay the leg out straight</h1>
        <p class="lead">Rest ${ARC.esc(s.patient)}'s leg flat on the bed, knee as straight as is comfortable. arc saves this position as 0°.</p>
        <div class="card" style="text-align:center">
          <svg viewBox="0 0 300 90" width="100%" aria-hidden="true">
            <line x1="10" y1="40" x2="290" y2="40" stroke="#5A6B63" stroke-dasharray="4 4"/>
            <rect x="40" y="52" width="230" height="24" rx="12" fill="#E8EBEF"/>
            <rect x="70" y="50" width="110" height="28" rx="10" fill="#E6F8EE" stroke="#7BE0A6"/>
            <rect x="80" y="30" width="26" height="14" rx="5" fill="#163F33"/><rect x="160" y="30" width="26" height="14" rx="5" fill="#163F33"/>
            <circle cx="133" cy="62" r="6" fill="none" stroke="#2FA58A" stroke-width="2"/>
          </svg>
          <div class="mid-num" data-live-angle>${this.busy ? '…' : done ? '0°' : Math.round(ARC.device.angle) + '°'}</div>
          <div class="small">${this.busy ? 'Hold still…' : done ? 'Saved as straight leg' : 'straight leg'}</div>
        </div>
        <label class="check">${ARC.icon.check} Sleeve on and both pods clicked in</label>
        <label class="check">${ARC.icon.check} Leg relaxed, flat and still</label>
        <div class="grow"></div>
        ${done ? `<button class="btn primary" data-finish>${s.onboarded ? 'Back to sleeve' : 'Go to home'}</button>`
               : `<button class="btn primary" data-start ${this.busy ? 'disabled' : ''}>${this.busy ? 'Calibrating…' : 'Start calibration'}</button>`}
      </div>`;
    },
    mount(root) {
      const b = root.querySelector('[data-start]');
      if (b) b.onclick = async () => {
        this.busy = true; ARC.render();
        await ARC.device.send('c');
        setTimeout(() => {
          this.busy = false; this.done = true;
          ARC.store.set({ calibratedAt: Date.now() });
          ARC.render();
        }, 2000);
      };
      const f = root.querySelector('[data-finish]');
      if (f) f.onclick = () => {
        this.done = false;
        const was = st().onboarded;
        const patch = { onboarded: true };
        if (!st().persona) Object.assign(patch, { persona: 'ana', role: 'family' });
        ARC.store.set(patch);
        go(was ? 'sleeve' : 'home');
      };
    },
  };

  /* =============== home =============== */

  function meter(stage, stillMs) {
    const total = stage.overdueMin * 1.25;
    const m = stillMs / MIN;
    const pos = Math.min(m / total, 0.98) * 100;
    const dueP = stage.dueMin != null ? stage.dueMin / total * 100 : null;
    const ovP = stage.overdueMin / total * 100;
    const bars = dueP != null
      ? `<span style="flex:${dueP};background:#7BE0A6"></span><span style="flex:${ovP - dueP};background:#FFB547"></span><span style="flex:${100 - ovP};background:#E5673A"></span>`
      : `<span style="flex:${ovP};background:#7BE0A6"></span><span style="flex:${100 - ovP};background:#E5673A"></span>`;
    return `
      <div class="meter"><div class="bars">${bars}</div><span class="knob" style="left:${pos}%"></span></div>
      <div class="meter-labels">
        <span style="left:0">Moved</span>
        ${dueP != null ? `<span style="left:${dueP}%;transform:translateX(-50%)">Due ${ARC.fmtDur(stage.dueMin * MIN)}</span>` : ''}
        <span style="right:0">${ARC.fmtDur(stage.overdueMin * MIN)}</span>
      </div>`;
  }

  function statusText(status, stage, s) {
    if (status === 'night') {
      return stage.code === 'C3'
        ? 'Night. Comfort first, so arc stays quiet until morning.'
        : 'Night. Rest is expected, so arc counts wakes instead of sending reminders.';
    }
    if (status === 'overdue') return `Still for over ${ARC.fmtDur(stage.overdueMin * MIN)}. Please help the knee move now.`;
    if (status === 'due') return 'Time for a change of position.';
    const justNow = Date.now() - s.lastMoveAt < 2 * MIN;
    return justNow ? 'Movement saved just now. The timer has restarted.' : 'Moved recently. arc will let you know when it is time again.';
  }

  S.home = {
    live: true,
    render() {
      const s = st();
      const stage = ARC.stage();
      const status = ARC.status();
      const look = ARC.LOOK[status];
      const still = ARC.stillMs();
      const d = ARC.device;
      const today = ARC.dayStats(ARC.startOfDay(Date.now()));
      const night = ARC.nightSummary(ARC.lastNightStart());
      const tonight = ARC.isNight();
      const range = today.straightest != null ? [today.straightest, Math.max(today.mostBent, d.angle)] : null;
      return `
      <div class="screen with-nav">
        <div class="row">
          <div class="row" style="justify-content:flex-start">${ARC.logo(34)}<h1 class="h2" style="font-size:24px">${ARC.greeting()}, ${ARC.esc(s.carer)}</h1></div>
          <span class="row" style="gap:8px"><button class="icon-btn" aria-label="Reminder" data-remind>${ARC.icon.bell}</button>${ARC.meButton()}</span>
        </div>
        <div class="row">
          <span class="chip" style="background:#fff;border:1px solid var(--line);height:40px;padding-left:4px;gap:8px">
            <span style="width:32px;height:32px;border-radius:16px;background:var(--mint);display:grid;place-items:center;font-weight:500">${ARC.esc(s.patient[0] || 'A')}</span>
            ${ARC.esc(s.patient)}'s knee
            <span class="dot" title="${d.connected ? 'Live' : 'Simulated sleeve'}" style="background:${d.connected ? '#2FA58A' : '#B8C1CA'}"></span>
          </span>
          ${ARC.clockChip()}
        </div>

        <section class="status-card" style="background:${look.bg};border-color:${look.line}">
          <div class="row">
            <span class="eyebrow" style="color:${look.label}">Last moved</span>
            ${ARC.pill(status, status === 'night' ? ARC.icon.moon + ' Night' : null)}
          </div>
          <div class="big-num">${ARC.fmtDur(still)}</div>
          <p class="lead">${statusText(status, stage, s)}</p>
          ${status === 'night'
            ? `<p class="small" style="color:${look.label}">Woke ${night.wakes} time${night.wakes === 1 ? '' : 's'} so far tonight</p>`
            : meter(stage, still)}
          ${tonight && status !== 'night'
            ? `<p class="small" style="display:flex;gap:6px;align-items:center;color:var(--night)">${ARC.icon.moon} Night: reminders stay on for ${stage.name} · woke ${night.wakes}× tonight</p>`
            : ''}
          <div class="row" style="margin-top:10px;gap:10px">
            ${stage.guided
              ? `<a class="btn primary" href="#/session" style="flex:1;justify-content:flex-start;height:52px">${ARC.icon.play} Start session</a>`
              : `<button class="btn primary" data-moved style="flex:1;height:52px">I helped them move</button>`}
            <button class="icon-btn" style="width:52px;height:52px;border-radius:26px" aria-label="Log a movement" data-moved>${ARC.icon.plus}</button>
          </div>
        </section>

        <section class="card" style="display:flex;align-items:center;gap:6px;padding:18px 16px 18px 20px">
          <div class="stack-sm grow">
            <span class="eyebrow">Knee angle</span>
            <span class="mid-num">${Math.round(d.angle)}°</span>
            <span class="small" style="display:flex;align-items:center;gap:6px;color:var(--ink-2)"><span class="dot" style="width:10px;height:10px;border-radius:5px;border:2px solid var(--ink)"></span>Resting ${s.restingAngle}°</span>
          </div>
          ${ARC.kneeSvg({ angle: d.angle, range })}
        </section>

        <div class="tiles">
          <div class="tile"><div class="tile-num">${today.moves}</div><div class="small">moves today</div></div>
          <div class="tile"><div class="tile-num">${ARC.fmtDur(today.longest)}</div><div class="small">longest still</div></div>
          <a class="tile" href="#/history"><div class="tile-num">${night.wakes}×</div><div class="small">${tonight ? 'woke tonight' : 'woke last night'}</div></a>
        </div>
        <p class="small" style="text-align:center">Care stage: <b style="font-weight:500;color:var(--ink)">${stage.name}</b> · set by the care team</p>
      </div>
      ${ARC.nav('home')}`;
    },
    mount(root) {
      root.querySelectorAll('[data-moved]').forEach(b => b.onclick = () => S.home.logMove());
      root.querySelector('[data-remind]').onclick = () => S.home.reminder(true);
      S.home.reminder(false);
    },
    logMove() {
      ARC.recordMove('assist', ARC.device.angle);
      ARC.device.send('b'); // reset the sleeve's own timer too
      ARC.closeSheet();
      ARC.toast('Movement saved. The timer has restarted.');
      ARC.render();
    },
    reminder(force) {
      const s = st();
      const status = ARC.status();
      if (!force) {
        if (status !== 'due' && status !== 'overdue') return;
        if (Date.now() < s.snoozeUntil) return;
        const key = status + s.lastMoveAt;
        if (S.home._shown === key || ARC.sheetOpen()) return;
        S.home._shown = key;
      }
      const shown = status === 'due' || status === 'overdue' ? status : 'moved';
      const still = ARC.fmtDur(ARC.stillMs());
      const title = shown === 'overdue' ? `${s.patient}'s knee hasn't moved in ${still}`
        : shown === 'due' ? `${s.patient}'s knee has been still for ${still}`
        : `${s.patient}'s knee moved ${still} ago`;
      const guided = ARC.stage().guided;
      const sheet = ARC.openSheet(`
        <div class="row">${ARC.pill(shown, ARC.icon.clock + ' ' + ARC.LOOK[shown].name)}<button class="icon-btn sm" data-close aria-label="Close">${ARC.icon.close}</button></div>
        <div class="row" style="justify-content:flex-start;gap:14px">
          ${ARC.kneeSvg({ angle: ARC.device.angle, w: 104, h: 84, label: false })}
          <h2 class="h2" style="flex:1">${ARC.esc(title)}</h2>
        </div>
        <div class="choice-row"><span class="chip">Last moved ${ARC.fmtTime(s.lastMoveAt)}</span><span class="chip">Resting at ${s.restingAngle}°</span></div>
        <div class="stack">
          ${guided ? `<a class="btn primary" href="#/session" data-close>${ARC.icon.play} Start guided session</a>` : ''}
          <button class="btn ${guided ? '' : 'primary'}" data-moved>I've already moved it</button>
          <button class="link" data-snooze>Remind me in 15 min</button>
        </div>`);
      sheet.querySelector('[data-moved]').onclick = () => S.home.logMove();
      sheet.querySelector('[data-snooze]').onclick = () => {
        const factor = s.demoClock ? 60 : 1;
        ARC.store.set({ snoozeUntil: Date.now() + 15 * MIN / factor });
        ARC.closeSheet();
        ARC.toast('Reminder snoozed for 15 min');
      };
    },
  };

  /* =============== guided session =============== */

  const STEPS = [
    { id: 'straighten', label: 'Straighten', target: 3, tip: 'Support the heel and gently straighten the knee as far as is comfortable. Hold for a breath.' },
    { id: 'bend', label: 'Bend', target: 50, tip: 'Support under the knee and the heel. Bend slowly until you feel resistance, hold for a breath, then ease back.' },
    { id: 'rest', label: 'Rest', target: null, tip: 'Lay the leg back down in a comfortable resting position.' },
  ];

  S.session = {
    live: true,
    run: null,
    start() {
      this.run = { t0: Date.now(), step: 0, min: ARC.device.angle, max: ARC.device.angle };
    },
    render() {
      const stage = ARC.stage();
      if (!stage.guided) {
        return `
        <div class="screen with-nav">
          <h1 class="h1">Guided session</h1>
          <div class="card stack">
            <b style="font-weight:500">Not used in ${stage.name}</b>
            <p class="lead">At this care stage the focus is comfort, so arc does not suggest bending exercises. Gentle repositioning is logged from the home screen.</p>
          </div>
          <a class="btn primary" href="#/home">Back to home</a>
        </div>${ARC.nav('session')}`;
      }
      if (!this.run) this.start();
      const r = this.run;
      const a = ARC.device.angle;
      r.min = Math.min(r.min, a); r.max = Math.max(r.max, a);
      const last = st().events.filter(e => e.type === 'session').pop();
      const el = Math.floor((Date.now() - r.t0) / 1000);
      const step = STEPS[r.step];
      return `
      <div class="screen with-nav">
        <div class="row">
          <a class="icon-btn sm" href="#/home" aria-label="Back">${ARC.icon.back}</a>
          <b style="font-weight:500">Guided session</b>
          <span class="pill" style="background:var(--mint);color:var(--green-d)"><span class="dot" style="background:#2FA58A"></span>${String(Math.floor(el / 60)).padStart(2, '0')}:${String(el % 60).padStart(2, '0')}</span>
        </div>
        <div class="seg" role="tablist">${STEPS.map((x, i) =>
          `<button role="tab" data-step="${i}" class="${i === r.step ? 'on' : i < r.step ? 'done' : ''}">${i < r.step ? '✓ ' : (i + 1) + ' · '}${x.label}</button>`).join('')}</div>
        <div class="row" style="align-items:flex-end">
          <div class="stack-sm"><span class="eyebrow">Knee angle</span><span class="big-num" style="font-size:72px">${Math.round(a)}°</span></div>
          ${last ? `<div class="stack-sm" style="text-align:right"><span class="small">Last time</span><span class="tile-num">${last.max}°</span></div>` : ''}
        </div>
        <div style="display:grid;place-items:center">${ARC.kneeSvg({ angle: a, range: [Math.round(r.min), Math.round(r.max)], w: 330, h: 235, last: last ? [last.min, last.max] : null })}</div>
        <div class="legend"><span><i style="background:#7BE0A6"></i>Today ${Math.round(r.min)}°–${Math.round(r.max)}°</span>${last ? `<span><i style="background:#3466D6"></i>Last session ${last.min}°–${last.max}°</span>` : ''}</div>
        <div class="banner info" style="background:var(--surface);color:var(--ink-2)">${ARC.icon.info}<span>${step.tip}</span></div>
        <div class="row" style="gap:10px">
          ${r.step < STEPS.length - 1 ? `<button class="btn" data-nextstep style="flex:1">Next: ${STEPS[r.step + 1].label}</button>` : ''}
          <button class="btn primary" data-finish style="flex:1">Finish and save</button>
        </div>
      </div>${ARC.nav('session')}`;
    },
    mount(root) {
      if (!this.run) return;
      const setStep = i => {
        this.run.step = i;
        const t = STEPS[i].target;
        ARC.device.simTarget = t == null ? st().restingAngle : t;
        ARC.render();
      };
      if ((ARC.device.mode === 'sim' || ARC.device.fake) && ARC.device.simTarget == null) ARC.device.simTarget = STEPS[this.run.step].target;
      root.querySelectorAll('[data-step]').forEach(b => b.onclick = () => setStep(+b.dataset.step));
      const n = root.querySelector('[data-nextstep]');
      if (n) n.onclick = () => setStep(this.run.step + 1);
      root.querySelector('[data-finish]').onclick = () => {
        const r = this.run;
        const ev = { t: Date.now(), type: 'session', min: Math.round(r.min), max: Math.round(r.max), dur: Date.now() - r.t0 };
        const prev = st().events.filter(e => e.type === 'session').pop();
        ARC.store.addEvent(ev);
        ARC.store.set({ lastMoveAt: Date.now(), snoozeUntil: 0 });
        ARC.device.send('b');
        ARC.device.simTarget = null;
        ARC.lastSession = { ev, prev };
        this.run = null;
        go('summary');
      };
    },
    leave() { ARC.device.simTarget = null; },
  };

  S.summary = {
    render() {
      const ls = ARC.lastSession;
      if (!ls) { setTimeout(() => go('home')); return ''; }
      const { ev, prev } = ls;
      const dur = Math.round(ev.dur / 1000);
      const more = prev ? ev.max - prev.max : null;
      return `
      <div class="screen">
        <div class="row" style="justify-content:flex-start"><span class="pill" style="background:var(--green-l)">${ARC.icon.check} Saved</span></div>
        <h1 class="h1">Session saved</h1>
        <p class="lead">${Math.floor(dur / 60)} min ${dur % 60} s with ${ARC.esc(st().patient)} · just now. The movement timer has restarted.</p>
        <div class="card stack">
          <span class="eyebrow">Range reached</span>
          <span class="mid-num">${ev.min}°–${ev.max}°</span>
          ${more != null ? `<span class="small" style="color:var(--green-d)">${more >= 0 ? more + '° more' : -more + '° less'} bend than last time</span>` : ''}
          <div style="display:grid;place-items:center">${ARC.kneeSvg({ angle: ev.max, range: [ev.min, ev.max], w: 240, h: 170, last: prev ? [prev.min, prev.max] : null })}</div>
        </div>
        <div class="tiles">
          <div class="tile"><div class="tile-num">${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}</div><div class="small">duration</div></div>
          <div class="tile"><div class="tile-num">${ev.min}°</div><div class="small">straightest</div></div>
          <div class="tile"><div class="tile-num">${ev.max}°</div><div class="small">most bent</div></div>
        </div>
        <b style="font-weight:500">How did it go?</b>
        <div class="choice-row">${['Comfortable', 'Some resistance', 'Painful, stopped'].map(x => `<button class="choice" data-feel>${x}</button>`).join('')}</div>
        <div class="grow"></div>
        <a class="btn primary" href="#/home">Done</a>
      </div>`;
    },
    mount(root) {
      root.querySelectorAll('[data-feel]').forEach(b => b.onclick = () => {
        root.querySelectorAll('[data-feel]').forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        const ev = ARC.lastSession && ARC.lastSession.ev;
        if (ev) { ev.feel = b.textContent; ARC.store.save(); }
      });
    },
  };

  /* =============== history (with sleep) =============== */

  function sleepStrip(n) {
    const col = { asleep: '#D3E6DF', awake: '#F3C98B', future: '#F4F6F8' };
    // merge blocks into runs
    const runs = [];
    n.blocks.forEach(b => {
      const lastRun = runs[runs.length - 1];
      if (lastRun && lastRun.b === b) lastRun.n++; else runs.push({ b, n: 1 });
    });
    return `<div class="sleep-strip" role="img" aria-label="${n.wakes} wakes">${runs.map(r => `<span style="flex:${r.n};background:${col[r.b]}"></span>`).join('')}</div>`;
  }

  S.history = {
    render() {
      const s = st();
      const today0 = ARC.startOfDay(Date.now());
      const days = [];
      for (let i = 6; i >= 0; i--) days.push({ t: ARC.startOfDay(today0 - i * DAY + 2 * HOUR), ...ARC.dayStats(ARC.startOfDay(today0 - i * DAY + 2 * HOUR)) });
      // Each column: daytime moves of that day (06–22 ET) above the line,
      // wakes of the night that follows it (22–06 ET) below.
      days.forEach(d => {
        d.dayMoves = ARC.dayMoves(d.t);
        const n0 = ARC.nightStartOf(d.t);
        d.night = n0 < Date.now() ? ARC.nightSummary(n0) : null;
      });
      S.history._days = days;
      const done = days.slice(0, 6);
      const avgMoves = (done.reduce((a, d) => a + d.dayMoves, 0) / done.length).toFixed(1);
      const nightsDone = days.map(d => d.night).filter(n => n && !n.inProgress);
      const avgWakes = nightsDone.length ? (nightsDone.reduce((a, n) => a + n.wakes, 0) / nightsDone.length).toFixed(1) : '–';
      const maxMoves = Math.max(1, ...days.map(d => d.dayMoves));
      const maxW = Math.max(3, ...days.map(d => d.night ? d.night.wakes : 0));
      const wd = t => new Date(t).toLocaleDateString('en-US', { timeZone: ARC.TZ, weekday: 'short' });
      const evs = s.events.filter(e => e.t >= today0).slice().reverse().slice(0, 8);
      const evLabel = e => e.type === 'session' ? ['Guided session', `Reached ${e.min}°–${e.max}° · ${Math.round(e.dur / 60000)} min`]
        : e.type === 'assist' ? ['Moved', 'Logged by you'] : ['Moved', e.angle != null ? `Knee at ${e.angle}°` : 'Sensor'];
      return `
      <div class="screen with-nav">
        <div class="row"><h1 class="h1">History</h1>
          <span class="chip" style="background:#fff;border:1px solid var(--line);gap:6px"><span style="width:24px;height:24px;border-radius:12px;background:var(--mint);display:grid;place-items:center;font-size:12px">${ARC.esc(s.patient[0])}</span>${ARC.esc(s.patient)}</span></div>

        <section class="card stack">
          <div class="row" style="justify-content:flex-start;gap:24px">
            <div><div class="tile-num">${avgMoves}</div><div class="small"><i class="key" style="background:#7BE0A6"></i>moves a day</div></div>
            <div><div class="tile-num">${avgWakes}</div><div class="small"><i class="key" style="background:#C9D2F2"></i>wakes a night</div></div>
          </div>
          <div class="dn-chart" role="img" aria-label="Daytime moves above the line, night wakes below, last 7 days">
            ${days.map((d, i) => `
              <div class="dn-col">
                <span class="dn-num">${d.dayMoves}</span>
                <div class="dn-up"><i class="${i === 6 ? 'today' : ''}" style="height:${Math.max(3, d.dayMoves / maxMoves * 64)}px"></i></div>
                <div class="dn-line"></div>
                ${d.night
                  ? `<button class="dn-down" data-night="${i}" aria-label="Night of ${wd(d.t)}: ${d.night.wakes} wakes. Show details">
                       <i class="${d.night.inProgress ? 'live' : ''}" style="height:${Math.max(3, d.night.wakes / maxW * 30)}px"></i>
                       <span class="dn-num">${d.night.wakes}</span></button>`
                  : `<div class="dn-down"><span class="dn-num" style="color:var(--line-2)">–</span></div>`}
                <span class="dn-day">${i === 6 ? 'Today' : wd(d.t)}</span>
              </div>`).join('')}
          </div>
          <p class="small">Tap a night to see when the knee moved.</p>
        </section>

        <section class="card stack">
          <div class="row"><b style="font-weight:500">Straightest position</b><span class="small">lower is straighter</span></div>
          <div class="axis" style="font-size:13px;color:var(--ink)">${days.map(d => `<span>${d.straightest != null ? d.straightest + '°' : '–'}</span>`).join('')}</div>
          <div class="axis">${days.map((d, i) => `<span>${i === 6 ? 'Today' : wd(d.t)}</span>`).join('')}</div>
        </section>

        <section>
          <b style="font-weight:500">Today</b>
          <div class="list">${evs.length ? evs.map(e => {
            const [a, b] = evLabel(e);
            return `<div class="item"><span class="ico">${e.type === 'session' ? ARC.icon.play : '↻'}</span><div class="grow"><div>${a}</div><div class="small">${b}</div></div><span class="small">${ARC.fmtTime(e.t)}</span></div>`;
          }).join('') : '<p class="small" style="padding:12px 0">No movement logged yet today.</p>'}</div>
        </section>
      </div>
      ${ARC.nav('history')}`;
    },
    mount(root) {
      root.querySelectorAll('[data-night]').forEach(b => b.onclick = () => {
        const d = S.history._days[+b.dataset.night];
        S.history.nightSheet(d.t, d.night);
      });
    },
    // Details of one night, opened from the chart
    nightSheet(day0, n) {
      const wd = t => new Date(t).toLocaleDateString('en-US', { timeZone: ARC.TZ, weekday: 'short' });
      const moves = st().events.filter(e => (e.type === 'move' || e.type === 'assist' || e.type === 'session') && e.t >= n.start && e.t < n.end);
      ARC.openSheet(`
        <div class="row"><b style="font-weight:500;display:flex;gap:6px;align-items:center">${ARC.icon.moon} ${n.inProgress ? 'Tonight' : `Night of ${wd(day0)}`}</b>
          <button class="icon-btn sm" data-close aria-label="Close">${ARC.icon.close}</button></div>
        <div class="tiles two">
          <div><div class="tile-num">${n.wakes}</div><div class="small">time${n.wakes === 1 ? '' : 's'} awake</div></div>
          <div><div class="tile-num">${ARC.fmtDur(n.asleepMs)}</div><div class="small">resting still</div></div>
        </div>
        ${sleepStrip(n)}
        <div class="axis" style="justify-content:space-between"><span style="flex:none">10 pm</span><span style="flex:none">2 am</span><span style="flex:none">6 am ET</span></div>
        <div class="legend"><span><i style="background:#D3E6DF"></i>Still</span><span><i style="background:#F3C98B"></i>Moving</span></div>
        ${moves.length ? `<p class="small">Moved at ${moves.map(e => ARC.fmtTime(e.t)).join(', ')}</p>` : '<p class="small">No movement all night.</p>'}
        <p class="small">Movement between 10 pm and 6 am ET counts as awake. An estimate, not a sleep study.</p>`);
    },
  };

  /* =============== sleeve =============== */

  // A pod row: where it sits, whether the sketch found its IMU at boot, and its live tilt.
  function podRow(name, where, on, found, tilt) {
    let sub, dot;
    if (!on) { sub = `${where} · not connected`; dot = '#B8C1CA'; }
    else if (found === false) { sub = `${where} · sensor NOT FOUND`; dot = '#E5673A'; }
    else { sub = `${where} · ${found ? 'sensor OK' : 'connected'}`; dot = '#2FA58A'; }
    const right = on && tilt != null
      ? `<span style="display:flex;align-items:center;gap:8px"><b style="font-weight:500">${tilt.toFixed(1)}°</b><span class="dot" style="background:${dot}"></span></span>`
      : `<span class="dot" style="background:${dot}"></span>`;
    return `<div class="item"><div class="grow"><div>${name}</div><div class="small">${sub}</div></div>${right}</div>`;
  }

  /* =============== research data (clinician only) =============== */

  S.research = {
    live: true,
    render() {
      if (st().role !== 'clinician') {
        return `<div class="screen"><div class="row"><a class="icon-btn sm" href="#/home" aria-label="Back">${ARC.icon.back}</a></div>
          <h1 class="h2">Research data</h1><p class="lead">Only the clinician can open this. Switch person to Dr. Lee to see it.</p>
          <a class="btn" href="#/login">Switch person</a></div>`;
      }
      const d = ARC.device;
      const on = d.connected;
      const L = ARC.angleLog.stats;
      const cur = ARC.angleLog.current();
      const n = x => (x || 0).toLocaleString('en-US');
      const recording = on && !d.fake && Date.now() - d.lastLineAt < 3000;
      const since = L.firstT ? new Date(L.firstT).toLocaleDateString('en-US', { timeZone: ARC.TZ, month: 'short', day: 'numeric' }) : null;
      return `
      <div class="screen">
        <div class="row"><a class="icon-btn sm" href="#/clinician" aria-label="Back">${ARC.icon.back}</a>${ARC.meButton()}</div>
        <div><h1 class="h2">Research data</h1><p class="small">Room 12 · ${ARC.esc(st().patient)} · for the care team only</p></div>

        <section class="card stack white">
          <div class="row">
            <b style="font-weight:500">Angle log</b>
            <span class="pill" style="background:${recording ? '#FDEDE6' : 'var(--surface)'};color:${recording ? '#A33E17' : 'var(--muted)'}">
              <span class="dot" style="background:${recording ? '#E5673A' : '#B8C1CA'}"></span>${recording ? 'Recording' : 'Paused'}</span>
          </div>
          <p class="small">${d.fake ? 'Simulated Arduino: nothing is saved.'
            : on ? 'One row every 5 minutes: knee angle average, lowest and highest, thigh and calf tilt, moves, cushion and day/night.'
            : 'Connect the sleeve on the Sleeve screen to start saving.'}</p>
          <div class="tiles two">
            <div><div class="tile-num">${n(L.todayCount)}</div><div class="small">rows today (max 288)</div></div>
            <div><div class="tile-num">${n(L.total)}</div><div class="small">${since ? 'rows since ' + since : 'rows in total'}</div></div>
          </div>
          ${cur && cur.n && recording ? `<p class="small">Now filling ${ARC.fmtTime(cur.t)} block · knee ${(cur.kSum / cur.n).toFixed(1)}° avg · ${cur.moves} move${cur.moves === 1 ? '' : 's'}</p>` : ''}
          <div class="row" style="gap:8px">
            <button class="btn small grow" data-dl-today>Today's CSV</button>
            <button class="btn small grow" data-dl-all>All days</button>
          </div>
          ${L.error ? `<p class="small" style="color:#A33E17">Could not save: ${ARC.esc(L.error)}</p>` : ''}
          <button class="link" data-log-clear style="align-self:flex-start;padding-left:0;font-size:13px;color:var(--muted)">Delete saved rows</button>
        </section>

        ${(() => {
          const s = st();
          const deg = s.moveDeg ?? ARC.MOVE_DEFAULTS.moveDeg;
          const hold = s.moveHoldS ?? ARC.MOVE_DEFAULTS.moveHoldS;
          const spread = on ? d.spread10s() : null;
          const changed = deg !== ARC.MOVE_DEFAULTS.moveDeg || hold !== ARC.MOVE_DEFAULTS.moveHoldS;
          return `
        <section class="card stack white">
          <b style="font-weight:500">Movement rule</b>
          <p class="small">A move counts when the knee angle changes by more than this and stays changed this long.</p>
          <div class="tiles two">
            <label class="field"><span class="small">Change (°)</span><input class="input" type="number" min="2" max="30" step="1" value="${deg}" data-move-deg></label>
            <label class="field"><span class="small">Held for (s)</span><input class="input" type="number" min="0" max="10" step="0.5" value="${hold}" data-move-hold></label>
          </div>
          <div class="row">
            <span class="small">Jitter now (last 10 s)</span>
            <b style="font-weight:500">${spread == null ? '—' : spread.toFixed(1) + '°'}</b>
          </div>
          <p class="small">Calibrate: keep the leg still and read the jitter. Set the change to at least 1.5× the jitter (lowest to highest), and above small twitches.
            ${changed ? `<br><b style="font-weight:500;color:#8A5300">The sketch still uses ${ARC.MOVE_DEFAULTS.moveDeg}° / ${ARC.MOVE_DEFAULTS.moveHoldS} s. Change MOVE_THRESHOLD_DEG and MOVE_HOLD_MS there too.</b>` : ''}</p>
          ${changed ? '<button class="link" data-move-reset style="align-self:flex-start;padding-left:0;font-size:13px">Back to 8° / 2 s</button>' : ''}
        </section>`;
        })()}

        <details class="card">
          <summary class="small" style="cursor:pointer">Raw lines from the sleeve (for troubleshooting)</summary>
          <div class="stack-sm" style="margin-top:10px">
            <div class="debug" aria-label="Latest raw lines">${d.raw.slice(-6).map(ARC.esc).join('\n') || (on ? 'Nothing received yet…' : 'Not connected')}</div>
            <div class="debug" aria-label="Sleeve messages">${d.log.slice(-8).map(ARC.esc).join('\n') || '—'}</div>
          </div>
        </details>
      </div>`;
    },
    mount(root) {
      const q = sel => root.querySelector(sel);
      // keep the raw-lines box open across live redraws
      const det = q('details');
      if (!det) return; // not the clinician
      const num = (el, lo, hi) => Math.min(hi, Math.max(lo, parseFloat(el.value)));
      q('[data-move-deg]').onchange = e => { const v = num(e.target, 2, 30); if (!isNaN(v)) ARC.store.set({ moveDeg: v }); };
      q('[data-move-hold]').onchange = e => { const v = num(e.target, 0, 10); if (!isNaN(v)) ARC.store.set({ moveHoldS: v }); };
      if (q('[data-move-reset]')) q('[data-move-reset]').onclick = () => ARC.store.set({ moveDeg: null, moveHoldS: null });
      if (S.research._open) det.open = true;
      det.addEventListener('toggle', () => { S.research._open = det.open; });
      const stamp = () => { const p = ARC.tzParts(Date.now()); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
      const dl = async (from, label) => {
        const n = await ARC.angleLog.download(from, Date.now() + 60000, `arc-room12-${label}.csv`);
        ARC.toast(n ? `Downloaded ${n.toLocaleString('en-US')} rows` : 'No rows saved yet');
      };
      q('[data-dl-today]').onclick = () => dl(ARC.startOfDay(Date.now()), stamp());
      q('[data-dl-all]').onclick = () => dl(0, 'all-to-' + stamp());
      q('[data-log-clear]').onclick = async () => {
        if (confirm('Delete every saved angle row in this browser? Download a CSV first if you need it. This cannot be undone.')) {
          await ARC.angleLog.clear(); ARC.toast('Angle log cleared'); ARC.render();
        }
      };
    },
  };

  S.sleeve = {
    live: true,
    render() {
      const s = st();
      const d = ARC.device;
      const stage = ARC.stage();
      const on = d.connected;
      const row = (title, sub, right = ARC.icon.chev, attrs = '') =>
        `<div class="item" ${attrs}><div class="grow"><div>${title}</div><div class="small">${sub}</div></div>${right}</div>`;
      return `
      <div class="screen with-nav">
        <h1 class="h1">Sleeve</h1>
        <p class="lead">${d.fake ? 'Simulated Arduino running. Same messages as the real sketch; nothing is saved.'
          : on ? 'Everything is connected.' : 'Not connected. Showing a simulated sleeve.'}</p>

        ${on ? `<button class="btn" data-disconnect>${d.fake ? 'Stop simulated Arduino' : 'Disconnect'}</button>`
             : `<button class="btn primary" data-connect>${ARC.icon.usb} Connect sleeve (USB)</button>
                <button class="btn" data-fake>Run simulated Arduino</button>
                ${d.supported ? '' : '<p class="small">USB connection needs Chrome or Edge on a computer.</p>'}`}

        <section class="card">
          <div class="list">
            ${podRow('Thigh pod', 'above the knee', on, d.pods.thigh, d.thigh)}
            ${podRow('Calf pod', 'below the knee', on, d.pods.shin, d.shin)}
            ${row('Knee angle', on ? 'Thigh tilt − calf tilt, from the straight-leg zero' : 'Live reading', `<b style="font-weight:500">${Math.round(d.angle)}°</b>`)}
          </div>
        </section>

        <section class="card stack">
          <div class="row"><b style="font-weight:500">Care stage</b><span class="small">${ARC.icon.lock} Set by the care team</span></div>
          <div class="stages readonly">${Object.values(ARC.STAGES).map(x =>
            `<button type="button" class="${x.code === stage.code ? 'on' : ''}" tabindex="-1" aria-pressed="${x.code === stage.code}"><b>${x.code}</b>${x.name}</button>`).join('')}</div>
          <p class="small">${stage.short}</p>
        </section>

        <section class="card">
          <div class="list">
            ${row('Reminder timing', stage.dueMin != null
              ? `Due ${ARC.fmtDur(stage.dueMin * MIN)} · overdue ${ARC.fmtDur(stage.overdueMin * MIN)} · from care stage`
              : `Overdue only, ${ARC.fmtDur(stage.overdueMin * MIN)} · from care stage`, '')}
            ${row('Night hours', `${ARC.NIGHT_LABEL} · ${stage.nightReminders ? 'reminders stay on' : 'no reminders, wakes are counted'}`, '')}
            <a href="#/calibrate">${row('Re-calibrate straight leg', 'Last done ' + new Date(s.calibratedAt).toLocaleDateString('en-US', { timeZone: ARC.TZ, weekday: 'long' }))}</a>
            ${row('Calf cushion', on ? d.airLabel() : 'Needs the sleeve connected',
              `<button class="switch ${d.air === 'PUMP_ON' || d.air === 'AIR_HOLD' ? 'on' : ''}" data-air aria-label="Calf cushion" ${on ? '' : 'disabled'}></button>`)}
          </div>
        </section>

        <section class="card">
          <div class="list">
            <div class="item" style="flex-direction:column;align-items:stretch;gap:8px">
              <div><div>Day or night</div><div class="small">Real clock: night is ${ARC.NIGHT_LABEL}. Force one only for a demo.</div></div>
              <div class="seg">${[[null, 'Real clock'], ['day', 'Day'], ['night', 'Night']].map(([v, l]) =>
                `<button data-clock="${v || ''}" class="${(s.clockOverride || null) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
            </div>
            ${row('Demo clock', '1 second counts as 1 minute, to show reminders quickly',
              `<button class="switch ${s.demoClock ? 'on' : ''}" data-demo aria-label="Demo clock"></button>`)}
            ${on ? row('Sleeve timing', d.boardDemoTiming ? 'Board is in DEMO timing (seconds)' : 'Board is in REAL timing (minutes)',
              `<button class="btn small" data-t>Switch</button>`) : ''}
            ${on ? '' : row('Simulate a movement', 'Pretend the knee just moved', `<button class="btn small" data-sim>Move</button>`)}
          </div>
        </section>

        <section class="card">
          <a href="#/login" class="row" style="padding-bottom:12px;border-bottom:1px solid var(--line)">
            <span class="grow"><span class="small">Using arc as</span><div>${ARC.persona() ? ARC.persona().name + ' · ' + ARC.persona().title : 'Nobody yet'}</div></span>
            <span class="link green" style="padding:0">Switch person</span>
          </a>
          <b style="font-weight:500;display:block;margin-top:12px">Care team views</b>
          <div class="list">
            <a href="#/ward">${row('Care-home ward', 'Rosewood wing · all residents')}</a>
            <a href="#/clinician">${row('Clinician weekly review', 'Set the care stage here')}</a>
          </div>
        </section>

        <button class="link" data-reset style="align-self:center">Reset to sample data</button>
      </div>
      ${ARC.nav('sleeve')}`;
    },
    mount(root) {
      const d = ARC.device;
      const q = sel => root.querySelector(sel);
      if (q('[data-connect]')) q('[data-connect]').onclick = () => ARC.connectSleeve();
      if (q('[data-disconnect]')) q('[data-disconnect]').onclick = () => d.disconnect();
      if (q('[data-fake]')) q('[data-fake]').onclick = () => { d.connectFake(); ARC.toast('Simulated Arduino started: booting, then letting air out'); };
      if (q('[data-air]')) q('[data-air]').onclick = () => d.send(d.air === 'PUMP_ON' || d.air === 'AIR_HOLD' ? 'd' : 'i');
      if (q('[data-t]')) q('[data-t]').onclick = () => d.send('t');
      q('[data-demo]').onclick = () => ARC.store.set({ demoClock: !st().demoClock });
      root.querySelectorAll('[data-clock]').forEach(b => b.onclick = () => {
        ARC.store.set({ clockOverride: b.dataset.clock || null });
        S.home._shown = null;
      });
      if (q('[data-sim]')) q('[data-sim]').onclick = () => { d.simulateMove(); ARC.toast('Movement simulated'); };
      q('[data-reset]').onclick = () => {
        if (confirm('Reset history to sample data? Your logged movements in this browser will be cleared.')) {
          ARC.store.reset(); ARC.store.set({ onboarded: true }); ARC.toast('Sample data restored');
        }
      };
    },
  };

  /* =============== care team: ward =============== */

  // Top-left of care-team screens depends on who is looking.
  function topLeft(here) {
    const role = st().role;
    const back = to => `<a class="icon-btn sm" href="#/${to}" aria-label="Back">${ARC.icon.back}</a>`;
    const tab = (to, label) => `<a class="chip" href="#/${to}" style="background:#fff;border:1px solid var(--line)">${label} ${ARC.icon.chev}</a>`;
    if (role === 'family') return back('sleeve');
    if (role === 'nurse') return here === 'ward' ? `<span class="small">Nurse view</span>` : back('ward');
    return here === 'clinician' ? tab('ward', 'Ward') : back('clinician');
  }

  const WARD = [
    { room: 4, knee: 'Right', rest: 9, still: 123, stage: 'C2' },
    { room: 9, knee: 'Left', rest: 21, still: 101, stage: 'C2' },
    { room: 15, knee: 'Right', rest: 6, still: 95, stage: 'C1' },
    { room: 2, knee: 'Left', rest: 11, still: 91, stage: 'C2' },
    { room: 3, knee: 'Left', rest: 10, still: 150, stage: 'C3' },
    { room: 5, knee: 'Left', rest: null, still: null, stage: 'C2' },
    { room: 7, knee: 'Left', rest: 8, still: 22, stage: 'C1' },
    { room: 11, knee: 'Right', rest: 12, still: 48, stage: 'C2' },
  ];

  function wardStatus(stageCode, stillMin) {
    const sg = ARC.STAGES[stageCode];
    if (stillMin == null) return 'off';
    if (ARC.isNight() && !sg.nightReminders) return 'night';
    if (stillMin >= sg.overdueMin) return 'overdue';
    if (sg.dueMin != null && stillMin >= sg.dueMin) return 'due';
    return 'moved';
  }

  S.ward = {
    live: true,
    render() {
      const s = st();
      const live = { room: 12, knee: s.knee === 'left' ? 'Left' : 'Right', rest: s.restingAngle, still: ARC.stillMs() / MIN, stage: s.stage, live: true };
      const rows = [live, ...WARD].map(r => ({ ...r, status: wardStatus(r.stage, r.still) }));
      const order = { overdue: 0, due: 1, off: 2, night: 3, moved: 4 };
      rows.sort((a, b) => order[a.status] - order[b.status] || (b.still || 0) - (a.still || 0));
      const count = k => rows.filter(r => r.status === k).length;
      const box = (n, label, bg, fg) => `<div class="tile" style="background:${bg};box-shadow:none"><div class="tile-num" style="color:${fg}">${n}</div><div class="small" style="color:${fg}">${label}</div></div>`;
      return `
      <div class="screen">
        <div class="row">${topLeft('ward')}${ARC.meButton()}</div>
        <div class="stack-sm"><div class="row" style="justify-content:flex-start;gap:8px"><span class="small">${ARC.isNight() ? 'Night shift' : 'Day shift'}</span>${ARC.clockChip()}</div><h1 class="h1">Rosewood wing</h1></div>
        <div class="tiles">
          ${box(count('overdue'), 'Overdue', '#FDEDE6', '#A33E17')}
          ${box(count('due'), 'Due', '#FFF4E0', '#8A5300')}
          ${box(count('moved') + count('night'), ARC.isNight() ? 'Moved / resting' : 'Moved', '#EEFAF2', '#1D7A64')}
        </div>
        <div class="row"><b style="font-weight:500">Needs attention first</b><span class="small">Sorted by time still</span></div>
        <div class="list">
          ${rows.map(r => {
            const look = r.status === 'off' ? null : ARC.LOOK[r.status];
            const sg = ARC.STAGES[r.stage];
            return `<${r.live ? 'a href="#/clinician"' : 'div'} class="item">
              <span class="ico" style="background:${look ? look.bg : 'var(--surface)'};color:${look ? look.label : 'var(--muted)'}">${r.room}</span>
              <div class="grow"><div>Room ${r.room}${r.live ? ' · live' : ''}</div>
                <div class="small">${r.still == null ? 'Not worn since 9:40 am' : `${r.knee} knee · resting ${r.rest}°`} · ${sg.code} ${sg.name}</div></div>
              <div style="text-align:right"><div>${r.still == null ? '—' : ARC.fmtDur(r.still * MIN)}</div>
                <div class="small" style="color:${look ? look.label : 'var(--muted)'}">${r.status === 'off' ? 'Sleeve off' : look.name}</div></div>
            </${r.live ? 'a' : 'div'}>`;
          }).join('')}
        </div>
      </div>`;
    },
  };

  /* =============== care team: clinician weekly review =============== */

  S.clinician = {
    render() {
      const s = st();
      const stage = ARC.stage();
      const today0 = ARC.startOfDay(Date.now());
      const days = [];
      for (let i = 6; i >= 0; i--) days.push({ t: ARC.startOfDay(today0 - i * DAY + 2 * HOUR), ...ARC.dayStats(ARC.startOfDay(today0 - i * DAY + 2 * HOUR)) });
      const full = days.slice(0, 6); // finished days
      const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
      const movesPerDay = avg(full.map(d => d.moves));
      const longest = avg(full.map(d => d.longest));
      const nights = ARC.recentNights(7);
      const wakes = avg(nights.map(n => n.wakes));
      // stage review hint: own moves in the last 3 days vs the 3 before
      const early = avg(full.slice(0, 3).map(d => d.moves));
      const late = avg(full.slice(3).map(d => d.moves));
      const drop = early > 0 ? (early - late) / early : 0;
      const nextStage = stage.code === 'C1' ? 'C2' : stage.code === 'C2' ? 'C3' : null;
      const wd = t => new Date(t).toLocaleDateString('en-US', { timeZone: ARC.TZ, weekday: 'narrow' });
      const maxB = Math.max(60, ...days.map(d => d.mostBent || 0));
      return `
      <div class="screen">
        <div class="row">${topLeft('clinician')}${ARC.meButton()}</div>
        <div><h1 class="h2">Room 12 · ${s.knee} knee</h1><p class="small">Weekly review · ${ARC.esc(s.patient)}</p></div>

        <section class="card stack white">
          <div class="row"><b style="font-weight:500">Care stage</b><span class="small">Changes reminders and night rules</span></div>
          <div class="stages">${Object.values(ARC.STAGES).map(x =>
            `<button type="button" data-stage="${x.code}" class="${x.code === stage.code ? 'on' : ''}" aria-pressed="${x.code === stage.code}"><b>${x.code}</b>${x.name}</button>`).join('')}</div>
          <p class="small">${stage.short}</p>
          ${drop >= 0.25 && nextStage ? `<div class="banner" style="background:#FFF4E0;color:#8A5300">${ARC.icon.info}<span>Own moves fell from ${early.toFixed(1)} to ${late.toFixed(1)} a day this week. Review the stage? (${ARC.STAGES[nextStage].name} may fit.)</span></div>` : ''}
        </section>

        <section class="card stack">
          <div class="row"><b style="font-weight:500">Daily range reached</b><span class="small">straightest → most bent</span></div>
          ${(() => {
            // One floating bar per day from straightest to most bent, on a fixed degree scale
            // that always fits the box (also when a real sensor reads below 0°).
            const has = days.filter(d => d.straightest != null);
            const top = Math.max(60, ...has.map(d => d.mostBent));
            const bottom = Math.min(0, ...has.map(d => d.straightest));
            const pct = v => (v - bottom) / (top - bottom) * 100;
            return `
          <div class="range-chart" role="img" aria-label="Daily range of knee angle, last 7 days">
            <span class="range-y" style="bottom:calc(${pct(top)}% - 7px)">${Math.round(top)}°</span>
            <span class="range-y" style="bottom:calc(${pct(0)}% - 7px)">0°</span>
            <div class="range-zero" style="bottom:${pct(0)}%"></div>
            ${days.map(d => d.straightest == null ? '<div class="range-col"></div>' : `
              <div class="range-col" title="${wd(d.t)}: ${d.straightest}°–${d.mostBent}°">
                <i class="${d.t === today0 ? 'today' : ''}" style="bottom:${pct(d.straightest)}%;height:max(4px, ${pct(d.mostBent) - pct(d.straightest)}%)"></i>
              </div>`).join('')}
          </div>`;
          })()}
          <div class="axis" style="padding-left:34px">${days.map(d => `<span>${wd(d.t)}</span>`).join('')}</div>
        </section>

        <div class="tiles two">
          <div class="tile"><div class="tile-num">${movesPerDay.toFixed(1)}</div><div class="small">moves per day</div></div>
          <div class="tile"><div class="tile-num">${ARC.fmtDur(longest)}</div><div class="small">avg longest still</div></div>
          <div class="tile"><div class="tile-num">${s.restingAngle}°</div><div class="small">resting angle</div></div>
          <div class="tile" style="background:var(--night-bg)"><div class="tile-num">${wakes.toFixed(1)}</div><div class="small">night wakes (avg)</div></div>
        </div>

        ${st().role === 'clinician' ? `
        <a href="#/research" class="card white row" style="padding:14px 16px">
          <span class="grow"><b style="font-weight:500">Research data</b><div class="small">Angle log in 5-minute rows · CSV</div></span>${ARC.icon.chev}
        </a>` : ''}

        <div class="field"><label for="note">Note for the care team</label>
          <div class="row" style="gap:8px"><input id="note" class="input grow" placeholder="e.g. Hold 5 s at end of range"><button class="icon-btn" style="background:var(--ink);color:#fff" aria-label="Send note" data-note>${ARC.icon.chev}</button></div>
        </div>
      </div>`;
    },
    mount(root) {
      root.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => {
        ARC.store.set({ stage: b.dataset.stage });
        S.home._shown = null;
        ARC.toast(`Care stage set to ${ARC.stage().name}`);
      });
      root.querySelector('[data-note]').onclick = () => {
        const i = root.querySelector('#note');
        if (i.value.trim()) { i.value = ''; ARC.toast('Note shared with the care team'); }
      };
    },
  };
})(window.ARC);
