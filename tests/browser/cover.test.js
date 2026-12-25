// The big cover in the now playing panel: changing songs may not make it blink.
const http = require("http");
const { spotifyCss, themeCss, extension, launch, check, pageError, finish } = require("./setup");

const html = `<!doctype html><html class="encore-dark-theme bd-on bd-panels"><style>${spotifyCss()}</style>
  <style>[data-testid="cover-art-slot"] { width: 300px; height: 300px; overflow: hidden } [data-testid="cover-art-slot"] > div { width: 100%; height: 100% }
  .cover { width: 100%; height: 100%; display: block } [data-testid="cover-art-placeholder"] { width: 100%; height: 100%; background: #282828 }</style>
  <style>${themeCss()}</style><body style="margin:0"><div id="main" style="height:100vh"><aside><div data-npv-root><div data-testid="cover-art-slot"><div id="in"></div></div></div></aside></div></body></html>`;
// covers in one colour each, sent slowly like from the internet
const server = http.createServer((q, s) => {
  if (q.url === "/") return (s.setHeader("content-type", "text/html"), s.end(html));
  const colour = { "/red": "#e00000", "/green": "#00c000", "/blue": "#0000e0" }[q.url];
  if (!colour) return ((s.statusCode = 404), s.end());
  s.setHeader("content-type", "image/svg+xml");
  setTimeout(
    () => s.end(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${colour}"/></svg>`),
    250,
  );
});

server.listen(0, "localhost", async () => {
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 300, height: 300 } });
  p.on("pageerror", pageError);
  await p.goto(`http://localhost:${server.address().port}/`);
  await p.addScriptTag({ content: extension("accent") });
  // what Spotify does: placeholder while it looks the song up, then a new image that says when it has loaded
  await p.evaluate(() => {
    window.play = (src, lookup) => {
      const inside = document.getElementById("in");
      inside.innerHTML = '<div data-testid="cover-art-placeholder"></div>';
      if (src)
        setTimeout(() => {
          const im = Object.assign(new Image(), { className: "cover" });
          im.dataset.testid = "cover-art-image";
          im.dataset.imageStatus = "loading";
          im.onload = () => setTimeout(() => (im.dataset.imageStatus = "loaded"));
          im.src = src;
          inside.replaceChildren(im);
        }, lookup);
    };
  });
  const pixel = async () => {
    const png = (await p.screenshot({ clip: { x: 140, y: 140, width: 4, height: 4 } })).toString("base64");
    return p.evaluate(async (png) => {
      const i = new Image(),
        c = document.createElement("canvas"),
        x = c.getContext("2d");
      i.src = "data:image/png;base64," + png;
      await i.decode();
      x.drawImage(i, 0, 0);
      return [...x.getImageData(1, 1, 1, 1).data].slice(0, 3);
    }, png);
  };
  const watch = async (ms) => {
    const out = [];
    for (const end = Date.now() + ms; Date.now() < end;) out.push(await pixel());
    return out;
  };

  await p.evaluate(() => play("/red", 0));
  await p.waitForTimeout(2200);
  for (const [name, src, lookup, from, to] of [
    ["one song to the next", "/green", 200, 0, 1],
    ["and another", "/blue", 200, 1, 2],
    ["quick lookup", "/red", 0, 2, 0],
  ]) {
    await p.evaluate(([s, l]) => play(s, l), [src, lookup]);
    const seen = await watch(1800);
    // only the old and the new colour, together about as bright as a cover, and never back to the old one
    const dark = seen.filter((c) => c[from] / [224, 192, 224][from] + c[to] / [224, 192, 224][to] < 0.9);
    const share = seen.map((c) => c[to]);
    const back = share.filter((v, i) => i && v < share[i - 1] - 6);
    check(`${name}: no blink`, seen.length > 8 && !dark.length && !back.length, { frames: seen.length, dark: dark.slice(0, 3), back });
    check(`${name}: ends on the new cover`, seen.at(-1)[to] > 185 && seen.at(-1)[from] < 10, seen.at(-1));
  }
  await p.evaluate(() => play(null));
  await p.waitForTimeout(1900);
  check("a song without a cover still gets its placeholder", (await pixel()).join() === "40,40,40", await pixel());
  await b.close();
  server.close();
  finish();
});
