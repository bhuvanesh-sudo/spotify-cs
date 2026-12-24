// The fullscreen / expanded now-playing look, with and without a side panel.
const { extension, launch, check, finish } = require("./setup");
const { openPlayer, B } = require("./player");
(async () => {
  const b = await launch();
  const st = (p) =>
    p.evaluate(() => {
      const c = document.documentElement.classList,
        r = (e) => {
          e = typeof e === "string" ? document.querySelector(e) : e;
          if (!e) return null;
          const x = e.getBoundingClientRect();
          return { l: Math.round(x.left), t: Math.round(x.top), r: Math.round(x.right), b: Math.round(x.bottom) };
        };
      const o = (e) => {
        e = document.querySelector(e);
        if (!e) return null;
        let v = 1;
        for (; e; e = e.parentElement) {
          const s = getComputedStyle(e);
          if (s.visibility === "hidden" || s.display === "none") return 0;
          v *= +s.opacity;
        }
        return +v.toFixed(2);
      };
      return {
        cls: [...c].filter((x) => /^full/.test(x)).join(" "),
        art: r("#full-cover .art"),
        name: r("#full-cover .artist"),
        vis: o("#full-cover"),
        own: o("#own"),
        at: o("#at"),
        cards: o("#cards"),
        bar: r("aside"),
        btns: o("#btns"),
        t0: o("#t0"),
        w: o("#w"),
        prog: o("[data-testid=playback-progressbar]"),
        line: r("[data-testid=lyrics-line].SOT5gG00YqnGQ4uR7PwQ"),
        back: (document.querySelector("[data-full-back]")?.style.backgroundImage || "").length,
        title: document.querySelector("#full-cover .title").textContent,
        mode: S.mode,
        box: r(".WDGCR4wjBcw7jSoDr1ei"),
        imgs: document.querySelectorAll("#full-cover img").length,
      };
    });
  const set = (p, o, w = 900) =>
    p
      .evaluate((o) => {
        Object.assign(S, o);
        render();
      }, o)
      .then(() => p.waitForTimeout(w));
  let p = await openPlayer(b),
    s = await st(p);
  check("closed: nothing", !s.cls && s.vis === 0, s);
  await set(p, { open: true }, 1600);
  s = await st(p);
  check("first opening goes to lyrics by itself", s.mode === "lyrics" && s.cls.includes("full-lyrics"), s);
  check("cover left, lyrics right, no overlap", s.vis === 1 && s.art.r < s.line.l && s.art.l > 20 && s.name.b < s.bar.t, s);
  check("backdrop set", s.back > 500, s.back);
  check("view reaches under the bar", s.box.b >= s.bar.b, s);
  check("bar controls visible", s.btns === 1 && s.w === 1, s);
  await set(p, { amb: true }, 1200);
  s = await st(p);
  check("idle: only the progress line of the bar stays", s.btns === 0 && s.t0 === 0 && s.w === 0 && s.prog === 1 && s.vis === 1, s);
  await set(p, { amb: false }, 1000);
  s = await st(p);
  check("back from idle", s.btns === 1 && s.prog === 1, s);
  await set(p, { lyr: false }, 1300);
  s = await st(p);
  check("no lyrics: cover in the middle, one cover only", Math.abs((s.art.l + s.art.r) / 2 - 800) < 3 && s.own === 0 && s.vis === 1, s);
  check("title fits above the bar", s.name.b < s.bar.t, s);
  check("cards hidden until scrolled", s.cards === 0, s);
  await set(p, { amb: true }, 900);
  s = await st(p);
  check("idle: Spotify's own title hidden", s.at === 0, s);
  await set(p, { amb: false }, 700);
  await p.evaluate(() => (vp.scrollTop = 500));
  await p.waitForTimeout(700);
  s = await st(p);
  check("scrolling: cards show, cover moves away", s.cards === 1 && s.vis === 0, s);
  await p.evaluate(() => (vp.scrollTop = 0));
  await p.waitForTimeout(600);
  s = await st(p);
  check("and back", s.cards === 0 && s.vis === 1 && s.art.t > 0, s);
  await p.evaluate((B) => {
    document.querySelector("[data-testid=cover-art-image]").src = B;
    document.querySelector("[data-testid=context-item-link]").textContent =
      "Second song with a really long title that has to wrap somewhere and then some more words so it gets cut";
    S.lyr = true;
    render();
  }, B);
  await p.waitForTimeout(1800);
  s = await st(p);
  check(
    "song change: title, cover, lyrics again",
    s.title.startsWith("Second") && s.imgs === 1 && s.cls.includes("full-lyrics") && s.name.b < s.bar.t,
    s,
  );
  await p.click("[value=artwork]");
  await p.waitForTimeout(900);
  s = await st(p);
  check("choosing artwork is respected", s.mode === "artwork" && s.cls.includes("full-view") && !s.cls.includes("full-lyrics"), s);
  await p.waitForTimeout(700);
  check("still respected later", (await st(p)).mode === "artwork");
  await p.click("[value=canvas]");
  await p.waitForTimeout(900);
  s = await st(p);
  check("looping video: our cover hidden, video shown", s.vis === 0 && s.own === 1 && s.cls.includes("full-look"), s);
  await set(p, { vid: true });
  s = await st(p);
  check("music video: untouched", s.cls === "full" && s.vis === 0, s);
  await set(p, { vid: false, mode: "artwork" });
  await p.evaluate(() => {
    ti.innerHTML = '<span data-testid="context-item-info-title">Ad</span>';
  });
  await p.waitForTimeout(900);
  s = await st(p);
  check("advert: untouched", s.cls === "full" && s.own === 1, s);
  await p.evaluate(() => {
    ti.innerHTML = '<a data-testid="context-item-link">Third</a>';
  });
  await p.waitForTimeout(900);
  await p.evaluate(() => document.body.classList.add("cover-pinned"));
  check("pinned cover hidden", await p.evaluate(() => getComputedStyle(document.getElementById("cover-pop")).display === "none"));
  await set(p, { full: false }, 900);
  s = await st(p);
  check("expanded in the window: fits", s.vis === 1 && s.name.b < s.bar.t && s.art.t > 70, s);
  await p.evaluate(() => document.documentElement.classList.add("no-full"));
  await p.evaluate(() => dispatchEvent(new CustomEvent("cs:settings", { detail: ["x"] })));
  await p.waitForTimeout(300);
  s = await st(p);
  check("switched off: Spotify's own", !s.cls && s.own === 1 && s.vis === 0, s);
  await p.evaluate(() => document.documentElement.classList.remove("no-full"));
  await set(p, { open: false });
  s = await st(p);
  check(
    "closing: all gone, pinned cover back",
    !s.cls && s.vis === 0 && (await p.evaluate(() => getComputedStyle(document.getElementById("cover-pop")).display !== "none")),
    s,
  );
  p = await openPlayer(b);
  await set(p, { open: true }, 1700);
  await p.evaluate(() => document.documentElement.classList.remove("bd-on"));
  await p.waitForTimeout(1200);
  s = await st(p);
  check("backdrop off: bar solid, view ends above it", s.box.b <= s.bar.t && s.vis === 1, s);

  p = await openPlayer(b);
  await p.evaluate(() => localStorage.setItem("fullscreenLyrics", "1"));
  // Spotify's own opening: attributes, then the view is added inside startViewTransition. Then every frame: does the view reach under the bar, is the bar see-through?
  const fr = await p.evaluate(async () => {
    const h = document.documentElement,
      rec = [];
    h.setAttribute("data-transition", "cinema-npv");
    h.setAttribute("data-cinema-npv-preEnter", "");
    const v = document.startViewTransition(() => {
      h.removeAttribute("data-cinema-npv-preEnter");
      h.setAttribute("data-cinema-npv-duringEnter", "");
      S.open = true;
      S.mode = "lyrics";
      render();
    });
    await v.updateCallbackDone;
    let run = true;
    const f = () => {
      const b = document.querySelector(".WDGCR4wjBcw7jSoDr1ei").getBoundingClientRect(),
        a = document.querySelector("aside");
      rec.push([Math.round(b.bottom - a.getBoundingClientRect().bottom), getComputedStyle(a.parentElement).backgroundColor]);
      if (run) requestAnimationFrame(f);
    };
    f();
    await v.finished;
    h.removeAttribute("data-transition");
    h.removeAttribute("data-cinema-npv-duringEnter");
    h.setAttribute("data-cinema-npv-postEnter", "");
    await new Promise((r) => setTimeout(r, 1200));
    run = false;
    return rec;
  });
  const gap = fr.filter(([d, c]) => d < 0 || c !== "rgba(0, 0, 0, 0)").length;
  check("opening: no black strip in any of " + fr.length + " frames", !gap, [gap, fr[0], fr.at(-1)]);
  s = await p.evaluate(() => {
    const r = (e) => {
      const x = document.querySelector(e).getBoundingClientRect();
      return [x.left, x.top, x.right, x.bottom].map(Math.round);
    };
    return { sync: r("#sync"), bar: r("aside"), line: r("[data-testid=lyrics-line].SOT5gG00YqnGQ4uR7PwQ") };
  });
  check(
    "Sync button above the controls, under the lyrics",
    s.sync[3] < s.bar[1] - 5 && s.sync[0] > s.line[0] && s.sync[2] < s.line[2] + 60,
    s,
  );

  // switching lyrics on and off: measured like React does right after adding them, then watched frame by frame
  p = await openPlayer(b);
  await p.evaluate(() => localStorage.setItem("fullscreenLyrics", "1"));
  await set(p, { open: true, mode: "artwork" }, 1500);
  const sw = await p.evaluate(async () => {
    const out = {};
    for (const m of ["lyrics", "artwork", "lyrics"]) {
      S.mode = m;
      render();
      document.querySelector(".Ii0P5lvVrAzHgsutQTVz") && getComputedStyle(document.querySelector(".Ii0P5lvVrAzHgsutQTVz")).backgroundColor;
      const rec = [],
        t0 = performance.now();
      while (performance.now() - t0 < 1100) {
        await new Promise((r) => requestAnimationFrame(r));
        const l = document.querySelector(".wYWhVPZoG93lR7ogMIug");
        if (!l) continue;
        const o = +getComputedStyle(l).opacity,
          bg = getComputedStyle(l.firstChild).backgroundColor,
          a = document.querySelector("#full-cover .art").getBoundingClientRect().right,
          x = document.querySelector(".SOT5gG00YqnGQ4uR7PwQ").getBoundingClientRect().left;
        rec.push({ t: Math.round(performance.now() - t0), o: +o.toFixed(2), over: Math.round(a - x), bg });
      }
      out[m] = {
        frames: rec.length,
        overlap: rec.filter((r) => r.o > 0.02 && r.over > 0).length,
        block: rec.filter((r) => r.o > 0.02 && r.bg !== "rgba(0, 0, 0, 0)").length,
        end: rec.at(-1),
      };
    }
    return out;
  });
  check(
    "switching lyrics on: no overlap, no coloured block, lyrics there after",
    !sw.lyrics.overlap && !sw.lyrics.block && sw.lyrics.end.o === 1 && !sw.artwork.frames,
    sw,
  );

  // with the hidden top bar
  for (const lk of ["", "no-full"]) {
    p = await openPlayer(b, { cls: lk });
    await p.evaluate(() => {
      localStorage.setItem("fullscreenLyrics", "1");
      nav.innerHTML = "<div role=search><input></div><button>home</button>";
      nav.style.boxSizing = "border-box";
    });
    await p.addScriptTag({ content: extension("topbar") });
    await p.waitForTimeout(1500);
    const q = () =>
      p.evaluate(() => {
        const r = (e) => {
          const x = (typeof e === "string" ? document.querySelector(e) : e).getBoundingClientRect();
          return [Math.round(x.top), Math.round(x.bottom)];
        };
        return {
          hidden: document.documentElement.classList.contains("nav-hide"),
          show: document.documentElement.classList.contains("nav-show"),
          nav: r("#nav"),
          navO: +getComputedStyle(nav).opacity,
          box: r(".WDGCR4wjBcw7jSoDr1ei"),
          own: r("#own"),
          art: r("#full-cover .art"),
          name: r("#full-cover .artist"),
          bar: r("aside"),
          strip: getComputedStyle(document.documentElement).getPropertyValue("--strip"),
        };
      });
    await p.mouse.move(700, 400);
    await set(p, { open: true, full: false, mode: "artwork" }, 1500);
    await set(p, { mode: "artwork" }, 700);
    await p.evaluate(() => document.documentElement.setAttribute("data-cinema-npv-postEnter", ""));
    await p.waitForTimeout(1500);
    let t = await q();
    const nm = lk ? "Spotify's own look: " : "";
    check(
      nm + "expanded: top bar stays hidden, view starts under the strip",
      t.hidden && !t.show && t.navO === 0 && t.box[0] >= 8 && t.box[0] <= 14,
      t,
    );
    check(nm + "picture area starts with it", t.own[0] === t.box[0], t);
    if (!lk) check("cover and title fit", t.art[0] > t.box[0] + 20 && t.name[1] < t.bar[0], t);
    await p.mouse.move(30, 3);
    await p.waitForTimeout(500);
    t = await q();
    check(nm + "hovering the top still brings it down, over the view", t.show && t.navO === 1 && t.box[0] <= 14, t);
    await p.mouse.move(700, 500);
    await p.waitForTimeout(900);
    t = await q();
    check(nm + "and away again", !t.show && t.navO === 0, t);
    await set(p, { amb: true }, 1300);
    check(
      nm + "idle is passed on to the top bar",
      await p.evaluate(
        () => document.documentElement.classList.contains("view-idle") && document.fullscreenElement === document.documentElement,
      ),
    );
    t = await q();
    check(nm + "idle: nothing jumps", t.box[0] >= 8 && t.box[0] <= 14, t);
    await set(p, { amb: false, full: true }, 1300);
    check(
      nm + "and taken back after",
      await p.evaluate(() => !document.documentElement.classList.contains("view-idle") && document.fullscreenElement === null),
    );
    await p.evaluate(() => Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => document.body }));
    await p.mouse.move(700, 300);
    await p.mouse.move(30, 3);
    await p.waitForTimeout(500);
    t = await q();
    check(nm + "real fullscreen: top edge does nothing", !t.show && t.box[0] >= 8 && t.box[0] <= 14, t);
    await p.evaluate(() => {
      delete document.fullscreenElement;
    });
  }
  for (const v of [
    { width: 1100, height: 650 },
    { width: 2743, height: 1541 },
    { width: 800, height: 600 },
  ]) {
    p = await openPlayer(b, { size: v });
    await set(p, { open: true }, 1700);
    s = await st(p);
    check(
      "size " + v.width + "x" + v.height,
      v.width > 900 ? s.art.r < s.line.l && s.name.b < s.bar.t && s.vis === 1 : s.vis === 0 && s.line.l < 200,
      s,
    );
  }
  // an open side panel: a thin line beside the view instead of a black gap, and it ends above the player bar, idle or not
  {
    p = await openPlayer(b, { cls: "bd-on bd-panels nav-hide" });
    await p.evaluate(() => {
      const d = document.createElement("div");
      d.className = "bd on";
      d.style.cssText = "position:fixed;inset:0;z-index:0;background:linear-gradient(#24403a,#471c17)";
      d.style.backgroundImage = "linear-gradient(#24403a,#471c17)";
      if (!document.querySelector(".bd")) document.body.prepend(d);
      document.documentElement.classList.add("bd-panels");
      S.open = true;
      S.amb = true;
      S.mode = "lyrics";
      document.documentElement.setAttribute("data-right-sidebar-open-postEnter", "");
      render();
      const sd = document.createElement("div");
      sd.className = "s8fIIxwITjOk1aFOxhPv Dm_tXf4_OMK2m7UbfxgV i7X8RVjZPy66Kx0dUHIK";
      sd.setAttribute("data-side", "");
      sd.style.width = "360px";
      sd.innerHTML =
        '<div data-panel="over" style="width:100%;height:600px;overflow:hidden"><div>' +
        '<div style="padding:8px 14px;height:42px"><div class="ent" style="width:42px;height:42px;background:#a33;box-shadow:var(--entity-image-box-shadow,0 4px 60px #00000080)"><img data-testid="entity-image" width=42 height=42></div></div>'.repeat(
          12,
        ) +
        "</div></div>";
      slot.append(sd);
    });
    await p.waitForTimeout(1500);

    await p.waitForTimeout(1500);
    const look = () =>
      p.evaluate(() => {
        const f = document.querySelector("[data-full]"),
          s = document.querySelector("[data-full-side]"),
          b = getComputedStyle(s, "::before"),
          r = s.getBoundingClientRect();
        return {
          outline: getComputedStyle(f).outlineStyle,
          gap: b.backgroundColor,
          line: b.borderLeftWidth,
          lineTo: b.content === "none" ? 0 : r.top + parseFloat(b.height),
          view: f.getBoundingClientRect().bottom,
          panel: r.bottom,
          bar: document.querySelector("aside").getBoundingClientRect().top,
          shadow: getComputedStyle(document.querySelector(".ent")).boxShadow,
        };
      });
    let l = await look();
    check("no black gap beside an open panel, just a line", l.outline === "none" && l.gap === "rgba(0, 0, 0, 0)" && l.line === "1px", l);
    check("no shadows around the covers in the queue", l.shadow === "none", l.shadow);
    for (const idle of [1, 0, 1]) {
      await p.evaluate((idle) => {
        S.amb = !!idle;
        render();
        const e = document.querySelector("[data-full-side]");
        e.classList.toggle("i7X8RVjZPy66Kx0dUHIK", !!idle);
        e.classList.toggle("RYHNAc0i4J5hDFQSezrw", !idle);
      }, idle);
      const seen = [];
      for (let k = 0; k < 12; k++) {
        await p.waitForTimeout(100);
        seen.push(await look());
      }
      check(
        (idle ? "idle" : "moving") + ": panel stays above the player bar, line reaches the bottom",
        seen.every((x) => x.panel <= x.bar && Math.abs(x.lineTo - x.view) < 1),
        seen.find((x) => x.panel > x.bar || Math.abs(x.lineTo - x.view) >= 1),
      );
    }
  }
  await b.close();
  finish();
})();
