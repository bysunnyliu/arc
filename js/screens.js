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
          <svg viewBox="0 0 390 214" width="100%" aria-hidden="true">
            <defs><linearGradient id="lg" x1="0" x2="1"><stop offset="0" stop-color="#7BE0A6"/><stop offset=".5" stop-color="#2FA58A"/><stop offset="1" stop-color="#3466D6"/></linearGradient></defs>
            <path d="M-112.1 143.7 L-110.5 145.6 L-109.0 147.6 L-107.3 149.5 L-105.7 151.5 L-103.9 153.4 L-102.2 155.2 L-100.4 157.1 L-98.5 158.9 L-96.6 160.7 L-94.7 162.4 L-92.7 164.1 L-90.7 165.8 L-88.7 167.5 L-86.6 169.1 L-84.4 170.7 L-82.3 172.2 L-80.1 173.7 L-77.8 175.2 L-75.6 176.6 L-73.3 178.0 L-70.9 179.4 L-68.6 180.7 L-66.2 182.0 L-63.8 183.2 L-61.3 184.4 L-58.8 185.5 L-56.3 186.6 L-53.8 187.6 L-51.2 188.6 L-48.7 189.6 L-46.1 190.5 L-43.4 191.3 L-40.8 192.1 L-38.1 192.9 L-35.5 193.6 L-32.8 194.2 L-30.1 194.8 L-27.4 195.4 L-24.6 195.9 L-21.9 196.3 L-19.1 196.7 L-16.4 197.1 L-13.6 197.4 L-10.8 197.6 L-8.1 197.8 L-5.3 197.9 L-2.5 198.0 L0.3 198.0 L3.1 198.0 L5.8 197.9 L8.6 197.7 L11.4 197.6 L14.2 197.3 L16.9 197.0 L19.7 196.7 L22.4 196.3 L25.2 195.8 L27.9 195.3 L30.6 194.7 L33.3 194.1 L36.0 193.5 L38.7 192.7 L41.3 192.0 L44.0 191.2 L46.6 190.3 L49.2 189.4 L51.8 188.4 L54.3 187.4 L56.8 186.4 L59.3 185.3 L61.8 184.1 L64.2 182.9 L66.7 181.7 L69.1 180.4 L71.4 179.1 L73.7 177.8 L76.0 176.4 L78.3 174.9 L80.5 173.4 L82.7 171.9 L84.9 170.4 L87.0 168.8 L89.1 167.1 L91.1 165.5 L93.1 163.8 L95.1 162.1 L97.0 160.3 L98.9 158.5 L100.7 156.7 L102.5 154.8 L104.3 153.0 L106.0 151.1 L107.7 149.2 L109.3 147.2 L110.9 145.2 L112.4 143.3 L113.9 141.3 L115.3 139.2 L116.7 137.2 L118.0 135.1 L119.3 133.1 L120.6 131.0 L121.7 128.9 L122.9 126.8 L124.0 124.7 L125.0 122.5 L126.0 120.4 L127.0 118.3 L127.9 116.1 L128.7 114.0 L129.5 111.8 L130.2 109.7 L130.9 107.6 L131.6 105.4 L132.2 103.3 L132.7 101.1 L133.2 99.0 L133.7 96.9 L134.1 94.8 L134.4 92.7 L134.7 90.6 L135.0 88.6 L135.2 86.5 L135.3 84.5 L135.4 82.4 L135.5 80.4 L135.5 78.5 L135.5 76.5 L135.4 74.6 L135.2 72.6 L135.1 70.7 L134.9 68.9 L134.6 67.0 L134.3 65.2 L134.0 63.4 L133.6 61.7 L133.2 60.0 L132.7 58.3 L132.2 56.6 L131.7 55.0 L131.1 53.4 L130.5 51.9 L129.8 50.3 L129.1 48.9 L128.4 47.4 L127.7 46.0 L126.9 44.7 L126.1 43.4 L125.2 42.1 L124.3 40.9 L123.4 39.7 L122.5 38.6 L121.5 37.5 L120.6 36.4 L119.6 35.4 L118.5 34.5 L117.5 33.6 L116.4 32.7 L115.3 31.9 L114.2 31.1 L113.1 30.4 L111.9 29.8 L110.8 29.2 L109.6 28.6 L108.4 28.1 L107.2 27.7 L106.0 27.3 L104.8 26.9 L103.6 26.7 L102.4 26.4 L101.1 26.2 L99.9 26.1 L98.7 26.0 L97.4 26.0 L96.2 26.0 L95.0 26.1 L93.7 26.2 L92.5 26.4 L91.3 26.7 L90.1 27.0 L88.8 27.3 L87.6 27.7 L86.5 28.2 L85.3 28.7 L84.1 29.2 L82.9 29.8 L81.8 30.5 L80.7 31.2 L79.6 32.0 L78.5 32.8 L77.4 33.6 L76.4 34.6 L75.3 35.5 L74.3 36.5 L73.4 37.6 L72.4 38.7 L71.5 39.8 L70.6 41.0 L69.7 42.2 L68.9 43.5 L68.1 44.8 L67.3 46.2 L66.5 47.6 L65.8 49.0 L65.1 50.5 L64.5 52.0 L63.9 53.6 L63.3 55.2 L62.8 56.8 L62.3 58.4 L61.8 60.1 L61.4 61.9 L61.0 63.6 L60.7 65.4 L60.4 67.2 L60.1 69.1 L59.9 70.9 L59.7 72.8 L59.6 74.7 L59.5 76.7 L59.5 78.7 L59.5 80.6 L59.6 82.6 L59.7 84.7 L59.9 86.7 L60.1 88.8 L60.3 90.8 L60.6 92.9 L61.0 95.0 L61.4 97.1 L61.8 99.2 L62.3 101.4 L62.9 103.5 L63.5 105.6 L64.1 107.8 L64.8 109.9 L65.6 112.1 L66.4 114.2 L67.2 116.3 L68.1 118.5 L69.1 120.6 L70.1 122.7 L71.1 124.9 L72.2 127.0 L73.4 129.1 L74.6 131.2 L75.8 133.3 L77.1 135.3 L78.5 137.4 L79.8 139.4 L81.3 141.5 L82.8 143.5 L84.3 145.4 L85.9 147.4 L87.5 149.3 L89.2 151.3 L90.9 153.2 L92.6 155.0 L94.5 156.9 L96.3 158.7 L98.2 160.5 L100.1 162.2 L102.1 164.0 L104.1 165.6 L106.1 167.3 L108.2 168.9 L110.3 170.5 L112.5 172.1 L114.7 173.6 L116.9 175.1 L119.2 176.5 L121.5 177.9 L123.8 179.3 L126.2 180.6 L128.6 181.8 L131.0 183.1 L133.4 184.3 L135.9 185.4 L138.4 186.5 L141.0 187.5 L143.5 188.5 L146.1 189.5 L148.7 190.4 L151.3 191.3 L153.9 192.1 L156.6 192.8 L159.3 193.5 L161.9 194.2 L164.6 194.8 L167.4 195.3 L170.1 195.8 L172.8 196.3 L175.6 196.7 L178.3 197.0 L181.1 197.3 L183.9 197.6 L186.7 197.8 L189.4 197.9 L192.2 198.0 L195.0 198.0 L197.8 198.0 L200.6 197.9 L203.3 197.8 L206.1 197.6 L208.9 197.3 L211.7 197.0 L214.4 196.7 L217.2 196.3 L219.9 195.8 L222.6 195.3 L225.4 194.8 L228.1 194.2 L230.7 193.5 L233.4 192.8 L236.1 192.1 L238.7 191.3 L241.3 190.4 L243.9 189.5 L246.5 188.5 L249.0 187.5 L251.6 186.5 L254.1 185.4 L256.6 184.3 L259.0 183.1 L261.4 181.8 L263.8 180.6 L266.2 179.3 L268.5 177.9 L270.8 176.5 L273.1 175.1 L275.3 173.6 L277.5 172.1 L279.7 170.5 L281.8 168.9 L283.9 167.3 L285.9 165.6 L287.9 164.0 L289.9 162.2 L291.8 160.5 L293.7 158.7 L295.5 156.9 L297.4 155.0 L299.1 153.2 L300.8 151.3 L302.5 149.3 L304.1 147.4 L305.7 145.4 L307.2 143.5 L308.7 141.5 L310.2 139.4 L311.5 137.4 L312.9 135.3 L314.2 133.3 L315.4 131.2 L316.6 129.1 L317.8 127.0 L318.9 124.9 L319.9 122.7 L320.9 120.6 L321.9 118.5 L322.8 116.3 L323.6 114.2 L324.4 112.1 L325.2 109.9 L325.9 107.8 L326.5 105.6 L327.1 103.5 L327.7 101.4 L328.2 99.2 L328.6 97.1 L329.0 95.0 L329.4 92.9 L329.7 90.8 L329.9 88.8 L330.1 86.7 L330.3 84.7 L330.4 82.6 L330.5 80.6 L330.5 78.7 L330.5 76.7 L330.4 74.7 L330.3 72.8 L330.1 70.9 L329.9 69.1 L329.6 67.2 L329.3 65.4 L329.0 63.6 L328.6 61.9 L328.2 60.1 L327.7 58.4 L327.2 56.8 L326.7 55.2 L326.1 53.6 L325.5 52.0 L324.9 50.5 L324.2 49.0 L323.5 47.6 L322.7 46.2 L321.9 44.8 L321.1 43.5 L320.3 42.2 L319.4 41.0 L318.5 39.8 L317.6 38.7 L316.6 37.6 L315.7 36.5 L314.7 35.5 L313.6 34.6 L312.6 33.6 L311.5 32.8 L310.4 32.0 L309.3 31.2 L308.2 30.5 L307.1 29.8 L305.9 29.2 L304.7 28.7 L303.5 28.2 L302.4 27.7 L301.2 27.3 L299.9 27.0 L298.7 26.7 L297.5 26.4 L296.3 26.2 L295.0 26.1 L293.8 26.0 L292.6 26.0 L291.3 26.0 L290.1 26.1 L288.9 26.2 L287.6 26.4 L286.4 26.7 L285.2 26.9 L284.0 27.3 L282.8 27.7 L281.6 28.1 L280.4 28.6 L279.2 29.2 L278.1 29.8 L276.9 30.4 L275.8 31.1 L274.7 31.9 L273.6 32.7 L272.5 33.6 L271.5 34.5 L270.4 35.4 L269.4 36.4 L268.5 37.5 L267.5 38.6 L266.6 39.7 L265.7 40.9 L264.8 42.1 L263.9 43.4 L263.1 44.7 L262.3 46.0 L261.6 47.4 L260.9 48.9 L260.2 50.3 L259.5 51.9 L258.9 53.4 L258.3 55.0 L257.8 56.6 L257.3 58.3 L256.8 60.0 L256.4 61.7 L256.0 63.4 L255.7 65.2 L255.4 67.0 L255.1 68.9 L254.9 70.7 L254.8 72.6 L254.6 74.6 L254.5 76.5 L254.5 78.5 L254.5 80.4 L254.6 82.4 L254.7 84.5 L254.8 86.5 L255.0 88.6 L255.3 90.6 L255.6 92.7 L255.9 94.8 L256.3 96.9 L256.8 99.0 L257.3 101.1 L257.8 103.3 L258.4 105.4 L259.1 107.6 L259.8 109.7 L260.5 111.8 L261.3 114.0 L262.1 116.1 L263.0 118.3 L264.0 120.4 L265.0 122.5 L266.0 124.7 L267.1 126.8 L268.3 128.9 L269.4 131.0 L270.7 133.1 L272.0 135.1 L273.3 137.2 L274.7 139.2 L276.1 141.3 L277.6 143.3 L279.1 145.2 L280.7 147.2 L282.3 149.2 L284.0 151.1 L285.7 153.0 L287.5 154.8 L289.3 156.7 L291.1 158.5 L293.0 160.3 L294.9 162.1 L296.9 163.8 L298.9 165.5 L300.9 167.1 L303.0 168.8 L305.1 170.4 L307.3 171.9 L309.5 173.4 L311.7 174.9 L314.0 176.4 L316.3 177.8 L318.6 179.1 L320.9 180.4 L323.3 181.7 L325.8 182.9 L328.2 184.1 L330.7 185.3 L333.2 186.4 L335.7 187.4 L338.2 188.4 L340.8 189.4 L343.4 190.3 L346.0 191.2 L348.7 192.0 L351.3 192.7 L354.0 193.5 L356.7 194.1 L359.4 194.7 L362.1 195.3 L364.8 195.8 L367.6 196.3 L370.3 196.7 L373.1 197.0 L375.8 197.3 L378.6 197.6 L381.4 197.7 L384.2 197.9 L386.9 198.0 L389.7 198.0 L392.5 198.0 L395.3 197.9 L398.1 197.8 L400.8 197.6 L403.6 197.4 L406.4 197.1 L409.1 196.7 L411.9 196.3 L414.6 195.9 L417.4 195.4 L420.1 194.8 L422.8 194.2 L425.5 193.6 L428.1 192.9 L430.8 192.1 L433.4 191.3 L436.1 190.5 L438.7 189.6 L441.2 188.6 L443.8 187.6 L446.3 186.6 L448.8 185.5 L451.3 184.4 L453.8 183.2 L456.2 182.0 L458.6 180.7 L460.9 179.4 L463.3 178.0 L465.6 176.6 L467.8 175.2 L470.1 173.7 L472.3 172.2 L474.4 170.7 L476.6 169.1 L478.7 167.5 L480.7 165.8 L482.7 164.1 L484.7 162.4 L486.6 160.7 L488.5 158.9 L490.4 157.1 L492.2 155.2 L493.9 153.4 L495.7 151.5 L497.3 149.5 L499.0 147.6 L500.5 145.6 L502.1 143.7" fill="none" stroke="url(#lg)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
            <g fill="#fff" stroke="#163F33" stroke-width="4"><circle cx="41.4" cy="192.0" r="9"/><circle cx="195.0" cy="198.0" r="9"/><circle cx="348.6" cy="192.0" r="9"/></g>
            <g fill="#163F33"><circle cx="41.4" cy="192.0" r="3"/><circle cx="195.0" cy="198.0" r="3"/><circle cx="348.6" cy="192.0" r="3"/></g>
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
        <button class="btn" data-connect-ble>${ARC.icon.bt} Connect sleeve (Bluetooth)</button>
        <p class="small" style="text-align:center">No sleeve yet? You can continue with a simulated one.</p>`}
        <div class="grow"></div>
        <p class="small">Next: lay the leg out straight so arc can learn its 0°.</p>
        <button class="btn primary" data-next>Continue to calibration</button>
      </div>`;
    },
    mount(root) {
      const c = root.querySelector('[data-connect]');
      if (c) c.onclick = () => ARC.connectSleeve();
      const cb = root.querySelector('[data-connect-ble]');
      if (cb) cb.onclick = () => ARC.connectSleeveBle();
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

  /* Knee range in stretches, one bar per day: from the angle when the cushion
     started to the furthest it bent (medians of that day's stretches), over the
     grey band of the person's usual range. days: [{ t }] oldest first. */
  function stretchRangeChart(days, sg) {
    const wd = t => new Date(t).toLocaleDateString('en-US', { timeZone: ARC.TZ, weekday: 'short' });
    const today0 = ARC.startOfDay(Date.now());
    const med = a => { const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    const per = days.map(d => {
      const list = ARC.stretchesOn(d.t).filter(ARC.stretchUsable);
      return list.length ? { t: d.t, from: Math.round(med(list.map(e => e.from))), to: Math.round(med(list.map(e => e.reached))), n: list.length } : { t: d.t };
    });
    const sig = sg && sg.list.find(x => x.key === 'range');
    const usual = sig ? sig.bar.usual : null;
    const has = per.filter(p => p.from != null);
    if (!has.length) return '<p class="small" style="padding:8px 0">No stretches in the last 7 days.</p>';
    const top = Math.max(60, ...has.map(p => p.to), usual ? usual[1] : 0);
    const pct = v => Math.max(0, v) / top * 100;
    return `
          <div class="range-chart" role="img" aria-label="Knee range in stretches, last 7 days">
            <span class="range-y" style="bottom:calc(100% - 7px)">${Math.round(top)}°</span>
            <span class="range-y" style="bottom:-7px">0°</span>
            <div class="range-zero" style="bottom:0"></div>
            ${usual ? `<div class="range-band" style="bottom:${pct(usual[0])}%;height:${pct(usual[1]) - pct(usual[0])}%"></div>` : ''}
            ${per.map(p => p.from == null ? '<div class="range-col"></div>' : `
              <div class="range-col" title="${wd(p.t)}: ${p.from}°–${p.to}° · ${p.n} stretch${p.n === 1 ? '' : 'es'}">
                <i class="${p.t === today0 ? 'today' : ''}" style="bottom:${pct(p.from)}%;height:max(4px, ${pct(p.to) - pct(p.from)}%)"></i>
              </div>`).join('')}
          </div>
          <div class="axis" style="padding-left:34px">${days.map(d => `<span>${d.t === today0 ? 'Today' : wd(d.t)}</span>`).join('')}</div>
          <p class="small">Bar: knee angle when the cushion started → furthest it bent${usual ? ` · grey: usual ${usual[0]}°–${usual[1]}°` : ''}</p>`;
  }

  // Passive stretch: one cushion cycle under the calf. Shows the running one, or today's last one.
  function stretchCard(d) {
    const x = d.stretch;
    const today = ARC.stretchesOn(ARC.startOfDay(Date.now()));
    const last = today[today.length - 1];
    let line;
    if (x) {
      const mins = Math.floor((Date.now() - x.start) / MIN);
      line = `${d.air === 'PUMP_ON' ? 'Cushion filling' : `Cushion holding · ${mins < 1 ? 'under 1' : mins} min`} · knee ${x.from}° → ${Math.round(d.angle)}°`;
    } else if (last) {
      line = `Last ${ARC.fmtTime(last.t)} · knee ${last.from}° → ${last.reached}° · ${today.length} today`;
    } else {
      line = 'None yet today. The sleeve starts one when the knee stays still.';
    }
    return `
        <section class="card row" style="padding:14px 16px;gap:12px">
          <div class="stack-sm grow">
            <b style="font-weight:500">Passive stretch</b>
            <span class="small">${line}</span>
          </div>
          <button class="btn small" data-stretch style="flex:none">${x ? 'Stop' : 'Start stretch'}</button>
        </section>`;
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
          <button class="btn primary" data-moved style="margin-top:10px;height:52px">I repositioned them</button>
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
        ${ARC.kneeCheckDue() ? `
        <a href="#/check" class="card white row" style="padding:14px 16px">
          <span class="grow"><b style="font-weight:500">Knee check due</b><div class="small">About 1 minute · how far the knee straightens</div></span>${ARC.icon.chev}
        </a>` : ''}

        ${stretchCard(d)}

        <p class="small" style="text-align:center">Care stage: <b style="font-weight:500;color:var(--ink)">${stage.name}</b> · set by the care team</p>
      </div>
      ${ARC.nav('home')}`;
    },
    mount(root) {
      root.querySelectorAll('[data-moved]').forEach(b => b.onclick = () => S.home.logMove());
      root.querySelector('[data-remind]').onclick = () => S.home.reminder(true);
      const sb = root.querySelector('[data-stretch]');
      if (sb) sb.onclick = () => {
        const on = !!ARC.device.stretch;
        ARC.device.send(on ? 'd' : 'i');
        ARC.toast(on ? 'Letting the air out' : 'Stretch started. The cushion is filling.');
      };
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
      const sheet = ARC.openSheet(`
        <div class="row">${ARC.pill(shown, ARC.icon.clock + ' ' + ARC.LOOK[shown].name)}<button class="icon-btn sm" data-close aria-label="Close">${ARC.icon.close}</button></div>
        <div class="row" style="justify-content:flex-start;gap:14px">
          ${ARC.kneeSvg({ angle: ARC.device.angle, w: 104, h: 84, label: false })}
          <h2 class="h2" style="flex:1">${ARC.esc(title)}</h2>
        </div>
        <div class="choice-row"><span class="chip">Last moved ${ARC.fmtTime(s.lastMoveAt)}</span><span class="chip">Resting at ${s.restingAngle}°</span></div>
        <div class="stack">
          <button class="btn primary" data-moved>I repositioned them</button>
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

  /* =============== knee check (was: guided session) ===============
     A short, repeatable measurement, not an exercise: straighten the knee as
     far as is comfortable, hold, save. Done the same way each time, it gives the
     Extension signal something comparable (daily in-bed angles do not). Stretch
     is not an effective treatment for contracture (Cochrane, Harvey 2017), so the
     app does not push bending exercises. Off in Comfort focus. */

  S.check = {
    live: true,
    run: null,
    start() {
      this.run = { t0: Date.now(), min: ARC.device.angle, max: ARC.device.angle };
    },
    render() {
      const stage = ARC.stage();
      if (!stage.guided) {
        return `
        <div class="screen">
          ${ARC.topbar('home')}
          <h1 class="h1">Knee check</h1>
          <div class="card stack"><b style="font-weight:500">Off in ${stage.name}</b>
            <p class="lead">At this care stage comfort comes first, so arc does not ask for knee checks.</p></div>
          <a class="btn primary" href="#/home">Back to home</a>
        </div>`;
      }
      if (!this.run) this.start();
      ARC.sessionActive = true; // sensor moves now count as helped
      const r = this.run;
      const a = ARC.device.angle;
      r.min = Math.min(r.min, a); r.max = Math.max(r.max, a);
      const last = st().events.filter(e => e.type === 'session').pop();
      const el = Math.floor((Date.now() - r.t0) / 1000);
      return `
      <div class="screen">
        <div class="row">
          <a class="icon-btn sm" href="#/home" aria-label="Cancel">${ARC.icon.back}</a>
          <b style="font-weight:500">Knee check</b>
          <span class="pill" style="background:var(--mint);color:var(--green-d)">${String(Math.floor(el / 60)).padStart(1, '0')}:${String(el % 60).padStart(2, '0')}</span>
        </div>
        <div class="banner info" style="background:var(--surface);color:var(--ink-2)">${ARC.icon.info}
          <span>Support the heel and gently straighten the knee <b style="font-weight:500">only as far as is comfortable</b>. Hold for a breath, then save. Stop if it seems to hurt.</span></div>
        <div class="row" style="align-items:flex-end">
          <div class="stack-sm"><span class="eyebrow">Knee angle</span><span class="big-num" style="font-size:72px">${Math.round(a)}°</span><span class="small">0° = leg straight</span></div>
          <div class="stack-sm" style="text-align:right"><span class="small">Straightest now</span><span class="tile-num">${Math.round(r.min)}°</span>
            ${last ? `<span class="small">Last check ${last.min}°</span>` : ''}</div>
        </div>
        <div style="display:grid;place-items:center">${ARC.kneeSvg({ angle: a, range: [Math.round(r.min), Math.round(Math.max(r.min + 1, a))], w: 300, h: 214 })}</div>
        <div class="grow"></div>
        <button class="btn primary" data-save>Save check</button>
        <button class="link" data-hurt style="align-self:center">It seemed to hurt · stop</button>
      </div>`;
    },
    mount(root) {
      if (!this.run) return;
      if ((ARC.device.mode === 'sim' || ARC.device.fake) && ARC.device.simTarget == null) ARC.device.simTarget = 3;
      const finish = feel => {
        const r = this.run;
        const ev = { t: Date.now(), type: 'session', min: Math.round(r.min), max: Math.round(r.max), dur: Date.now() - r.t0, feel };
        const prev = st().events.filter(e => e.type === 'session').pop();
        ARC.store.addEvent(ev);
        if (feel === 'Seemed to hurt' && !ARC.weekAnswers().includes('pain')) ARC.toggleAnswer('pain');
        ARC.store.set({ lastMoveAt: Date.now(), snoozeUntil: 0 });
        ARC.device.send('b');
        ARC.device.simTarget = null;
        ARC.lastSession = { ev, prev };
        this.run = null;
        ARC.sessionActive = false;
        go('summary');
      };
      root.querySelector('[data-save]').onclick = () => finish('Comfortable');
      root.querySelector('[data-hurt]').onclick = () => finish('Seemed to hurt');
    },
    leave() { ARC.device.simTarget = null; ARC.sessionActive = false; this.run = null; },
  };
  S.session = S.check; // old links

  S.summary = {
    render() {
      const ls = ARC.lastSession;
      if (!ls) { setTimeout(() => go('home')); return ''; }
      const { ev, prev } = ls;
      const diff = prev ? ev.min - prev.min : null;
      const hurt = ev.feel === 'Seemed to hurt';
      return `
      <div class="screen">
        <div class="row" style="justify-content:flex-start"><span class="pill" style="background:var(--green-l)">${ARC.icon.check} Saved</span></div>
        <h1 class="h1">Knee check saved</h1>
        <div class="card stack">
          <span class="eyebrow">Straightest</span>
          <span class="mid-num">${ev.min}°</span>
          ${diff != null ? `<span class="small">${diff === 0 ? 'Same as last check' : diff > 0 ? `${diff}° less straight than last check` : `${-diff}° straighter than last check`} (${prev.min}°)</span>` : ''}
          <span class="small">0° = leg straight. The care team sees the trend, not single checks.</span>
        </div>
        ${hurt ? `<div class="banner" style="background:#FDEDE6;color:#A33E17">${ARC.icon.info}<span>Marked “seemed in pain” for this week. The care team will see it.</span></div>` : ''}
        <div class="grow"></div>
        <a class="btn primary" href="#/home">Done</a>
      </div>`;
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
      const avgOf = f => (done.reduce((a, d) => a + f(d), 0) / done.length).toFixed(1);
      const avgMoves = avgOf(d => d.dayMoves.all);
      const avgOwn = avgOf(d => d.dayMoves.own);
      const nightsDone = days.map(d => d.night).filter(n => n && !n.inProgress);
      const avgWakes = nightsDone.length ? (nightsDone.reduce((a, n) => a + n.wakes, 0) / nightsDone.length).toFixed(1) : '–';
      // the person's usual, from the baseline weeks (the 3 weeks before the last 7 days)
      const base = ARC.baselineDays();
      const usualOf = f => (base.length >= 7 ? `usual ${(base.reduce((a, d0) => a + f(d0), 0) / base.length).toFixed(1)}` : '');
      const usual = {
        moves: usualOf(d0 => ARC.dayMoves(d0).all),
        own: usualOf(d0 => ARC.dayMoves(d0).own),
        wakes: usualOf(d0 => ARC.nightSummary(ARC.nightStartOf(d0)).wakes),
      };
      const maxMoves = Math.max(1, ...days.map(d => d.dayMoves.all));
      const maxW = Math.max(3, ...days.map(d => d.night ? d.night.wakes : 0));
      const wd = t => new Date(t).toLocaleDateString('en-US', { timeZone: ARC.TZ, weekday: 'short' });
      const evs = s.events.filter(e => e.t >= today0).slice().reverse().slice(0, 8);
      const evLabel = e => e.type === 'session' ? ['Knee check', `Straightened to ${e.min}°${e.feel === 'Seemed to hurt' ? ' · seemed to hurt' : ''}`]
        : e.type === 'stretch' ? ['Passive stretch', `Knee ${e.from}° → ${e.reached}° · ${e.dur < MIN ? 'under 1 min' : ARC.fmtDur(e.dur)}${e.auto ? ' · started by the sleeve' : ''}`]
        : e.type === 'assist' ? ['Helped to move', 'Logged by you']
        : [e.helped ? 'Moved with help' : 'Moved on their own', e.angle != null ? `Knee at ${e.angle}°` : 'Sensor'];
      const tag = e => e.type === 'stretch'
        ? '<span class="pill" style="background:var(--night-bg);color:var(--night);height:22px;font-size:11px">Stretch</span>'
        : ARC.isOwn(e)
        ? '<span class="pill" style="background:var(--mint);color:var(--green-d);height:22px;font-size:11px">Own</span>'
        : '<span class="pill" style="background:var(--surface);color:var(--muted);height:22px;font-size:11px">Helped</span>';
      return `
      <div class="screen with-nav">
        <div class="row"><h1 class="h1">History</h1>
          <span class="chip" style="background:#fff;border:1px solid var(--line);gap:6px"><span style="width:24px;height:24px;border-radius:12px;background:var(--mint);display:grid;place-items:center;font-size:12px">${ARC.esc(s.patient[0])}</span>${ARC.esc(s.patient)}</span></div>

        <section class="card stack">
          <div class="stat3">
            <div><span class="key" style="background:#C7EFD8"></span><b>${avgMoves}</b><span>moves<br>a day</span>${usual.moves ? `<span class="usual">${usual.moves}</span>` : ''}</div>
            <div><span class="key" style="background:#2FA58A"></span><b>${avgOwn}</b><span>on their<br>own</span>${usual.own ? `<span class="usual">${usual.own}</span>` : ''}</div>
            <div><span class="key" style="background:#C9D2F2"></span><b>${avgWakes}</b><span>wakes<br>a night</span>${usual.wakes ? `<span class="usual">${usual.wakes}</span>` : ''}</div>
          </div>
          <div class="dn-chart" role="img" aria-label="Daytime moves above the line, night wakes below, last 7 days">
            ${days.map((d, i) => `
              <div class="dn-col">
                <span class="dn-num">${d.dayMoves.all}</span>
                <div class="dn-up" title="${d.dayMoves.own} on their own, ${d.dayMoves.helped} with help">
                  <span class="dn-stack" style="height:${Math.max(3, d.dayMoves.all / maxMoves * 64)}px">
                    <i class="helped" style="flex:${d.dayMoves.helped}"></i><i class="own" style="flex:${d.dayMoves.own}"></i>
                  </span></div>
                <div class="dn-line"></div>
                ${d.night
                  ? `<button class="dn-down" data-night="${i}" aria-label="Night of ${wd(d.t)}: ${d.night.wakes} wakes. Show details">
                       <i class="${d.night.inProgress ? 'live' : ''}" style="height:${Math.max(3, d.night.wakes / maxW * 30)}px"></i>
                       <span class="dn-num">${d.night.wakes}</span></button>`
                  : `<div class="dn-down"><span class="dn-num" style="color:var(--line-2)">–</span></div>`}
                <span class="dn-day">${i === 6 ? 'Today' : wd(d.t)}</span>
              </div>`).join('')}
          </div>
          <div class="legend"><span><i style="background:#2FA58A"></i>On their own</span><span><i style="background:#C7EFD8"></i>With help</span><span><i style="background:#C9D2F2"></i>Woke</span></div>
          <p class="small">Tap a night to see when the knee moved. A turn by the carer at night is not counted as waking.</p>
        </section>

        <section class="card stack">
          <div><b style="font-weight:500">Knee range in stretches</b><div class="small">How far the cushion bent the knee each day</div></div>
          ${stretchRangeChart(days, ARC.signals())}
        </section>

        <section>
          <b style="font-weight:500">Today</b>
          <div class="list">${evs.length ? evs.map(e => {
            const [a, b] = evLabel(e);
            return `<div class="item"><span class="ico">${e.type === 'session' ? ARC.icon.play : e.type === 'stretch' ? '⇡' : '↻'}</span><div class="grow"><div>${a}</div><div class="small">${b}</div></div>
              <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">${tag(e)}<span class="small">${ARC.fmtTime(e.t)}</span></div></div>`;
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
      const moves = n.ownMoves;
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
        ${moves.length ? `<p class="small">Moved on their own at ${moves.map(e => ARC.fmtTime(e.t)).join(', ')}</p>` : '<p class="small">No movement of their own all night.</p>'}
        ${n.helpedTurns ? `<p class="small">Turned with help ${n.helpedTurns} time${n.helpedTurns === 1 ? '' : 's'} (not counted as waking)</p>` : ''}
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

  // Demo and test controls: kept off the family screens, folded into Research data.
  function demoTools() {
    const s = st();
    const d = ARC.device;
    const on = d.connected;
    const row = (title, sub, right) =>
      `<div class="item"><div class="grow"><div>${title}</div><div class="small">${sub}</div></div>${right}</div>`;
    return `
        <details class="card"${S.research._demoOpen ? ' open' : ''} data-demo-box>
          <summary class="small" style="cursor:pointer">Demo &amp; testing</summary>
          <div class="list" style="margin-top:6px">
            ${on ? '' : row('Simulated Arduino', 'Same messages as the real sketch; nothing is saved', `<button class="btn small" data-fake>Run</button>`)}
            ${on && !d.fake ? row('Sleeve timing', d.boardDemoTiming ? 'Board is in DEMO timing (seconds): pump starts after 10 s still' : 'Board is in REAL timing (minutes)',
              `<button class="btn small" data-t>Switch</button>`) : ''}
            <div class="item" style="flex-direction:column;align-items:stretch;gap:8px">
              <div><div>Day or night</div><div class="small">Real clock unless forced for a demo</div></div>
              <div class="seg">${[[null, 'Real clock'], ['day', 'Day'], ['night', 'Night']].map(([v, l]) =>
                `<button data-clock="${v || ''}" class="${(s.clockOverride || null) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
            </div>
            ${row('Demo clock', '1 second counts as 1 minute', `<button class="switch ${s.demoClock ? 'on' : ''}" data-demo aria-label="Demo clock"></button>`)}
            ${on ? '' : row('Simulate a movement', 'Pretend the knee just moved', `<button class="btn small" data-sim>Move</button>`)}
            ${row('Sample data', 'Replace history with 4 weeks of sample data', `<button class="btn small" data-reset>Reset</button>`)}
          </div>
        </details>`;
  }

  function bindDemoTools(root) {
    const d = ARC.device;
    const q = sel => root.querySelector(sel);
    const box = q('[data-demo-box]');
    if (!box) return;
    box.addEventListener('toggle', () => { S.research._demoOpen = box.open; });
    if (q('[data-fake]')) q('[data-fake]').onclick = () => { d.connectFake(); ARC.toast('Simulated Arduino started'); };
    if (q('[data-t]')) q('[data-t]').onclick = () => d.send('t');
    q('[data-demo]').onclick = () => ARC.store.set({ demoClock: !st().demoClock });
    root.querySelectorAll('[data-clock]').forEach(b => b.onclick = () => {
      ARC.store.set({ clockOverride: b.dataset.clock || null });
      S.home._shown = null;
    });
    if (q('[data-sim]')) q('[data-sim]').onclick = () => { d.simulateMove(); ARC.toast('Movement simulated'); };
    q('[data-reset]').onclick = () => {
      if (confirm('Replace history with sample data? Movements logged in this browser will be cleared.')) {
        const keep = { persona: st().persona, role: st().role };
        ARC.store.reset(); ARC.store.set({ onboarded: true, ...keep }); ARC.toast('Sample data restored');
      }
    };
  }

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
          const c = ARC.cloud.cfg(), cs = ARC.cloud.status;
          const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m + ' min ago'; };
          const ok = c.url && c.key && cs.lastOk && !cs.lastErr;
          return `
        <section class="card stack white">
          <div class="row">
            <b style="font-weight:500">Cloud archive</b>
            <span class="pill" style="background:${ok ? 'var(--mint)' : 'var(--surface)'};color:${ok ? 'var(--green-d)' : 'var(--muted)'}">
              <span class="dot" style="background:${ok ? 'var(--green)' : '#B8C1CA'}"></span>${!c.url || !c.key ? 'Not set up' : cs.lastErr ? 'Not sending' : cs.lastOk ? 'Sent ' + ago(cs.lastOk) : 'Waiting'}</span>
          </div>
          <p class="small">Every minute, the rows above go to your Google Sheet as well, so the live dashboard and the archive have them. Set-up steps are at the top of cloud/arc_telemetry.gs.</p>
          <label class="field"><span class="small">Apps Script web app URL (ends in /exec)</span><input class="input" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${ARC.esc(c.url || '')}" data-cloud-url></label>
          <div class="tiles two">
            <label class="field"><span class="small">Write key</span><input class="input" type="password" value="${ARC.esc(c.key || '')}" data-cloud-key></label>
            <label class="field"><span class="small">Sleeve name</span><input class="input" type="text" value="${ARC.esc(c.device || 'room12')}" data-cloud-device></label>
          </div>
          ${cs.lastErr && c.url ? `<p class="small" style="color:#A33E17">Could not send: ${ARC.esc(cs.lastErr)}</p>` : ''}
          <div class="row" style="gap:8px">
            <button class="btn small grow" data-cloud-send>Send now</button>
            <a class="btn small grow" href="${ARC.esc(ARC.cloud.dashboardUrl())}" target="_blank" rel="noopener">Live dashboard</a>
          </div>
        </section>`;
        })()}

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

        ${demoTools()}

        <details class="card" data-raw-box>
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
      const det = q('[data-raw-box]');
      if (!det) return; // not the clinician
      bindDemoTools(root);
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
      const setCloud = patch => { ARC.cloud.setCfg(patch); ARC.cloud.status.lastErr = null; ARC.render(); };
      q('[data-cloud-url]').onchange = e => setCloud({ url: e.target.value.trim(), sentUpTo: 0 });   // new sheet: send everything
      q('[data-cloud-key]').onchange = e => setCloud({ key: e.target.value.trim() });
      q('[data-cloud-device]').onchange = e => setCloud({ device: e.target.value.trim() || 'room12', sentUpTo: 0 });
      q('[data-cloud-send]').onclick = async () => {
        const ok = await ARC.cloud.syncNow();
        ARC.toast(ok ? 'Sent to the cloud archive' : 'Not sent: ' + (ARC.cloud.status.lastErr || 'set the URL and key first'));
        ARC.render();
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
          : on ? 'Everything is connected.' : d.reconnecting ? 'Bluetooth link lost. Reconnecting by itself while this tab stays open…' : 'Not connected.'}</p>

        ${!on && d.reconnecting ? `<button class="btn" data-disconnect>Stop reconnecting</button>` : on ? `<button class="btn" data-disconnect>${d.fake ? 'Stop simulated Arduino' : 'Disconnect'}</button>`
             : `<button class="btn primary" data-connect-ble>${ARC.icon.bt} Connect sleeve (Bluetooth)</button>
                <button class="btn" data-connect>${ARC.icon.usb} Connect sleeve (USB)</button>
                ${d.bleSupported ? '' : '<p class="small">Bluetooth needs Chrome or Edge on a computer or Android, or the Bluefy browser on iPhone.</p>'}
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
      </div>
      ${ARC.nav('sleeve')}`;
    },
    mount(root) {
      const d = ARC.device;
      const q = sel => root.querySelector(sel);
      if (q('[data-connect]')) q('[data-connect]').onclick = () => ARC.connectSleeve();
      if (q('[data-connect-ble]')) q('[data-connect-ble]').onclick = () => ARC.connectSleeveBle();
      if (q('[data-disconnect]')) q('[data-disconnect]').onclick = () => d.disconnect();
      if (q('[data-air]')) q('[data-air]').onclick = () => d.send(d.air === 'PUMP_ON' || d.air === 'AIR_HOLD' ? 'd' : 'i');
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
              <div class="grow"><div>Room ${r.room}</div>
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

  /* =============== visit summary (family and clinician, before / during / after a visit) =============== */

  S.visit = {
    render() {
      const s = st();
      const role = s.role;
      const isFamily = role === 'family';
      const sg = ARC.signals();
      const changed = sg.list.filter(x => x.status === 'changed');
      const steady = sg.list.filter(x => x.status === 'steady');
      const rh = sg.list.find(x => x.key === 'rhythm');
      const noticed = ARC.answersText('family');
      const notes = ARC.visitNotes();
      const day = t => new Date(t).toLocaleDateString('en-US', { timeZone: ARC.TZ, month: 'short', day: 'numeric' });
      const back = 'comm';
      return `
      <div class="screen visit">
        <div class="row no-print"><a class="icon-btn sm" href="#/${back}" aria-label="Back">${ARC.icon.back}</a>
          <button class="btn small" data-print>Print</button></div>
        <div>
          <h1 class="h2">Visit summary</h1>
          <p class="small">${ARC.esc(s.patient)} · Room 12 · ${s.knee} knee · ${ARC.stage().code} ${ARC.stage().name}<br>
            Last 7 days compared with the 3 weeks before · ${day(Date.now())}</p>
        </div>

        <section class="card stack white">
          <b style="font-weight:500">What changed</b>
          ${sg.learning ? `<p class="small">Not enough history yet (${sg.baseDays} of 7 baseline days).</p>`
            : changed.length ? changed.map(c => `
            <div class="stack-sm" style="padding:10px 0;border-top:1px solid var(--line)">
              <div>${c.family || c.title}</div>
              <div class="small">${c.clinician}</div>
              <div class="small" style="color:#8A5300">${c.check}</div>
            </div>`).join('')
            : '<p class="small">Nothing stood out against the usual pattern.</p>'}
          ${steady.length ? `<p class="small" style="border-top:1px solid var(--line);padding-top:8px">Steady: ${steady.map(x => x.title.toLowerCase()).join(', ')}.${rh ? ` Rhythm ${rh.clinician} (reference).` : ''}</p>` : ''}
        </section>

        <section class="card stack white">
          <b style="font-weight:500">Family noticed</b>
          ${noticed.length ? `<p>${noticed.join(' · ')}</p>` : ''}
          ${notes.map(n => `<p>“${ARC.esc(n.text)}” <span class="small">${day(n.t)}</span></p>`).join('')}
          ${!noticed.length && !notes.length ? '<p class="small">Nothing this week</p>' : ''}
        </section>

        <section class="card stack white">
          <b style="font-weight:500">Plan for this week</b>
          ${s.careNote ? `<p>${ARC.esc(s.careNote.text)}</p><p class="small">${ARC.esc(s.careNote.by)} · ${day(s.careNote.t)}</p>` : '<p class="small">Written by the care team after the visit.</p>'}
          ${role === 'clinician' ? `<div class="row no-print" style="gap:8px"><input id="plan" class="input grow" placeholder="Plain words for the family"><button class="icon-btn" style="background:var(--ink);color:#fff" aria-label="Save plan" data-plan>${ARC.icon.chev}</button></div>` : ''}
        </section>

        <p class="small">Signals compare this person with their own baseline. They suggest what to check and are not a diagnosis.</p>
      </div>`;
    },
    mount(root) {
      const q = sel => root.querySelector(sel);
      q('[data-print]').onclick = () => window.print();
      if (q('[data-plan]')) q('[data-plan]').onclick = () => {
        const text = q('#plan').value.trim();
        if (!text) return;
        ARC.setCareNote(text);
        ARC.toast('Plan sent to the family');
      };
    },
  };

  S.clinician = {
    render() {
      const s = st();
      const stage = ARC.stage();
      const today0 = ARC.startOfDay(Date.now());
      const days = [];
      for (let i = 6; i >= 0; i--) days.push({ t: ARC.startOfDay(today0 - i * DAY + 2 * HOUR), ...ARC.dayStats(ARC.startOfDay(today0 - i * DAY + 2 * HOUR)) });
      const sg = ARC.signals();
      const LOOK = {
        changed: ['Changed', 'background:#FFF4E0;color:#8A5300'],
        steady: ['Usual', 'background:var(--surface);color:var(--muted)'],
        reference: ['Reference', 'background:var(--night-bg);color:var(--night)'],
      };
      const order = { changed: 0, steady: 1, reference: 2 };
      const cards = sg.list.slice().sort((a, b) => order[a.status] - order[b.status]);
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
          ${stage.guided ? `<div class="row" style="padding-top:10px;border-top:1px solid var(--line)">
            <span><b style="font-weight:500">Knee check</b><div class="small">1-minute extension check by the family</div></span></div>
          <div class="seg">${ARC.CHECK_OPTIONS.map(([v, l]) => `<button data-check="${v}" class="${(s.checkEveryDays ?? 3) === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
        </section>

        ${(() => {
          const qn = ARC.visitNotes().length;
          const noticed = ARC.answersText('clinician');
          const bits = [];
          if (noticed.length) bits.push('Family: ' + noticed.join(', '));
          if (qn) bits.push(`${qn} note${qn === 1 ? '' : 's'}`);
          return `
        <a href="#/comm" class="card white row" style="padding:14px 16px">
          <span class="grow"><b style="font-weight:500">Communication</b><div class="small">${bits.length ? bits.join(' · ') : 'Family notes and the plan'}</div></span>
          ${ARC.commUnread() ? '<span class="dot" style="background:#FFB547;width:10px;height:10px;border-radius:5px"></span>' : ''}${ARC.icon.chev}
        </a>`;
        })()}

        <section class="card stack white">
          <div><b style="font-weight:500">What changed</b>
            <div class="small">${sg.learning ? 'Learning this person’s usual' : `${ARC.weekWindowLabel(sg)} · ${sg.baseDays} baseline days`}</div></div>
          ${sg.learning ? ARC.learningNote(sg) : (() => {
            const main = cards.filter(c => c.primary);
            const rest = cards.filter(c => !c.primary);
            // the same checks as Communication step 3, with their status
            const checks = ARC.weekChecks();
            const row = c => `
            <div class="sigrow">
              <div class="row" style="gap:6px"><span class="grow">${c.title}</span><b style="font-weight:500">${c.now}</b>
                <span class="pill" style="${LOOK[c.status][1]};height:22px;font-size:11px">${LOOK[c.status][0]}</span></div>
              ${c.bar && c.bar.kind === 'range'
                ? ARC.usualBar(c.bar, c.status, { ends: true, mid: `usual ${c.usual}` })
                : `${ARC.usualBar(c.bar, c.status)}${c.usual ? `<div class="small">usual ${c.usual}</div>` : ''}`}
            </div>`;
            return `
          <div>${main.map(row).join('')}</div>
          ${checks.length ? `
          <div style="background:var(--amber-bg);color:var(--amber-d);border-radius:12px;padding:10px 12px">
            <div class="row"><b style="font-weight:500;font-size:14px">To check this week</b><span style="font-size:12px">${checks.filter(x => x.status === 'done').length} of ${checks.length} done</span></div>
            <ol class="todo">${checks.map(x => `<li${x.status === 'done' ? ' class="done"' : ''}>${ARC.esc(x.text)}<span>${x.status === 'done' ? `Done · ${ARC.esc(x.result)}` : ARC.esc(x.from)}</span></li>`).join('')}</ol>
            <a href="#/comm" class="link" style="padding-left:0;font-size:13px;color:var(--amber-d)">Record results in Communication ›</a>
          </div>` : ''}
          <details>
            <summary class="small" style="cursor:pointer;padding-top:10px;border-top:1px solid var(--line)">${rest.length} more signals and how they are worked out</summary>
            ${sg.sinceStage ? `<div class="sigrow"><div class="small">Since ${ARC.STAGES[sg.sinceStage.code].name} (${new Date(sg.sinceStage.t).toLocaleDateString('en-US', { timeZone: ARC.TZ, month: 'short', day: 'numeric' })}), first 2 weeks → this week</div><div style="font-size:14px">${sg.sinceStage.text}</div></div>` : ''}
            <div>${rest.map(c => `
              <div class="sigrow">
                <div class="row" style="gap:6px"><span class="grow">${c.title}</span><b style="font-weight:500">${c.now}</b>
                  <span class="pill" style="${LOOK[c.status][1]};height:22px;font-size:11px">${LOOK[c.status][0]}</span></div>
                ${ARC.usualBar(c.bar, c.status)}
                <div class="small">${c.clinician}${c.status === 'changed' ? ` · ${c.check}` : ''}</div>
              </div>`).join('')}
              <div class="sigrow"><b style="font-weight:500;font-size:14px">How each is worked out</b>
              <p class="small" style="margin-top:4px">Usual: the 3 weeks before, without weeks marked Unwell. Changed: this week outside the grey band and at least the minimum from the usual middle.</p>
              ${cards.map(c => `<p class="small" style="margin-top:6px"><b style="font-weight:500;color:var(--ink)">${c.title}</b> · ${c.basis}${c.min ? ` Min ${c.min}.` : ''}</p>`).join('')}</div>
            </div>
          </details>`;
          })()}
          <p class="small">Compared with ${ARC.esc(s.patient)}’s own usual. Not a diagnosis.</p>
        </section>

        <details class="card">
          <summary class="small" style="cursor:pointer">Knee range in stretches, last 7 days</summary>
          ${stretchRangeChart(days, sg)}
        </details>

        ${st().role === 'clinician' ? `
        <a href="#/research" class="card white row" style="padding:14px 16px">
          <span class="grow"><b style="font-weight:500">Research data</b><div class="small">Angle log in 5-minute rows · CSV</div></span>${ARC.icon.chev}
        </a>` : ''}

      </div>`;
    },
    mount(root) {
      root.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => {
        ARC.setStage(b.dataset.stage);
        S.home._shown = null;
        ARC.toast(`Care stage set to ${ARC.stage().name}`);
      });
      root.querySelectorAll('[data-check]').forEach(b => b.onclick = () => ARC.store.set({ checkEveryDays: +b.dataset.check }));
    },
  };
})(window.ARC);
