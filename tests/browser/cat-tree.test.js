// The cat's tree in the fullscreen look.
const { launch, check, finish } = require("./setup");
const { openPlayer } = require("./player");
const WITH_CAT = ["accent", "cat", "cattree", "fullscreen", "settings"];
(async () => {
  const b = await launch();
  const st = (p) =>
    p.evaluate(() => {
      const c = document.documentElement.classList,
        r = (e) => {
          e = typeof e === "string" ? document.querySelector(e) : e;
          if (!e) return null;
          const x = e.getBoundingClientRect();
          return { l: Math.round(x.left), t: Math.round(x.top), r: Math.round(x.right), b: Math.round(x.bottom) };
        };
      const o = (e) => {
        e = document.querySelector(e);
        if (!e) return null;
        let v = 1;
        for (; e; e = e.parentElement) {
          const s = getComputedStyle(e);
          if (s.visibility === "hidden" || s.display === "none") return 0;
          v *= +s.opacity;
        }
        return +v.toFixed(2);
      };
      return {
        cls: [...c].filter((x) => /^full/.test(x)).join(" "),
        art: r("#full-cover .art"),
        name: r("#full-cover .artist"),
        vis: o("#full-cover"),
        own: o("#own"),
        at: o("#at"),
        cards: o("#cards"),
        bar: r("aside"),
        btns: o("#btns"),
        t0: o("#t0"),
        w: o("#w"),
        prog: o("[data-testid=playback-progressbar]"),
        line: r("[data-testid=lyrics-line].SOT5gG00YqnGQ4uR7PwQ"),
        back: (document.querySelector("[data-full-back]")?.style.backgroundImage || "").length,
        title: document.querySelector("#full-cover .title").textContent,
        mode: S.mode,
        box: r(".WDGCR4wjBcw7jSoDr1ei"),
        imgs: document.querySelectorAll("#full-cover img").length,
      };
    });
  const set = (p, o, w = 900) =>
    p
      .evaluate((o) => {
        Object.assign(S, o);
        render();
      }, o)
      .then(() => p.waitForTimeout(w));

  const c = (p) =>
    p.evaluate(() => {
      const e = document.getElementById("cat"),
        r = (x) => {
          const q = x.getBoundingClientRect();
          return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width };
        },
        a = r(e),
        t = document.getElementById("cat-tree"),
        q = e.style.backgroundPosition.split(" ").map((v) => Math.round(-parseFloat(v) / a.w)),
        l = r(document.querySelector("[data-testid=playback-progressbar]")),
        T = t.hidden ? null : r(t),
        x = (a.l + a.r) / 2,
        y = a.t + (a.w * 30) / 32;
      return {
        f: q.join(),
        x,
        y,
        w: a.w,
        hid: e.hidden,
        tree: T,
        line: l,
        onTree: !!T && Math.abs(y - (T.t + ((T.b - T.t) * 5) / 58)) < 2 && Math.abs(x - (T.l + (T.w * 26.5) / 44)) < 2,
        onBar: Math.abs(y - (l.t + 5)) < 2 && x >= l.l && x <= l.r,
        song: Math.max(...[...document.querySelectorAll("#w a,#w img")].map((b) => b.getBoundingClientRect().right)),
        t0: document.getElementById("t0").getBoundingClientRect().left,
        lyr: document.querySelector("[data-testid=lyrics-line]")?.getBoundingClientRect().left ?? 1e9,
        nameB: document.querySelector("#full-cover .artist").getBoundingClientRect().bottom,
      };
    });
  const zz = (a) => a.f === "2,0" || a.f === "2,1";
  const track = async (p, ms) => {
    const o = [];
    const t = Date.now();
    while (Date.now() - t < ms) {
      o.push(await c(p));
      await p.waitForTimeout(50);
    }
    return o;
  };
  const calm = (p) =>
    p.evaluate(() => {
      document.documentElement.classList.contains("cat-naps") ||
        dispatchEvent(new CustomEvent("cs:set", { detail: { id: "catRuns", value: false } }));
    });
  let p = await openPlayer(b, { extensions: WITH_CAT });
  await calm(p);
  await p.waitForTimeout(9000);
  let a = await c(p);
  check("closed: no tree, asleep on the bar", !a.tree && a.onBar && zz(a), a);
  await set(p, { open: true, mode: "lyrics" }, 100);
  let o = await track(p, 9000);
  a = o.at(-1);
  check("opening: runs over and sleeps on the tree", a.onTree && zz(a), a);
  const jump = (o) => Math.max(...o.slice(1).map((q, i) => Math.hypot(q.x - o[i].x, q.y - o[i].y)));
  check("walks there, no teleport", jump(o) < 90, jump(o));
  check(
    "goes along the ground, then up",
    o.some((q) => Math.abs(q.x - a.x) < 3 && q.y > a.y + 30),
    0,
  );
  check(
    "tree fits between the song and the time, clear of title and lyrics",
    a.tree.l > a.song + 5 && a.tree.r < a.t0 && a.tree.r < a.lyr && a.tree.t - 25 > a.nameB && Math.abs(a.tree.b - a.line.t - 8) < 1.5,
    a,
  );
  await p.waitForTimeout(6000);
  check("stays asleep there", zz(await c(p)) && (await c(p)).onTree);
  await set(p, { amb: true }, 900);
  a = await c(p);
  check("still there when idle", a.tree && a.onTree && zz(a), a);
  await set(p, { amb: false }, 400);
  await set(p, { full: false, mode: "artwork" }, 700);
  a = await c(p);
  check("fullscreen to expanded: stays", a.onTree, a);
  check("cat keeps its size", Math.round(a.w) === 32, a.w);
  await p.setViewportSize({ width: 1920, height: 1079 });
  await p.waitForTimeout(1500);
  a = await c(p);
  check("window size changes: still on it", a.onTree, a);
  await p.setViewportSize({ width: 1600, height: 900 });
  await p.waitForTimeout(1300);
  await set(p, { open: false }, 50);
  o = await track(p, 10000);
  a = o.at(-1);
  check("closing: tree gone, runs back to the bar and sleeps", !a.tree && a.onBar && zz(a), a);
  check("no teleport either", jump(o) < 90, jump(o));
  check("back to normal size", Math.round(a.w) === 32, a.w);
  // awake: click-toggled setting on, then clicked asleep inside the view
  await p.evaluate(() => dispatchEvent(new CustomEvent("cs:set", { detail: { id: "catRuns", value: true } })));
  await p.waitForTimeout(2500);
  await set(p, { open: true }, 4000);
  o = await track(p, 26000); // it takes breaks
  check("awake: runs around as before", !o.some(zz) && jump(o) > 5, o.at(-1));
  await p.evaluate(() => document.querySelector("#cat > div").dispatchEvent(new PointerEvent("pointerdown", { button: 0, bubbles: true })));
  o = await track(p, 14000);
  check("clicked: goes to sleep on the tree", o.at(-1).onTree && zz(o.at(-1)), o.at(-1));
  await p.evaluate(() => dispatchEvent(new CustomEvent("cs:set", { detail: { id: "catTree", value: false } })));
  await p.waitForTimeout(8000);
  a = await c(p);
  check("tree switched off: sleeps on the bar", !a.tree && a.onBar && zz(a), a);
  p = await openPlayer(b, { extensions: WITH_CAT });
  await calm(p);
  await p.evaluate(() => {
    document.querySelector("[data-testid=context-item-link]").textContent =
      "An extremely long song title that would run far beyond its column and into the player controls if nothing cut it off";
    w.style.cssText = "width:300px;overflow:hidden;white-space:nowrap";
  });
  await set(p, { open: true }, 7000);
  a = await c(p);
  check("very long title: tree still there, outside its column", a.tree && a.tree.l > 308 && a.onTree, a);
  for (const [w, h2, d] of [
    [1920, 1079, 1],
    [2399, 1349, 0.8],
    [1100, 650, 1],
  ]) {
    p = await openPlayer(b, { size: { width: w, height: h2 }, scale: d, extensions: WITH_CAT });
    await calm(p);
    await p.waitForTimeout(500);
    await set(p, { open: true }, 9000);
    a = await c(p);
    check(
      `size ${w} at ${d}: ` + (a.tree ? "on the tree" : "too narrow, on the bar"),
      a.tree ? a.onTree && a.tree.l > a.song + 5 && a.tree.r < a.t0 && a.tree.t - 25 > a.nameB : a.onBar,
      a,
    );
  }
  await b.close();
  finish();
})();
