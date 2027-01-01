// The loading page: the cat runs along the line where the progress bar is going to be, until Spotify is there. It may
// never keep anyone out.
const { themeCss, extension, launch, serve, check, pageError, finish } = require("./setup");

const SCRIPTS = ["accent", "cat", "header", "settings", "starting", "topbar"];
const html = `<!doctype html><html><head><style>${themeCss()}</style></head><body style="margin:0">
  ${SCRIPTS.map((f) => `<script src="/${f}.js"></script>`).join("")}
  <script>
    const add = (to, h) => { const d = document.createElement("div"); d.innerHTML = h; to.append(...d.childNodes); };
    // like Spotify: frame, player bar, library, page, pictures
    const steps = {
      main: () => add(document.body, '<div id="main" style="position:relative;height:100vh"><div id="grid" style="position:absolute;inset:10px 8px 88px;display:grid;grid-template-columns:200px 1fr;gap:8px"><div id="Desktop_LeftSidebar_Id"></div><div id="main-view"><main></main></div></div><div id="foot" style="position:absolute;inset:auto 0 0;height:88px"></div></div>'),
      bar: () => add(document.getElementById("foot"), '<aside data-testid="now-playing-bar" style="position:absolute;left:8px;right:8px;bottom:8px;height:72px;background:#0a0b0d"><div data-testid="now-playing-widget-v2"><a data-testid="context-item-link">T</a><img data-testid="cover-art-image" src="/cover" width="40" height="40"></div><span data-testid="playback-position">1:00</span><div data-testid="playback-progressbar" style="position:absolute;left:300px;top:46px;width:400px;height:12px"></div><span data-testid="playback-duration">-3:00</span></aside>'),
      up: () => (document.querySelector("[data-testid=playback-progressbar]").style.top = "20px"),
      down: () => (document.querySelector("[data-testid=playback-progressbar]").style.top = "58px"),
      rest: () => (document.querySelector("[data-testid=playback-progressbar]").style.top = "46px"),
      library: () => add(document.getElementById("Desktop_LeftSidebar_Id"), '<div role="row"><div data-encore-id="listRow">Playlist</div></div>'),
      page: () => add(document.querySelector("main"), '<section data-testid="home-page"><h1>Home</h1><img id="slow" width="100" height="100"></section>'),
      picture: () => (document.getElementById("slow").src = "/cover"),
    };
    const plan = new URLSearchParams(location.hash.slice(1)).get("plan");
    for (const p of (plan || "").split(",").filter(Boolean)) { const [n, t] = p.split(":"); setTimeout(steps[n], +t); }
  </script></body></html>`;
const NORMAL = "main:300,bar:700,library:1100,page:1500,picture:2000";

(async () => {
  const b = await launch();
  const files = {
    "/": ["text/html", html],
    "/cover": [
      "image/svg+xml",
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#c03020"/></svg>',
    ],
  };
  for (const f of SCRIPTS) files[`/${f}.js`] = ["text/javascript", extension(f)];
  const site = await serve(files);
  const c = await b.newContext({ viewport: { width: 1000, height: 700 } });
  const open = async (plan, before) => {
    const p = await c.newPage();
    p.on("pageerror", pageError);
    if (before) await p.addInitScript(before);
    await p.goto(`${site.url}#plan=${plan}`);
    return p;
  };
  const look = (p) =>
    p.evaluate(() => {
      const cat = document.getElementById("cat"),
        line = document.querySelector("#start-line"),
        r = cat.getBoundingClientRect(),
        l = line?.getBoundingClientRect(),
        m = document.getElementById("main");
      return {
        starting: document.documentElement.classList.contains("starting"),
        app: m ? +getComputedStyle(m).opacity : null,
        cat: cat.hidden ? null : Math.round(r.left + r.width / 2),
        feet: Math.round(r.top + (r.height * 30) / 32),
        line: l && [l.left, l.top, l.width].map(Math.round),
        fill: line && Math.round(line.firstElementChild.getBoundingClientRect().right),
        backdrop: !!document.querySelector(".bd.on") && getComputedStyle(document.querySelector(".bd.on")).opacity === "1",
      };
    });

  // --- the first time ever, and then with what it remembers
  let p = await open(NORMAL);
  await p.waitForTimeout(200);
  let s = await look(p);
  check("there before the app is", s.starting && s.app === null && !!s.line, s);
  await p.waitForTimeout(1000);
  s = await look(p);
  check("the app stays out of sight while it's put together", s.starting && s.app === 0, s);
  await p.waitForTimeout(5000);
  s = await look(p);
  check("then it's there, and the line is gone", !s.starting && s.app === 1 && !s.line, s);
  await p.close();

  p = await open(NORMAL);
  await p.waitForTimeout(150);
  s = await look(p);
  check("next time: the backdrop is there from the start", s.backdrop, s);
  check("and the line where the progress bar was", s.line && Math.abs(s.line[0] - 308) <= 1 && Math.abs(s.line[2] - 400) <= 1, s.line);
  // frame by frame until a while after
  const film = await p.evaluate(
    () =>
      new Promise((done) => {
        const out = [],
          end = performance.now() + 6500;
        const step = () => {
          const cat = document.getElementById("cat"),
            r = cat.getBoundingClientRect(),
            line = document.getElementById("start-line"),
            bar = document.querySelector("[data-testid=playback-progressbar]")?.getBoundingClientRect();
          out.push({
            t: performance.now(),
            x: cat.hidden ? null : r.left + r.width / 2,
            y: r.top,
            starting: document.documentElement.classList.contains("starting"),
            fill:
              line && document.documentElement.classList.contains("starting") ? line.firstElementChild.getBoundingClientRect().right : null,
            off: line && bar ? Math.hypot(line.getBoundingClientRect().left - bar.left, line.getBoundingClientRect().top - bar.top) : 0,
            copies: document.querySelectorAll("#cat, .cat-ghost").length,
          });
          performance.now() < end ? requestAnimationFrame(step) : done(out);
        };
        step();
      }),
  );
  const run = film.filter((f) => f.starting && f.x !== null),
    hops = [];
  for (let i = 1, was = null; i < run.length; i++)
    if (run[i].x !== run[i - 1].x) {
      hops.push([run[i].x - run[i - 1].x, was ? run[i].t - was : 0]);
      was = run[i].t;
    }
  const inRun = hops.filter((h) => h[1] > 0 && h[1] < 100),
    mid = (i) => inRun.map((h) => h[i]).sort((a, b) => a - b)[inRun.length >> 1];
  check(
    "the cat runs there, in hops of 14 pixels every 60 to 70ms",
    inRun.length > 12 && Math.abs(mid(0) - 14) < 1 && mid(1) >= 58 && mid(1) <= 72,
    [inRun.length, mid(0), mid(1)],
  );
  check(
    "only forward",
    hops.every((h) => h[0] > 0),
    hops.filter((h) => h[0] <= 0),
  );
  check(
    "the green line ends at the cat",
    run.every((f) => Math.abs(f.fill - f.x) < 3),
    run.find((f) => Math.abs(f.fill - f.x) >= 3),
  );
  const change = film.findIndex((f, i) => i && film[i - 1].starting && !f.starting);
  check("waits for the last picture", change > 0 && film[change].t > 2000, film[change]?.t);
  check(
    "handing over: the cat stays exactly where it is",
    change > 0 && Math.abs(film[change].x - film[change - 1].x) < 1 && Math.abs(film[change].y - film[change - 1].y) < 1,
    change > 0 && [film[change - 1], film[change]],
  );
  const later = film.filter((f, i) => i > change && f.t < film[change].t + 1200);
  check("and sits there while the app comes in", later.length > 20 && later.every((f) => Math.abs(f.x - film[change].x) < 1), later.at(-1));
  check(
    "the line lies exactly on the progress bar",
    film.every((f) => f.off < 1),
    film.find((f) => f.off >= 1),
  );
  check(
    "one cat, and never none once it's there",
    film.every((f) => f.copies === 1) && film.slice(film.findIndex((f) => f.x !== null)).every((f) => f.x !== null),
  );
  await p.close();

  // --- ways out
  p = await open("main:200,bar:400,library:600,page:800"); // a picture that never comes
  await p.waitForTimeout(4800);
  s = await look(p);
  check("a picture that never loads doesn't hold it up for long", !s.starting && s.app === 1, s);
  await p.close();
  p = await open("main:200");
  await p.waitForTimeout(6000);
  check("Spotify slow: still waiting", (await look(p)).starting);
  await p.waitForTimeout(7500);
  s = await look(p);
  check("nothing ever loads: opens anyway", !s.starting && s.app === 1, s);
  await p.close();
  p = await open("main:200,bar:300");
  await p.waitForTimeout(1000);
  await p.mouse.click(500, 300);
  await p.waitForTimeout(1500);
  s = await look(p);
  check("a click opens it right away", !s.starting && s.app === 1, s);
  await p.close();
  p = await open("main:200,bar:300", () => {
    const add = EventTarget.prototype.addEventListener;
    window.setInterval = () => 0;
    void add;
  });
  await p.waitForTimeout(15500);
  s = await look(p);
  check("even with its script stuck, the app comes into view", s.app === 1, s);
  await p.close();

  // --- with the big cover pinned: neither it nor its shadow on the loading page, nor an empty box before it has loaded
  for (const start of [true, false]) {
    p = await open(
      NORMAL,
      `localStorage.setItem("coverPinned", "1"); localStorage.setItem("themeSettings", '{"start":${start}}');
      window.pops = [];
      (function step() {
        const e = document.getElementById("cover-pop");
        if (e) pops.push([document.documentElement.classList.contains("starting"), e.childElementCount, +getComputedStyle(e).opacity]);
        requestAnimationFrame(step);
      })();`,
    );
    await p.waitForTimeout(6500);
    const pops = await p.evaluate(() => pops),
      name = start ? "pinned cover" : "pinned cover, no loading page";
    const early = pops.filter(([starting, images, opacity]) => opacity > 0 && (starting || !images));
    check(`${name}: not even its shadow before it's time`, !early.length, [early.length, early[0]]);
    check(`${name}: there in the end`, pops.at(-1)[1] === 1 && pops.at(-1)[2] === 1, pops.at(-1));
    await p.evaluate(() => localStorage.clear());
    await p.close();
  }

  // --- a cat that was sent to sleep: up for the loading page, and back to sleep after it
  p = await open(NORMAL, () => localStorage.setItem("themeSettings", '{"catRuns":false}'));
  const spots = new Set(),
    poses = new Set();
  for (let i = 0; i < 22; i++) {
    const [x, pose, starting] = await p.evaluate(() => {
      const c = document.getElementById("cat"),
        r = c.getBoundingClientRect(),
        size = parseFloat(c.style.width);
      return [
        c.hidden ? null : Math.round(r.left),
        c.style.backgroundPosition
          .split(" ")
          .map((v) => Math.round(-parseFloat(v) / size))
          .join(),
        document.documentElement.classList.contains("starting"),
      ];
    });
    if (starting && x !== null) {
      spots.add(x);
      poses.add(pose);
    }
    await p.waitForTimeout(90);
  }
  check("sent to sleep earlier: it runs all the same", spots.size > 8 && !poses.has("2,0") && !poses.has("2,1"), [[...spots], [...poses]]);
  await p.waitForTimeout(7000);
  const asleep = await p.evaluate(() => {
    const c = document.getElementById("cat"),
      size = parseFloat(c.style.width);
    return [
      c.style.backgroundPosition
        .split(" ")
        .map((v) => Math.round(-parseFloat(v) / size))
        .join(),
      document.documentElement.classList.contains("cat-naps"),
    ];
  });
  check("and sleeps again once the app is there", ["2,0", "2,1"].includes(asleep[0]) && asleep[1], asleep);
  await p.close();

  // --- the real progress bar jumps up and down while Spotify puts its bar together: the line doesn't
  for (const known of [true, false]) {
    p = await open(
      "main:200,bar:400,up:550,down:750,up:900,rest:1050,library:1300,page:1600,picture:1900",
      known ? "" : "sessionStorage.x || (localStorage.clear(), (sessionStorage.x = 1))",
    );
    const lies = await p.evaluate(
      () =>
        new Promise((done) => {
          const out = [],
            end = performance.now() + 5500;
          const step = () => {
            const l = document.getElementById("start-line")?.getBoundingClientRect(),
              r = document.querySelector("[data-testid=playback-progressbar]")?.getBoundingClientRect();
            if (l) out.push([l.top, r && r.top, document.documentElement.classList.contains("starting")]);
            performance.now() < end ? requestAnimationFrame(step) : done(out);
          };
          step();
        }),
    );
    const moves = lies.filter((l, i) => i && l[0] !== lies[i - 1][0]).length,
      name = known ? "known from last time" : "first time ever";
    check(`${name}: the line ${known ? "stays where it is" : "moves once at most"}`, moves <= (known ? 0 : 1), moves);
    check(`${name}: and ends up on the real one`, Math.abs(lies.at(-1)[0] - lies.at(-1)[1]) < 1, lies.at(-1));
    await p.close();
  }

  // --- Spotify is quick, and the line long: the cat still makes it to the end before anything closes
  for (const hops of ["big", "medium", "tiny"]) {
    p = await open(
      "main:50,bar:100,library:200,page:300,picture:400",
      `localStorage.setItem("themeSettings", '{"catHops":"${hops}"}');
      new MutationObserver((_, o) => {
        if (!document.head) return;
        o.disconnect();
        const s = document.createElement("style");
        s.textContent = "[data-testid=playback-progressbar] { left: 130px !important; width: 740px !important; }";
        document.head.append(s);
      }).observe(document, { childList: true, subtree: true });`,
    );
    const dash = await p.evaluate(
      () =>
        new Promise((done) => {
          const out = [],
            end = performance.now() + 5000;
          const step = () => {
            const r = document.getElementById("cat").getBoundingClientRect(),
              l = document.getElementById("start-line")?.getBoundingClientRect(),
              e = document.querySelector("#start-eyes path");
            out.push({
              t: performance.now(),
              starting: document.documentElement.classList.contains("starting"),
              left: l && r.width ? l.right - r.right : null,
              x: r.left,
              line: l?.left,
              eyes: e?.getBBox().height,
            });
            performance.now() < end ? requestAnimationFrame(step) : done(out);
          };
          step();
        }),
    );
    const on = dash.filter((f) => f.starting && f.left !== null),
      last = on.at(-1),
      smile = on.find((f, i) => f.eyes <= 8 && on.slice(i).every((g) => g.eyes <= 8)),
      steps = on.map((f, i) => (i && on[i - 1].line === f.line ? f.x - on[i - 1].x : 0));
    check(`quick start, ${hops}: the cat is at the end before the eyes close`, smile && Math.abs(smile.left) < 2, [smile, last]);
    check(
      `quick start, ${hops}: only forward, and no leaps`,
      steps.every((d) => d > -1 && d < 60),
      Math.max(...steps),
    );
    check(`quick start, ${hops}: still over soon`, last.t < 3200, last.t);
    await p.evaluate(() => localStorage.clear());
    await p.close();
  }

  // --- the eyes: they follow the cat, close, and only then does the app come in
  p = await open(NORMAL);
  const eyes = await p.evaluate(
    () =>
      new Promise((done) => {
        const out = [],
          end = performance.now() + 6000;
        const step = () => {
          const e = document.getElementById("start-eyes"),
            b = e?.querySelector("path").getBBox(),
            r = e?.getBoundingClientRect();
          out.push({
            t: performance.now(),
            starting: document.documentElement.classList.contains("starting"),
            d: e?.querySelector("path").getAttribute("d"),
            box: b && [b.x, b.y, b.width, b.height],
            mid: r && r.left + r.width / 2,
            px: r && r.width / 38,
          });
          performance.now() < end ? requestAnimationFrame(step) : done(out);
        };
        step();
      }),
  );
  const up = eyes.filter((e) => e.starting && e.box),
    wide = up.filter((e) => e.box[3] === 16);
  check("eyes in the middle, in whole pixels", up.length > 50 && up.every((e) => Math.abs(e.mid - 500) <= 1 && e.px % 1 === 0), up[0]);
  check(
    "they go along with the cat, from left to right",
    wide[0]?.box[0] <= -17 && wide.at(-1)?.box[0] > -14 && wide.every((e, i) => !i || e.box[0] >= wide[i - 1].box[0]),
    [wide[0], wide.at(-1)],
  );
  // the pupil: what's inside the outline, measured from the middle of the left eye
  const pupil = (e) => {
    const cells = [...e.d.matchAll(/M(-?\d+) (-?\d+)h1/g)]
      .map((m) => [+m[1] + 0.5 - e.box[0] - 6, +m[2] + 0.5])
      .filter(([x, y]) => Math.abs(x) < 4 && Math.abs(y) < 5.1);
    return [0, 1].map((i) => cells.reduce((sum, c) => sum + c[i], 0) / cells.length);
  };
  const [from, to] = [pupil(wide[0]), pupil(wide.at(-1))];
  check("the pupils look down at the cat, first to the left and then to the right", from[0] < 0 && to[0] > 1 && from[1] > 1 && to[1] > 1, [
    from,
    to,
  ]);
  check(
    "they blink",
    up.slice(up.indexOf(wide[0]), up.indexOf(wide.at(-1))).some((e) => e.box[3] < 8),
  );
  const smile = up.slice(up.indexOf(wide.at(-1)) + 1).filter((e) => e.box[3] <= 8);
  check(
    "they're closed for a moment before the app comes in",
    smile.length && smile.at(-1) === up.at(-1) && smile.at(-1).t - smile[0].t > 300,
    [smile[0], up.at(-1)],
  );
  check("and gone afterwards", !eyes.at(-1).box && !eyes.at(-1).starting, eyes.at(-1));
  await p.close();
  p = await open(NORMAL, () => localStorage.setItem("themeSettings", '{"startEyes":false}'));
  await p.waitForTimeout(800);
  check("switched off: no eyes, but the loading page", (await look(p)).starting && !(await p.$("#start-eyes")));
  await p.close();

  // --- without the cat, and switched off
  p = await open(NORMAL, () => localStorage.setItem("themeSettings", '{"cat":false}'));
  await p.waitForTimeout(1600);
  s = await look(p);
  check("no cat: the line fills by itself", s.starting && s.fill > s.line[0] + 60, s);
  await p.waitForTimeout(4000);
  check("and opens", (await look(p)).app === 1);
  await p.close();
  p = await open("main:200,bar:300", () => localStorage.setItem("themeSettings", '{"start":false}'));
  await p.waitForTimeout(600);
  s = await look(p);
  check("switched off: no loading page", !s.starting && !s.line && s.app === 1, s);
  await p.close();
  await b.close();
  site.close();
  finish();
})();
