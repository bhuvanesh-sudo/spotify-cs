// The theme's font: everywhere, without changing the size of anything, and Spotify's own again with the switch off.
const fs = require("fs"),
  path = require("path");
const { spotifyCss, themeCss, extension, launch, serve, check, pageError, finish, THEME_DIR } = require("./setup");
const theme = THEME_DIR || process.env.THEME_DIR || path.join(__dirname, "../..");

const T = "Quiet Gravity (Live) 0:47";
const html = `<!doctype html><html class="encore-dark-theme"><head><style>${spotifyCss()}</style><style>${themeCss()}</style></head><body>
  <span id="body" style="font-family:var(--encore-body-font-stack);font-size:40px">${T}</span><br><span id="title" style="font-family:var(--encore-title-font-stack);font-size:40px;font-weight:700">${T}</span><br>
  <span id="wide" style="font-family:var(--encore-variable-font-stack);font-size:40px;font-weight:900">${T}</span><br><span id="ext" style="font-family:var(--encore-body-font-stack);font-size:40px">Łódź Şarkı</span><br>
  <span id="hindi" style="font-family:var(--encore-body-font-stack);font-size:40px">रात की धुन</span><script src="/settings.js"></script></body></html>`;

(async () => {
  const b = await launch();
  const files = { "/": ["text/html", html] };
  for (const f of ["figtree.woff2", "figtree-ext.woff2"])
    files["/assets/" + f] = ["font/woff2", fs.readFileSync(path.join(theme, "assets", f))];
  const site = await serve(files),
    p = await b.newPage();
  p.on("pageerror", pageError);
  await p.goto(site.url);
  await p.waitForTimeout(800);
  const c = await p.context().newCDPSession(p);
  await c.send("DOM.enable");
  await c.send("CSS.enable");
  const used = async (id) => {
    const { root } = await c.send("DOM.getDocument"),
      { nodeId } = await c.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#" + id });
    return (await c.send("CSS.getPlatformFontsForNode", { nodeId })).fonts.map((f) => f.familyName).join();
  };
  for (const id of ["body", "title", "wide", "ext"])
    check(`${id}: Figtree`, /^Figtree/.test(await used(id)) && !(await used(id)).includes(","), await used(id));
  check("other scripts keep the font they had", !/Figtree/.test((await used("hindi")).split(",")[0]), await used("hindi"));
  const line = await p.evaluate(() => document.getElementById("body").getBoundingClientRect().height);
  check("normal text is as tall as in Spotify's font (1.375)", Math.abs(line - 55) <= 1, line);
  await p.keyboard.press("Alt+s");
  await p.waitForTimeout(300);
  const own = await p.evaluate(() => getComputedStyle(document.querySelector("#theme-settings .name")).fontFamily);
  check("the settings panel too", /^"?Figtree/.test(own), own);
  await p.evaluate(() => dispatchEvent(new CustomEvent("cs:set", { detail: { id: "font", value: false } })));
  await p.waitForTimeout(300);
  const off = await p.evaluate(() => getComputedStyle(document.getElementById("body")).fontFamily);
  check("switched off: Spotify's own", /^"?SpotifyMixUI/.test(off) && !/Figtree/.test(await used("body")), off.slice(0, 60));
  await p.evaluate(() => dispatchEvent(new CustomEvent("cs:set", { detail: { id: "font", value: true } })));
  await p.waitForTimeout(300);
  check("and on again", /^Figtree/.test(await used("body")), await used("body"));
  await b.close();
  site.close();
  finish();
})();
