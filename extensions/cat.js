(() => {
  // The cat. It scratches, dashes along the progress bar (the cover in now-playing mode) and does laps around
  // the window. Clicking it sends it back to the bar (or the cat tree, cattree.js) to sleep, clicking again wakes it up. Uses every frame of oneko.gif: 8 x 4 frames of 32px.
  const POSES = {
    idle: [[3, 3]], alert: [[7, 3]], tired: [[3, 2]], sleep: [[2, 0], [2, 1]], itch: [[5, 0], [6, 0], [7, 0]],
    wallN: [[0, 0], [0, 1]], wallS: [[7, 1], [6, 2]], wallE: [[2, 2], [2, 3]], wallW: [[4, 0], [4, 1]],
    N: [[1, 2], [1, 3]], NE: [[0, 2], [0, 3]], E: [[3, 0], [3, 1]], SE: [[5, 1], [5, 2]],
    S: [[6, 3], [7, 2]], SW: [[5, 3], [6, 1]], W: [[4, 2], [4, 3]], NW: [[1, 0], [1, 1]],
  };
  const root = document.documentElement;
  const el = document.createElement("div");
  el.id = "cat";
  el.setAttribute("aria-hidden", "true");
  const hit = document.createElement("div"); // what can be clicked: not its feet, which are on the progress bar
  el.append(hit);
  document.body.append(el);

  // drawn at a whole multiple of its 32px in real screen pixels and placed on whole ones, whatever the
  // zoom: pixel art gets mangled otherwise. A hair larger, because just under also smears it
  const tree = () => document.querySelector("#cat-tree:not([hidden])"); // cattree.js
  let d = 1, size = 32, x = 0, y = 0, pose = "", frame = 0;
  const show = () => {
    const [c, r] = POSES[pose][frame % POSES[pose].length];
    el.style.backgroundPosition = `${-c * size}px ${-r * size}px`;
  };
  const measure = () => {
    d = devicePixelRatio || 1;
    size = Math.ceil(32 * Math.max(1, Math.round(d * (root.classList.contains("np") ? 2 : 1))) / d * 64) / 64;
    el.style.width = el.style.height = size + "px";
    el.style.backgroundSize = `${8 * size}px ${4 * size}px`;
    if (pose) show();
  };
  // x, y is where its feet are; the bottom 2 of the 32 rows are empty
  const place = () => {
    const snap = v => Math.round(v * d) / d;
    el.style.transform = `translate(${snap(x - size / 2)}px, ${snap(y - size * 30 / 32)}px)`;
  };
  const look = (p, f) => { if (p !== pose || f !== frame) { pose = p; frame = f; show(); } };

  // the ledge it lives on, or nothing when neither is on screen
  const ledge = () => {
    const np = root.classList.contains("np");
    const r = document.querySelector(np ? "#now-playing .art" : '[data-testid="playback-progressbar"]')?.getBoundingClientRect();
    if (!r?.width) return null;
    const pad = size / 2;
    return { np, left: r.left + pad, right: r.right - pad, y: np ? r.top : r.top + 5 };
  };
  // where it sleeps: on the cat tree if there is one, otherwise on the ledge
  const bed = () => {
    const t = !root.classList.contains("np") && tree();
    if (!t) return ledge();
    const r = t.getBoundingClientRect(), at = r.left + r.width * t.dataset.x;
    return { np: false, tree: true, left: at, right: at, y: r.top + r.height * t.dataset.y, ground: r.bottom - 3 };
  };
  let home = 1; // where on the ledge it sits, 0 to 1
  // a random place to settle that isn't in front of the play controls, as the cat takes clicks
  const spot = () => {
    const l = ledge();
    const taken = l && !l.np ? [...document.querySelectorAll('[data-testid="now-playing-bar"] button')].map(b => b.getBoundingClientRect())
      .filter(r => r.width && r.bottom > l.y - size && r.top < l.y) : [];
    for (let i = 0; i < 30; i++) {
      const h = Math.random(), at = l ? l.left + (l.right - l.left) * h : 0;
      if (!taken.some(r => at + size / 2 > r.left && at - size / 2 < r.right)) return h;
    }
    return 1;
  };
  const sit = l => { x = l.left + (l.right - l.left) * home; y = l.y; place(); };

  // every wait goes through here. A change of scene (now-playing mode, switching the cat off) cuts it short
  class Startled extends Error {}
  let scene = 0, cut = () => {};
  const wait = async ms => {
    const s = scene;
    await new Promise(r => { cut = r; setTimeout(r, ms); });
    while (document.hidden) await new Promise(r => document.addEventListener("visibilitychange", r, { once: true }));
    if (s !== scene) throw new Startled();
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // resting poses follow the ledge, since the window can be resized meanwhile
  const act = async (p, ms, every, seated = true, place = ledge) => {
    for (let i = 0, end = performance.now() + ms; performance.now() < end; i++) {
      const l = seated && place();
      if (seated) { el.hidden = !l; if (l) sit(l); }
      look(p, i);
      await wait(every);
    }
  };

  const STEP = 14, TICK = 60; // page pixels per step, ms per step
  const runTo = async (tx, ty) => {
    for (let i = 0; ; i++) {
      const dx = tx - x, dy = ty - y, far = Math.hypot(dx, dy);
      if (far < 1) return;
      const way = (dy / far < -.5 ? "N" : dy / far > .5 ? "S" : "") + (dx / far < -.5 ? "W" : dx / far > .5 ? "E" : "");
      const go = Math.min(1, STEP / far);
      x += dx * go;
      y += dy * go;
      look(way, i >> 1);
      place();
      await wait(TICK);
    }
  };

  let climbed = null; // the foot of the tree, while it's up there
  const goHome = async (place = ledge) => {
    if (climbed && Math.abs(x - climbed.x) < 4) await runTo(climbed.x, Math.min(climbed.y, innerHeight - 3));
    climbed = null;
    const l = place();
    if (!l) return;
    if (l.tree) {
      if (Math.abs(x - l.left) > 4) await runTo(l.left, l.ground);
      climbed = { x: l.left, y: l.ground };
    }
    await runTo(l.left + (l.right - l.left) * home, l.y);
  };
  const away = (place = ledge) => { const l = place(); return !!l && Math.hypot(l.left + (l.right - l.left) * home - x, l.y - y) > 2; };

  const itch = async () => { await act("itch", rnd(1500, 3000), 170); await act("idle", 900, 300); };
  const dash = async () => {
    for (let n = Math.ceil(rnd(0, 3)); n > 0; n--) {
      const l = ledge();
      if (!l) return;
      home = home > .5 ? rnd(0, .2) : rnd(.8, 1);
      if (Math.random() < .5) home = Math.round(home); // all the way to the end, for a scratch at the wall
      await runTo(l.left + (l.right - l.left) * home, l.y);
      if (home === 0 || home === 1) await act(home ? "wallE" : "wallW", rnd(1000, 2200), 200);
      else await act("idle", rnd(500, 1500), 300);
    }
  };
  const lap = async () => {
    if (!ledge()) return;
    const L = size / 2 + 2, R = innerWidth - L, T = size + 2, B = innerHeight - 3, C = Math.min(110, innerHeight / 5);
    // around the window with cut corners, so it runs in all eight directions
    let path = [[R - C, B], [R, B - C], [R, T + C], [R - C, T], [(L + R) / 2, T, "wallN"], [L + C, T], [L, T + C], [L, B - C], [L + C, B], [(L + R) / 2, B, "wallS"]];
    if (Math.random() < .5) path = [...path.slice(0, 9).reverse(), path[9]];
    for (const [px, py, stop] of path) {
      await runTo(px, py);
      if (stop) await act(stop, 1400, 200, false);
      else if (Math.random() < .12) await act(px > innerWidth / 2 ? "wallE" : "wallW", 1000, 200, false);
    }
    home = spot();
    await goHome();
  };

  const off = () => root.classList.contains("no-cat");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const sleepy = () => calm.matches || root.classList.contains("cat-naps");
  let placed = false; // false: it appears on the ledge, true: it runs there from where it is
  const live = async () => {
    for (;;) {
      try {
        const l = sleepy() ? bed() : ledge();
        el.hidden = off() || !l;
        if (el.hidden) { placed = false; await wait(500); continue; }
        measure();
        const fresh = !placed;
        if (fresh) { sit(l); placed = true; }
        if (sleepy()) {
          if (away(bed)) { await act("alert", 400, 200, false); await goHome(bed); await act("tired", 1300, 300, true, bed); }
          await act("sleep", 5000, 500, true, bed);
          continue;
        }
        if (pose === "sleep" || fresh) await act("alert", 700, 350, false);
        climbed = null;
        await (away() ? lap : pick([itch, dash, dash, lap, lap]))();
        await act(Math.random() < .2 ? "tired" : "idle", rnd(1500, 5000), 300);
      } catch (e) { if (!(e instanceof Startled)) { console.log("[cat]", e.message); await new Promise(r => setTimeout(r, 5000)); } }
    }
  };
  const interrupt = () => { scene++; cut(); };
  const startle = () => { el.hidden = true; placed = false; home = root.classList.contains("np") ? .85 : 1; interrupt(); };
  addEventListener("cs:np", startle);
  addEventListener("cs:tree", () => { if (sleepy()) home = spot(); interrupt(); });
  const change = () => { if (sleepy()) home = spot(); interrupt(); };
  addEventListener("cs:settings", e => { if (e.detail.includes("cat")) startle(); else if (e.detail.includes("catRuns")) change(); });
  // on press, as a running cat is gone by the time the button is released. settings.js remembers it
  hit.addEventListener("pointerdown", e => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    const naps = root.classList.toggle("cat-naps");
    change();
    dispatchEvent(new CustomEvent("cs:set", { detail: { id: "catRuns", value: !naps } }));
  });
  hit.addEventListener("click", e => e.stopPropagation());
  addEventListener("resize", () => { measure(); if (pose === "sleep") { const l = bed(); if (l) sit(l); } });
  live();
})();
