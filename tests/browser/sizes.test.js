// Nothing may change size between pages.
const { launch, check, finish } = require("./setup");
const { openPlayer } = require("./player");
(async () => {
  const b = await launch();
  for (const cls of ["bd-on", "bd-on nav-hide", ""]) {
    const p = await openPlayer(b, { cls: cls });
    const m = () =>
      p.evaluate(() => {
        const o = {};
        for (const [k, q] of [
          ["page", "#main-view"],
          ["library", "#Desktop_LeftSidebar_Id"],
          ["bar", "aside"],
          ["song", "#w"],
        ]) {
          const e = document.querySelector(q),
            r = e.getBoundingClientRect(),
            s = getComputedStyle(e);
          o[k] = [
            r.left,
            r.top,
            r.width,
            r.height,
            "in",
            e.clientWidth,
            e.clientHeight,
            s.borderTopWidth,
            s.borderRadius,
            s.backgroundColor,
          ].join(" ");
        }
        return o;
      });
    await p.evaluate(() => document.documentElement.classList.remove("is-profile"));
    await p.waitForTimeout(500);
    const a = await m();
    await p.evaluate(() => document.documentElement.classList.add("is-profile"));
    await p.waitForTimeout(60);
    const c = await m();
    for (const k in a) check((cls || "plain") + ": " + k + " keeps its size on a profile page", a[k] === c[k], [a[k], c[k]]);
    await p.close();
  }
  await b.close();
  finish();
})();
