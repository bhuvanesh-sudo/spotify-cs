// Now-playing mode.
const { spotifyCss, themeCss, launch, serve, check, pageError, finish } = require("./setup");

const html = `<!doctype html><html class="encore-dark-theme spotify__container--is-desktop"><head><style>${["xpui-snapshot", "dwp-top-bar", "dwp-home-header", "1942", "1367"].map((f) => spotifyCss(f + ".css")).join("")}</style><style>:root{--content-spacing:24px;--panel-gap:8px;--spice-text:#fff;--accent:#1db954}${themeCss()}</style></head><body style="margin:0"><div class="body-drag-top"></div><div id="main" style="height:100vh;color:#fff"><div id=grid class="LiEjwLua6RNBCvlysAT2" style="box-sizing:border-box">
<div id=nav class="Ho539Cb0LwVdYEIDfHCW"><button data-testid="home-button">home</button><button id=bBrowse aria-label="Browse">br</button><div role=search><input></div><button id=bWhat aria-label="What’s New">n</button><button id=bFr aria-label="Friend Activity">f</button></div>
<div id=lib style="grid-area:left-sidebar;background:#0a0b0d;width:220px"><div class="encore-dark-theme" id=libin style="background:var(--background-base)">Library</div></div>
<div id="main-view" style="grid-area:main-view;position:relative;overflow:hidden">
<div id=pic class="MlWLm9_5qALi6Ay0_OCr" style="height:200px"><div id=img data-testid="background-image" class="GfTKUTxvt__lBLQKmG9m b7x0AwQ51vLACMAHB71B" style="background-image:url(data:image/gif;base64,R0lGODlhAQABAPAAAP8A/wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==)"></div><div id=tint class="GfTKUTxvt__lBLQKmG9m venMPE3QitySGonlITLf" style="--background-base:#2030a0;--background-base-70:#2030a0b0"></div></div>
<div style="height:100%;overflow:auto"><main><section data-testid="home-page"><h1>Home</h1><div id=hh class="kMaYBahSBLOnErF7DLR2" style="background-color:#7a0000"></div><button id=bPrev data-testid="watch-feed-entity-button">p</button><section id=sMade aria-label="Made For x">m</section><div id=dBan data-testid="home-banner">ad</div>rows</section></main></div></div>
<div id=rp style="grid-area:right-sidebar;background:#0a0b0d;width:200px">Queue</div>
<aside data-testid="now-playing-bar" style="grid-area:now-playing-bar;height:72px"><img data-testid="cover-art-image" src="/c1" width=48 height=48><div data-testid="now-playing-widget-v2" role="region"><div class="nOqG63GIeC1nw7T6gsOI"><div><a data-testid="context-item-link" href="/album/x"><div dir="auto">Portrait of a Time</div></a></div><div data-npb-secondary="true"><div class="o3dv0G1EsxzFTppqbFrJ"><span data-testid="now-playing-widget-v2-byline"><span><a href="/artist/1"><span dir="auto">Peter Cat Recording Co.</span></a></span><span>, <a href="/artist/2"><span dir="auto">Someone</span></a></span></span></div></div></div></div><div data-testid="playback-position" id=pos>0:01</div><div data-testid="playback-progressbar" style="height:12px;width:400px"></div></aside></div></div>
<div class="os-scrollbar os-scrollbar-vertical os-theme-spotify"><div class="os-scrollbar-track"><div id=sbh class="os-scrollbar-handle"></div></div></div>
<script>window.calls=[];window.executeEsperantoCall=r=>{const u=new Uint8Array(r.request),t=new TextDecoder().decode(u);calls.push(t.includes('Titlebar')?'h'+u.at(-1):u.at(-1)===1?'show':'hide')};window.leaked=0;addEventListener('keydown',()=>leaked++);document.addEventListener('keydown',()=>leaked++)</script>
${["accent", "cat", "header", "nowplaying", "settings", "topbar"].map((f) => `<script src="/${f}.js"></script>`).join("")}</body></html>`;
const svg = (c) => [
  "image/svg+xml",
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c}"/><circle cx="150" cy="150" r="90" fill="#e04030"/></svg>`,
];
(async () => {
  const site = await serve({ "/": ["text/html", html], "/c1": svg("#a01818"), "/c2": svg("#2050a0") });
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  p.on("pageerror", pageError);
  const U = site.url;

  // a fake clock for the page's own idle maths: minutes pass in milliseconds
  await p.addInitScript(() => {
    const o = performance.now.bind(performance);
    window.skip = 0;
    performance.now = () => o() + window.skip;
  });
  await p.goto(U);
  await p.waitForTimeout(2000);
  const np = () =>
    p.evaluate(() => ({
      on: document.documentElement.classList.contains("np"),
      app: +getComputedStyle(document.getElementById("main")).opacity,
      vis: getComputedStyle(document.getElementById("main")).visibility,
      view: +getComputedStyle(document.getElementById("now-playing")).opacity,
      t: document.querySelector("#now-playing .title").textContent,
      a: document.querySelector("#now-playing .artist").textContent,
      imgs: [...document.querySelectorAll("#now-playing img")].map((i) => i.src.slice(-2)).join(),
      last: calls.at(-1),
    }));
  const play = (on) =>
    p.evaluate((on) => {
      clearInterval(window.tk);
      if (on) {
        let n = 1;
        window.tk = setInterval(() => (pos.textContent = "0:" + ++n), 500);
      }
    }, on);
  const skip = (m) =>
    p.evaluate((m) => {
      window.skip += m * 60000;
    }, m);
  await p.mouse.move(600, 400);
  await play(true);
  await skip(5);
  await p.waitForTimeout(2500);
  check("off by default, never starts", !(await np()).on);
  await p.keyboard.press("Alt+s");
  await p.locator("#theme-settings label", { hasText: "Start by itself" }).locator("input").click();
  await p.locator("#theme-settings label:has-text(\"Start after\") select").selectOption("2");
  await p.waitForTimeout(400);
  check(
    "wait stored",
    await p.evaluate(() => document.documentElement.dataset.idle === "2" && localStorage.themeSettings === '{"idle":true,"idleAfter":2}'),
    await p.evaluate(() => localStorage.themeSettings),
  );
  await skip(3);
  await p.waitForTimeout(1500);
  check("not while the panel is open", !(await np()).on);
  await p.keyboard.press("Escape");
  await skip(1);
  await p.waitForTimeout(1500);
  check("not before the wait is over", !(await np()).on);
  await play(false);
  await p.waitForTimeout(3500);
  await skip(5);
  await p.waitForTimeout(1500);
  check("not while paused", !(await np()).on);
  await p.mouse.move(600, 400);
  await skip(5);
  await play(true);
  await p.waitForTimeout(3800);
  {
    const s = await np();
    check("starts while playing", s.on && s.app === 0 && s.vis === "hidden" && s.view === 1 && s.last === "hide", s);
    check("title and artists", s.t === "Portrait of a Time" && s.a === "Peter Cat Recording Co., Someone", s);
  }

  await p.evaluate(() => {
    document.querySelector("[data-testid=cover-art-image]").src = "/c2";
    document.querySelector("[data-testid=context-item-link] div").textContent = "Next song";
  });
  await p.waitForTimeout(2200);
  {
    const s = await np();
    check("follows song changes", s.t === "Next song" && s.imgs === "c2" && s.on, s);
  }
  await p.mouse.move(602, 401);
  await p.waitForTimeout(200);
  check("tiny bump ignored", (await np()).on);
  await p.mouse.move(700, 300);
  await p.waitForTimeout(600);
  {
    const s = await np();
    check("mouse brings Spotify back", !s.on && s.app === 1 && s.vis === "visible" && s.view === 0, s);
  }
  await p.keyboard.down("Alt");
  for (let i = 0; i < 6; i++) {
    await p.keyboard.down("n");
    await p.waitForTimeout(60);
  }
  await p.keyboard.up("n");
  await p.keyboard.up("Alt");
  await p.waitForTimeout(1500);
  check("Alt+N starts at once, even held", (await np()).on);
  await p.keyboard.press("Alt+s");
  await p.waitForTimeout(400);
  check(
    "Alt+S ends it and opens the panel",
    !(await np()).on && !(await p.evaluate(() => document.getElementById("theme-settings").hidden)),
  );
  await p.keyboard.press("Escape");
  await p.keyboard.press("Alt+n");
  await p.waitForTimeout(1600);
  const cat = () =>
    p.evaluate(() => {
      const e = document.getElementById("cat"),
        r = e.getBoundingClientRect(),
        c = document.querySelector("#now-playing .art").getBoundingClientRect();
      const frame = e.style.backgroundPosition
        .split(" ")
        .map((v) => Math.round(-parseFloat(v) / r.width))
        .join();
      return {
        asleep: ["2,0", "2,1"].includes(frame),
        onCover: Math.abs(r.top + (r.height * 30) / 32 - c.top) < 3 && r.left >= c.left - 1 && r.right <= c.right + 1,
      };
    });
  const seen = [];
  for (let i = 0; i < 40; i++) {
    seen.push(await cat());
    await p.waitForTimeout(200);
  }
  check(
    "the cat sleeps on the cover the whole time",
    seen.every((c) => c.asleep && c.onCover),
    seen.find((c) => !c.asleep || !c.onCover),
  );
  await p.keyboard.press("x");
  check("key ends it", !(await np()).on);
  await p.waitForTimeout(2500);
  check(
    "and the cat is up again",
    !(await cat()).asleep &&
      (await p.evaluate(
        () => !document.documentElement.classList.contains("cat-naps") && !/catRuns/.test(localStorage.themeSettings || ""),
      )),
  );
  await b.close();
  site.close();
  finish();
})();
