// Keys for home, search, profile and settings, with both kinds of profile address.
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch();
  for (const profile of ["/user/abc", "/id/abc/username/x"]) {
    const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
    p.on("pageerror", pageError);
    await p.setContent(
      `<!doctype html><html class="bd-on"><style>${themeCss()}</style><body><div id=main><div id=grid style="display:grid;grid-template:'global-nav' 64px 'main-view' 1fr/1fr;height:100vh"><div style="grid-area:global-nav" id=nv><button data-testid=home-button onclick="L.push('home')">h</button><form role=search><input value=old></form><button data-testid=user-widget-link aria-expanded=false id=u>me</button></div><div id="main-view"><main></main><input id=other></div></div></div></body></html>`,
    );
    await p.evaluate((p) => {
      window.PROFILE = p;
    }, profile);
    await p.evaluate(() => {
      const m = {};
      Object.defineProperty(window, "localStorage", {
        value: {
          getItem: (k) => m[k] ?? null,
          setItem: (k, v) => {
            m[k] = v;
          },
          removeItem: (k) => {
            delete m[k];
          },
        },
      });
      window.L = [];
      window.profile = PROFILE;
      window.maxO = 0;
      window.lag = 60;
      window.ents = [
        ["Account", "https://x"],
        ["Perfil", profile],
        ["Ajustes", "/preferences"],
      ];
      const close = () => {
        u.setAttribute("aria-expanded", "false");
        const r = document.querySelector("[data-tippy-root]");
        setTimeout(() => r?.remove(), 100);
      };
      u.onclick = () => {
        if (u.getAttribute("aria-expanded") === "true") return close();
        u.setAttribute("aria-expanded", "true");
        setTimeout(() => {
          const r = document.createElement("div");
          r.setAttribute("data-tippy-root", "");
          r.innerHTML =
            "<div data-testid=user-widget-menu><ul role=menu>" +
            ents.map(([n, h]) => '<li><a role=menuitem href="' + h + '">' + n + "</a></li>").join("") +
            "</ul></div>";
          r.onclick = (e) => {
            e.preventDefault();
            const a = e.target.closest("a");
            if (a) {
              L.push(a.getAttribute("href"));
              close();
            }
          };
          document.body.append(r);
        }, lag);
      };
      const f = () => {
        const r = document.querySelector("[data-tippy-root]");
        if (r) maxO = Math.max(maxO, +getComputedStyle(r).opacity);
        requestAnimationFrame(f);
      };
      f();
      window.other_ = [];
      addEventListener("keydown", (e) => other_.push(e.code));
    });
    for (const f of ["settings", "shortcuts", "topbar"]) await p.addScriptTag({ content: extension(f) });
    await p.waitForTimeout(1200);
    check("bar hidden at first", await p.evaluate(() => document.documentElement.matches(".nav-hide:not(.nav-show)")));
    const L = async () => p.evaluate(() => L.splice(0).join());
    await p.keyboard.press("Alt+h");
    check("home", (await L()) === "home");
    await p.keyboard.press("Alt+k");
    await p.waitForTimeout(50);
    check(
      "search: cursor in box, bar down, text selected",
      await p.evaluate(
        () =>
          document.activeElement.matches("[role=search] input") &&
          document.documentElement.classList.contains("nav-show") &&
          document.activeElement.selectionEnd === 3,
      ),
    );
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press("Alt+p");
    await p.waitForTimeout(600);
    let v = await L();
    check("profile", v === profile, v);
    await p.keyboard.press("Alt+,");
    await p.waitForTimeout(600);
    v = await L();
    check("settings", v === "/preferences", v);
    check("menu never seen", await p.evaluate(() => maxO === 0), await p.evaluate(() => maxO));
    check(
      "nothing left behind",
      await p.evaluate(
        () =>
          !document.documentElement.classList.contains("menu-jump") &&
          u.getAttribute("aria-expanded") === "false" &&
          !document.querySelector("[data-tippy-root]"),
      ),
    );
    await p.evaluate(() => u.click());
    await p.waitForTimeout(150);
    await p.keyboard.press("Alt+p");
    await p.waitForTimeout(600);
    v = await L();
    check("menu already open", v === profile, v);
    await p.keyboard.press("Alt+p");
    await p.keyboard.press("Alt+p");
    await p.waitForTimeout(700);
    v = await L();
    check("pressed twice quickly", v === profile, v);
    await p.evaluate(() => {
      ents = [["Account", "https://x"]];
    });
    await p.keyboard.press("Alt+p");
    await p.waitForTimeout(1500);
    check(
      "entry missing: menu left open and visible",
      await p.evaluate(() => getComputedStyle(document.querySelector("[data-tippy-root]")).opacity === "1"),
    );
    await p.evaluate(() => u.click());
    await p.waitForTimeout(200);
    await p.evaluate(() => {
      other_.length = 0;
    });
    await p.keyboard.press("Control+Alt+h");
    await p.keyboard.press("Alt+Shift+H");
    await p.keyboard.press("h");
    check(
      "other combinations left to Spotify",
      (await L()) === "" && (await p.evaluate(() => other_.filter((x) => x === "KeyH").length)) === 3,
    );
    await p.keyboard.press("Alt+s");
    await p.waitForTimeout(100);
    await p.keyboard.press("Alt+h");
    check("not while theme settings are open", (await L()) === "");
    await p.keyboard.press("Escape");
    await p.close();
  }
  // fullscreen, with a button that works like Spotify's: it goes by what the page says it is at that moment
  {
    const p = await b.newPage({ viewport: { width: 800, height: 500 } });
    p.on("pageerror", pageError);
    await p.setContent('<!doctype html><html><body><button data-testid="fullscreen-mode-button">f</button></body></html>');
    await p.evaluate(() => {
      document.querySelector("button").onclick = () =>
        document.fullscreenElement ? document.exitFullscreen() : document.body.requestFullscreen();
    });
    await p.addScriptTag({ content: extension("shortcuts") });
    const full = () => p.evaluate(() => document.fullscreenElement === document.body);
    const press = async () => {
      await p.keyboard.press("Alt+f");
      await p.waitForTimeout(500);
    };
    await press();
    check("Alt+F: fullscreen", await full());
    await press();
    check("and back", !(await full()));
    await p.evaluate(() =>
      Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => document.documentElement }),
    );
    await press();
    check("also from the idle expanded view", await full());
    await press();
    check("and back from there", !(await full()));
    await p.evaluate(() => document.querySelector("button").remove());
    await press();
    check("no button: nothing happens", !(await full()));
    await p.close();
  }
  await b.close();
  finish();
})();
