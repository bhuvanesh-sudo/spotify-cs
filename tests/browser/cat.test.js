// Clicking the cat: it runs back to the bar and sleeps, or wakes up.
const { themeCss, extension, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch();
  const open = async (d, cls = "") => {
    const c = await b.newContext({ viewport: { width: Math.round(1366 / d), height: Math.round(768 / d) }, deviceScaleFactor: d }),
      p = await c.newPage();
    p.on("pageerror", pageError);
    await p.clock.install();
    await p.setContent(
      `<!doctype html><html class="${cls}"><style>${themeCss()}</style><body style="margin:0;background:#334"><div id=main style="height:100vh;position:relative"><aside data-testid="now-playing-bar" style="position:absolute;inset:auto 0 0 0;height:72px"><div style="position:absolute;left:50%;top:6px;transform:translateX(-50%);display:flex;gap:16px"><button style="width:32px;height:32px" onclick="window.pressed=(window.pressed||0)+1">b</button><button style="width:32px;height:32px" onclick="window.pressed=(window.pressed||0)+1">b</button><button style="width:32px;height:32px" onclick="window.pressed=(window.pressed||0)+1">b</button><button style="width:32px;height:32px" onclick="window.pressed=(window.pressed||0)+1">b</button><button style="width:32px;height:32px" onclick="window.pressed=(window.pressed||0)+1">b</button></div></aside><div data-testid="playback-progressbar" style="position:absolute;bottom:22.3px;left:30.4%;width:39.1%;height:12px"><div style="margin-top:4px;height:4px;background:#e34a45"></div></div></div><div id="now-playing"><div class=art></div></div></body></html>`,
    );
    await p.addScriptTag({
      content: `window.seen={};window.out=[];new MutationObserver(()=>{const e=document.getElementById('cat');if(!e||e.hidden)return;const s=e.offsetWidth?parseFloat(e.style.width):1,[a,c]=e.style.backgroundPosition.split(' ').map(v=>Math.round(-parseFloat(v)/s));seen[a+','+c]=(seen[a+','+c]||0)+1;const m=new DOMMatrix(e.style.transform);if(m.e<-2||m.f<-2||m.e+s>innerWidth+2||m.f+s>innerHeight+4)out.push([m.e|0,m.f|0]);const q=v=>Math.abs(v*devicePixelRatio-Math.round(v*devicePixelRatio));window.offgrid=Math.max(window.offgrid||0,q(m.e),q(m.f))}).observe(document,{subtree:true,attributes:true,attributeFilter:['style'],childList:true})`,
    });
    await p.addScriptTag({ content: extension("cat") });
    return p;
  };
  let p;
  // clicking: real mouse, settings.js loaded too
  p = await open(1);
  await p.addScriptTag({
    content:
      "Object.defineProperty(window,'localStorage',{value:{d:{},getItem(k){return this.d[k]??null},setItem(k,v){this.d[k]=v},removeItem(k){delete this.d[k]}}})",
  });
  await p.addScriptTag({ content: extension("settings") });
  const at = () =>
    p.evaluate(() => {
      const e = document.getElementById("cat"),
        c = e.getBoundingClientRect(),
        r = document.querySelector("[data-testid=playback-progressbar]").getBoundingClientRect();
      const s = c.width,
        [a, b] = e.style.backgroundPosition.split(" ").map((v) => Math.round(-parseFloat(v) / s));
      return {
        f: a + "," + b,
        x: c.left + s / 2,
        y: c.top + 8,
        l: c.left,
        r: c.right,
        onBar: Math.abs(c.top + (c.height * 30) / 32 - (r.top + 5)) < 1.5 && c.left >= r.left - 1 && c.right <= r.right + 1,
        naps: document.documentElement.classList.contains("cat-naps"),
        ls: localStorage.getItem("themeSettings"),
        over: [...document.querySelectorAll("button")].some((q) => {
          const o = q.closest("aside") && q.getBoundingClientRect();
          return o && c.right > o.left && c.left < o.right && c.bottom > o.top && c.top < o.bottom;
        }),
      };
    });
  const click = async () => {
    const a = await at();
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.up();
    return a;
  };

  const asleep = (a) => ["2,0", "2,1"].includes(a.f) && a.onBar;
  let miss = 0;
  const press = async () => {
    const n = (await at()).naps;
    for (let k = 0; k < 6; k++) {
      const a = await click();
      if ((await at()).naps !== n) return a;
      miss++;
    }
    return at();
  };
  let far = 0,
    over = 0,
    b1 = [],
    b2 = [];
  const xs = [];
  for (let i = 0; i < 8; i++) {
    await p.clock.runFor(4000 + i * 2700);
    const a = await press();
    if (!a.onBar) far++;
    await p.clock.runFor(16000);
    const z = await at();
    if (!asleep(z) || !z.naps) b1.push([i, a, z]);
    if (z.over) over++;
    xs.push(Math.round(z.x));
    await p.clock.runFor(120000);
    const y = await at();
    if (!asleep(y) || y.x !== z.x) b1.push(["moved", y]);
    await press();
    await p.clock.runFor(200);
    const u = await at();
    await p.clock.runFor(8000);
    if (u.f !== "7,3" || u.naps || asleep(await at())) b2.push([i, u]);
  }
  check("click: runs back, sleeps, stays asleep (" + far + "/8 from away)", !b1.length && far > 0, b1);
  check("click again: awake", !b2.length, b2);
  check("never in front of the play controls: " + xs.join(" "), !over, over);
  await b.close();
  finish();
})();
