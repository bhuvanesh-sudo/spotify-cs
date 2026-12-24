// Switching between now playing, the queue and the rest: only one of them may show at any moment.
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch();
  for (const lag of [0, 400]) {
    const p = await b.newPage({ viewport: { width: 500, height: 500 } });
    p.on("pageerror", pageError);
    await p.setContent(`<!doctype html><html class="encore-dark-theme bd-on bd-panels"><style>${themeCss()}</style>
      <body style="margin:0;color:#fff"><div id="main"><div data-side id="side" style="height:400px;width:300px;position:relative"><div id="box" style="position:relative;height:100%"></div></div></div></body></html>`);
    // now playing lies underneath and is removed late; the others slide in over it and out again, each in an element
    // that React knows by the key "panel-overlay". "lag" is how long a panel takes to be ready.
    await p.evaluate((lag) => {
      const rest = (ms) => {
        const end = performance.now() + ms;
        while (performance.now() < end);
      };
      let base = null,
        current = "",
        late = 0;
      const now = () => {
        if (base) return;
        base = document.createElement("aside");
        base.id = "npv";
        base.innerHTML = "<h2>now playing</h2>";
        box.prepend(base);
      };
      window.go = (to) => {
        if (to === current) return;
        clearTimeout(late);
        for (const e of box.querySelectorAll(".over")) {
          if (e.leaving) continue;
          e.leaving = true;
          e.firstChild
            .animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(200px)" }], { duration: 300, fill: "forwards" })
            .finished.then(() => e.remove());
        }
        current = to;
        if (to === "npv" || to === "closed") return now();
        late = setTimeout(() => {
          base?.remove();
          base = null;
        }, 300);
        const e = document.createElement("div");
        e.className = "over";
        e.style.cssText = "position:absolute;inset:0";
        e.__reactFiber$test = { return: { key: "panel-overlay" } };
        e.innerHTML = `<div><aside data-name="${to}"><h2>${to}</h2></aside></div>`;
        box.append(e);
        e.firstChild.animate(
          [
            { opacity: 0, transform: "translateY(200px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 200 },
        );
        rest(lag);
      };
      go("npv");
    }, lag);
    await p.addScriptTag({ content: extension("panels") });
    await p.evaluate(() => go("queue"));
    await p.waitForTimeout(1500);
    await p.evaluate(() => go("npv"));
    await p.waitForTimeout(1500);

    // on every frame: which panels can be seen (opacity multiplied up the tree)
    await p.evaluate(() => {
      window.frames_ = [];
      const seen = (e) => {
        let o = 1;
        for (; e.id !== "side"; e = e.parentElement) o *= +getComputedStyle(e).opacity;
        return o > 0.03;
      };
      const look = () => {
        frames_.push([...box.querySelectorAll("aside")].filter(seen).map((e) => e.dataset.name || e.id));
        requestAnimationFrame(look);
      };
      look();
    });
    const steps = {
      "now playing to queue": [["queue", 0]],
      "queue to now playing": [["npv", 0]],
      "there and back": [
        ["queue", 900],
        ["npv", 900],
        ["queue", 0],
      ],
      "quickly there and back": [
        ["npv", 120],
        ["queue", 0],
      ],
      "queue to devices": [["devices", 0]],
      "closed, then queue": [
        ["closed", 700],
        ["queue", 0],
      ],
    };
    for (const [name, list] of Object.entries(steps)) {
      await p.evaluate(() => {
        frames_.length = 0;
      });
      for (const [to, wait] of list) {
        await p.evaluate((t) => go(t), to);
        await p.waitForTimeout(wait);
      }
      await p.waitForTimeout(1200);
      const frames = await p.evaluate(() => frames_);
      const both = frames.filter((f) => f.length > 1),
        last = frames.at(-1).join();
      check(`${name}${lag ? ", slow panels" : ""}`, !both.length && last === list.at(-1)[0], {
        framesWithTwo: both.length,
        first: both[0],
        last,
      });
    }
    await p.close();
  }
  await b.close();
  finish();
})();
