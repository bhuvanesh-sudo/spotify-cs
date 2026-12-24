// Things fading in as they scroll into view.
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch();
  const open = async (cls = "", rev = true, opt = {}) => {
    const p = await b.newPage({ viewport: { width: 1200, height: 800 }, ...opt });
    p.on("pageerror", pageError);
    await p.setContent(
      `<!doctype html><html class="encore-dark-theme ${cls}"><style>${themeCss()}</style><style>body{margin:0}[data-shelf]{min-height:260px}.g{display:flex;gap:16px;overflow-x:auto;content-visibility:auto;contain-intrinsic-size:auto 220px;height:220px}[data-encore-id=card]{flex:0 0 180px;height:200px;background:#456!important}.wrap{display:flex;flex-wrap:wrap;gap:16px}[data-testid=tracklist-row]{height:56px;background:#345}[data-encore-id=listRow]{height:64px;background:#543}</style><body><div style="display:flex"><div id="Desktop_LeftSidebar_Id" style="width:250px;height:700px;overflow:auto"></div><div id="main-view" style="flex:1;height:700px;overflow:hidden;min-width:0"><div id=vp style="height:100%;overflow:auto"><main></main></div></div></div></body></html>`,
    );
    await p.addScriptTag({ content: extension("header") });
    if (rev) await p.addScriptTag({ content: extension("reveal") });
    await p.evaluate(() => {
      window.main = document.querySelector("main");
      window.vp = document.getElementById("vp");
      window.lib = document.getElementById("Desktop_LeftSidebar_Id");
      window.cards = (n) => '<div data-encore-id="card"><span data-encore-id="cardTitle">t</span></div>'.repeat(n);
      window.home = () =>
        (main.innerHTML =
          '<section data-testid="home-page"><h1>Home</h1>' +
          Array.from({ length: 12 }, (_, i) => `<section data-shelf="shelf"><h2>s${i}</h2><div class=g>${cards(10)}</div></section>`).join(
            "",
          ) +
          "</section>");
      window.list = (n) =>
        (main.innerHTML =
          '<section data-testid="playlist-page" data-test-uri="u' +
          n +
          '"><h1>Pl</h1>' +
          '<div role=row><div data-testid="tracklist-row"></div></div>'.repeat(n) +
          "</section>");
      window.op = (e) => {
        let o = 1;
        for (; e && e !== document.body; e = e.parentElement) o *= +getComputedStyle(e).opacity;
        return o;
      };
      window.inView = () =>
        [...document.querySelectorAll("[data-shelf],[data-encore-id=card],[data-testid=tracklist-row],[data-encore-id=listRow]")].filter(
          (e) => {
            const r = e.getBoundingClientRect(),
              v = (e.closest("#vp") || lib).getBoundingClientRect(),
              g = e.closest(".g")?.getBoundingClientRect();
            return (
              r.height &&
              r.top < v.bottom - 1 &&
              r.bottom > v.top + 1 &&
              r.left < v.right - 1 &&
              r.right > v.left + 1 &&
              (!g || (r.left < g.right - 1 && r.right > g.left + 1))
            );
          },
        );
      window.dim = () => inView().filter((e) => op(e) < 0.99).length;
    });
    return p;
  };
  const wheel = async (p, x, dy, n = 1) => {
    await p.mouse.move(x, 400);
    for (let i = 0; i < n; i++) {
      await p.mouse.wheel(0, dy);
      await p.waitForTimeout(60);
    }
  };
  let p = await open();
  await p.waitForTimeout(700);
  await p.evaluate(() => home());
  await p.waitForTimeout(700);
  check(
    "home opens fully visible",
    await p.evaluate(() => dim() === 0 && inView().length > 5),
    await p.evaluate(() => [dim(), inView().length]),
  );
  check("shelves below wait", await p.evaluate(() => document.querySelectorAll("[data-shelf][data-wait]").length > 5));
  await p.evaluate(() => {
    window.lo = [];
    window.run = 1;
    const f = () => {
      for (const e of document.querySelectorAll("[data-shelf]")) {
        const r = e.getBoundingClientRect();
        if (r.top < 700) lo.push([e.firstChild.textContent, +getComputedStyle(e).opacity]);
      }
      run && requestAnimationFrame(f);
    };
    f();
  });
  await wheel(p, 700, 300, 4);
  await p.waitForTimeout(700);
  const lo = await p.evaluate(() => {
    run = 0;
    const o = {};
    for (const [k, v] of lo) (o[k] ??= []).push(v);
    return o;
  });
  check(
    "a shelf scrolled in goes from invisible to visible in steps",
    Object.values(lo).some((a) => a[0] < 0.2 && a.at(-1) === 1 && new Set(a).size > 4),
    lo,
  );
  check(
    "and never dips again",
    Object.values(lo).every((a) => a.every((v, i) => !i || v >= a[i - 1] - 0.001)),
    Object.entries(lo)
      .filter(([k, a]) => !a.every((v, i) => !i || v >= a[i - 1] - 0.001))
      .map(([k, a]) => {
        const i = a.findIndex((v, i) => i && v < a[i - 1] - 0.001);
        return [k, i, a.slice(Math.max(0, i - 4), i + 6)];
      }),
  );
  check("everything on screen is visible after", await p.evaluate(() => dim() === 0));
  await p.evaluate(() => {
    document.querySelectorAll(".g").forEach((g) => {
      const r = g.getBoundingClientRect();
      if (r.top > 0 && r.bottom < 700) window.gg = g;
    });
    gg.scrollLeft = 900;
  });
  await p.waitForTimeout(120);
  const mid = await p.evaluate(() => [...gg.children].map((e) => +(+getComputedStyle(e).opacity).toFixed(2)));
  await p.waitForTimeout(500);
  check(
    "sideways: cards fade in",
    mid.some((v) => v > 0 && v < 1),
    mid,
  );
  check("sideways: visible after", await p.evaluate(() => dim() === 0));
  await wheel(p, 700, 4000, 3);
  await p.waitForTimeout(700);
  check("jump to the end: visible", await p.evaluate(() => dim() === 0 && vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 2));
  await wheel(p, 700, -9000, 2);
  await p.waitForTimeout(700);
  check("back to the top: visible", await p.evaluate(() => dim() === 0));
  await p.evaluate(() => list(200));
  await p.waitForTimeout(700);
  check("playlist opens visible", await p.evaluate(() => dim() === 0 && inView().length > 8));
  await wheel(p, 700, 500, 8);
  await p.waitForTimeout(500);
  check("playlist scrolled: visible", await p.evaluate(() => dim() === 0));
  await p.evaluate(() => {
    const m = main.firstChild,
      r = vp.scrollTop;
    m.insertAdjacentHTML("beforeend", '<div role=row><div id=late data-testid="tracklist-row"></div></div>');
    vp.scrollTop = 1e6;
  });
  await p.waitForTimeout(90);
  const lt = await p.evaluate(() => +getComputedStyle(late).opacity);
  await p.waitForTimeout(400);
  check("a song added on screen fades in", lt < 1 && (await p.evaluate(() => getComputedStyle(late).opacity === "1")), lt);
  await p.evaluate(() => {
    main.innerHTML =
      '<section data-testid="see-all"><h1>All</h1><section data-shelf="shelf"><h2>big</h2><div class=wrap>' +
      cards(300) +
      "</div></section></section>";
  });
  await p.waitForTimeout(700);
  await wheel(p, 700, 700, 8);
  await p.waitForTimeout(500);
  check("grid taller than 20 screens: visible", await p.evaluate(() => dim() === 0 && inView().length > 8));
  await p.evaluate(() => {
    const w = document.querySelector(".wrap");
    w.insertAdjacentHTML("beforeend", cards(60));
    vp.scrollTop = 1e6;
  });
  await p.waitForTimeout(700);
  check("more loaded at the end: visible", await p.evaluate(() => dim() === 0 && inView().length > 4));
  await p.evaluate(() => {
    main.innerHTML = '<section data-testid="search"><h1>S</h1><div class=wrap>' + cards(80) + "</div></section>";
    lib.innerHTML = '<div data-encore-id="listRow"></div>'.repeat(80);
  });
  await p.waitForTimeout(700);
  await wheel(p, 700, 600, 4);
  await wheel(p, 100, 600, 4);
  await p.waitForTimeout(500);
  check("search grid and library: visible", await p.evaluate(() => dim() === 0 && inView().filter((e) => lib.contains(e)).length > 8));
  await p.evaluate(() => {
    home();
    vp.scrollTop = 0;
  });
  await p.waitForTimeout(500);
  await p.evaluate(() => {
    document.documentElement.classList.add("no-transitions");
  });
  check(
    "switched off: nothing hidden",
    await p.evaluate(() => [...document.querySelectorAll("[data-shelf]")].every((e) => getComputedStyle(e).opacity === "1")),
  );
  p = await open("no-transitions");
  await p.evaluate(() => home());
  await p.waitForTimeout(300);
  check("off from the start: untouched", await p.evaluate(() => !document.querySelector("[data-wait]")));
  p = await open("", true, { reducedMotion: "reduce" });
  await p.evaluate(() => home());
  await p.waitForTimeout(300);
  check("reduced motion: untouched", await p.evaluate(() => !document.querySelector("[data-wait]")));
  await b.close();
  finish();
})();
