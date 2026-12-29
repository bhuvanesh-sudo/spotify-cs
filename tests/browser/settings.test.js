// The settings panel: every switch, reset, remembering.
const { spotifyCss, themeCss, launch, serve, check, pageError, finish } = require("./setup");

const html = `<!doctype html><html class="encore-dark-theme spotify__container--is-desktop"><head><style>${["xpui-snapshot", "dwp-top-bar", "dwp-home-header", "1942", "1367", "287"].map((f) => spotifyCss(f + ".css")).join("")}</style><style>:root{--content-spacing:24px;--panel-gap:8px;--spice-text:#fff;--accent:#1db954}${themeCss()}</style></head><body style="margin:0"><div class="body-drag-top"></div><div id="main" style="height:100vh;color:#fff"><div id=grid class="LiEjwLua6RNBCvlysAT2" style="box-sizing:border-box">
<div id=nav class="Ho539Cb0LwVdYEIDfHCW"><button data-testid="home-button">home</button><button id=bBrowse aria-label="Browse">br</button><div role=search><input></div><button id=bWhat aria-label="What’s New">n</button><button id=bFr aria-label="Friend Activity">f</button></div>
<div id=lib style="grid-area:left-sidebar;background:#0a0b0d;width:220px"><div class="encore-dark-theme" id=libin style="background:var(--background-base)">Library</div></div>
<div id="main-view" style="grid-area:main-view;position:relative;overflow:hidden">
<div id=pic class="MlWLm9_5qALi6Ay0_OCr" style="height:200px"><div id=img data-testid="background-image" class="GfTKUTxvt__lBLQKmG9m b7x0AwQ51vLACMAHB71B" style="background-image:url(data:image/gif;base64,R0lGODlhAQABAPAAAP8A/wAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==)"></div><div id=tint class="GfTKUTxvt__lBLQKmG9m venMPE3QitySGonlITLf" style="--background-base:#2030a0;--background-base-70:#2030a0b0"></div></div>
<div style="height:100%;overflow:auto"><main><section data-testid="home-page"><h1>Home</h1><div id=hh class="kMaYBahSBLOnErF7DLR2" style="background-color:#7a0000"></div><button id=bPrev data-testid="watch-feed-entity-button">p</button><section id=sMade aria-label="Made For x">m</section><div id=dBan data-testid="home-banner">ad</div><div class="KVUEWo6P2nuTDO5g_Qar"><div class="c1fjuXENW9S3t_0ok5su"><section data-shelf="carousel" data-shelf-notatedge="true"><div id=car class="sxqYMLW1SHzws64Rf6MA" style="position:relative;height:60px"></div></section></div></div>rows</section></main></div></div>
<div id=rp style="grid-area:right-sidebar;background:#0a0b0d;width:200px">Queue</div>
<aside data-testid="now-playing-bar" style="grid-area:now-playing-bar;height:72px"><img data-testid="cover-art-image" src="/c1" width=48 height=48><div data-testid="playback-progressbar" style="height:12px;width:400px"></div></aside></div></div>
<div class="os-scrollbar os-scrollbar-vertical os-theme-spotify"><div class="os-scrollbar-track"><div id=sbh class="os-scrollbar-handle"></div></div></div>
<script>window.calls=[];window.executeEsperantoCall=r=>{const u=new Uint8Array(r.request),t=new TextDecoder().decode(u);calls.push(t.includes('Titlebar')?'h'+u.at(-1):u.at(-1)===1?'show':'hide')};window.leaked=0;addEventListener('keydown',()=>leaked++);document.addEventListener('keydown',()=>leaked++)</script>
${["accent", "cat", "header", "settings", "topbar"].map((f) => `<script src="/${f}.js"></script>`).join("")}</body></html>`;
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

  // from before some of the switches were removed
  await p.addInitScript(
    () =>
      localStorage.seeded ||
      (localStorage.seeded = localStorage.themeSettings =
        '{"panels":false,"frame":false,"pictures":false,"font":false,"transitions":false}'),
  );
  await p.goto(U);
  await p.waitForTimeout(2200);
  const S = () =>
    p.evaluate(() => {
      const c = (i, ps) => getComputedStyle(document.getElementById(i), ps);
      const vis = (i) => c(i).display !== "none";
      const h = document.documentElement;
      return {
        what: vis("bWhat"),
        friends: vis("bFr"),
        browse: vis("bBrowse"),
        prev: vis("bPrev"),
        made: vis("sMade"),
        ban: vis("dBan"),
        head: c("hh").backgroundColor,
        img: c("img").backgroundImage !== "none",
        tint: c("tint", "::after").backgroundImage !== "none",
        picOn: c("pic").display !== "none",
        frame: getComputedStyle(document.querySelector("#main"), "::before").content,
        edge: c("car", "::before").backgroundImage + c("car", "::after").backgroundImage,
        sb: c("sbh").backgroundColor,
        lib: c("lib").backgroundColor,
        libin: c("libin").backgroundColor,
        rp: c("rp").backgroundColor,
        mv: c("main-view").backgroundColor,
        mvo: c("main-view").opacity,
        cat: getComputedStyle(document.getElementById("cat")).display,
        navHide: h.classList.contains("nav-hide"),
        navY: Math.round(nav.getBoundingClientRect().top),
        acc: h.style.getPropertyValue("--accent"),
        bd: document.querySelectorAll(".bd.on").length,
        bdImg:
          document.querySelector(".bd.on")?.style.backgroundImage.length +
          ":" +
          document.querySelector(".bd.on")?.style.backgroundImage.slice(-60),
        calls: calls.slice(-2).join(),
        ls: localStorage.themeSettings || "",
      };
    });
  const D = await S();
  check(
    "defaults unchanged",
    !D.what &&
      !D.friends &&
      !D.browse &&
      !D.prev &&
      !D.made &&
      !D.ban &&
      D.head === "rgba(0, 0, 0, 0)" &&
      D.img &&
      !D.tint &&
      D.sb === "rgba(0, 0, 0, 0)" &&
      D.cat !== "none" &&
      D.navHide &&
      D.bd === 1 &&
      D.lib === "rgb(10, 11, 13)" &&
      !!D.ls,
    D,
  );
  const hidden = () => p.evaluate(() => document.getElementById("theme-settings").hidden);
  await p.keyboard.press("Alt+s");
  check("Alt+S opens", !(await hidden()));
  await p.evaluate(() => {
    document.querySelector("#theme-settings .box").scrollTop = 9999;
  });
  const box = (n) =>
    p
      .locator("#theme-settings label")
      .filter({ has: p.locator(".name", { hasText: n }) })
      .locator("input");
  const flip = async (n) => {
    await box(n).click();
    await p.waitForTimeout(350);
    return S();
  };
  const one = async (n, f) => {
    const a = await flip(n);
    check(String(n) + " on", f(a, true), a);
    const z = await flip(n);
    check(String(n) + " off again", f(z, false), z);
  };
  await one("What's New", (s, o) => s.what === o && !s.friends);
  await one("Friend Activity", (s, o) => s.friends === o && !s.what);
  await one(/^Browse$/, (s, o) => s.browse === o);
  await one("Track previews", (s, o) => s.prev === o);
  await one("Made For", (s, o) => s.made === o);
  await one("Home banners", (s, o) => s.ban === o);
  await flip("Header colours");
  await p.waitForTimeout(1100);
  {
    const s = await S();
    check("header colours fully back", s.head === "rgb(122, 0, 0)", s);
  }
  await flip("Header colours");
  await one("Header colours", (s, o) => o || (s.head === "rgb(122, 0, 0)") === o);
  await one("Scrollbar", (s, o) => (s.sb !== "rgba(0, 0, 0, 0)") === o);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Alt+s");
  await one("Row edge shadows", (s, o) => s.edge.includes("linear-gradient") && s.edge.includes("rgb(18, 18, 18)") === o);
  {
    await flip(/^Cat$/);
    check("cat off", (await S()).cat === "none");
    await flip(/^Cat$/);
    await p.waitForTimeout(1300);
    check("cat back", (await S()).cat !== "none");
  }
  await one(
    /^Top bar$/,
    (s, o) => s.navHide === !o && (o ? s.navY >= 0 && s.calls === "h64,show" : s.navY < 0 && s.calls.endsWith("hide")),
  );
  // these have no switch: they're always there, whatever an older version of this panel has stored
  {
    const names = await p.locator("#theme-settings .name").allTextContents();
    check("no switches for them", !names.some((n) => /Figtree|transitions|Picture headers|window border|queue panel/.test(n)), names);
    const c = await S();
    check("picture headers", c.picOn && c.img && !c.tint, c);
    check("black window border", c.frame !== "none", c.frame);
    check(
      "queue see-through, library solid",
      c.rp === "rgba(0, 0, 0, 0)" && c.lib === "rgb(10, 11, 13)" && c.libin === "rgb(10, 11, 13)" && c.mvo === "1",
      c,
    );
  }
  {
    const z = await S();
    await box("Backdrop darkness").fill("50");
    await p.waitForTimeout(1500);
    const c = await S();
    check("darkness redraws", c.bdImg !== z.bdImg && c.bd === 1 && c.ls.includes('"dim":50'), c);
  }
  {
    check("accent locked until fixed", await box(/^Accent colour/).isDisabled());
    {
      const g = await flip("Fixed accent");
      check("fixed accent is Spotify green", g.acc === "#1ed760", g);
    }
    await box(/^Accent colour/).fill("#3366ff");
    await p.waitForTimeout(300);
    const c = await S();
    check("fixed accent", c.acc === "#3366ff", c);
  }
  {
    const c = await flip("Blurred backdrop");
    check("backdrop off", c.bd === 0, c);
    check("the queue is solid then", c.rp === "rgb(10, 11, 13)", c.rp);
    check("darkness locked", await box("Backdrop darkness").isDisabled());
    await p.keyboard.press("Alt+b");
    await p.waitForTimeout(900);
    const z = await S();
    check("Alt+B back on, switch follows", z.bd === 1 && (await box("Blurred backdrop").isChecked()), z);
  }
  check(
    "a new page is there at once",
    await p.evaluate(async () => {
      const m = document.querySelector("main");
      m.innerHTML = '<section data-testid="playlist-page" data-test-uri="q"></section>';
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      return m.getAnimations().length === 0;
    }),
  );
  await p.evaluate(() => {
    leaked = 0;
  });
  await p.keyboard.press("Space");
  await p.keyboard.press("Tab");
  check("keys stay in panel", await p.evaluate(() => leaked === 0 && document.activeElement.closest("#theme-settings") !== null));
  await p.keyboard.press("Escape");
  check("Esc closes", await hidden());
  await p.keyboard.press("Alt+s");
  await p.mouse.click(100, 400);
  check("click outside closes", await hidden());
  await p.evaluate(() => {
    leaked = 0;
  });
  await p.keyboard.press("Space");
  check("keys reach Spotify when closed", await p.evaluate(() => leaked > 0));
  await p.reload();
  await p.waitForTimeout(2500);
  {
    const c = await S();
    check("remembered after restart", c.acc === "#3366ff" && c.ls.includes('"dim":50'), c);
  }
  await p.keyboard.press("Alt+s");
  await p.locator("#theme-settings button").click();
  await p.waitForTimeout(1500);
  {
    const c = await S();
    check("reset", c.ls === "{}" && c.acc === D.acc && c.bdImg === D.bdImg, c);
  }
  await p.evaluate(() => {
    localStorage.themeSettings = '{"dim":"x","accent":"red;","cat":3,"nope":1}';
    localStorage.bdOff = "1";
  });
  await p.reload();
  await p.waitForTimeout(2200);
  {
    const c = await S();
    check("bad data ignored, old Alt+B choice kept", c.bd === 0 && c.acc === D.acc && c.cat !== "none", c);
  }
  // what patch.py found missing in this Spotify version
  const missing = () => p.evaluate(() => [...document.querySelectorAll("#theme-settings .missing li")].map((e) => e.textContent));
  check("nothing missing: no list", (await missing()).length === 0 && !(await p.locator("#theme-settings .missing").count()));
  await p.addInitScript(() => {
    window.__THEME_MISSING = ["lyrics card", "<b>shortcuts</b>"];
  });
  await p.reload();
  await p.waitForTimeout(500);
  check("missing features are listed, as plain text", (await missing()).join() === "lyrics card,<b>shortcuts</b>", await missing());
  await b.close();
  site.close();
  finish();
})();
