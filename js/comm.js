/* Communication: one card per week that the family and the care team share.
   The week reads in four steps:
     1 What changed      (worked out by the app from the sleeve)
     2 Noticed           (the family's marks and notes)
     3 Checking          (what the care team checks because of 1 and 2, with results)
     4 Plan              (in plain words, with the reasons it is based on)
   When a week is over it closes into a line of the arc (the long-term timeline). */
(function (ARC) {
  const S = ARC.screens;
  const st = () => ARC.store.get();
  const { DAY } = ARC;
  const day = t => new Date(t).toLocaleDateString('en-US', { timeZone: ARC.TZ, month: 'short', day: 'numeric' });
  const side = () => (st().role === 'family' ? 'family' : 'care');
  const me = () => (ARC.persona() ? ARC.persona().name : 'Care team');

  /* ---------- shared actions ---------- */
  // because: short labels of what the plan is based on ("Night wakes", "Family: in pain")
  ARC.setCareNote = function (text, because = []) {
    const s = st();
    const note = { text, t: Date.now(), by: me(), because, week: ARC.weekKey() };
    ARC.store.set({ careNote: note, notesLog: [...(s.notesLog || []), note] });
  };

  ARC.setStage = function (code, why) {
    const s = st();
    if (s.stage === code) return;
    ARC.store.set({ stage: code, stageLog: [...(s.stageLog || []), { t: Date.now(), code, by: me(), ...(why ? { why } : {}) }] });
  };

  // What changed this week, kept for the arc. Updated while the week runs, so a
  // closed week keeps what it showed last.
  ARC.snapshotSignals = function () {
    const s = st();
    const sg = ARC.signals();
    if (sg.learning) return;
    const changed = sg.list.filter(x => x.primary && x.status === 'changed').map(x => x.family || x.title);
    const key = ARC.weekKey();
    const prev = (s.signalLog || {})[key];
    if (prev && prev.join('|') === changed.join('|')) return;
    s.signalLog = { ...(s.signalLog || {}), [key]: changed }; // saved quietly: called while rendering
    ARC.store.save();
  };

  // The family's notes (older saves called them questions)
  ARC.visitNotes = () => st().visitNotes || st().visitQuestions || [];
  ARC.setVisitNotes = list => ARC.store.set({ visitNotes: list, visitQuestions: undefined });
  const notesIn = (key, list = ARC.visitNotes()) => list.filter(n => ARC.weekKeyOf(n.t) === key);

  /* ---------- checks: what the care team checks this week ----------
     Made from the to-dos of this week's changed signals and kept, so a result
     stays put. { id, text (care team), family (plain words), from, status, result, by, t } */
  ARC.weekChecks = function () {
    const s = st();
    const key = ARC.weekKey();
    const list = ((s.checks || {})[key] || []).slice();
    const sg = ARC.signals();
    let added = false;
    if (!sg.learning) {
      sg.list.filter(x => x.primary && x.status === 'changed').forEach(x => (x.todo || []).forEach((td, i) => {
        const slot = `${x.key}:${x.dir}:${i}`; // stable even if the wording changes
        if (list.some(c => c.slot === slot || c.text === td.text)) return;
        list.push({ id: `${key}-${list.length}`, slot, text: td.text, family: td.family, from: x.title, status: 'planned' });
        added = true;
      }));
    }
    if (added) { s.checks = { ...(s.checks || {}), [key]: list }; ARC.store.save(); }
    return list;
  };
  function updateCheck(id, patch) {
    const s = st();
    const key = ARC.weekKey();
    const list = ((s.checks || {})[key] || []).map(c => (c.id === id ? { ...c, ...patch } : c));
    ARC.store.set({ checks: { ...(s.checks || {}), [key]: list } });
  }
  ARC.doneCheck = (id, result) => updateCheck(id, { status: 'done', result, by: me(), t: Date.now() });
  ARC.undoCheck = id => updateCheck(id, { status: 'planned', result: undefined, by: undefined, t: undefined });

  // New for this side since they last opened Communication?
  ARC.commUnread = function () {
    const s = st();
    const seen = (s.commSeen || {})[side()] || 0;
    if (side() === 'family') {
      const lastDone = ARC.weekChecks().filter(c => c.status === 'done').reduce((m, c) => Math.max(m, c.t || 0), 0);
      return !!(s.careNote && s.careNote.t > seen) || lastDone > seen;
    }
    const lastQ = ARC.visitNotes().reduce((m, q) => Math.max(m, q.t), 0);
    return lastQ > seen;
  };

  /* ---------- the comparison windows, in words ---------- */
  // "Nov 12–18 vs Oct 22–Nov 11"
  ARC.weekWindowLabel = function (sg) {
    const w = sg.window;
    if (!w.recent || !w.base) return '';
    const span = ([a, b]) => `${day(a)}–${ARC.tzParts(a).m === ARC.tzParts(b).m ? ARC.tzParts(b).d : day(b)}`;
    return `${span(w.recent)} vs ${span(w.base)}`;
  };
  const weekLabel = key => {
    const a = ARC.weekStartOfKey(key), b = a + 6 * DAY + 2 * ARC.HOUR;
    return `${day(a)}–${ARC.tzParts(a).m === ARC.tzParts(b).m ? ARC.tzParts(b).d : day(b)}`;
  };

  // First weeks: how far the app is in learning this person's usual
  ARC.learningNote = function (sg) {
    const p = sg.progress;
    return `
          <div class="stack-sm">
            <div class="row"><span>Learning what is usual</span><span class="small">${p.done} of ${p.need} days</span></div>
            <div class="learn">${Array.from({ length: p.need }, (_, i) => `<i class="${i < p.done ? '' : 'todo'}"></i>`).join('')}</div>
            <span class="small">Changes show from ${day(p.readyAt)}.</span>
          </div>`;
  };

  /* ---------- knee check schedule ---------- */
  ARC.kneeCheckDue = function () {
    const s = st();
    if (!ARC.stage().guided || !s.checkEveryDays) return false;
    const last = s.events.filter(e => e.type === 'session').pop();
    return !last || Date.now() - last.t >= s.checkEveryDays * DAY;
  };
  ARC.CHECK_OPTIONS = [[0, 'Off'], [7, 'Weekly'], [3, 'Twice a week']];

  /* ---------- the arc: closed weeks and stage changes ---------- */
  ARC.arcWeeks = function () {
    const s = st();
    const cur = ARC.weekKey();
    const keys = new Set([
      ...Object.keys(s.signalLog || {}), ...Object.keys(s.contextAnswers || {}), ...Object.keys(s.checks || {}),
      ...(s.notesLog || []).map(n => ARC.weekKeyOf(n.t)), ...ARC.visitNotes().map(n => ARC.weekKeyOf(n.t)),
    ]);
    keys.delete(cur);
    const items = [...keys].map(k => {
      const changed = (s.signalLog || {})[k] || [];
      const noticed = ((s.contextAnswers || {})[k] || []).map(id => (ARC.CONTEXT.find(c => c.id === id) || {}).family).filter(Boolean)
        .concat(notesIn(k).map(n => `“${n.text}”`));
      const checked = ((s.checks || {})[k] || []).filter(c => c.status === 'done').map(c => `${c.family}: ${c.result}`);
      const plan = (s.notesLog || []).filter(n => ARC.weekKeyOf(n.t) === k).pop();
      return { kind: 'week', t: ARC.weekStartOfKey(k), key: k, changed, noticed, checked, plan };
    }).filter(w => w.changed.length || w.noticed.length || w.checked.length || w.plan);
    (s.stageLog || []).forEach(x => items.push({ kind: 'stage', t: x.t, x }));
    return items.sort((a, b) => b.t - a.t);
  };

  const SHOW = 3;
  function arcSection() {
    const s = st();
    const all = ARC.arcWeeks();
    if (!all.length) return '';
    const items = S.comm._all ? all : all.slice(0, SHOW);
    const line = (label, text) => `<div><span class="small">${label}</span> ${text}</div>`;
    return `
        <section class="card stack white">
          <b style="font-weight:500">${ARC.esc(s.patient)}'s arc</b>
          ${items.map(w => w.kind === 'stage' ? `
          <div class="arc-week">
            <div class="row"><b style="font-weight:500">${day(w.t)}</b><span class="small">Care stage</span></div>
            <div>Stage → ${w.x.code} ${(ARC.STAGES[w.x.code] || {}).name || ''}</div>
            ${w.x.why ? `<div class="small">Because: ${ARC.esc(w.x.why)}</div>` : ''}
          </div>` : `
          <div class="arc-week">
            <div class="row"><b style="font-weight:500">${weekLabel(w.key)}</b><span class="small">Week</span></div>
            <div class="arc-steps">
              ${line('Changed', w.changed.length ? ARC.esc(w.changed.join(' · ')) : 'Nothing')}
              ${line('Noticed', w.noticed.length ? ARC.esc(w.noticed.join(' · ')) : 'Nothing new')}
              ${w.checked.length ? line('Checked', ARC.esc(w.checked.join(' · '))) : ''}
              ${w.plan ? line('Plan', ARC.esc(w.plan.text)) : ''}
            </div>
          </div>`).join('')}
          ${all.length > SHOW ? `<button class="link" data-arc-all style="align-self:flex-start;padding-left:0;font-size:14px">${S.comm._all ? 'Show less' : `Show all (${all.length})`}</button>` : ''}
        </section>`;
  }

  /* ---------- the screen ----------
     Four cards, each with its own colour and mark, so the steps read apart:
     Changed (amber) · Noticed (blue) · Checking (green) · Plan (white). */
  const secHead = (cls, mark, title, right = '') => `
          <div class="sec-h"><span class="sec-ic ${cls}">${mark}</span><b>${title}</b>${right ? `<span class="small" style="margin-left:auto">${right}</span>` : ''}</div>`;

  S.comm = {
    render() {
      const s = st();
      ARC.snapshotSignals();
      const family = side() === 'family';
      const sg = ARC.signals();
      const key = ARC.weekKey();
      const noticed = ARC.weekAnswers();
      const notes = ARC.visitNotes().map((n, i) => ({ ...n, i })).filter(n => ARC.weekKeyOf(n.t) === key);
      const checks = ARC.weekChecks();
      const changed = sg.learning ? [] : sg.list.filter(x => x.primary && x.status === 'changed');
      const lastNote = s.careNote;

      const head = `
        <div class="row">
          ${family ? '<h1 class="h1">Communication</h1>' : `<a class="icon-btn sm" href="#/clinician" aria-label="Back">${ARC.icon.back}</a>`}
          ${ARC.meButton()}
        </div>
        ${family ? '' : `<h1 class="h2">Communication</h1>`}
        <div class="row" style="margin-top:-4px"><b style="font-weight:500">This week</b><span class="small">${weekLabel(key)}</span></div>`;

      // Changed: one small tile per change: a word, an arrow, a bar against their usual
      const SHORT = {
        range: ['Knee bend', 'Knee range'], own: ['Moving', 'Own moves'], night: ['Waking at night', 'Night wakes'],
      };
      const tile = x => {
        const name = (SHORT[x.key] || [x.title, x.title])[family ? 0 : 1];
        const arrow = x.dir === 'up' ? '↑' : '↓';
        return `
          <div class="chg-tile" title="${ARC.esc(x.family || x.title)}">
            <div class="chg-name"><span class="chg-arrow">${arrow}</span><span>${name}</span></div>
            ${family ? '' : `<span class="small">${x.now}</span>`}
            ${ARC.usualBar(x.bar, x.status)}
          </div>`;
      };
      const changedCard = `
        <section class="sec sec-changed">
          ${secHead('ic-changed', '↕', 'Changed', sg.learning || !changed.length ? '' : '<span class="mini-key"></span>usual')}
          ${sg.learning ? ARC.learningNote(sg)
            : !changed.length ? '<div class="small">Nothing out of the usual</div>'
            : `<div class="chg-grid">${changed.map(tile).join('')}</div>`}
        </section>`;

      // Noticed: chips, notes, add a note
      const noticedCard = `
        <section class="sec sec-noticed">
          ${secHead('ic-noticed', '✎', family ? 'You noticed' : 'Family noticed')}
          ${family ? `<div class="choice-row">${ARC.CONTEXT.map(c => {
            const on = noticed.includes(c.id);
            return `<button type="button" class="choice ${on ? 'on' : ''}" data-ctx="${c.id}" aria-pressed="${on}" style="height:32px;font-size:13px;padding:0 12px">${c.family}</button>`;
          }).join('')}</div>` : (noticed.length ? `<div>${ARC.answersText('family').join(' · ')}</div>` : '')}
          ${notes.map(n => `<div class="row" style="gap:8px"><span class="grow">“${ARC.esc(n.text)}”</span>
            ${family ? `<button class="icon-btn sm" data-qdel="${n.i}" aria-label="Remove note">${ARC.icon.close}</button>` : `<span class="small">${day(n.t)}</span>`}</div>`).join('')}
          ${family ? `<div class="row" style="gap:8px"><input id="q" class="input grow" placeholder="Add a note"><button class="icon-btn" style="background:var(--ink);color:#fff" aria-label="Add note" data-qadd>${ARC.icon.plus}</button></div>`
            : (!noticed.length && !notes.length ? '<span class="small">Nothing yet</span>' : '')}
        </section>`;

      // Checking: one line per check; the care team taps a line to write the result
      const open = S.comm._open;
      const checkRow = c => {
        const done = c.status === 'done';
        const label = family ? c.family : c.text;
        const tail = done ? `<span class="chk-result">${ARC.esc(c.result)}</span>` : '<span class="small">Planned</span>';
        if (family) return `<div class="chk-row"><span class="chk-box ${done ? 'done' : ''}" aria-hidden="true"></span><span class="grow">${ARC.esc(label)}</span>${tail}</div>`;
        return `
          <div class="chk-row" data-openchk="${c.id}" role="button" tabindex="0"><span class="chk-box ${done ? 'done' : ''}" aria-hidden="true"></span><span class="grow">${ARC.esc(label)}</span>${tail}</div>
          ${open === c.id ? (done
            ? `<div class="chk-more small">${ARC.esc(c.by)} · ${day(c.t)} · ${ARC.esc(c.from)} <button class="link" data-undo="${c.id}" style="padding:0 0 0 6px;font-size:12px">Undo</button></div>`
            : `<div class="chk-more row" style="gap:6px"><input class="input grow" data-res="${c.id}" placeholder="Result (the family sees this)" style="height:38px;font-size:14px"><button class="btn small" data-done="${c.id}" style="flex:none">Done</button></div>`) : ''}`;
      };
      const doneN = checks.filter(c => c.status === 'done').length;
      const checkCard = checks.length || !family ? `
        <section class="sec sec-check">
          ${secHead('ic-check', '✓', family ? 'Being checked' : 'To check', checks.length ? `${doneN} of ${checks.length} done` : '')}
          ${checks.length ? checks.map(checkRow).join('') : '<span class="small">Nothing to check</span>'}
        </section>` : '';

      // Plan: the latest plan and what it is based on
      const becauseOpts = [
        ...changed.map(x => ({ care: x.title, family: x.family })),
        ...noticed.map(id => ARC.CONTEXT.find(c => c.id === id)).filter(c => c && c.id !== 'none')
          .map(c => ({ care: `Family: ${c.clinician}`, family: `You noticed: ${c.family.toLowerCase()}` })),
      ];
      S.comm._opts = becauseOpts;
      const picked = S.comm._because || (S.comm._because = new Set());
      const reasons = (n, who) => (n.because || []).map(b => (typeof b === 'string' ? b : b[who])).filter(Boolean);
      const planBody = n => `
          <div style="font-size:${family ? 17 : 15}px">${ARC.esc(n.text)}</div>
          ${reasons(n, family ? 'family' : 'care').length ? `<div class="small">Because: ${ARC.esc(reasons(n, family ? 'family' : 'care').join(' · '))}</div>` : ''}
          <div class="small">${ARC.esc(n.by)} · ${day(n.t)}${!family && n.seenAt ? ` · <span style="color:var(--green-d)">Seen by ${ARC.esc(s.carer)}</span>` : ''}</div>`;
      const planCard = family
        ? (lastNote ? `
        <section class="sec sec-plan">
          ${secHead('ic-plan', '→', 'Plan')}
          ${planBody(lastNote)}
        </section>` : '')
        : `
        <section class="sec sec-plan">
          ${secHead('ic-plan', '→', 'Plan')}
          ${lastNote ? planBody(lastNote) : ''}
          ${becauseOpts.length ? `<div class="choice-row" style="margin-top:4px">${becauseOpts.map(o => `<button type="button" class="choice ${picked.has(o.care) ? 'on' : ''}" data-because="${ARC.esc(o.care)}" style="height:30px;font-size:12px;padding:0 10px">${ARC.esc(o.care)}</button>`).join('')}</div>` : ''}
          <div class="row" style="gap:8px"><input id="plan" class="input grow" placeholder="New plan, in plain words"><button class="icon-btn" style="background:var(--ink);color:#fff" aria-label="Send plan" data-plan>${ARC.icon.chev}</button></div>
        </section>`;

      return `
      <div class="screen ${family ? 'with-nav' : ''}">
        ${head}
        ${changedCard}${noticedCard}${checkCard}${planCard}
        <a href="#/visit" class="link no-print" style="align-self:flex-start;padding-left:0;font-size:14px">Print this week</a>
        ${arcSection()}
      </div>
      ${family ? ARC.nav('comm') : ''}`;
    },
    mount(root) {
      const q = sel => root.querySelector(sel);
      const s = st();
      // opening this screen marks it as seen for this side; the family seeing the plan is shown to the care team
      s.commSeen = { ...(s.commSeen || {}), [side()]: Date.now() };
      if (side() === 'family' && s.careNote && !s.careNote.seenAt) s.careNote = { ...s.careNote, seenAt: Date.now() };
      ARC.store.save();
      root.querySelectorAll('[data-ctx]').forEach(b => b.onclick = () => ARC.toggleAnswer(b.dataset.ctx));
      if (q('[data-arc-all]')) q('[data-arc-all]').onclick = () => { S.comm._all = !S.comm._all; ARC.render(); };
      if (q('[data-qadd]')) q('[data-qadd]').onclick = () => {
        const text = q('#q').value.trim();
        if (text) ARC.setVisitNotes([...ARC.visitNotes(), { text, t: Date.now() }]);
      };
      root.querySelectorAll('[data-qdel]').forEach(b => b.onclick = () => {
        const list = ARC.visitNotes().slice();
        list.splice(+b.dataset.qdel, 1);
        ARC.setVisitNotes(list);
      });
      root.querySelectorAll('[data-done]').forEach(b => b.onclick = () => {
        const input = root.querySelector(`[data-res="${b.dataset.done}"]`);
        const result = input.value.trim();
        if (!result) { input.focus(); ARC.toast('Write the result first'); return; }
        ARC.doneCheck(b.dataset.done, result);
      });
      root.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => ARC.undoCheck(b.dataset.undo));
      root.querySelectorAll('[data-openchk]').forEach(r => r.onclick = () => {
        S.comm._open = S.comm._open === r.dataset.openchk ? null : r.dataset.openchk;
        ARC.render();
        const input = document.querySelector(`[data-res="${S.comm._open}"]`);
        if (input) input.focus();
      });
      root.querySelectorAll('[data-because]').forEach(b => b.onclick = () => {
        const set = S.comm._because;
        set.has(b.dataset.because) ? set.delete(b.dataset.because) : set.add(b.dataset.because);
        b.classList.toggle('on', set.has(b.dataset.because)); // no re-render, so a half-written plan stays
      });
      if (q('[data-plan]')) q('[data-plan]').onclick = () => {
        const text = q('#plan').value.trim();
        if (!text) return;
        const picked = S.comm._because || new Set();
        ARC.setCareNote(text, (S.comm._opts || []).filter(o => picked.has(o.care)));
        S.comm._because = new Set();
        ARC.toast('Plan sent to the family');
      };
    },
  };
})(window.ARC);
