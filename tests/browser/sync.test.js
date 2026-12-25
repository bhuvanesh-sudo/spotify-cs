// The lyrics' Sync button in fullscreen: there when you've scrolled away, but no flash of it when a new song starts.
const { spotifyCss, themeCss, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  p.on("pageerror", pageError);
  await p.setContent(`<!doctype html><html class="encore-dark-theme bd-on full full-look full-lyrics"><style>${spotifyCss()}</style><style>${themeCss()}</style>
    <body style="margin:0"><div id="main" style="height:100vh"><div class="WDGCR4wjBcw7jSoDr1ei" data-full style="height:100%">
    <div id="vp" style="height:100%;overflow:auto"><div id="lines" style="padding:300px 0"></div></div><div class="over-cinema-scroll" id="after"></div></div></div></body></html>`);
  // like Spotify: the button comes and goes with the current line, and is tied to it by CSS alone
  await p.evaluate(() => {
    window.line = (at, how) => {
      [...lines.children].forEach(
        (e, i) => (e.className = "J4_kkGYm5hjbZlztykxr " + (i === at ? "SOT5gG00YqnGQ4uR7PwQ" : "y45YX8smwP4lW13IQulz")),
      );
      if (how) setTimeout(() => lines.children[at].scrollIntoView({ behavior: how, block: "center" }), 0);
    };
    window.song = (at, how, fresh) => {
      if (fresh) after.replaceChildren();
      lines.innerHTML = "<div>Placeholder line</div>".repeat(60);
      line(at, how);
      if (!after.firstChild)
        after.innerHTML = '<div class="rxth_Ddcp6DIwLpwR4ZW ROfvcnNlxs6JfVH_rwuP"><button id="sync">Sync</button></div>';
    };
    const seen = () => {
      const e = document.getElementById("sync");
      if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === "hidden") return 0;
      return getComputedStyle(e).opacity * getComputedStyle(e.parentElement).opacity;
    };
    window.most = 0;
    window.now = seen;
    const look = () => {
      most = Math.max(most, seen());
      requestAnimationFrame(look);
    };
    look();
  });
  const most = () =>
    p.evaluate(() => {
      const m = window.most;
      window.most = 0;
      return m;
    });
  const now = () => p.evaluate(() => window.now());

  await p.evaluate(() => song(40, "auto", true));
  await p.waitForTimeout(2500);
  await most();
  for (const [name, fresh] of [
    ["button made anew", true],
    ["button kept", false],
  ]) {
    await p.evaluate(() => {
      vp.scrollTop = vp.scrollHeight;
    });
    await p.evaluate(() => line(59));
    await p.waitForTimeout(2200);
    await most();
    await p.evaluate((f) => song(0, "smooth", f), fresh);
    await p.waitForTimeout(3500);
    check(`new song, ${name}: no flash of it`, (await most()) < 0.02 && (await p.evaluate(() => vp.scrollTop < 200)), {
      top: await p.evaluate(() => vp.scrollTop),
    });
  }
  await p.evaluate(() => {
    vp.scrollTop = vp.scrollHeight;
  });
  await p.waitForTimeout(2300);
  check("scrolled away: it's there", (await now()) === 1, await now());
  check(
    "and can be clicked",
    await p.evaluate(() => {
      const r = sync.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === sync;
    }),
  );
  await p.evaluate(() => line(0, "smooth"));
  await p.waitForTimeout(1500);
  check("back at the line: gone", (await now()) === 0, await now());
  await b.close();
  finish();
})();
