/* Router: #/home, #/comm, ... */
(function (ARC) {
  const root = document.getElementById('app');
  let current = null;

  function routeName() {
    const r = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
    if (r && ARC.screens[r]) return r;
    const p = ARC.persona();
    if (ARC.store.get().onboarded && p) return p.home;
    return ARC.store.get().onboarded ? 'home' : 'splash';
  }

  ARC.render = function () {
    const name = routeName();
    const scr = ARC.screens[name];
    if (current && current !== name && ARC.screens[current].leave) ARC.screens[current].leave();
    if (current !== name) { ARC.closeSheet(); window.scrollTo(0, 0); }
    current = name;
    const onboarding = ['splash', 'intro', 'login', 'signup', 'who', 'pods', 'calibrate'].includes(name);
    root.classList.toggle('night', !onboarding && ARC.isNight());
    root.innerHTML = scr.render();
    if (scr.mount) scr.mount(root);
  };

  // Live screens redraw at most 4 times a second, and never while the user is typing.
  let pending = false;
  function liveRender() {
    if (!ARC.screens[current] || !ARC.screens[current].live) return;
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; ARC.render(); }, 250);
  }

  ARC.connectSleeve = async function () {
    try {
      await ARC.device.connect();
      ARC.toast('Sleeve connected. The board restarts and lets air out for 15 s.');
    } catch (e) {
      if (e && e.name === 'NotFoundError') return; // user closed the port picker
      ARC.toast(e.message || 'Could not connect');
    }
    ARC.render();
  };

  ARC.connectSleeveBle = async function () {
    try {
      await ARC.device.connectBle();
      ARC.toast('Sleeve connected over Bluetooth.');
    } catch (e) {
      if (e && e.name === 'NotFoundError') return; // user closed the device picker
      ARC.toast(e.message || 'Could not connect');
    }
    ARC.render();
  };

  window.addEventListener('hashchange', ARC.render);
  ARC.store.on(ARC.render);
  ARC.device.on(liveRender);
  setInterval(liveRender, 1000);

  ARC.render();
})(window.ARC);
