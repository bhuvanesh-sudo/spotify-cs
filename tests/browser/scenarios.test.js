// Things that only go wrong in unusual circumstances: songs changing while minimised, skipping fast, songs without a
// cover, clicks where something else lies on top, coming back to the window.
const { spotifyCss, themeCss, extension, launch, serve, check, pageError, finish } = require("./setup");

const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c}"/></svg>`;
const COLOURS = { red: "#d01010", green: "#10b010", blue: "#1030d0", gold: "#d0a010" };
const html = (
  scripts,
) => `<!doctype html><html class="encore-dark-theme"><head><style>${spotifyCss()}</style><style>${themeCss()}</style></head><body style="margin:0">
  <div id="main" style="height:100vh"><div data-testid="grid" style="height:80%"><div id="nav" style="grid-area:global-nav;height:64px"><button data-testid="home-button">h</button><div role="search"><input></div></div>
  <div id="main-view" style="height:100%"><main><section data-testid="home-page"><h1>Home</h1></section></main></div></div>
  <aside data-testid="now-playing-bar" style="position:fixed;left:8px;right:8px;bottom:8px;height:72px"><div id="widget"><div id="small"></div>
  <div data-testid="now-playing-widget-v2"><a data-testid="context-item-link" href="/album/x">Title</a></div></div>
  <div data-testid="playback-position">0:01</div><div data-testid="playback-progressbar" style="height:12px;width:400px"></div></aside></div>
  <script>
    // covers in one colour, slow ones on demand
    window.song = (colour, title = colour) => {
      small.innerHTML = colour ? '<img data-testid="cover-art-image" width="48" height="48" src="/' + colour + '">' : "";
      document.querySelector('[data-testid="context-item-link"]').textContent = title;
    };
    song("red");
    // minimised: the page counts as hidden and draws no frames
    const frames = window.requestAnimationFrame.bind(window);
    let waiting = [], hidden = false;
    window.requestAnimationFrame = f => (hidden ? waiting.push(f) : frames(f));
    Object.defineProperty(document, "hidden", { get: () => hidden });
    Object.defineProperty(document, "visibilityState", { get: () => (hidden ? "hidden" : "visible") });
    window.minimise = v => {
      hidden = v;
      document.dispatchEvent(new Event("visibilitychange"));
      if (!v) for (const f of waiting.splice(0)) frames(f);
    };
  </script>
  ${scripts.map((f) => `<script src="/${f}.js"></script>`).join("")}</body></html>`;

(async () => {
  const b = await launch();
  const files = {
    "/": ["text/html", html(["accent", "header", "nowplaying", "settings"])],
    "/full": ["text/html", html(["accent", "fullscreen", "settings"])],
    "/bar": ["text/html", html(["settings", "topbar"])],
  };
  for (const [n, c] of Object.entries(COLOURS)) files["/" + n] = ["image/svg+xml", svg(c)];
  const site = await serve(files);
  const open = async (path = "", before) => {
    const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
    p.on("pageerror", pageError);
    if (before) await before(p);
    await p.goto(site.url + path);
    await p.waitForTimeout(1500);
    return p;
  };
  // the strongest colour of the backdrop that shows, and of the accent
  const colours = (p) =>
    p.evaluate(async () => {
      const on = document.querySelectorAll(".bd.on"),
        x = document.createElement("canvas").getContext("2d");
      const name = (c) => (c[0] > c[1] && c[0] > c[2] ? "red" : c[1] > c[2] ? "green" : "blue");
      const accent = getComputedStyle(document.documentElement)
        .getPropertyValue("--accent")
        .match(/\w\w/g)
        .map((h) => parseInt(h, 16));
      if (on.length !== 1) return { backdrops: on.length, accent: name(accent) };
      const i = new Image();
      i.src = on[0].style.backgroundImage.slice(5, -2);
      await i.decode();
      x.drawImage(i, 0, 0);
      return { backdrops: 1, backdrop: name(x.getImageData(64, 64, 1, 1).data), accent: name(accent) };
    });

  // --- minimised
  for (const songs of [["green"], ["green", "blue"], ["green", "blue", "green"]]) {
    const p = await open();
    await p.evaluate(() => minimise(true));
    for (const s of songs) {
      await p.evaluate((s) => song(s), s);
      await p.waitForTimeout(900);
    }
    await p.evaluate(() => minimise(false));
    await p.waitForTimeout(900);
    const c = await colours(p),
      want = songs.at(-1);
    check(`${songs.length} new song(s) while minimised: backdrop is there and right`, c.backdrop === want && c.accent === want, c);
    await p.close();
  }

  // --- a slow cover, skipped
  {
    const p = await open("", (p) =>
      p.route("**/green", async (r) => {
        await new Promise((d) => setTimeout(d, 1800));
        r.continue().catch(() => {});
      }),
    );
    await p.evaluate(() => song("green"));
    await p.waitForTimeout(600);
    await p.evaluate(() => song("blue"));
    await p.waitForTimeout(2600);
    const c = await colours(p);
    check("skipped a song whose cover loads slowly: colours of the one playing", c.backdrop === "blue" && c.accent === "blue", c);
    await p.close();
  }

  // --- a song without a cover
  {
    const p = await open();
    await p.keyboard.press("Alt+n");
    await p.waitForTimeout(1200);
    const covers = () =>
      p.evaluate(() => [...document.querySelectorAll("#now-playing .art img")].map((i) => i.src.split("/").pop()).join());
    check("now-playing mode shows the cover", (await covers()) === "red", await covers());
    await p.evaluate(() => song(null, "No cover"));
    await p.waitForTimeout(500);
    check("no flash of nothing between two songs", (await covers()) === "red", await covers());
    await p.waitForTimeout(4500);
    check("a song without one: not the last song's", (await covers()) === "", await covers());
    await p.evaluate(() => song("blue"));
    await p.waitForTimeout(2500);
    check("and the next one's is back", (await covers()) === "blue", await covers());
    await p.close();
  }

  // --- clicks where the small cover is, but not on it
  {
    const p = await open(),
      pinned = () => p.evaluate(() => document.body.classList.contains("cover-pinned"));
    const at = await p.evaluate(() => {
      const r = document.querySelector("aside img").getBoundingClientRect();
      return [r.left + 20, r.top + 20];
    });
    await p.keyboard.press("Alt+s");
    await p.waitForTimeout(400);
    await p.mouse.click(...at);
    await p.waitForTimeout(400);
    check(
      "clicking beside the settings closes them, and doesn't pin the cover",
      !(await pinned()) && (await p.evaluate(() => document.querySelector("#theme-settings").hidden)),
      await pinned(),
    );
    if (await pinned()) await p.evaluate(() => document.querySelector("#cover-pop").click());
    if (!(await p.evaluate(() => document.querySelector("#theme-settings").hidden))) await p.keyboard.press("Escape");
    await p.mouse.move(at[0], at[1]);
    await p.keyboard.press("Alt+n");
    await p.waitForTimeout(1500);
    await p.mouse.click(...at);
    await p.waitForTimeout(400);
    check("a click to leave now-playing mode doesn't pin it", !(await pinned()));
    if (await pinned()) await p.evaluate(() => document.querySelector("#cover-pop").click());
    await p.waitForTimeout(400);
    await p.mouse.click(...at);
    check("a click on it does", await pinned());
    await p.close();
  }

  // --- the window comes back
  {
    const p = await open("", (p) =>
      p.addInitScript(() => {
        const now = performance.now.bind(performance);
        window.skip = 0;
        performance.now = () => now() + window.skip;
        localStorage.setItem("themeSettings", '{"idle":true}');
        setInterval(() => {
          const e = document.querySelector('[data-testid="playback-position"]');
          if (e) e.textContent = Math.random();
        }, 300);
      }),
    );
    const np = () => p.evaluate(() => document.documentElement.classList.contains("np"));
    await p.evaluate(() => {
      minimise(true);
      window.skip += 5 * 60000;
    });
    await p.waitForTimeout(1300);
    await p.evaluate(() => minimise(false));
    await p.waitForTimeout(2500);
    check("restoring the window doesn't start now-playing mode at once", !(await np()));
    await p.evaluate(() => {
      window.skip += 61000;
    });
    await p.waitForTimeout(2500);
    check("it still starts after the wait", await np());
    await p.close();
  }

  // --- pages
  {
    const p = await open();
    await p.evaluate(() => {
      window.fades = 0;
      const main = document.querySelector("main"),
        animate = main.animate;
      main.animate = function (...a) {
        fades++;
        return animate.apply(this, a);
      };
    });
    const go = (f) => p.evaluate(`(${f})()`);
    const visit = (path) =>
      p.evaluate((u) => {
        // the address bar never changes in Spotify: its router keeps the page's address, handed down through React
        const router = (window.router ||= { location: {} });
        document.getElementById("main-view").__reactFiber$x = {
          memoizedProps: {},
          return: { memoizedProps: { value: { navigator: router } }, return: null },
        };
        router.location = { pathname: u };
      }, path);
    await visit("/genre/x");
    await go(() => {
      history.pushState(null, "", "/genre/x");
      document.querySelector("main").innerHTML = '<section data-testid="genre-page"></section>';
    });
    await p.waitForTimeout(700);
    await go(() => {
      document.querySelector("section").innerHTML = "<h1>Low Profile</h1><p>text</p>";
    });
    await p.waitForTimeout(900);
    check("a page whose title loads late fades in once", (await p.evaluate(() => fades)) === 1, await p.evaluate(() => fades));
    check(
      "a title with Profile in it doesn't make it a profile page",
      !(await p.evaluate(() => document.documentElement.classList.contains("is-profile"))),
    );
    await go(() => {
      history.pushState(null, "", "/genre/y");
      document.querySelector("section").innerHTML = "<h1>Another</h1>";
    });
    await p.waitForTimeout(900);
    check("the next page fades in as well", (await p.evaluate(() => fades)) === 2, await p.evaluate(() => fades));
    for (const path of ["/user/abc", "/id/abc/username/x"]) {
      await visit(path);
      await p.waitForTimeout(900);
      check(
        `${path.split("/")[1]} address: profile page`,
        await p.evaluate(() => document.documentElement.classList.contains("is-profile")),
      );
    }
    await p.close();
  }

  // --- the top bar, opened from the keyboard before the mouse was ever over the window
  {
    const p = await open("bar", (p) => p.addInitScript(() => addEventListener("mousemove", (e) => e.stopImmediatePropagation(), true))),
      shown = () => p.evaluate(() => document.documentElement.classList.contains("nav-show"));
    check("bar hidden", (await p.evaluate(() => document.documentElement.classList.contains("nav-hide"))) && !(await shown()));
    await p.evaluate(() => document.querySelector("#nav input").focus());
    await p.waitForTimeout(400);
    check("comes down with the cursor in the search box", await shown());
    await p.evaluate(() => document.activeElement.blur());
    await p.waitForTimeout(800);
    check("and goes when it leaves", !(await shown()));
    await p.close();
  }
  await b.close();
  site.close();
  finish();
})();
