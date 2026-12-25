// The fullscreen button: the window changes size while the view opens or closes, so the browser drops Spotify's own
// animation. The cover still has to travel from one place to the other. Also the colours of songs under the mouse.
const { launch, spotifyCss, themeCss, check, pageError, finish } = require("./setup");
const { openPlayer } = require("./player");

const SMALL = { width: 1300, height: 760 },
  FULL = { width: 1600, height: 900 };

// what the button does: asks for fullscreen, and a moment later changes the view, animated
const press = async (p, open, { settle = 80, resize = true } = {}) => {
  await p.evaluate((open) => {
    window.track = [];
    window.tracking = true;
    const step = () => {
      if (!tracking) return;
      const seen = [...document.querySelectorAll("#cover-flight, #full-cover .art, #npv img, #thumb")].filter((e) => {
        for (let o = e; o; o = o.parentElement) if (+getComputedStyle(o).opacity < 0.05) return false;
        return e.checkVisibility({ visibilityProperty: true });
      });
      track.push(
        seen.map((e) => {
          const r = e.getBoundingClientRect();
          return [e.id || e.className || "npv", Math.round(r.left), Math.round(r.top), Math.round(r.width)];
        }),
      );
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    document.querySelector("[data-testid=fullscreen-mode-button]").onclick = () =>
      setTimeout(() => {
        const h = document.documentElement,
          n = "cinema-npv",
          to = open ? "enter" : "exit";
        h.setAttribute("data-transition", n);
        const v = document.startViewTransition(() => {
          h.setAttribute(`data-${n}-during${to}`, "");
          S.open = open;
          render();
          document.getElementById("npv").style.display = open || window.queue ? "none" : "";
        });
        v.ready.catch(() => {});
        v.finished.finally(() => {
          h.removeAttribute("data-transition");
          h.removeAttribute(`data-${n}-during${to}`);
          window.done = true;
        });
      }, 1);
    document.querySelector("[data-testid=fullscreen-mode-button]").click();
  }, open);
  await p.waitForTimeout(settle);
  if (resize) {
    await p.setViewportSize(open ? FULL : SMALL);
    await p.evaluate(() => document.dispatchEvent(new Event("fullscreenchange")));
  }
  await p.waitForTimeout(650);
  const settled = await p.evaluate(() => {
    const r = document.querySelector("#full-cover .art").getBoundingClientRect();
    return [r.left, r.top, r.width].map(Math.round);
  });
  await p.waitForTimeout(650);
  const r = await p.evaluate(() => {
    tracking = false;
    const at = (s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return [r.left, r.top, r.width].map(Math.round);
    };
    return {
      track,
      large: at("#full-cover .art"),
      small: at("#npv img"),
      left: document.querySelectorAll("#cover-flight").length,
      cls: document.documentElement.className,
      done: window.done,
    };
  });
  return { ...r, settled };
};
// the travelling cover's way: biggest step between two frames and where it began and ended
const way = (t) => {
  const f = t.track.map((s) => s.find((e) => e[0] === "cover-flight")?.slice(1)).filter(Boolean);
  const steps = f.slice(1).map((r, i) => Math.hypot(r[0] - f[i][0], r[1] - f[i][1]));
  return { n: f.length, first: f[0], last: f.at(-1), moved: new Set(f.map(String)).size, step: Math.round(Math.max(0, ...steps)) };
};
const near = (a, b, d = 12) => !!a && a.every((v, i) => Math.abs(v - b[i]) <= d);

(async () => {
  const b = await launch();
  for (const mode of ["artwork", "lyrics"]) {
    const p = await openPlayer(b, { cls: "bd-on nav-hide", size: SMALL });
    await p.evaluate((m) => {
      S.mode = m;
      try {
        localStorage.setItem("fullscreenLyrics", "1");
      } catch {}
      const d = document.createElement("div"),
        k = document.createElement("button");
      d.id = "npv";
      d.setAttribute("data-npv-root", "");
      d.style.cssText = "position:fixed;right:20px;top:120px;width:260px;height:260px";
      d.innerHTML = `<div data-testid="cover-art-slot"><img class="jJ2WrAc0zo7qrUl1gywD" style="display:block;width:260px;height:260px" src="${document.querySelector("[data-testid=cover-art-image]").src}"></div>`;
      k.dataset.testid = "fullscreen-mode-button";
      document.getElementById("main").append(d, k);
    }, mode);
    await p.waitForTimeout(900);
    const start = await p.evaluate(() => {
      const r = document.querySelector("#npv img").getBoundingClientRect();
      return [r.left, r.top, r.width].map(Math.round);
    });

    let r = await press(p, true),
      w = way(r);
    check(`${mode}, entering: the cover leaves from the panel`, near(w.first, start), [w.first, start]);
    check(`${mode}, entering: and arrives at its place in the resized window`, near(w.last, r.large), [w.last, r.large]);
    const tops = await p.evaluate(() => document.querySelector("[data-full]").getAnimations().length);
    check(`${mode}, entering: the view itself doesn't slide afterwards`, !tops && near(r.settled, r.large, 1), [tops, r.settled, r.large]);
    check(`${mode}, entering: in many small steps`, w.moved > 8, w);
    check(
      `${mode}, entering: one cover at a time, and never none`,
      r.track.slice(4).every((s) => s.filter((e) => e[0] !== "thumb").length === 1),
      r.track
        .slice(4)
        .filter((s) => s.filter((e) => e[0] !== "thumb").length !== 1)
        .slice(0, 3),
    );
    check(`${mode}, entering: nothing left behind`, !r.left && !/full-fly/.test(r.cls) && r.done, r.cls);

    r = await press(p, false);
    w = way(r);
    check(`${mode}, leaving: back into the panel`, near(w.last, r.small) && w.moved > 8, [w, r.small]);
    check(
      `${mode}, leaving: one cover at a time`,
      r.track.every((s) => s.filter((e) => e[0] !== "thumb").length <= 1),
      r.track.filter((s) => s.filter((e) => e[0] !== "thumb").length > 1).slice(0, 2),
    );
    check(`${mode}, leaving: nothing left behind`, !r.left && !/full-fly/.test(r.cls), r.cls);

    // and what's really drawn: the panel also keeps the last cover behind its picture
    await press(p, true);
    const [x, y] = [start[0] + 220, start[1] + 20];
    const drawn = async () => {
      const shot = (await p.screenshot()).toString("base64");
      return p.evaluate(
        async ([d, x, y]) => {
          const i = new Image(),
            c = document.createElement("canvas").getContext("2d");
          i.src = "data:image/png;base64," + d;
          await i.decode();
          c.drawImage(i, -x, -y);
          return c.getImageData(0, 0, 1, 1).data[0];
        },
        [shot, x, y],
      );
    };
    await p.setViewportSize(SMALL);
    const leaving = press(p, false, { resize: false }); // stays put for half a second
    await p.waitForTimeout(100);
    const during = await drawn();
    await leaving;
    const after = await drawn();
    check(`${mode}, leaving: the panel's cover isn't drawn until the other one lands on it`, during < 120 && after > 150, [during, after]);

    if (mode === "artwork") {
      // the queue is open instead: from the small cover in the player bar
      await p.evaluate(() => {
        window.queue = true;
        S.mode = "artwork"; // the first time it switched to lyrics
        document.getElementById("npv").style.display = "none";
      });
      const bar = await p.evaluate(() => {
        const r = document.querySelector("aside [data-testid=cover-art-image]").getBoundingClientRect();
        return [r.left, r.top, r.width].map(Math.round);
      });
      r = await press(p, true);
      w = way(r);
      check("queue open: from the player bar", near(w.first, bar) && near(w.last, r.large), [w, bar, r.large]);
      await press(p, false);
      await p.evaluate(() => {
        window.queue = false;
        document.getElementById("npv").style.display = "";
      });
      // the window doesn't change size, or takes its time
      r = await press(p, true, { resize: false });
      w = way(r);
      check("no change of size: arrives all the same", near(w.last, r.large) && !r.left, [w, r.large]);
      // pressed again halfway
      await press(p, false);
      await p.evaluate(() => (tracking = false));
      press(p, true).catch(() => {});
      await p.waitForTimeout(350);
      r = await press(p, false);
      check("pressed again halfway: nothing left behind", !r.left && !/full-(fly|view)/.test(r.cls), [r.left, r.cls]);
      // switched off: Spotify's own
      await p.waitForTimeout(1200);
      await p.evaluate(() => document.documentElement.classList.add("no-full"));
      r = await press(p, true);
      check("fullscreen look off: no flying cover", !way(r).n, way(r));
    }
    await p.close();
  }

  // --- songs in a list: under the mouse, clicked, and both
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on("pageerror", pageError);
  const row = (i) =>
    `<div role="row" aria-selected="false"><div data-testid="tracklist-row" class="xwwlUJUZLpjPnZByq04Y" style="--row-height:56px">${i}</div></div>`;
  await p.setContent(
    `<!doctype html><html class="encore-dark-theme bd-on"><style>${spotifyCss()}</style><style>${themeCss()}</style><body style="margin:0"><div id="main-view"><div aria-colcount="5">${[0, 1, 2, 3].map(row).join("")}</div></div></body></html>`,
  );
  const colour = (i) =>
    p.evaluate((i) => {
      const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      c.fillStyle = getComputedStyle(document.querySelectorAll("[data-testid=tracklist-row]")[i]).backgroundColor;
      c.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data;
      return { a: a / 255, green: g > r + 20 && g > b + 20 };
    }, i);
  const y = (i) => 30 + i * 58;
  await p.mouse.move(300, y(1));
  await p.waitForTimeout(400);
  const hover = await colour(1);
  await p.evaluate(() => {
    const e = document.querySelectorAll("[role=row]")[1];
    e.setAttribute("aria-selected", "true");
    e.firstChild.classList.add("cBaCr8a86htxgcL815Aw");
  });
  await p.waitForTimeout(400);
  const clicked = await colour(1);
  check("a clicked song shows it while the mouse is still on it", clicked.a > hover.a + 0.08, [hover, clicked]);
  await p.mouse.move(300, 600);
  await p.waitForTimeout(400);
  const left = await colour(1);
  check("and hardly changes when the mouse leaves", left.green && Math.abs(left.a - clicked.a) < 0.1 && left.a > hover.a + 0.03, [
    clicked,
    left,
  ]);
  await p.mouse.move(300, y(2));
  await p.waitForTimeout(400);
  await p.mouse.move(300, y(3));
  const fading = await p.evaluate(() => document.querySelectorAll("[data-testid=tracklist-row]")[2].getAnimations().length);
  check("the colour fades instead of blinking off", fading === 1, fading);
  await b.close();
  finish();
})();
