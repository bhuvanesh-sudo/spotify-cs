// The boxes in the panel on the right: Connect, artist, credits, lyrics.
const { spotifyCss, themeCss, extension, launch, check, pageError, finish } = require("./setup");
(async () => {
  const b = await launch();
  {
    // the box in the Connect panel
    const q3 = await b.newPage();
    await q3.setContent(
      `<!doctype html><html class="encore-dark-theme bd-on bd-panels"><style>${themeCss()}</style><body><div data-side><div data-panel="over"><div><div class="encore-dark-theme"><div id=bx style="background-color:var(--background-elevated-base)">x</div></div></div></div><div data-panel="on"><div id=np style="background-color:var(--background-elevated-base)">x</div></div></div></body></html>`,
    );
    const v = await q3.evaluate(() => [bx, np].map((e) => getComputedStyle(e).backgroundColor));
    check("Connect box see-through, others unchanged", v[0] === "rgba(255, 255, 255, 0.06)" && v[1] === "rgb(22, 24, 28)", v);
  }
  {
    let p;
    const own =
      ".vVF0gCDG9l8RCOK3_2kw{--section-background-base:var(--background-elevated-base);--section-padding:16px;--section-border-radius:8px;background-color:var(--background-base)}";
    p = await b.newPage();
    await p.setContent(
      `<!doctype html><html class="encore-dark-theme bd-on bd-panels"><style>${spotifyCss("xpui-snapshot.css")}</style><style>${own}</style><style>${themeCss()}</style><body style="margin:0;color:#fff;font:14px sans-serif"><div id=main style="height:100vh;position:relative;background:linear-gradient(#4b2a3a,#57402c)"><div data-side style="position:relative"><div data-panel="on"><div data-npv-root class="vVF0gCDG9l8RCOK3_2kw" style="height:500px;padding:14px"><div class="tMptdCSOI4gCghRCF74n" data-testid="npv-artist-bio-button" id=a><div style="height:150px;background:#245"></div><div class="wqRf3uZh8pUe125CRGFh" id=in>Artist<br><span style="color:#b3b3b3">27,232,418 monthly listeners</span></div></div><br><div class="yUjdM2oRRn7kw8tR1rqV" id=c>Credits<br><span style="color:#b3b3b3">Main Artist, Composer</span></div></div></div></div></div></body></html>`,
    );
    const v = await p.evaluate(() => [a, document.getElementById("in"), c].map((e) => getComputedStyle(e).backgroundColor));
    check(
      "artist and credits cards: one see-through dark box each",
      v[0] === "rgba(0, 0, 0, 0.35)" && v[1] === "rgba(0, 0, 0, 0)" && v[2] === v[0],
      v,
    );
  }
  {
    const own =
      ".vVF0{--section-background-base:var(--background-elevated-base);--section-padding:16px;--section-border-radius:8px}.NknV{background-color:var(--lyrics-color-background);display:flex;flex-direction:column;gap:16px;overflow:hidden}";
    const v = "--lyrics-color-active:#fff;--lyrics-color-inactive:#000;--lyrics-color-passed:#000;--lyrics-color-background:#b5533c";
    const p = await b.newPage();
    p.on("pageerror", pageError);
    await p.setContent(
      `<!doctype html><html class="encore-dark-theme bd-on bd-panels"><style>${spotifyCss("xpui-snapshot.css")}</style><style>${own}</style><style>${themeCss()}</style><body style="margin:0;color:#fff;font:14px sans-serif"><div id=main style="height:100vh;position:relative;background:linear-gradient(#4b2a3a,#57402c)"><div data-side style="position:relative"><div data-panel="on"><div data-npv-root class="vVF0" style="padding:14px"><div class="yUjdM2oRRn7kw8tR1rqV NknV" data-testid="lyrics-npv-section" id=l style="${v}"><b>Lyrics preview</b><div style="${v};font-size:22px;position:relative" id=in><div class="Ii0P5lvVrAzHgsutQTVz" style="position:absolute;inset:0" id=bg></div><div style="position:relative"><div class="J4_kkGYm5hjbZlztykxr l_p6nU70V4sJ7XaycCp3">Placeholder one</div><div class="J4_kkGYm5hjbZlztykxr SOT5gG00YqnGQ4uR7PwQ">Placeholder two</div><div class="J4_kkGYm5hjbZlztykxr y45YX8smwP4lW13IQulz" id=n>Placeholder three</div></div></div></div><br><div class="yUjdM2oRRn7kw8tR1rqV">Credits<br><span style="color:#b3b3b3">Main Artist</span></div></div></div></div></div></body></html>`,
    );

    const look = () =>
      p.evaluate(() => ({
        box: getComputedStyle(l).backgroundColor,
        inner: getComputedStyle(bg).backgroundColor,
        text: getComputedStyle(n).color,
        shown: getComputedStyle(l).display !== "none",
      }));
    const seen = [];
    for (const c of ["#1ed760", "#e0533c"]) {
      await p.evaluate((c) => document.documentElement.style.setProperty("--accent", c), c);
      await p.waitForTimeout(900);
      seen.push(await look());
    }
    check(
      "lyrics card: see-through, readable text",
      seen.every((x) => /\/ 0\.\d+\)$/.test(x.box) && x.inner === "rgba(0, 0, 0, 0)" && x.text === "rgba(242, 243, 245, 0.5)"),
      seen,
    );
    check("and tinted by the accent", seen[0].box !== seen[1].box, seen);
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
    });
    await p.addScriptTag({ content: extension("settings") });
    check("shown by default", (await look()).shown);
    await p.keyboard.press("Alt+s");
    const t = p.locator("#theme-settings label", { hasText: "Lyrics preview" }).locator("input");
    await t.evaluate((e) => e.click());
    check("switched off", !(await look()).shown);
    await t.evaluate((e) => e.click());
    check("and on again", (await look()).shown);
  }
  await b.close();
  finish();
})();
