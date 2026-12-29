// Local files again: without a cover, with one that fails, without an artist, with odd names. Built like Spotify's own
// player bar. The library is full of other covers, which have nothing to do with the song.
const http = require("http");
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

const html = `<!doctype html><html class="encore-dark-theme"><style>
  .slot { width: 320px; aspect-ratio: 1; border-radius: 8px; overflow: hidden } .full { width: 100%; height: 100%; display: block }
  .big { object-fit: cover; width: 100%; height: 100%; display: block } .ph { background: #282828; width: 100%; height: 100% }
  .thumb { position: relative; background: #282828; width: 56px; height: 56px } .thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover }</style>
  <style>${themeCss()}</style><body style="margin:0"><div id="main" style="height:100vh">
  <div id="Desktop_LeftSidebar_Id" style="position:absolute;left:8px;top:20px;width:80px"><div class="thumb"><img data-testid="cover-art-image" src="/yellow"></div></div>
  <div id="main-view"><main></main></div>
  <aside style="position:absolute;right:20px;top:20px"><div data-npv-root><div data-testid="cover-art-slot" class="slot"><div class="full"><div class="full"><div data-testid="cover-drop-target" id="in"></div></div></div></div></div></aside>
  <aside data-testid="now-playing-bar" style="position:absolute;left:0;right:0;bottom:0;height:72px"><div id="widget"></div><span data-testid="playback-position">0:01</span>
  <div style="position:absolute;left:460px;top:30px;width:400px"><div data-testid="playback-progressbar" style="height:12px"></div></div></aside></div></body></html>`;
const COLOURS = { red: "#d01010", green: "#10b010", blue: "#1030d0", yellow: "#c0b000" };
const picture = (q, s) => {
  const name = decodeURIComponent(q.url).match(/red|green|blue|yellow/)?.[0],
    slow = /slow/.test(q.url);
  if (!name) return ((s.statusCode = 404), s.end());
  s.setHeader("content-type", "image/svg+xml");
  s.setHeader("cache-control", "no-store");
  setTimeout(
    () =>
      s.end(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="${COLOURS[name]}"/></svg>`,
      ),
    slow ? 1500 : 0,
  );
};
const listen = (f) =>
  new Promise((r) => {
    const s = http.createServer(f).listen(0, "localhost", () => r(s));
  });

(async () => {
  const files = await listen(picture);
  const page = await listen((q, s) => (q.url === "/" ? (s.setHeader("content-type", "text/html"), s.end(html)) : picture(q, s)));
  const b = await launch();
  const open = async (first, scripts = ["settings", "accent", "fullscreen", "nowplaying", "cattree"]) => {
    const p = await b.newPage({ viewport: { width: 1100, height: 720 } });
    p.on("pageerror", pageError);
    await p.goto(`http://localhost:${page.address().port}/`);
    await p.evaluate(
      ([other, first]) => {
        window.play = ({ title = "Song", artist = "Someone", cover = null, local = true }) => {
          const url = cover && (local ? other : "/") + cover;
          const name = `<div dir="auto" class="t" style="white-space:nowrap">${title}</div>`,
            by = `<div dir="auto">${artist}</div>`;
          document.getElementById("widget").innerHTML =
            `<div data-testid="now-playing-widget-v2" style="display:flex;width:440px"><div data-testid="cover-art-container"><button data-testid="cover-art-button"><div class="thumb"></div></button></div>
          <div><div>${local ? `<span>${name}</span>` : `<a data-testid="context-item-link">${name}</a>`}</div>${artist ? `<span data-testid="now-playing-widget-v2-byline"><span>${local ? by : `<a>${by}</a>`}</span></span>` : ""}</div></div>`;
          // a picture that fails is taken out again
          const add = (to, cls, after) => {
            if (!url) return;
            const i = new Image();
            i.dataset.testid = "cover-art-image";
            i.dataset.imageStatus = "loading";
            i.className = cls;
            i.onload = () => (i.dataset.imageStatus = "loaded");
            i.onerror = after;
            i.src = url;
            to.append(i);
          };
          const thumb = document.querySelector("#widget .thumb");
          add(thumb, "", (e) => e.target.remove());
          const box = document.getElementById("in"),
            none = '<div class="full"><div class="ph" data-testid="cover-art-placeholder"><svg width="80" height="80"></svg></div></div>';
          box.innerHTML = none;
          if (url)
            setTimeout(() => {
              box.innerHTML = '<div class="full"></div>';
              add(box.firstChild, "big", () => (box.innerHTML = none));
            }, 100);
        };
        play(first);
      },
      [`http://localhost:${files.address().port}/`, first],
    );
    for (const f of scripts) await p.addScriptTag({ content: extension(f) });
    await p.waitForTimeout(2200);
    return p;
  };
  const play = (p, s) => p.evaluate((s) => play(s), s);
  const colours = async (p, points) => {
    const shot = (await p.screenshot()).toString("base64");
    return p.evaluate(
      async ([d, points]) => {
        const i = new Image(),
          c = document.createElement("canvas"),
          x = c.getContext("2d");
        i.src = "data:image/png;base64," + d;
        await i.decode();
        c.width = i.width;
        c.height = i.height;
        x.drawImage(i, 0, 0);
        return points.map(([px, py]) => {
          const [r, g, b] = x.getImageData(px, py, 1, 1).data;
          if (Math.max(r, g, b) - Math.min(r, g, b) < 12) return Math.max(r, g, b) < 20 ? "dark" : "grey";
          return r > b + 12 && g > b + 12 ? "yellow" : r > g && r > b ? "red" : g > b ? "green" : "blue";
        });
      },
      [shot, points],
    );
  };
  const BACK = [300, 400],
    SLOT = [800, 60],
    POP = [40, 420];
  const accent = (p) =>
    p.evaluate(() => {
      const x = document.createElement("canvas").getContext("2d");
      x.fillStyle = document.documentElement.style.getPropertyValue("--accent");
      x.fillRect(0, 0, 1, 1);
      const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
      return Math.max(r, g, b) - Math.min(r, g, b) < 30 ? "plain" : [r, g, b].join();
    });

  // --- no cover
  let p = await open({ cover: "red", local: false });
  check("to begin with", (await colours(p, [BACK])).join() === "red", await colours(p, [BACK]));
  await p.click("#widget img");
  await p.waitForTimeout(700);
  check("big cover pinned", (await colours(p, [POP])).join() === "red", await colours(p, [POP]));
  await play(p, { title: "Nothing" });
  await p.waitForTimeout(700);
  check("right after the change nothing blinks", (await colours(p, [BACK])).join() === "red", await colours(p, [BACK]));
  await p.waitForTimeout(3800);
  check(
    "no cover: the backdrop isn't another playlist's, nor the last song's",
    (await colours(p, [BACK])).join() === "dark",
    await colours(p, [BACK]),
  );
  check("no cover: nor is the accent colour", (await accent(p)) === "plain", await accent(p));
  check("no cover, pinned: a note instead of the last song's cover", (await colours(p, [POP])).join() === "grey", await colours(p, [POP]));
  await p.keyboard.press("Alt+n");
  await p.waitForTimeout(1800);
  const art = (id) =>
    p.evaluate((id) => {
      const a = document.querySelector(id + " .art");
      return [a.querySelectorAll("img").length, a.classList.contains("none"), document.querySelector(id + " .title").textContent].join();
    }, id);
  check("no cover, now-playing mode: a note", (await art("#now-playing")) === "0,true,Nothing", await art("#now-playing"));
  await p.mouse.move(200, 200);
  await p.mouse.move(260, 260);
  check("no cover, fullscreen: a note", (await art("#full-cover")) === "0,true,Nothing", await art("#full-cover"));

  // --- the next song, slow: what lies under it may not be from before
  await play(p, { title: "Next", cover: "slow-green" });
  const seen = new Set();
  for (let i = 0; i < 14; i++) {
    seen.add((await colours(p, [SLOT]))[0]);
    await p.waitForTimeout(60);
  }
  check("next song still loading: the panel doesn't go back to an older cover", !seen.has("red"), [...seen]);
  await p.waitForTimeout(5500);
  let c = await colours(p, [BACK, SLOT, POP]);
  check("and then all is right again", c.join() === "green,green,green", c);
  check("in now-playing mode and fullscreen too", (await art("#full-cover")) === "1,false,Next", await art("#full-cover"));

  // --- a cover that fails
  await play(p, { title: "Broken", cover: "broken" });
  await p.waitForTimeout(4500);
  c = await colours(p, [BACK, SLOT, POP]);
  check("cover that fails: like one without", c.join() === "dark,grey,grey", c);
  await play(p, { title: "Fine", cover: "blue" });
  await p.waitForTimeout(3000);
  c = await colours(p, [BACK, SLOT, POP]);
  check("the one after it is fine", c.join() === "blue,blue,blue", c);

  // --- names that end up in an address
  await play(p, { title: `It's "odd" (live)`, cover: `green/It's%20"odd"%20(live)%5C%23%20%26%2B%3A1` });
  await p.waitForTimeout(3000);
  c = await colours(p, [BACK, SLOT, POP]);
  check("quotes and brackets in the name", c.join() === "green,green,green", c);
  await play(p, { title: "Panel only", cover: "red" });
  await p.waitForTimeout(300);
  await p.evaluate(
    () => (document.getElementById("in").innerHTML = '<div class="full"><div class="ph" data-testid="cover-art-placeholder"></div></div>'),
  );
  await p.waitForTimeout(3000);
  c = await colours(p, [SLOT]);
  check("cover only in the bar: shown in the panel", c.join() === "red", c);

  // --- skipping quickly
  for (const cover of ["slow-green", "blue", "slow-red", "blue"]) {
    await play(p, { title: cover, cover });
    await p.waitForTimeout(250);
  }
  await p.waitForTimeout(4000);
  c = await colours(p, [BACK, SLOT, POP]);
  check("skipping quickly: the last one everywhere", c.join() === "blue,blue,blue", c);

  // --- no artist
  await play(p, { title: "Track 01", artist: "", cover: "red" });
  await p.waitForTimeout(700);
  await p.keyboard.press("Alt+n");
  await p.waitForTimeout(900);
  const text = await p.evaluate(() => ["title", "artist"].map((c) => document.querySelector("#now-playing ." + c).textContent).join("|"));
  check("no artist: now-playing mode shows just the title", text === "Track 01|", text);
  await p.close();

  // --- started with one that has none, and backdrop switched while it plays
  p = await open({ title: "First" });
  await p.waitForTimeout(2500);
  check(
    "first song without a cover: no colours from the library",
    (await colours(p, [BACK])).join() === "dark" && (await accent(p)) === "plain",
    [await colours(p, [BACK]), await accent(p)],
  );
  await play(p, { title: "Local", cover: "green" });
  await p.waitForTimeout(2500);
  for (let i = 0; i < 2; i++) {
    await p.keyboard.press("Alt+b");
    await p.waitForTimeout(900);
  }
  check("backdrop off and on", (await colours(p, [BACK])).join() === "green", await colours(p, [BACK]));

  // --- the cat's tree keeps clear of the title, which isn't a link
  const room = async (title, local) => {
    await play(p, { title, local, cover: "green" });
    await p.evaluate(() => {
      if (document.querySelector(".over-cinema-scroll")) return;
      const d = document.createElement("div");
      d.innerHTML =
        '<div><div role="radiogroup"><button role="radio" value="artwork" aria-checked="true"></button></div></div><div></div><div class="over-cinema-scroll"></div>';
      document.getElementById("main").append(d);
    });
    await p.waitForTimeout(1800);
    return p.evaluate(() => {
      const t = document.getElementById("cat-tree"),
        r = t.getBoundingClientRect(),
        s = document.querySelector(".t"),
        e = document.createRange();
      e.selectNodeContents(s);
      return { shown: !t.hidden, clear: t.hidden || r.left > e.getBoundingClientRect().right };
    });
  };
  let r = await room("Short", true);
  check("short title: the tree is there", r.shown && r.clear, r);
  const LONG = "01 - A rather long name of a local file that goes on and on (official audio) [128kbps].mp3";
  for (const cover of ["green", null])
    for (const wide of [false, true]) {
      await room(LONG, true);
      await p.evaluate(
        ([title, cover, wide]) => {
          play({ title, cover });
          // Spotify's title can be as wide as its column
          if (wide) document.querySelector(".t").style.width = "340px";
        },
        [LONG, cover, wide],
      );
      await p.waitForTimeout(3300);
      r = await p.evaluate(() => {
        const t = document.getElementById("cat-tree"),
          w = document.querySelector("[data-room]")?.getBoundingClientRect();
        return { shown: !t.hidden, tree: t.getBoundingClientRect().left, words: w?.right, width: w?.width };
      });
      check(
        `long title, ${cover ? "with" : "without"} a cover${wide ? ", wide column" : ""}: tree stays, title ends before it`,
        r.shown && r.words <= r.tree - 11 && r.width > 90,
        r,
      );
    }
  await p.evaluate(() => play({ title: "Short again", cover: "green" }));
  await p.waitForTimeout(1500);
  r = await p.evaluate(() => [!document.getElementById("cat-tree").hidden, document.querySelectorAll("[data-room]").length]);
  check("short one after it: nothing cut", r.join() === "true,0", r);
  await b.close();
  files.close();
  page.close();
  finish();
})();
