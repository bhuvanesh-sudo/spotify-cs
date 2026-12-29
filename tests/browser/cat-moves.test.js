// How the cat gets around: everywhere, in hops, around the pinned cover, and scratching only
// at real edges.
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

const page = `<!doctype html><html><style>${themeCss()}</style><body style="margin:0;background:#334"><div id="cover-pop"></div>
  <aside data-testid="now-playing-bar"><div data-testid="playback-progressbar" style="position:fixed;bottom:22px;left:30.4%;width:39.1%;height:12px"></div></aside></body></html>`;
const WIDTH = 1536,
  HEIGHT = 816;

(async () => {
  const b = await launch();
  const open = async (fake, pinned) => {
    const p = await b.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    p.on("pageerror", pageError);
    if (fake) await p.clock.install();
    await p.setContent(page);
    if (pinned) await p.evaluate(() => document.body.classList.add("cover-pinned"));
    // every hop, and where it was for each pose
    await p.evaluate(() => {
      window.legs = [];
      window.poses = [];
      const at = (t) => {
        const m = new DOMMatrix(t);
        return [m.e, m.f];
      };
      new MutationObserver(() => {
        const e = document.getElementById("cat");
        if (!e?.style.transform) return;
        const [x, y] = at(e.style.transform),
          size = parseFloat(e.style.width);
        // one hop; further is appearing somewhere else
        const far = window.was ? Math.hypot(x - was[0], y - was[1]) : 0;
        if (far > 0.5 && far < 17) legs.push({ from: was, to: [x, y], size });
        window.was = [x, y];
        poses.push({
          pose: e.style.backgroundPosition
            .split(" ")
            .map((v) => -parseFloat(v) / size)
            .join(),
          x: x + size / 2,
          y: y + (size * 30) / 32,
        });
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"], childList: true });
    });
    await p.addScriptTag({ content: extension("cat") });
    return p;
  };
  const cover = (p) =>
    p.evaluate(() => {
      const e = document.getElementById("cover-pop");
      return [e.offsetLeft, e.offsetTop, e.offsetLeft + e.offsetWidth, e.offsetTop + e.offsetHeight];
    });
  // how many points along its way the 32 x 30 drawing overlaps the cover by more than a rounding pixel
  const overlaps = (legs, [l, t, r, b]) => {
    let n = 0;
    for (const { from, to, size } of legs)
      for (let k = 0; k <= 1; k += 0.01) {
        const x = from[0] + (to[0] - from[0]) * k,
          y = from[1] + (to[1] - from[1]) * k;
        if (x + size > l + 1 && x < r - 1 && y + (size * 30) / 32 > t + 1 && y < b - 1) n++;
      }
    return n;
  };

  // ten minutes on a fake clock, without and with the cover
  for (const pinned of [false, true]) {
    const p = await open(true, pinned),
      name = pinned ? "cover pinned" : "no cover";
    for (let i = 0; i < 60; i++) await p.clock.runFor(10000);
    const { all, legs } = await p.evaluate(() => ({ all: poses, legs }));
    const walls = { wallN: ["0,0", "0,1"], wallS: ["7,1", "6,2"], wallE: ["2,2", "2,3"], wallW: ["4,0", "4,1"] };
    const touches = { wallN: (q) => q.y < 50, wallS: (q) => q.y > HEIGHT - 10, wallE: (q) => q.x > WIDTH - 25, wallW: (q) => q.x < 25 };
    const wrong = Object.keys(walls).flatMap((w) => all.filter((q) => walls[w].includes(q.pose) && !touches[w](q)));
    check(`${name}: scratches only where it touches an edge`, !wrong.length, wrong[0]);

    // the window in 4 x 3 parts: it should turn up in all of them
    const parts = new Set();
    for (const { from, to } of legs)
      for (let k = 0; k <= 1; k += 0.05)
        parts.add(
          [
            Math.floor(((from[0] + (to[0] - from[0]) * k + 16) / WIDTH) * 4),
            Math.floor(((from[1] + (to[1] - from[1]) * k + 16) / HEIGHT) * 3),
          ].join(),
        );
    check(`${name}: goes everywhere`, parts.size >= (pinned ? 11 : 12), [...parts]);
    const slanted = legs.filter(({ from, to }) => {
      const x = Math.abs(to[0] - from[0]),
        y = Math.abs(to[1] - from[1]);
      return Math.min(x, y) > 5 && Math.abs(x - y) > 5;
    });
    check(`${name}: runs only the eight ways it's drawn`, !slanted.length, slanted[0]);
    const outside = legs.filter(({ to }) => to[0] < 0 || to[1] < 0 || to[0] > WIDTH - 32 || to[1] > HEIGHT - 30);
    check(`${name}: stays inside the window`, !outside.length, outside[0]);
    const hits = overlaps(legs, await cover(p));
    if (pinned) check("never on or under the cover", hits === 0, hits);
    else check("runs there when it's closed", hits > 0);
    await p.close();
  }

  // opened right on top of it, wherever it is there
  {
    const p = await open(true, false),
      at = await cover(p);
    let caught = 0,
      stuck = 0;
    const spot = () => p.evaluate(() => poses.at(-1));
    const under = (q) => q.x + 16 > at[0] + 1 && q.x - 16 < at[2] - 1 && q.y > at[1] + 1 && q.y - 30 < at[3] - 1;
    for (let i = 0; i < 400 && caught < 6; i++) {
      await p.clock.runFor(700);
      if (!under(await spot())) continue;
      caught++;
      await p.evaluate(() => {
        document.body.classList.add("cover-pinned");
      });
      await p.clock.runFor(6000);
      if (under(await spot())) stuck++;
      await p.evaluate(() => {
        legs.length = 0;
      });
      await p.clock.runFor(15000);
      if (overlaps(await p.evaluate(() => legs), at)) stuck++;
      await p.evaluate(() => {
        document.body.classList.remove("cover-pinned");
      });
    }
    check("gets out from under a cover that opens over it", caught > 1 && !stuck, { caught, stuck });
    await p.close();
  }

  // real time: the size and pace of its hops, by setting
  const p = await open(false, false);
  for (const [hops, size, pace] of [
    ["", 14, 63], // the original: 60ms and whatever the timer adds
    ["medium", 8, 33],
    ["tiny", 3.9, 16.7],
  ]) {
    const [n, far, ms] = await p.evaluate(async (hops) => {
      document.documentElement.dataset.catHops = hops;
      const e = document.getElementById("cat"),
        out = [],
        end = performance.now() + 40000;
      let was = null,
        since = 0;
      while (performance.now() < end && out.length < 60) {
        await new Promise(requestAnimationFrame);
        const r = e.getBoundingClientRect(),
          now = performance.now();
        if (was && (r.left !== was[0] || r.top !== was[1])) {
          if (now - since < 150) out.push([Math.hypot(r.left - was[0], r.top - was[1]), now - since]);
          since = now;
        }
        was = [r.left, r.top];
      }
      const mean = (i) => out.reduce((a, h) => a + h[i], 0) / out.length;
      return [out.length, mean(0), mean(1)];
    }, hops);
    check(
      `${hops || "normal"} hops: ${size} pixels every ${pace}ms`,
      n === 60 && Math.abs(far - size) < size * 0.2 && Math.abs(ms - pace) < pace * 0.2,
      [n, far, ms],
    );
  }
  await b.close();
  finish();
})();
