(() => {
  // The loading page. The theme's scripts run before Spotify's, so until everything is there only the backdrop shows
  // (accent.js remembers the last one) and a line where the progress bar is going to be. The cat runs along it (cat.js),
  // as far as Spotify has come. Then the app fades in around it. user.css hides #main meanwhile, for 14 seconds at most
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
  const was = read(KEY), k = innerWidth / was.window;
  if (k > 0 && was.width > 0) put(was.left * k, was.width * k, was.up); else put(innerWidth * .304, innerWidth * .391, 22);
  const follow = () => { // the real one, as soon as it's there
    const r = find(BAR)?.getBoundingClientRect();
    if (!r?.width) return false;
    put(r.left, r.width, innerHeight - r.bottom);
    try { localStorage.setItem(KEY, JSON.stringify({ window: innerWidth, left: r.left, width: r.width, up: innerHeight - r.bottom })); } catch {}
    return true;
  };

  const loading = () => [...document.querySelectorAll("#main img")].some(i => {
    if (i.complete || !i.getAttribute("src")) return !i.complete;
    const r = i.getBoundingClientRect();
    return r.width && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
  });
  const began = performance.now();
  let seen = 0, ready = 0; // when the page was there, and when all of it was
  const look = () => {
    const now = performance.now(), page = find("#main-view main section") && !find('[data-testid="loading-page"]');
    if (page) seen ||= now;
    const late = seen && now - seen > 1500; // some things just don't come: no waiting for those
    const steps = [!!find("#main"), follow(), late || !!find('#Desktop_LeftSidebar_Id :is([role="row"], [data-encore-id="listRow"])'), !!page, page && (late || !loading())];
    line.dataset.at = Math.max(line.dataset.at || 0, .1 + .9 * steps.filter(Boolean).length / steps.length);
    if (steps.every(Boolean)) ready ||= now;
    const alone = !find("#cat:not([hidden])") || root.matches(".no-cat, .cat-naps") || settings.cat === false; // then the line fills by itself
    line.classList.toggle("alone", alone);
    line.style.setProperty("--at", line.dataset.at);
    if (document.hidden || now - began > 12000 || (ready && now - ready > (alone ? 400 : line.dataset.cat === "there" ? 150 : 1200))) open();
  };

  const seconds = s => { const p = (s || "").match(/\d+/g); return p ? p.reduce((a, n) => a * 60 + +n, 0) : 0; };
  let opened = false;
  const open = () => {
    if (opened) return;
    opened = true;
    clearInterval(timer);
    for (const t of ["pointerdown", "keydown"]) removeEventListener(t, skip, true);
    follow();
    root.classList.replace("starting", "opening");
    dispatchEvent(new Event("cs:start")); // the cat goes on as usual
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, bar = find(BAR)?.closest("aside");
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
    setTimeout(() => { line.remove(); root.classList.remove("opening"); }, calm ? 0 : 1100);
  };
  // any click or key opens it, and does nothing else
  const skip = e => { e.preventDefault(); e.stopImmediatePropagation(); open(); };
  for (const t of ["pointerdown", "keydown"]) addEventListener(t, skip, true);
  root.classList.add("starting");
  dispatchEvent(new Event("cs:start"));
  const timer = setInterval(look, 100);
  look();
})();
