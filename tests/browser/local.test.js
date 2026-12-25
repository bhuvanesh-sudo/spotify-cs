// Local files: the title in the player bar isn't marked and the page may show the cover but not read it. In a playlist
// of your own Spotify puts the big cover in a wrapper without a height, which covers that aren't square don't fill.
const http = require("http");
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

const NOTE =
  '<div class="full"><div class="ph" data-testid="cover-art-placeholder"><svg viewBox="0 0 24 24"><circle cx="8" cy="16" r="6" fill="#aaa"/></svg></div></div>';
const html = `<!doctype html><html class="encore-dark-theme"><style>
  .slot { width: 320px; aspect-ratio: 1; border-radius: 8px; overflow: hidden } .full { width: 100%; height: 100%; display: block }
  .big { object-fit: cover; width: 100%; height: 100%; display: block }
  .ph { background: #282828; display: flex; align-items: center; justify-content: center; width: 100%; height: 100% } .ph svg { width: 25%; height: 25% }</style>
  <style>${themeCss()}</style><body style="margin:0"><div id="main" style="height:100vh"><div id="main-view"><main></main></div>
  <aside id="side" style="position:absolute;right:20px;top:20px"><div data-npv-root><div data-testid="cover-art-slot" class="slot"><div class="full"><div class="full"><div data-testid="cover-drop-target" id="in"></div></div></div></div></div></aside>
  <aside data-testid="now-playing-bar" style="position:absolute;left:0;right:0;bottom:0;height:72px"><div data-testid="now-playing-widget-v2" style="display:flex"><div id="small"></div><div id="text"></div></div>
  <div><span data-testid="playback-position">0:01</span></div><div data-testid="playback-progressbar" style="position:absolute;left:300px;top:30px;width:400px;height:12px"></div></aside></div></body></html>`;
// from another address and without permission to read the pixels, like the ones Spotify takes from local files
const COLOURS = { red: "#d01010", green: "#10b010", blue: "#1030d0" };
const picture = (q, s) => {
  const c = COLOURS[q.url.slice(1)];
  if (!c) return ((s.statusCode = 404), s.end());
  s.setHeader("content-type", "image/svg+xml");
  s.end(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><rect width="1280" height="720" fill="${c}"/></svg>`);
};
const listen = (f) =>
  new Promise((r) => {
    const s = http.createServer(f).listen(0, "localhost", () => r(s));
  });

(async () => {
  const files = await listen(picture);
  const page = await listen((q, s) => (q.url === "/" ? (s.setHeader("content-type", "text/html"), s.end(html)) : picture(q, s)));
  const other = `http://localhost:${files.address().port}/`;
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on("pageerror", pageError);
  await p.goto(`http://localhost:${page.address().port}/`);
  await p.evaluate(
    ([other, note]) => {
      // small: cover in the bar, big: cover in the panel, or none
      window.play = (title, small, big, local = true) => {
        const at = local ? other : "/";
        document.getElementById("small").innerHTML = small
          ? `<div class="c"><img data-testid="cover-art-image" width="56" height="56" src="${at + small}"></div>`
          : `<div class="c"><div data-testid="cover-art-placeholder" style="width:56px;height:56px"></div></div>`;
        const name = `<div dir="auto" class="t">${title}</div>`;
        document.getElementById("text").innerHTML =
          (local ? `<span>${name}</span>` : `<a data-testid="context-item-link">${name}</a>`) +
          '<span data-testid="now-playing-widget-v2-byline"><span dir="auto">Someone</span></span>';
        const box = document.getElementById("in");
        box.innerHTML = note;
        if (big)
          setTimeout(() => {
            box.innerHTML = `<div class="full"><img class="big" data-testid="cover-art-image" data-image-status="loading" src="${at + big}"></div>`;
            const i = box.querySelector("img");
            i.onload = () => (i.dataset.imageStatus = "loaded");
          }, 100);
      };
      play("Normal", "red", "red", false);
    },
    [other, NOTE],
  );
  for (const f of ["settings", "accent", "fullscreen", "nowplaying"]) await p.addScriptTag({ content: extension(f) });
  await p.waitForTimeout(2500);

  const look = async () => {
    const shot = (await p.screenshot()).toString("base64");
    return p.evaluate(async (d) => {
      const i = new Image(),
        c = document.createElement("canvas"),
        x = c.getContext("2d");
      i.src = "data:image/png;base64," + d;
      await i.decode();
      c.width = i.width;
      c.height = i.height;
      x.drawImage(i, 0, 0);
      const name = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b) < 6 ? "grey" : r > g && r > b ? "red" : g > b ? "green" : "blue");
      const at = (px, py) => name(x.getImageData(px, py, 1, 1).data);
      const s = document.querySelector(".slot").getBoundingClientRect(),
        y = [0.05, 0.4, 0.6, 0.95].map((k) => s.top + s.height * k);
      return { slot: [...new Set(y.map((v) => at(s.left + s.width * 0.2, v)))].join(), backdrop: at(400, 300) };
    }, shot);
  };
  let s = await look();
  check("an ordinary song: as it was", s.slot === "red" && s.backdrop === "red", s);

  await p.evaluate(() => play("Local", "green", "green"));
  await p.waitForTimeout(3000);
  s = await look();
  check("local song, 16:9 cover: fills the square", s.slot === "green", s);
  check("the backdrop follows, though its picture can't be read", s.backdrop === "green", s);

  await p.evaluate(() => play("Local 2", "blue", null));
  await p.waitForTimeout(3500);
  s = await look();
  check("cover missing in the panel but there in the bar: that one's shown", s.slot === "blue", s);

  await p.evaluate(() => play("No cover", null, null));
  await p.waitForTimeout(3500);
  s = await look();
  check("no cover at all: only the note, nothing of the last song", s.slot === "grey", s);

  // the rest of the theme
  await p.evaluate(() => play("Local 3", "green", "green"));
  await p.waitForTimeout(2500);
  await p.click("#small img");
  await p.waitForTimeout(600);
  const pinned = await p.evaluate(() => ({
    big: document.body.classList.contains("cover-pinned"),
    small: document.querySelector("#small img").checkVisibility(),
    title: document.querySelector(".t").checkVisibility(),
  }));
  check("pinned: the small one goes, the title stays", pinned.big && !pinned.small && pinned.title, pinned);
  await p.click("#cover-pop");
  await p.evaluate(() => navigator.mediaSession && (navigator.mediaSession.metadata = null));
  await p.keyboard.press("Alt+n");
  await p.waitForTimeout(900);
  const np = await p.evaluate(() =>
    [
      document.documentElement.classList.contains("np"),
      document.querySelector("#now-playing .title").textContent,
      document.querySelector("#now-playing .artist").textContent,
    ].join(),
  );
  check("now-playing mode: starts, with title and artist", np === "true,Local 3,Someone", np);
  await p.mouse.move(200, 200);
  await p.mouse.move(260, 240);
  await p.evaluate(() => play("Normal", "red", "red", false));
  await p.waitForTimeout(3000);
  s = await look();
  const accent = await p.evaluate(() => {
    const x = document.createElement("canvas").getContext("2d");
    x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent");
    x.fillRect(0, 0, 1, 1);
    return [...x.getImageData(0, 0, 1, 1).data];
  });
  check("whose accent colour can be read again", accent[0] > accent[1] + 60 && accent[0] > accent[2] + 60, accent);
  check("back to an ordinary song", s.slot === "red" && s.backdrop === "red", s);

  // fullscreen shows the same backdrop
  await p.evaluate(() => {
    play("Local 4", "blue", "blue");
    const d = document.createElement("div");
    d.innerHTML =
      '<div><div role="radiogroup"><button role="radio" value="artwork" aria-checked="true"></button></div></div><div></div><div class="over-cinema-scroll"></div>';
    d.style.cssText = "position:absolute;inset:0;z-index:1";
    document.getElementById("main").append(d);
  });
  await p.waitForTimeout(3000);
  const full = await p.evaluate(() => {
    const e = document.querySelector("[data-full-back]"),
      c = e?.querySelector("canvas");
    return {
      title: document.querySelector("#full-cover .title").textContent,
      look: document.documentElement.classList.contains("full-look"),
      back: !!c && c.width > 0,
      url: e?.style.backgroundImage.length,
    };
  });
  check("fullscreen: title, and the backdrop too", full.look && full.title === "Local 4" && full.back && !full.url, full);
  await b.close();
  files.close();
  page.close();
  finish();
})();
