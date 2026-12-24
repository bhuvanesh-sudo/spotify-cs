// How the cat gets around: everywhere, smoothly even while the page is busy, around the pinned cover, and
// scratching only at real edges.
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
    // every stretch it runs, and where it was for each pose
    await p.evaluate(() => {
      window.legs = [];
      window.poses = [];
      const { animate } = Element.prototype;
      const at = (t) => {
        const m = new DOMMatrix(t);
        return [m.e, m.f];
      };
      Element.prototype.animate = function (frames, how) {
        if (this.id === "cat")
          legs.push({ from: at(frames[0].transform), to: at(frames[1].transform), size: parseFloat(this.style.width) });
        return animate.call(this, frames, how);
      };
      new MutationObserver(() => {
        const e = document.getElementById("cat");
        if (!e?.style.transform) return;
        const [x, y] = at(e.style.transform),
          size = parseFloat(e.style.width);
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

  // real time: while the page is blocked it must keep going
  const p = await open(false, false);
  const moved = await p.evaluate(async () => {
    const e = document.getElementById("cat"),
      frame = () => new Promise(requestAnimationFrame);
    const at = () => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top];
    };
    const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const out = [],
      end = performance.now() + 25000;
    while (performance.now() < end && out.length < 6) {
      const a = at();
      for (let i = 0; i < 12; i++) await frame();
      const b = at();
      if (far(a, b) < 30) continue; // resting or turning
      const until = performance.now() + 300;
      while (performance.now() < until);
      await frame();
      await frame();
      out.push(Math.round(far(b, at())));
    }
    return out;
  });
  check("keeps moving while the page is busy", moved.length > 2 && moved.filter((d) => d > 50).length > moved.length / 2, moved);
  await b.close();
  finish();
})();
