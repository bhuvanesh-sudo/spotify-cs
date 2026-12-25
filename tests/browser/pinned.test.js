// The pinned cover: it replaces the small one in the player bar, and nothing else, whatever happened in now-playing mode.
const { spotifyCss, themeCss, launch, serve, check, pageError, finish } = require("./setup");

const html = `<!doctype html><html class="encore-dark-theme"><head><style>${spotifyCss()}</style><style>${themeCss()}</style></head><body style="margin:0">
  <div id="main" style="height:100vh"><div id="main-view"><main><section data-testid="home-page"><h1>Home</h1></section></main></div>
  <aside data-testid="now-playing-bar"><div id="widget"><div id="small"><div><img data-testid="cover-art-image" src="/c1" width="48" height="48"></div></div>
  <div data-testid="now-playing-widget-v2"><a data-testid="context-item-link" href="/album/x">Title</a></div></div>
  <div data-testid="playback-position">0:01</div><div data-testid="playback-progressbar" style="height:12px;width:400px"></div></aside></div>
  ${["accent", "nowplaying"].map((f) => `<script src="/${f}.js"></script>`).join("")}</body></html>`;
const svg = (c) => [
  "image/svg+xml",
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c}"/></svg>`,
];

(async () => {
  const site = await serve({ "/": ["text/html", html], "/c1": svg("#a01818"), "/c2": svg("#2050a0") });
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on("pageerror", pageError);
  await p.goto(site.url);
  await p.waitForTimeout(700);
  const state = () =>
    p.evaluate(() => {
      const seen = (e) => e.checkVisibility({ visibilityProperty: true });
      return {
        page: seen(document.querySelector("h1")),
        title: seen(document.querySelector('[data-testid="context-item-link"]')),
        small: seen(document.querySelector("aside img")),
        big: document.body.classList.contains("cover-pinned"),
        marked: [...document.querySelectorAll("[data-cover-slot]")].map((e) => e.id).join(),
      };
    });
  const as = (s, big) => s.page && s.title && s.big === big && s.small === !big && s.marked === "small";

  let s = await state();
  check("small cover in the bar", as(s, false), s);
  await p.click("aside img");
  s = await state();
  check("pinned: only the small one goes", as(s, true), s);

  // another song while everything but the cover is invisible, such as from a phone: Spotify makes a new small cover
  for (const pinned of [true, false]) {
    await p.keyboard.press("Alt+n");
    await p.waitForTimeout(1500);
    await p.evaluate(
      (n) => {
        document.getElementById("small").outerHTML =
          `<div id="small"><div><img data-testid="cover-art-image" src="/c${n}" width="48" height="48"></div></div>`;
      },
      pinned ? 2 : 1,
    );
    await p.waitForTimeout(1200);
    await p.mouse.move(300 + Math.random() * 100, 300);
    await p.mouse.move(420, 320);
    await p.waitForTimeout(1200);
    s = await state();
    check(`back from now-playing mode after a new song, ${pinned ? "pinned" : "not pinned"}: everything is there`, as(s, pinned), s);
    if (pinned) await p.click("#cover-pop");
    else await p.click("aside img");
    await p.waitForTimeout(500);
    s = await state();
    check(pinned ? "unpinned" : "and pinned again", as(s, !pinned), s);
  }
  await b.close();
  site.close();
  finish();
})();
