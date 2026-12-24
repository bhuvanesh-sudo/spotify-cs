// The hidden top bar and Windows' own window buttons.
const { spotifyCss, themeCss, extension, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  p.on("pageerror", pageError);
  await p.setContent(`<!doctype html><html class="encore-dark-theme spotify__container--is-desktop spotify__os--is-windows"><head><style>:root{--panel-gap:8px;--spice-text:#fff}</style><style>${spotifyCss("xpui-snapshot.css")}</style><style>${themeCss()}</style></head><body style="margin:0"><div class="body-drag-top"></div><div id="main" style="height:100vh;color:#fff"><div id="grid" class="LiEjwLua6RNBCvlysAT2" style="box-sizing:border-box">
<div id="nav" class="Ho539Cb0LwVdYEIDfHCW"><button id=home aria-expanded="false">home</button><div class="wPTWE6ubGXmX2aeVyhzW"><div role=search class="oxFroaXCJTMXfoZDaaf1"><input id=q placeholder="search" style="width:100%;height:40px"></div></div><button>avatar</button></div>
<div id="Desktop_LeftSidebar_Id" style="grid-area:left-sidebar;width:200px">library</div><div id="main-view" style="grid-area:main-view"><main>content</main></div><div class="Root__right-sidebar" style="grid-area:right-sidebar;width:200px">right</div><div style="grid-area:now-playing-bar;height:72px">player</div></div></div><script>window.calls=[];window.executeEsperantoCall=r=>{window.seen=r;if(r.request.byteLength<40)return 42;const t=new TextDecoder().decode(r.request);calls.push(t.includes('SetButtons')?(new Uint8Array(r.request).at(-1)==1?'show':'hide'):'height');if(!t.includes('SetButtons')){(window.hs=window.hs||[]).push(new Uint8Array(r.request).at(-1));}window.order=(window.order||[]);order.push(calls.at(-1)==='height'?hs.at(-1):calls.at(-1))};window.rawBridge=window.executeEsperantoCall</script></body></html>`);
  const w = (ms) => p.waitForTimeout(ms);
  await p.addScriptTag({ content: extension("topbar") });
  await w(500);

  // "Spotify" side: built with its own framing, called through the public bridge like the real app
  await p.evaluate(() => {
    const e = new TextEncoder();
    window.fr = (...ps) => {
      const b = new Uint8Array(ps.reduce((n, p) => n + 4 + p.length, 0));
      let o = 0;
      for (const p of ps) {
        new DataView(b.buffer).setInt32(o, p.length);
        b.set(p, o + 4);
        o += 4 + p.length;
      }
      return b.buffer;
    };
    window.spot = (svc, m, pl) =>
      executeEsperantoCall({
        request: fr(e.encode(svc), e.encode(m), new Uint8Array(pl)),
        persistent: false,
        onSuccess() {},
        onFailure() {},
      });
  });
  const UI = "spotify.desktop.update_ui_esperanto.proto.DesktopUpdateUi";
  const last = () => p.evaluate(() => calls.filter((c) => c != "height").at(-1));
  await p.mouse.move(600, 300);
  await w(500);
  await p.evaluate((U) => spot(U, "SetButtonsVisibility", [8, 1]), UI);
  check("Spotify showing the buttons while hidden stays hidden", (await last()) === "hide", await last());
  await p.mouse.move(600, 5);
  await w(400);
  check("hover shows", (await last()) === "show", await last());
  await p.evaluate((U) => spot(U, "SetButtonsVisibility", []), UI);
  check("and stays shown", (await last()) === "show", await last());
  await p.mouse.move(600, 300);
  await w(700);
  check("hides again", (await last()) === "hide", await last());
  await p.evaluate((U) => {
    calls.length = 0;
    window.raw = [];
    spot(U, "UpdateTitlebarHeight", [8, 64]);
  }, UI);
  check("height call kept as one call", (await p.evaluate(() => calls.join())) === "height", await p.evaluate(() => calls));
  check(
    "other calls untouched, result returned",
    await p.evaluate(() => {
      const e = new TextEncoder();
      const rq = fr(e.encode("spotify.player.X"), e.encode("Play"), new Uint8Array([1, 2, 3]));
      const o = { request: rq };
      window.same = null;
      return executeEsperantoCall(o) === 42 && seen === o;
    }),
  );
  await p.evaluate(() => {
    calls.length = 0;
  });
  await p.mouse.click(600, 300);
  await w(1200);
  check("re-asserted within a second", (await last()) === "hide", await last());

  // expanding the library, as in Spotify's own code: the show call comes once the view transition is over,
  // here through a bridge reference taken before the theme's wrapper
  const expand = async (ms) => {
    await p.evaluate(() => {
      calls.length = 0;
    });
    await p.mouse.click(600, 300);
    await p.evaluate(
      ([U, ms]) => {
        const h = document.documentElement,
          e = new TextEncoder();
        h.setAttribute("data-transition", "cinema-library");
        return new Promise((r) =>
          setTimeout(() => {
            h.removeAttribute("data-transition");
            h.setAttribute("data-cinema-library-postEnter", "");
            Promise.resolve().then(() => {
              rawBridge({ request: fr(e.encode(U), e.encode("SetButtonsVisibility"), new Uint8Array([8, 1])) });
              window.t0 = performance.now();
              r();
            });
          }, ms),
        );
      },
      [UI, ms],
    );
  };
  for (const ms of [100, 700, 1500]) {
    await expand(ms);
    await w(120);
    check("library expanded, transition " + ms + "ms: hidden within 120ms", (await last()) === "hide", await p.evaluate(() => calls));
  }
  await p.evaluate((U) => {
    const e = new TextEncoder();
    rawBridge({ request: fr(e.encode(U), e.encode("SetButtonsVisibility"), new Uint8Array([8, 1])) });
  }, UI);
  await w(1200);
  check("shown out of the blue: hidden within a second", (await last()) === "hide", await last());
  await p.evaluate(() => document.documentElement.setAttribute("data-cinema-npv-postEnter", ""));
  await w(1200);
  check("stays hidden in full now-playing view", (await last()) === "hide", await last());
  await p.evaluate(() => document.documentElement.removeAttribute("data-cinema-npv-postEnter"));
  await w(1200);
  check("hidden again after it", (await last()) === "hide", await last());
  await p.mouse.move(600, 5);
  await w(1500);
  check("hover still shows, and it stays", (await last()) === "show", await last());

  // the show call as Spotify makes it: after the view transition, through a bridge the theme can't replace, unless something is fullscreen
  await p.mouse.move(600, 300);
  await w(800);
  await p.evaluate((U) => {
    const h = document.documentElement,
      e = new TextEncoder();
    window.spotifyTransition = async (key, into) => {
      const way = into ? "Enter" : "Exit",
        set = (s) => {
          for (const a of h.getAttributeNames()) if (a.startsWith("data-" + key + "-")) h.removeAttribute(a);
          h.setAttribute(`data-${key}-${s}${way}`, "");
        };
      h.setAttribute("data-transition", key);
      set("pre");
      await document.startViewTransition(() => set("during")).finished;
      h.removeAttribute("data-transition");
      set("post");
      await 0;
      if (!document.fullscreenElement) rawBridge({ request: fr(e.encode(U), e.encode("SetButtonsVisibility"), new Uint8Array([8, 1])) });
    };
  }, UI);
  const tr = async (k, into, wait = 900) => {
    await p.evaluate(() => {
      calls.length = 0;
    });
    await p.evaluate(([k, i]) => spotifyTransition(k, i), [k, into]);
    await w(wait);
    return p.evaluate(() => calls);
  };
  let c = await tr("cinema-library", true);
  check("real library expand: never shown", !c.includes("show") && c.length > 0, c);
  c = await tr("cinema-library", false);
  check("real library collapse: never shown", !c.includes("show") && c.length > 0, c);
  c = await tr("cinema-npv", true);
  check("full now-playing view: never shown", !c.includes("show") && c.at(-1) !== "show", c);
  c = await tr("cinema-npv", false);
  check("closing it: hidden, never re-shown", !c.includes("show") && c.at(-1) === "hide", c);
  await p.mouse.move(600, 5);
  await w(400);
  c = await tr("cinema-library", true);
  check("expand while the bar is open: shown", c.at(-1) === "show", c);
  check(
    "fullscreenElement back to normal",
    await p.evaluate(() => document.fullscreenElement === null && !Object.hasOwn(document, "fullscreenElement")),
  );

  const H = () => p.evaluate(() => hs.at(-1));
  await p.mouse.move(600, 300);
  await w(1500);
  check("hidden: title bar 1px", ((await H()) ?? 1) === 1, await H());
  await p.evaluate(() => {
    order.length = 0;
  });
  await p.mouse.move(600, 5);
  await w(400);
  let od = await p.evaluate(() => order);
  check("hover: 40px, set before the buttons show", (await H()) === 40 && od.indexOf(40) < od.indexOf("show") && od.includes(40), od);
  await p.evaluate(() => {
    order.length = 0;
  });
  await p.mouse.move(600, 300);
  await w(1500);
  od = await p.evaluate(() => order);
  check("leave: hidden first, then 1px", (await H()) === 1 && od.indexOf("hide") < od.indexOf(1) && od.includes(1), od);
  await p.evaluate(() => {
    hs.length = 0;
  });
  await w(3500);
  check("no repeated height calls while idle", (await p.evaluate(() => hs.length)) === 0, await p.evaluate(() => hs));
  await tr("cinema-npv", true);
  await w(1200);
  check("full now-playing view: 1px", ((await H()) ?? 1) === 1, await H());
  await tr("cinema-npv", false);
  await w(1200);
  check("after it: 1px", ((await H()) ?? 1) === 1, await H());
  await p.evaluate(() => {
    document.documentElement.classList.add("show-topbar");
    dispatchEvent(new CustomEvent("cs:settings", { detail: ["topbar"] }));
  });
  await w(300);
  check("bar always visible: 64px and shown", (await H()) === 64 && (await last()) === "show", [await H(), await last()]);
  await p.evaluate(() => {
    document.documentElement.classList.remove("show-topbar");
    dispatchEvent(new CustomEvent("cs:settings", { detail: ["topbar"] }));
  });
  await w(300);
  check("back: 1px", ((await H()) ?? 1) === 1, await H());

  // waking up from idle in the expanded view, as Spotify does it: the show call is made inside the pointer handler
  // (unless fullscreen), the class goes afterwards. "view-idle" is what fullscreen.js sets while the controls are faded
  await p.mouse.move(600, 300);
  await w(1500);
  const wake = async () => {
    await p.evaluate(() => document.documentElement.classList.add("view-idle"));
    await w(1300);
    return p.evaluate(async (U) => {
      calls.length = 0;
      const e = new TextEncoder();
      if (null === document.fullscreenElement)
        rawBridge({ request: fr(e.encode(U), e.encode("SetButtonsVisibility"), new Uint8Array([8, 1])) });
      await Promise.resolve();
      document.documentElement.classList.remove("view-idle");
      await new Promise((r) => setTimeout(r, 1500));
      return [calls.filter((c) => c !== "height"), document.fullscreenElement === null];
    }, UI);
  };
  c = await wake();
  check("waking from idle: buttons never shown", !c[0].includes("show"), c);
  check("and fullscreen state is back to normal", c[1], c);
  // real fullscreen: kept hidden during it, and hidden at once when leaving
  await p.evaluate(() => {
    calls.length = 0;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => window.FS || null });
    window.FS = document.body;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  await w(1500);
  check("kept hidden during fullscreen", (await last()) === "hide", await p.evaluate(() => calls));
  c = await p.evaluate(async (U) => {
    const e = new TextEncoder();
    calls.length = 0;
    window.FS = null;
    rawBridge({ request: fr(e.encode(U), e.encode("SetButtonsVisibility"), new Uint8Array([8, 1])) });
    document.dispatchEvent(new Event("fullscreenchange"));
    await new Promise((r) => setTimeout(r, 40));
    return calls.filter((c) => c !== "height");
  }, UI);
  check("leaving fullscreen: hidden within 40ms", c.at(-1) === "hide", c);
  await p.evaluate(() => {
    delete document.fullscreenElement;
  });
  await w(300);
  await p.mouse.move(600, 5);
  await w(500);
  check("hover still shows them", (await last()) === "show", await last());
  await b.close();
  finish();
})();
