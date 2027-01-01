(() => {
  // The loading page. The theme's scripts run before Spotify's, so until everything is there only the backdrop shows
  // (accent.js remembers the last one) and a line where the progress bar is going to be. The cat runs along it (cat.js),
  // as far as Spotify has come, and a pair of eyes in the middle watches it. Then they close and the app fades in. user.css hides #main meanwhile, for 14 seconds at most
  // whatever happens here.
  const root = document.documentElement;
  const read = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const settings = read("themeSettings"); // settings.js comes later
  if (settings.start === false) return;
  const KEY = "startBar", BAR = '[data-testid="playback-progressbar"]';
  const find = s => document.querySelector(s);

  const line = document.createElement("div"), fill = document.createElement("i");
  line.id = "start-line";
  line.setAttribute("aria-hidden", "true");
  line.append(fill);
  document.body.append(line);
  const put = (left, width, up) => { line.style.left = left + "px"; line.style.width = width + "px"; line.style.bottom = up + "px"; };
  // where the progress bar was last time, or about where it usually is
  const was = read(KEY), known = was.window > 0 && was.width > 0;
  let settled = false; // it lies where the real one is
  const guess = () => {
    const k = innerWidth / was.window;
    if (settled) return;
    if (known) put(was.left * k, was.width * k, was.up); else put(innerWidth * .304, innerWidth * .391, 22);
  };
  guess();
  addEventListener("resize", guess);
  const save = r => { try { localStorage.setItem(KEY, JSON.stringify({ window: innerWidth, left: r.left, width: r.width, up: innerHeight - r.bottom })); } catch {} };
  const follow = r => {
    if (!r?.width) return;
    settled = true;
    put(r.left, r.width, innerHeight - r.bottom);
    save(r);
  };
  // the real one moves up and down while Spotify puts its bar together, so the line doesn't go along with that: it moves
  // there once, when the real one has stayed put for a while. If it's known from last time, only when all has loaded
  let spot = "", still = 0;
  const settle = all => {
    const r = find(BAR)?.getBoundingClientRect();
    if (!r?.width) return false;
    const now = [r.left, r.width, innerHeight - r.bottom].join();
    still = now === spot ? still + 1 : 0;
    spot = now;
    if (still >= 2 && (all || (!known && !settled))) follow(r);
    return true;
  };

  // the eyes: two tall outlines of 12 x 16 blocks with a pupil in them, drawn as one path, and only when they change
  const eyes = settings.startEyes === false ? null : document.createElement("div");
  let closing = 0; // since when
  const oval = (x, y, a, b, n) => (Math.abs(x) / a) ** n + (Math.abs(y) / b) ** n <= 1;
  // at: how far they lean to the side, -1 to 1. aim: where the cat is for each of them, likewise. shut: blinking, closed: into a smile, both 0 to 1. up: blocks higher
  const drawn = (at, aim, shut, closed, up) => {
    const slide = Math.round(at * 3), tall = Math.max(1.5, 8 * (1 - shut));
    let d = "";
    for (const side of [-9, 9]) for (let x = -5.5; x < 6; x++) for (let y = -7.5; y < 8; y++) {
      const pupil = Math.round(aim(side) * 2); // it looks down too: the cat is below
      const top = Math.round(x * x * .178 - 4) + .5; // the smile's upper edge; the lid comes up to it from below
      let on = y >= top && y <= top + 2;
      if (closed < .66) on = oval(x, y, 6, tall, 3.2) && !(closed && y > top + 2 + (1 - closed * 1.5) * 9.6)
        && (!oval(x, y, 4.6, tall - 1.4, 3.2) || (oval(x - pupil, y - 2, 2, 3, 3) && Math.abs(y) < tall - 1.9));
      if (on) d += `M${side + slide + x - .5} ${y - up - .5}h1v1h-1z`;
    }
    return d;
  };
  let path, last, px;
  const watch = () => {
    const now = performance.now(), t = now - began, since = closing ? now - closing : 0;
    if (since > 750) return open();
    const half = parseFloat(line.style.width) / 2, middle = innerWidth / 2;
    const cat = parseFloat(line.style.left) + 2 * half * (line.matches(".alone") ? line.dataset.at : +line.style.getPropertyValue("--cat"));
    const to = x => calm ? 0 : Math.max(-1, Math.min(1, (cat - x) / half / .8)); // how far the cat is from there
    const near = Math.abs((t + 100) % 2600 - 1300), shut = calm || closing ? 0 : Math.max(0, 1 - near / 110, 1 - t / 240);
    const d = drawn(to(middle), side => to(middle + side * px), shut, calm ? +(since > 0) : Math.min(1, since / 280), !calm && since > 330 && since < 460 ? 1 : 0);
    if (d !== last) path.setAttribute("d", last = d);
  };
  if (eyes) {
    eyes.id = "start-eyes";
    eyes.setAttribute("aria-hidden", "true");
    eyes.innerHTML = '<svg viewBox="-19 -9 38 18" shape-rendering="crispEdges"><path fill="#fff"/></svg>';
    path = eyes.querySelector("path");
    const size = () => { // whole pixels, or the blocks come out uneven
      px = Math.max(5, Math.round(Math.min(innerWidth, innerHeight * 1.5) / 125));
      eyes.style.cssText = `width:${38 * px}px;height:${18 * px}px;left:${Math.round(innerWidth / 2) - 19 * px}px;top:${Math.round(innerHeight * .42) - 9 * px}px`;
    };
    size();
    addEventListener("resize", size);
    eyes.stop = () => removeEventListener("resize", size);
    document.body.append(eyes);
  }

  const loading = () => [...document.querySelectorAll("#main img")].some(i => {
    if (i.complete || !i.getAttribute("src")) return !i.complete;
    const r = i.getBoundingClientRect();
    return r.width && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
  });
  const began = performance.now(), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let seen = 0, ready = 0; // when the page was there, and when all of it was
  const look = () => {
    const now = performance.now(), page = find("#main-view main section") && !find('[data-testid="loading-page"]');
    if (page) seen ||= now;
    const late = seen && now - seen > 1500; // some things just don't come: no waiting for those
    const steps = [!!find("#main"), settle(+line.dataset.at === 1), late || !!find('#Desktop_LeftSidebar_Id :is([role="row"], [data-encore-id="listRow"])'), !!page, page && (late || !loading())];
    line.dataset.at = Math.max(line.dataset.at || 0, .1 + .9 * steps.filter(Boolean).length / steps.length);
    if (steps.every(Boolean)) ready ||= now;
    const alone = !find("#cat:not([hidden])") || root.matches(".no-cat") || settings.cat === false || calm; // then the line fills by itself
    line.classList.toggle("alone", alone);
    line.style.setProperty("--at", line.dataset.at);
    if (document.hidden || now - began > 12000) return open();
    if (ready && now - ready > (alone ? 400 : line.dataset.cat === "there" ? 150 : 5000)) eyes ? closing ||= now : open();
  };

  const seconds = s => { const p = (s || "").match(/\d+/g); return p ? p.reduce((a, n) => a * 60 + +n, 0) : 0; };
  let opened = false;
  const open = () => {
    if (opened) return;
    opened = true;
    clearInterval(timer);
    clearInterval(watching);
    eyes?.classList.add("done");
    eyes?.stop();
    for (const t of ["pointerdown", "keydown"]) removeEventListener(t, skip, true);
    follow(find(BAR)?.getBoundingClientRect());
    removeEventListener("resize", guess);
    setTimeout(() => { // where it ended up, for next time
      const r = find(BAR)?.getBoundingClientRect();
      if (r?.width && !root.matches(".full-look, .np") && !document.fullscreenElement) save(r);
    }, 5000);
    root.classList.replace("starting", "opening");
    dispatchEvent(new Event("cs:start")); // the cat goes on as usual
    const bar = find(BAR)?.closest("aside");
    if (!calm) {
      const parts = [...find("#main-view")?.parentElement.children || []].filter(e => !e.contains(bar) && !e.hasAttribute("data-nav"));
      parts.forEach((e, i) => e.animate([{ opacity: 0, transform: "translateY(14px)" }, {}],
        { duration: 700, delay: i * 60, easing: "cubic-bezier(.2, .7, .2, 1)", fill: "backwards" }));
      bar?.animate([{ opacity: 0 }, {}], { duration: 500, easing: "ease", fill: "backwards" });
    }
    // the line goes back to where the song is. Next to it is its length, or what's left of it with a minus
    const at = seconds(find('[data-testid="playback-position"]')?.textContent), end = find('[data-testid="playback-duration"]')?.textContent || "";
    const all = seconds(end) + (/^\D/.test(end.trim()) ? at : 0);
    line.classList.add("done");
    line.style.setProperty("--at", all ? Math.min(1, at / all) : 0);
    setTimeout(() => { line.remove(); eyes?.remove(); root.classList.remove("opening"); }, calm ? 0 : 1100);
  };
  // any click or key opens it, and does nothing else
  const skip = e => { e.preventDefault(); e.stopImmediatePropagation(); open(); };
  for (const t of ["pointerdown", "keydown"]) addEventListener(t, skip, true);
  root.classList.add("starting");
  dispatchEvent(new Event("cs:start"));
  const timer = setInterval(look, 100), watching = eyes && setInterval(watch, 40);
  if (eyes) watch();
  look();
})();
