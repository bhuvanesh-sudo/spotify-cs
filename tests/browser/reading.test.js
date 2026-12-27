// Now-playing mode doesn't start by itself while lyrics are being read, in the expanded view or on the lyrics page.
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

const html = `<!doctype html><html><style>${themeCss()}</style><body style="margin:0"><div id="main" style="height:100vh"><div id="main-view" style="height:600px;overflow:auto"><main id="page"></main></div>
  <aside><div data-testid="lyrics-npv-section" id="card"></div></aside><div id="over"></div>
  <aside data-testid="now-playing-bar"><div data-testid="now-playing-widget-v2"><a data-testid="context-item-link">T</a></div><span data-testid="playback-position">0</span></aside></div></body></html>`;

(async () => {
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on("pageerror", pageError);
  await p.setContent(html);
  await p.evaluate(() => {
    const now = performance.now.bind(performance);
    window.skip = 0;
    performance.now = () => now() + skip;
    document.documentElement.dataset.idle = "1";
    setInterval(() => (document.querySelector("[data-testid=playback-position]").textContent = Math.random()), 200);
    window.lyrics = (id, on) => (document.getElementById(id).innerHTML = on ? '<div data-testid="lyrics-line">La</div>'.repeat(5) : "");
    window.over = (on) => document.getElementById("over").toggleAttribute("data-full", on);
  });
  await p.addScriptTag({ content: extension("nowplaying") });
  // a minute goes by, seconds at a time towards its end
  const minute = async () => {
    await p.evaluate(() => (skip += 56000));
    await p.waitForTimeout(5600);
    return p.evaluate(() => document.documentElement.classList.contains("np"));
  };
  const wake = async () => {
    await p.mouse.move(100, 100);
    await p.mouse.move(300, 300);
    await p.waitForTimeout(200);
  };

  check("without lyrics it starts", await minute());
  await wake();
  await p.evaluate(() => lyrics("page", true));
  check("lyrics page: it doesn't", !(await minute()));
  check("nor a minute later", !(await minute()));
  await p.evaluate(() => lyrics("page", false)); // the next song's are still loading, or it has none
  await p.waitForTimeout(2500);
  check("not right when they go away either", !(await p.evaluate(() => document.documentElement.classList.contains("np"))));
  check("but a minute after that", await minute());
  await wake();
  await p.evaluate(() => {
    over(true);
    lyrics("over", true);
  });
  check("expanded view with lyrics: it doesn't", !(await minute()));
  await p.evaluate(() => {
    lyrics("over", false);
    lyrics("page", true);
  });
  check("expanded view with only the cover, over the lyrics page: it does", await minute());
  await wake();
  await p.evaluate(() => {
    over(false);
    lyrics("page", false);
    lyrics("card", true);
  });
  check("the small preview in the panel doesn't count", await minute());
  await wake();
  await p.evaluate(() => lyrics("page", true));
  await p.keyboard.press("Alt+n");
  await p.waitForTimeout(300);
  check("Alt+N still starts it", await p.evaluate(() => document.documentElement.classList.contains("np")));
  await b.close();
  finish();
})();
