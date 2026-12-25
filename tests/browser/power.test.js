// Things that cost processor time or memory for nothing: a cat nobody's looking at, covers that don't load, page changes
// piling up while minimised, and working out the fade at the edges of the lyrics on every frame.
const { themeCss, launch, serve, check, pageError, finish } = require("./setup");
const { openPlayer } = require("./player");

const html = `<!doctype html><html><style>${themeCss()}</style><body style="margin:0"><div id="main" style="height:100vh"><div id="main-view"><main><section data-testid="a-page"><h1>A</h1></section></main></div>
  <aside data-testid="now-playing-bar" style="position:fixed;inset:auto 0 0;height:72px"><img data-testid="cover-art-image" src="/none"><a data-testid="context-item-link">T</a>
  <div data-testid="playback-progressbar" style="position:absolute;left:300px;top:40px;width:400px;height:12px"></div></aside></div>
  ${["settings", "header", "nowplaying", "fullscreen", "cat"].map((f) => `<script src="/${f}.js"></script>`).join("")}</body></html>`;

(async () => {
  const b = await launch(),
    site = await serve({ "/": ["text/html", html] });
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on("pageerror", pageError);
  let asked = 0;
  p.on("request", (r) => (asked += r.url().endsWith("/none")));
  await p.addInitScript(() => {
    window.focused = true;
    document.hasFocus = () => focused;
    const frames = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => (window.minimised ? 0 : frames(f));
  });
  await p.goto(site.url);
  await p.waitForTimeout(6000);
  check("a cover that doesn't load isn't asked for over and over", asked <= 3, asked);

  // the cat sleeps while another window is in use
  const naps = () =>
    p.evaluate(async () => {
      const e = document.getElementById("cat"),
        seen = new Set();
      for (let i = 0; i < 20; i++) {
        seen.add(e.style.transform + e.getAnimations().length);
        await new Promise((r) => setTimeout(r, 100));
      }
      return seen.size === 1;
    });
  const leave = (f) =>
    p.evaluate((f) => {
      focused = f;
      dispatchEvent(new Event(f ? "focus" : "blur"));
    }, f);
  await leave(false);
  await p.waitForTimeout(3000);
  await leave(true);
  await p.waitForTimeout(7000);
  const frame = () =>
    p.evaluate(() =>
      document
        .getElementById("cat")
        .style.backgroundPosition.split(" ")
        .map((v) => Math.round(-parseFloat(v) / 32))
        .join(),
    );
  check("a quick look elsewhere doesn't send it to sleep", !["2,0", "2,1"].includes(await frame()), await frame());
  await leave(false);
  await p.waitForTimeout(18000);
  check("it naps when another window stays in use", (await naps()) && ["2,0", "2,1"].includes(await frame()), await frame());
  await leave(true);
  await p.waitForTimeout(1500);
  check("and wakes up on return", !["2,0", "2,1"].includes(await frame()), await frame());
  await p.evaluate(() => dispatchEvent(new CustomEvent("cs:set", { detail: { id: "catAway", value: false } })));
  await leave(false);
  await p.waitForTimeout(16000);
  check("switched off: it keeps running", !["2,0", "2,1"].includes(await frame()), await frame());

  // page changes are dealt with while minimised, not kept
  await p.evaluate(() => {
    window.minimised = true;
    window.pages = 0;
    addEventListener("cs:page", () => pages++);
    document.querySelector("main").innerHTML =
      '<div><div role="grid" aria-colcount="5"><div style="position:sticky"><div role="columnheader">#</div></div></div></div>';
  });
  await p.waitForTimeout(1500);
  check("changes while minimised don't pile up", await p.evaluate(() => !!document.querySelector("[data-colhead]")));
  await p.close();

  // the edges of the lyrics
  const f = await openPlayer(b, { cls: "bd-on nav-hide" });
  const edges = (mode) =>
    f.evaluate(async (mode) => {
      S.mode = mode;
      S.open = true;
      render();
      await new Promise((r) => setTimeout(r, 1200));
      const e = document.querySelector("[data-full-edge]"),
        s = document.querySelector("[data-full-scroll]"),
        box = document.querySelector("[data-full]");
      return {
        shown: !!e && getComputedStyle(e).display !== "none",
        masked: getComputedStyle(s).maskImage !== "none",
        same:
          !!e &&
          e.style.backgroundImage === document.querySelector("[data-full-back]").style.backgroundImage &&
          e.style.backgroundImage.length > 100,
        size: !!e && e.offsetWidth === box.clientWidth && e.offsetHeight === box.clientHeight,
        one: document.querySelectorAll("[data-full-edge]").length === 1,
      };
    }, mode);
  let e = await edges("lyrics");
  check("lyrics: edges covered by the backdrop, nothing masked", e.shown && !e.masked && e.same && e.size && e.one, e);
  e = await edges("artwork");
  check("artwork: not there", !e.shown && !e.masked, e);
  e = await edges("lyrics");
  check("and back again", e.shown && e.same && e.one, e);
  await b.close();
  site.close();
  finish();
})();
