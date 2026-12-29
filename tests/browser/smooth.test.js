// Going from one view to another, frame by frame: nothing may blink out, pop in or be left behind.
const { launch, serve, spotifyCss, themeCss, check, pageError, finish } = require("./setup");
const { openPlayer } = require("./player");

// what Spotify does to open or close a view: marks <html>, then changes the page inside a view transition
const go = (p, open) =>
  p.evaluate(async (open) => {
    const h = document.documentElement,
      name = "cinema-npv",
      to = open ? "enter" : "exit";
    h.setAttribute("data-transition", name);
    h.removeAttribute(`data-${name}-post${open ? "exit" : "enter"}`);
    h.setAttribute(`data-${name}-pre${to}`, "");
    window.seen = [];
    const v = document.startViewTransition(() => {
      h.removeAttribute(`data-${name}-pre${to}`);
      h.setAttribute(`data-${name}-during${to}`, "");
      S.open = open;
      render();
      document.getElementById("npv").hidden = open;
    });
    let rejected = "";
    v.ready.catch((e) => (rejected = e.message));
    v.finished.finally(() => {
      h.removeAttribute("data-transition");
      h.removeAttribute(`data-${name}-during${to}`);
      h.setAttribute(`data-${name}-post${to}`, "");
    });
    // which pictures the browser moves or fades, from and to where
    await v.ready.catch(() => {});
    const parts = {};
    for (const a of document.getAnimations()) {
      const at = a.effect.pseudoElement?.match(/^::view-transition-(\w+)\((.+)\)$/);
      if (at) (parts[at[2]] ||= {})[at[1]] = a.effect.getKeyframes().map((k) => [k.width, k.transform, k.opacity].join(" "));
    }
    // Spotify's background fades in at the same time: under the cover, not over it
    const layer = (n) => +getComputedStyle(h, `::view-transition-group(${n})`).zIndex || 0;
    const above = !open || layer("cinema-npv-media") > layer("cinema-container-npv");
    await v.finished.catch(() => {});
    const cover = document.getElementById("full-cover"),
      first = getComputedStyle(cover);
    const after = { opacity: first.opacity, visibility: first.visibility };
    return { rejected, parts, after, above };
  }, open);

(async () => {
  const b = await launch();
  for (const mode of ["artwork", "lyrics"]) {
    const p = await openPlayer(b, { cls: "bd-on nav-hide" });
    await p.evaluate((m) => {
      S.mode = m;
      try {
        localStorage.setItem("fullscreenLyrics", "1");
      } catch {}
      // the now-playing panel with its cover, which Spotify gives the same name for the animation as its fullscreen artwork
      const d = document.createElement("div");
      d.id = "npv";
      d.style.cssText = "position:fixed;right:20px;top:120px;width:260px;height:260px";
      d.innerHTML = `<img class="jJ2WrAc0zo7qrUl1gywD" style="width:260px;height:260px" src="${document.querySelector("[data-testid=cover-art-image]").src}">`;
      document.getElementById("main").append(d);
    }, mode);
    await p.waitForTimeout(700);
    for (const open of [true, false, true]) {
      const r = await go(p, open),
        at = `${mode}, ${open ? "opening" : "closing"}`;
      check(`${at}: animation runs`, !r.rejected, r.rejected);
      check(
        `${at}: the cover in the panel turns into the large one`,
        !!r.parts["cinema-npv-media"]?.old && !!r.parts["cinema-npv-media"]?.new,
        Object.keys(r.parts),
      );
      check(`${at}: background stays behind it`, r.above);
      check(`${at}: title fades along`, !!r.parts["full-cover"]?.[open ? "new" : "old"], Object.keys(r.parts));
      check(
        `${at}: nothing left to appear afterwards`,
        open ? r.after.opacity === "1" && r.after.visibility === "visible" : r.after.visibility === "hidden",
        r.after,
      );
      await p.waitForTimeout(600);
    }
    await p.close();
  }

  // --- now-playing mode and back, over the page
  const svg = (c) => [
    "image/svg+xml",
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c}"/></svg>`,
  ];
  const html = `<!doctype html><html class="encore-dark-theme"><head><style>${spotifyCss()}</style><style>${themeCss()}</style></head><body style="margin:0">
    <div id="main" style="height:100vh"><div id="main-view"><main></main></div>
    <aside data-testid="now-playing-bar" style="position:fixed;left:8px;right:8px;bottom:8px;height:72px"><img data-testid="cover-art-image" src="/one" width="48" height="48">
    <div><a data-testid="context-item-link">Title</a></div><div data-testid="playback-progressbar" style="position:absolute;left:300px;top:40px;height:12px;width:400px"></div></aside></div>
    ${["accent", "header", "nowplaying", "settings", "cat"].map((f) => `<script src="/${f}.js"></script>`).join("")}</body></html>`;
  const site = await serve({ "/": ["text/html", html], "/one": svg("#c03020"), "/two": svg("#2050c0") });
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on("pageerror", pageError);
  await p.goto(site.url);
  await p.waitForTimeout(1500);
  // the black edge of the window, sampled in the middle of the left border on every frame
  await p.evaluate(() => {
    window.watch = (f) => {
      const out = [];
      let on = true;
      const step = () => {
        if (!on) return;
        out.push(f());
        requestAnimationFrame(step);
      };
      step();
      return () => {
        on = false;
        return out;
      };
    };
    window.edge = () => {
      const main = +getComputedStyle(document.getElementById("main")).opacity,
        s = getComputedStyle(document.body, "::after");
      const own = s.content === "none" || s.visibility === "hidden" ? 0 : +s.opacity;
      return +(1 - (1 - main) * (1 - own)).toFixed(3);
    };
    window.stop = watch(edge);
  });
  await p.keyboard.press("Alt+n");
  await p.waitForTimeout(2200);
  let low = Math.min(...(await p.evaluate(() => stop())));
  check("entering now-playing mode: the black window edge stays", low > 0.9, low);
  const cat = () =>
    p.evaluate(() => {
      const c = document.getElementById("cat");
      return c.hidden ? 0 : +getComputedStyle(c).opacity;
    });
  await p.waitForTimeout(1200);
  check("the cat is there", (await cat()) === 1, await cat());
  await p.evaluate(() => (window.stop = watch(edge)));
  await p.mouse.move(500, 300);
  await p.mouse.move(540, 330);
  await p.waitForTimeout(1200);
  low = Math.min(...(await p.evaluate(() => stop())));
  check("leaving it: the black window edge stays", low > 0.9, low);

  // no element may go from nothing to fully there within a frame
  await p.waitForTimeout(1500);
  await p.evaluate(
    () =>
      (window.stop = watch(() => {
        const c = document.getElementById("cat");
        return c.hidden ? 0 : +getComputedStyle(c).opacity;
      })),
  );
  await p.keyboard.press("Alt+n");
  await p.waitForTimeout(2500);
  let steps = await p.evaluate(() => stop());
  let jump = Math.max(...steps.slice(1).map((v, i) => v - steps[i]));
  check(
    "the cat fades in on the cover instead of jumping there",
    Math.min(...steps.slice(0, 12)) < 0.2 && jump < 0.6 && steps.at(-1) === 1,
    [jump, steps.slice(0, 5)],
  );

  // the title along with the cover when the song changes
  await p.evaluate(() => {
    document.querySelector("aside img").src = "/two";
    document.querySelector("aside a").textContent = "Another";
    window.stop = watch(() => {
      const t = document.querySelector("#now-playing .title");
      return [t.textContent, +getComputedStyle(t).opacity];
    });
  });
  await p.waitForTimeout(2200);
  steps = (await p.evaluate(() => stop())).filter((s) => s[0] === "Another");
  check("a new title fades in", steps.length > 5 && steps[0][1] < 0.4 && steps.at(-1)[1] === 1, steps[0]);
  await p.mouse.move(300, 300);
  await p.mouse.move(340, 330);
  await p.waitForTimeout(900);

  // --- pages
  await p.evaluate(() => {
    const main = document.querySelector("main");
    main.innerHTML = '<section data-testid="a-page"><h1>One</h1></section>';
    return new Promise((r) => setTimeout(r, 700));
  });
  for (const when of ["task", "frame"]) {
    // a page put in during a frame is drawn in that same frame
    const seen = await p.evaluate(
      (when) =>
        new Promise((done) => {
          const main = document.querySelector("main"),
            out = [];
          const swap = () => {
            main.innerHTML = `<section data-testid="${when}-page"><h1>${when}</h1></section>`;
          };
          const step = () => {
            setTimeout(() => {}, 0);
            out.push(+getComputedStyle(main).opacity);
            if (out.length < 40) requestAnimationFrame(step);
            else done(out);
          };
          if (when === "task") {
            swap();
            requestAnimationFrame(step);
          } else
            requestAnimationFrame(() => {
              swap();
              const c = new MessageChannel();
              c.port1.onmessage = () => {
                out.push(+getComputedStyle(main).opacity);
                requestAnimationFrame(step);
              };
              c.port2.postMessage(0);
            });
        }),
      when,
    );
    check(
      `a new page is there at once (put in during a ${when})`,
      seen.every((o) => o === 1),
      seen.slice(0, 5),
    );
    await p.waitForTimeout(500);
  }
  await b.close();
  site.close();
  finish();
})();
