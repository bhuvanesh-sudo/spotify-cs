(() => {
  // The cat. It scratches, dashes along the progress bar and wanders all over the window, around the pinned
  // or fullscreen cover. In now-playing mode it always sleeps on the cover. Clicking it sends it back to the bar (or the cat tree,
  // cattree.js) to sleep, clicking again wakes it up. Uses every frame of oneko.gif: 8 x 4 frames of 32px.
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
  const at = (x, y) => {
    const snap = v => Math.round(v * d) / d;
    return `translate(${snap(x - size / 2)}px, ${snap(y - size * 30 / 32)}px)`;
  };
  let line = null; // on the loading page: the line it runs along (starting.js), which is green as far as it has come
  const place = () => {
    el.style.transform = at(x, y);
    if (line) { const r = line.getBoundingClientRect(); line.style.setProperty("--cat", (x - r.left) / r.width); }
  };
  const look = (p, f) => { if (p !== pose || f !== frame) { pose = p; frame = f; show(); } };

  // the ledge it lives on, or nothing when neither is on screen
  const ledge = () => {
    const np = root.classList.contains("np");
    const r = document.querySelector(root.classList.contains("starting") ? "#start-line" : np ? "#now-playing .art" : '[data-testid="playback-progressbar"]')?.getBoundingClientRect();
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

  // In hops of 14 pixels with 60ms in between, two for each picture of its legs. Or, as a setting, smaller ones at about
  // the same speed: those need even timing, while the original's comes from just waiting
  const HOPS = { medium: 33, tiny: 16 }, SPEED = .24, LEGS = 120; // ms per hop, page pixels per ms, ms per picture
  const leg = async (tx, ty) => {
    let next = performance.now();
    // everything has loaded: it sprints what's left of the line, in about three quarters of a second
    const rush = line && home === 1 ? Math.min(3.4, Math.max(1, Math.abs(tx - x) / 750 / SPEED)) : 1;
    for (let i = 0, ran = 0; ; i++) {
      const small = HOPS[root.dataset.catHops], tick = small || 60 / Math.min(2, rush), STEP = small ? small * SPEED * rush : 14 * Math.max(1, rush / 2);
      if (line && line.dataset.at > home) return; // further to go by now
      const dx = tx - x, dy = ty - y, far = Math.hypot(dx, dy);
      if (far < 1) break;
      const way = (dy / far < -.4 ? "N" : dy / far > .4 ? "S" : "") + (dx / far < -.4 ? "W" : dx / far > .4 ? "E" : "");
      const go = Math.min(1, STEP / far);
      x += dx * go;
      y += dy * go;
      look(way, small ? Math.floor(ran / LEGS) : i >> 1);
      ran += tick;
      place();
      next = Math.max(next + tick, performance.now()); // timers run late: without this the hops would be uneven
      await wait(small ? next - performance.now() : tick);
    }
    x = tx;
    y = ty;
    place();
  };
  // the cover on screen, as [left, top, width, height]: the large one in fullscreen (fullscreen.js) or the pinned one
  // (accent.js), of which only one shows at a time
  const cover = () => {
    const on = c => root.classList.contains(c);
    if (on("np")) return null;
    const f = on("full-view") && !on("full-scrolled") && document.getElementById("full-cover"), art = f && f.querySelector(".art");
    if (art) { // where it's going to be, as it slides aside for the lyrics
      const [cx, cy, s] = ["--x", "--y", "--s"].map(v => parseFloat(f.style.getPropertyValue(v)));
      return s ? [cx - s / 2, cy - (f.offsetHeight - art.offsetHeight + s) / 2, s, s] : null;
    }
    const c = document.getElementById("cover-pop");
    return c?.offsetWidth && document.body.classList.contains("cover-pinned") ? [c.offsetLeft, c.offsetTop, c.offsetWidth, c.offsetHeight] : null;
  };
  // it's in the way: where the cat's feet can't be, as [left, top, right, bottom]. It fits on top
  const inTheWay = () => {
    const c = cover();
    return c && [c[0] - size / 2 - 2, c[1], c[0] + c[2] + size / 2 + 2, c[1] + c[3] + size + 2];
  };
  const inside = (o, px, py) => !!o && px > o[0] && px < o[2] && py > o[1] && py < o[3];
  // whether the line from a to b crosses it; along its edge is fine
  const crosses = (o, a, b) => {
    let from = 0, to = 1;
    for (const k of [0, 1]) {
      const way = b[k] - a[k];
      if (Math.abs(way) < .01) { if (a[k] <= o[k] + .01 || a[k] >= o[k + 2] - .01) return false; continue; }
      const p = (o[k] + .01 - a[k]) / way, q = (o[k + 2] - .01 - a[k]) / way;
      from = Math.max(from, Math.min(p, q));
      to = Math.min(to, Math.max(p, q));
    }
    return from < to;
  };
  // straight and diagonal only, as those are the ways it's drawn. Down first, up last: long stretches are along the floor
  const bend = (a, b, o) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.min(Math.abs(dx), Math.abs(dy));
    const mx = Math.sign(dx) * m, my = Math.sign(dy) * m;
    const ways = m > 3 && Math.abs(Math.abs(dx) - Math.abs(dy)) > 3 ? [[[a[0] + mx, a[1] + my], b], [[b[0] - mx, b[1] - my], b]] : [[b]];
    if (dy <= 0) ways.reverse();
    return ways.find(w => !o || !w.some((p, i) => crosses(o, i ? w[i - 1] : a, p)));
  };
  const long = (a, way) => way.reduce((n, p, i) => n + Math.hypot(p[0] - (i ? way[i - 1] : a)[0], p[1] - (i ? way[i - 1] : a)[1]), 0);
  // the shortest way there, past the corners of the cover if need be
  const route = (a, b, o) => {
    const direct = bend(a, b, o);
    if (direct || !o) return direct;
    const corners = [[o[0], o[1]], [o[2], o[1]], [o[2], o[3]], [o[0], o[3]]].filter(([cx, cy]) => cx >= size / 2 && cx <= innerWidth - size / 2 && cy >= size && cy <= innerHeight);
    let best = null;
    const via = (at, way, left) => {
      const end = bend(at, b, o);
      if (end && (!best || long(a, [...way, ...end]) < long(a, best))) best = [...way, ...end];
      for (const c of left) { const next = bend(at, c, o); if (next) via(c, [...way, ...next], left.filter(n => n !== c)); }
    };
    via(a, [], corners);
    return best;
  };
  const runTo = async (tx, ty) => {
    const o = inTheWay();
    if (inside(o, x, y)) { // the cover opened on top of it: out by the nearest side that has room
      const outs = [[x, o[1]], [o[2], y], [x, o[3]], [o[0], y]].filter(([px, py]) => px >= size / 2 && px <= innerWidth - size / 2 && py >= size && py <= innerHeight);
      if (outs.length) await leg(...outs.sort((a, b) => long([x, y], [a]) - long([x, y], [b]))[0]);
    }
    for (const p of route([x, y], [tx, ty], o) || [[tx, ty]]) await leg(...p);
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

  const dash = async () => {
    for (let n = Math.random() < .3 ? 2 : 1; n > 0; n--) {
      const l = ledge();
      if (!l) return;
      const from = home;
      for (let i = 0; i < 20 && Math.abs(home - from) < .25; i++) home = spot(); // somewhere else, not just a step
      await runTo(l.left + (l.right - l.left) * home, l.y);
      if (n > 1) await act("idle", rnd(400, 1000), 300);
    }
  };
  const roam = async () => {
    const L = size / 2 + 2, R = innerWidth - L, T = size + 2, B = innerHeight - 3, o = inTheWay();
    const somewhere = () => {
      let p;
      for (let i = 0; i < 30; i++) {
        p = [rnd(L, R), rnd(T, B)];
        if (!inside(o, ...p) && Math.hypot(p[0] - x, p[1] - y) > Math.min(innerWidth, innerHeight) * .35) break;
      }
      return p;
    };
    const stops = Math.ceil(rnd(2, 6)), scratch = Math.random() < .5 ? Math.floor(rnd(0, stops)) : -1;
    for (let n = 0; n < stops; n++) {
      if (n === scratch) { // at an edge of the window, clear of the cover and the play controls
        const free = [["wallE", R, rnd(T, B)], ["wallN", rnd(L, R), T], ["wallW", L, rnd(T, B)], ["wallS", pick([rnd(.1, .3), rnd(.7, .9)]) * innerWidth, B]]
          .filter(([, px, py]) => !inside(o, px, py));
        const [p, px, py] = pick(free);
        await runTo(px, py);
        await act(p, rnd(900, 1800), 200, false);
        continue;
      }
      await runTo(...somewhere());
      if (Math.random() < .35 && !covering()) await rest();
    }
    if (Math.random() < .6) { home = spot(); await goHome(); }
  };
  // not to sit in front of something that's there to be pressed
  const covering = () => [-.4, 0, .4].some(k => document.elementsFromPoint(x + size * k, y - size / 2)
    .some(e => !el.contains(e) && e.closest("button, input, [role=slider]")));
  // one short rest between outings, never the same twice in a row
  let rested = "";
  const rest = async () => {
    rested = pick(["idle", "tired", "itch"].filter(p => p !== rested));
    const seated = !away(); // on the ledge it moves along when the window is resized
    if (rested === "itch") await act("itch", rnd(1000, 2000), 170, seated);
    else await act(rested, rnd(1000, 2600), 300, seated);
  };

  const off = () => root.classList.contains("no-cat");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let elsewhere = false; // another window has been in use for a while: no need to keep drawing it
  const sleepy = () => calm.matches || root.classList.contains("cat-naps") || root.classList.contains("np")
    || (elsewhere && !root.classList.contains("cat-always"));
  let placed = false; // false: it appears on the ledge, true: it runs there from where it is
  let started = false; // it was on the loading page
  const live = async () => {
    for (;;) {
      try {
        measure(); // first, as its seat depends on its size
        const l = sleepy() ? bed() : ledge();
        el.hidden = off() || !l;
        if (el.hidden) { placed = false; await wait(500); continue; }
        line = root.classList.contains("starting") && !calm.matches ? document.getElementById("start-line") : null;
        if (line) {
          started = true;
          home = +line.dataset.at || 0;
          const goal = l.left + (l.right - l.left) * home;
          if (!placed) { x = l.left; y = l.y; placed = true; }
          y = l.y;
          if (goal - x > 1) await leg(goal, y);
          else { line.dataset.cat = home === 1 ? "there" : ""; place(); look("idle", 0); await wait(100); }
          continue;
        }
        if (started) { // the app opens around it: it ends up at the end of the progress bar and watches for a moment
          started = false;
          home = 1;
          if (away()) await goHome();
          await act("idle", 1500, 300);
          if (sleepy()) await act("tired", 1300, 300); // it was only up for this
          continue;
        }
        const fresh = !placed;
        if (fresh) { sit(l); placed = true; appear(); }
        if (sleepy()) {
          if (away(bed)) { await act("alert", 400, 200, false); await goHome(bed); await act("tired", 1300, 300, true, bed); }
          await act("sleep", 5000, 500, true, bed);
          continue;
        }
        if (pose === "sleep" || fresh) await act("alert", 700, 350, false);
        climbed = null;
        await (away() ? roam : pick([dash, roam, roam]))();
        // moving is what costs, sitting is nearly free: a few rests in a row between outings
        if (!away() || !covering()) for (let n = Math.ceil(rnd(4, 10)); n > 0; n--) await rest();
      } catch (e) { if (!(e instanceof Startled)) { console.log("[cat]", e.message); await new Promise(r => setTimeout(r, 5000)); } }
    }
  };
  const interrupt = () => { scene++; cut(); };
  // it doesn't blink from one place to another: a copy fades out where it was, while it fades in at its new place
  const vanish = () => {
    if (el.hidden || calm.matches) return;
    const ghost = el.cloneNode();
    ghost.className = "cat-ghost";
    ghost.removeAttribute("id");
    document.body.append(ghost);
    ghost.animate([{}, { opacity: 0 }], { duration: 250, fill: "forwards" });
    setTimeout(() => ghost.remove(), 250);
  };
  const appear = () => {
    const np = root.classList.contains("np"); // there it waits for the cover
    if (!calm.matches) el.animate([{ opacity: 0 }, {}], { duration: np ? 900 : 350, delay: np ? 500 : 0, easing: "ease", fill: "backwards" });
  };
  const startle = () => { vanish(); el.hidden = true; placed = false; home = root.classList.contains("np") ? .85 : 1; interrupt(); };
  // the cover opening, closing or moving changes the way there
  const where = () => String(cover()?.map(Math.round));
  let known = where();
  const moved = new MutationObserver(() => {
    const now = where();
    if (now !== known) { known = now; interrupt(); }
  });
  for (const e of [document.body, root]) moved.observe(e, { attributeFilter: ["class"] });
  addEventListener("cs:np", startle);
  addEventListener("cs:start", interrupt);
  addEventListener("cs:tree", () => { if (sleepy()) home = spot(); interrupt(); });
  const change = () => { if (sleepy()) home = spot(); interrupt(); };
  addEventListener("cs:settings", e => { if (e.detail.includes("cat")) startle(); else if (e.detail.includes("catRuns") || (elsewhere && e.detail.includes("catAway"))) change(); });
  let leaving = 0;
  addEventListener("blur", () => {
    clearTimeout(leaving);
    leaving = setTimeout(() => { if (!document.hasFocus() && !elsewhere) { elsewhere = true; change(); } }, 8000);
  });
  const back = () => { clearTimeout(leaving); if (elsewhere) { elsewhere = false; change(); } };
  addEventListener("focus", back);
  addEventListener("pointerdown", back, true);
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
