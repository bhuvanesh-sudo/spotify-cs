// Opening fullscreen: the backdrop has to be there from the first frame, also while Spotify is still working out the
// cover's colours, and when it gets them.
const { launch, check, finish } = require("./setup");
const { openPlayer } = require("./player");

(async () => {
  const b = await launch();
  for (const mode of ["artwork", "lyrics"]) {
    const p = await openPlayer(b, { cls: "bd-on nav-hide" });
    await p.evaluate(() => {
      window.covered = [];
      const solid = (e) => {
        const s = getComputedStyle(e);
        return s.backgroundImage !== "none" || !/, 0\)$|transparent/.test(s.backgroundColor);
      };
      const look = () => {
        // everything between the backdrop and the cover that fills the view
        const back = document.querySelector("[data-full-back]"),
          view = document.querySelector(".WDGCR4wjBcw7jSoDr1ei");
        if (view?.isConnected && view.children.length) {
          if (!back?.isConnected || getComputedStyle(back).display === "none") covered.push("no backdrop");
          for (const e of view.querySelectorAll(
            ".wtCMUhX_QmNKSCghbq4h, .SJ6kQcks6OWaQD8WvlrE, .f5IimFOcWI6VZcJ1ilua, .wYWhVPZoG93lR7ogMIug, .Ii0P5lvVrAzHgsutQTVz",
          ))
            if (solid(e)) covered.push(e.className.split(" ")[0]);
        }
        window.frames_ = (window.frames_ || 0) + 1;
        requestAnimationFrame(look);
      };
      look();
    });
    const covered = () => p.evaluate(() => covered.splice(0));
    await p.evaluate((m) => {
      S.mode = m;
      S.plain = true;
      S.open = true;
      render();
    }, mode);
    await p.waitForTimeout(1200);
    let seen = await covered();
    check(`${mode}: backdrop in view while the colours are missing`, !seen.length && (await p.evaluate(() => frames_ > 10)), [
      seen.length,
      ...new Set(seen),
    ]);
    // React only adds the colours to what's there
    await p.evaluate(() => {
      document.querySelector(".SJ6kQcks6OWaQD8WvlrE").style.cssText =
        "--cinema-mode-bg-color-from:#555;--cinema-mode-bg-color-to:#333;--background-base:#444";
      const l = document.querySelector(".wYWhVPZoG93lR7ogMIug");
      if (l) l.style.cssText = "--lyrics-color-active:#fff;--lyrics-color-inactive:#000;--lyrics-color-background:#844";
    });
    await p.waitForTimeout(900);
    seen = await covered();
    check(`${mode}: and when they arrive`, !seen.length, [seen.length, ...new Set(seen)]);
    await p.close();
  }
  await b.close();
  finish();
})();
