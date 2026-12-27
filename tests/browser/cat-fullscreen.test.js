// The cat in fullscreen: the large cover is in its way too, wherever it is.
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

const WIDTH = 1536,
  HEIGHT = 816;
const page = `<!doctype html><html><style>${themeCss()}</style><body style="margin:0;background:#334">
  <div id="full-cover"><div class="art"></div><div class="title">Title</div><div class="artist">Artist</div></div>
  <aside data-testid="now-playing-bar"><div data-testid="playback-progressbar" style="position:fixed;bottom:22px;left:30.4%;width:39.1%;height:12px"></div></aside></body></html>`;

(async () => {
  const b = await launch(),
    p = await b.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  p.on("pageerror", pageError);
  await p.clock.install();
  await p.setContent(page);
  await p.evaluate(() => {
    window.legs = [];
    const at = (t) => {
      const m = new DOMMatrix(t);
      return [m.e, m.f];
    };
    // every hop; further is appearing somewhere else
    let was = null;
    new MutationObserver(() => {
      const e = document.getElementById("cat");
      if (!e?.style.transform) return;
      const now = at(e.style.transform);
      const far = was ? Math.hypot(now[0] - was[0], now[1] - was[1]) : 0;
      if (far > 0.5 && far < 17) legs.push({ from: was, to: now, size: parseFloat(e.style.width) });
      was = now;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"], childList: true });
    // as fullscreen.js places it: in the middle, or aside for the lyrics
    window.show = (x, y, s, ...classes) => {
      const c = document.getElementById("full-cover");
      for (const [k, v] of Object.entries({ x, y, s })) c.style.setProperty("--" + k, v + "px");
      document.documentElement.className = ["full", "full-look", ...classes].join(" ");
    };
  });
  await p.addScriptTag({ content: extension("cat") });
  const cover = () =>
    p.evaluate(() => {
      const r = document.querySelector("#full-cover .art").getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    });
  // points along its ways where the drawing overlaps the cover
  const overlaps = async ([l, t, r, b]) => {
    let n = 0;
    for (const { from, to, size } of await p.evaluate(() => legs.splice(0)))
      for (let k = 0; k <= 1; k += 0.01) {
        const x = from[0] + (to[0] - from[0]) * k,
          y = from[1] + (to[1] - from[1]) * k;
        if (x + size > l + 2 && x < r - 2 && y + (size * 30) / 32 > t + 2 && y < b - 2) n++;
      }
    return n;
  };
  const run = async (minutes) => {
    for (let i = 0; i < minutes * 6; i++) await p.clock.runFor(10000);
  };

  for (const [name, ...where] of [
    ["in the middle", 768, 387, 480, "full-view"],
    ["beside the lyrics", 415, 387, 400, "full-view", "full-lyrics"],
  ]) {
    await p.evaluate((w) => show(...w), where);
    await p.waitForTimeout(900); // real time, for the cover to slide
    await p.clock.runFor(8000); // gets out from under it, if it was there
    await p.evaluate(() => {
      legs.length = 0;
    });
    await run(3);
    const n = await p.evaluate(() => legs.length),
      hits = await overlaps(await cover());
    check(`cover ${name}: goes around it`, n > 200 && hits === 0, { hops: n, hits });
  }
  // scrolled down to the cards the cover is gone, and so is the detour
  const at = await cover();
  await p.evaluate(() => {
    document.documentElement.classList.add("full-scrolled");
  });
  await run(3);
  check("cover gone: runs there again", (await overlaps(at)) > 0);

  // sliding from one place to the other, over the cat
  let caught = 0,
    stuck = 0;
  const under = async () => {
    const [l, t, r, b] = await cover(),
      c = await p.evaluate(() => {
        const e = document.getElementById("cat"),
          m = new DOMMatrix(e.style.transform);
        return [m.e, m.f, parseFloat(e.style.width)];
      });
    return c[0] + c[2] > l + 2 && c[0] < r - 2 && c[1] + (c[2] * 30) / 32 > t + 2 && c[1] < b - 2;
  };
  for (let i = 0; i < 40 && caught < 5; i++) {
    await p.clock.runFor(1300);
    // any change stops it where it is, and only then is its real place known
    await p.evaluate((i) => show(i % 2 ? 230 : 1300, 240, 60, "full-view"), i);
    await p.waitForTimeout(50);
    const covered = await p.evaluate(() => {
      const m = new DOMMatrix(document.getElementById("cat").style.transform);
      const x = Math.min(1300, Math.max(230, m.e)),
        y = Math.min(520, Math.max(240, m.f));
      show(x, y, 400, "full-view");
      return Math.abs(m.e - x) < 150 && Math.abs(m.f - y) < 120;
    });
    if (!covered) continue;
    caught++;
    await p.waitForTimeout(700);
    await p.clock.runFor(5000);
    if (await under()) stuck++;
  }
  check("gets out when the cover slides over it", caught > 2 && !stuck, { caught, stuck });
  await b.close();
  finish();
})();
