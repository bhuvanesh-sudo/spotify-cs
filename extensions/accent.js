(() => {
  const FALLBACK = ["#e8e4da", "#f5f2ea"]; // off-white, for covers with no real colour
  const root = document.documentElement.style;
  const board = () => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 48;
    return cv.getContext("2d", { willReadFrequently: true });
  };
  let ctx = board();
  const log = (...a) => console.log("[accent]", ...a);
  const WIDGET = 'aside[data-testid="now-playing-bar"] img[data-testid="cover-art-image"]';
  const BOXES = 'aside';
  let last = "";

  const toHsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [((h * 60) + 360) % 360, s, l];
  };
  const hex = (h, s, l) => {
    const a = s * Math.min(l, 1 - l);
    const f = n => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
    };
    return `#${f(0)}${f(8)}${f(4)}`;
  };

  // blurred cover backdrop: decoded first, then faded in over the last one, which stays until it's covered
  const html = document.documentElement;
  html.classList.add("bd-on"); // settings.js takes it off again if the backdrop is switched off
  const layer = () => { const d = document.createElement("div"); d.className = "bd"; return d; };
  let layers = [layer()]; // the last one is on top
  document.body.prepend(layers[0]);
  // blur, zoom and darken once here at 128px, so the window only has one plain image to draw
  const DIM = .8; // higher is darker; the settings panel overrides it
  const backdrop = img => {
    const bcv = document.createElement("canvas");
    bcv.width = bcv.height = 128;
    const bctx = bcv.getContext("2d");
    bctx.filter = "blur(3.6px) saturate(1.3)";
    bctx.drawImage(img, -13, -13, 154, 154);
    bctx.filter = "none";
    bctx.fillStyle = `rgba(10, 11, 13, ${html.dataset.dim || DIM})`;
    bctx.fillRect(0, 0, 128, 128);
    try { return bcv.toDataURL("image/png"); } catch { return bcv; } // may be shown but not read: then the drawing itself
  };
  // the last one is there again right away when Spotify starts, before any song is known
  const LOOK = "startLook";
  let lastBd = "", bdTok = 0, before = {};
  try { before = JSON.parse(localStorage.getItem(LOOK)) || {}; } catch {}
  if (/^data:image\//.test(before.bd)) {
    lastBd = before.bd;
    layers[0].style.backgroundImage = `url("${lastBd}")`;
    layers[0].classList.add("on");
  }
  const setBackdrop = async bd => {
    if (!bd || !html.classList.contains("bd-on")) return;
    const id = ++bdTok;
    const url = typeof bd === "string";
    if (url) {
      const im = new Image();
      im.src = bd;
      try { await im.decode(); } catch {}
    }
    if (id !== bdTok || !html.classList.contains("bd-on")) return; // switched off meanwhile
    // all at once, without waiting for a frame: there are none while Spotify is minimised
    const next = layer(), under = layers;
    if (url) next.style.backgroundImage = `url("${bd}")`; else next.append(bd);
    under[under.length - 1].after(next);
    void next.offsetWidth; // so it starts out invisible
    next.classList.add("on");
    for (const l of under) if (l.classList.replace("on", "under")) setTimeout(() => l.remove(), 700);
    for (const l of under) if (!l.classList.contains("under")) l.remove();
    layers = [...under.filter(l => l.isConnected), next];
    dispatchEvent(new Event("cs:backdrop")); // fullscreen.js shows it too
  };

  let fromCover = lastBd && before.a && before.b ? [before.a, before.b] : FALLBACK;
  const paint = () => {
    const fixed = html.dataset.accent;
    const [a, b] = fixed ? [fixed, `color-mix(in srgb, ${fixed} 85%, white)`] : fromCover;
    root.setProperty("--accent", a);
    root.setProperty("--accent-active", b);
  };
  const apply = (a, b, bd) => {
    fromCover = [a, b];
    paint();
    if (bd) { lastBd = bd; setBackdrop(bd); }
    try { if (typeof bd === "string") localStorage.setItem(LOOK, JSON.stringify({ a, b, bd })); else localStorage.removeItem(LOOK); } catch {}
  };
  if (lastBd) paint();

  let wanted = ""; // the cover asked for last: a slow one may arrive when another song is already playing
  const extract = (img, src) => {
    if (src !== wanted) return;
    try {
      ctx.clearRect(0, 0, 48, 48);
      ctx.drawImage(img, 0, 0, 48, 48);
      const bd = backdrop(img);
      const d = ctx.getImageData(0, 0, 48, 48).data;
      const w = new Float32Array(36), sh = new Float32Array(36), ss = new Float32Array(36);
      for (let i = 0; i < d.length; i += 4) {
        const [h, s, l] = toHsl(d[i], d[i + 1], d[i + 2]);
        if (l < .12 || l > .92 || s < .12) continue;
        const k = Math.floor(h / 10) % 36, wt = s * (1 - Math.abs(2 * l - 1));
        w[k] += wt; sh[k] += h * wt; ss[k] += s * wt;
      }
      let k = 0;
      for (let i = 1; i < 36; i++) if (w[i] > w[k]) k = i;
      if (w[k] < 0.8) return apply(...FALLBACK, bd);
      const h = sh[k] / w[k], s = Math.max(.5, Math.min(.9, ss[k] / w[k]));
      apply(hex(h, s, .58), hex(h, s, .66), bd);
    } catch (e) { // the cover of a local file, whose colours can't be read
      log("extract failed", e.message);
      ctx = board(); // the browser never lets the old one be read again
      let bd;
      try { bd = backdrop(img); } catch {}
      apply(...FALLBACK, bd);
    }
  };

  const viaFetch = async src => {
    const r = await fetch(src, { cache: "reload" });
    const bmp = await createImageBitmap(await r.blob());
    try { extract(bmp, src); } finally { bmp.close(); }
  };

  // last resort for covers that may only be shown: enough for the backdrop. The next ones from the same place, like those
  // of other local files, come here right away
  const place = src => { try { const u = new URL(src, location.href); return u.protocol + u.host; } catch { return ""; } };
  const unreadable = new Set();
  const viaShown = src => {
    const im = new Image();
    im.onload = () => { unreadable.add(place(src)); extract(im, src); };
    im.onerror = () => {
      if (src !== wanted) return;
      plain();
      setTimeout(() => { if (src === wanted && src === last) last = ""; }, 10000); // then it's tried again
    };
    im.src = src;
  };
  // a song without a cover: no colours from another one
  const plain = () => {
    wanted = lastBd = "";
    bdTok++;
    apply(...FALLBACK);
    for (const l of layers) l.classList.remove("on", "under");
    dispatchEvent(new Event("cs:backdrop"));
  };

  const load = src => {
    wanted = src;
    if (unreadable.has(place(src))) return viaShown(src);
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => extract(im, src);
    im.onerror = () => viaFetch(src).catch(e => { log("fetch failed", e.message); viaShown(src); });
    im.src = src;
  };

  // pinned big cover (crossfades between songs)
  const pop = document.createElement("div");
  pop.id = "cover-pop";
  document.body.appendChild(pop);
  const hi = s => s.replace(/ab67616d0000[0-9a-f]{4}/, "ab67616d0000b273");
  const pinned = () => document.body.classList.contains("cover-pinned");
  let popSrc = "", popTok = 0;
  const show = src => {
    const u = hi(src);
    if (u === popSrc) return;
    popSrc = u;
    const id = ++popTok;
    const im = new Image();
    im.onerror = () => {
      if (u !== src && !im.retried) { im.retried = true; im.src = src; } else if (id === popTok) empty();
    };
    im.onload = () => {
      if (id !== popTok) return;
      (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => {
        if (id !== popTok) return;
        const first = !pop.children.length;
        pop.classList.remove("none");
        pop.appendChild(im);
        if (first) im.style.transition = "none";
        void im.offsetWidth;
        im.classList.add("in");
        if (first) requestAnimationFrame(() => (im.style.transition = ""));
        const old = [...pop.children].filter(x => x !== im);
        setTimeout(() => old.forEach(x => x.remove()), 800);
      });
    };
    im.src = u;
  };
  const empty = () => { popTok++; popSrc = ""; pop.replaceChildren(); pop.classList.add("none"); }; // a note (user.css)
  const setPin = on => {
    document.body.classList.toggle("cover-pinned", on);
    try { localStorage.setItem("coverPinned", on ? "1" : ""); } catch {}
    if (on && last) show(last);
  };
  try { if (localStorage.getItem("coverPinned")) document.body.classList.add("cover-pinned"); } catch {}
  pop.addEventListener("click", () => setPin(false));

  window.addEventListener("click", e => {
    const img = document.querySelector(WIDGET);
    // only what's in the player bar: not a menu or the settings lying over it. In fullscreen the large cover is there already
    if (!img?.closest("aside").contains(e.target) || html.classList.contains("full")) return;
    const r = img.getBoundingClientRect();
    if (r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      e.stopPropagation();
      e.preventDefault();
      setPin(!pinned());
    }
  }, true);

  // song-change fade (opacity only; Spotify already animates the bar thumbnail)
  const fade = el => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
  let lastText = 0;
  document.addEventListener("load", e => {
    const t = e.target;
    if (!(t instanceof HTMLImageElement) || t.dataset.testid !== "cover-art-image") return;
    const box = t.closest(BOXES);
    if (!box) return;
    const inBar = box.matches('[data-testid="now-playing-bar"]');
    if (!inBar && t.clientWidth < 150) return;
    if (!inBar) fade(t);
    if (performance.now() - lastText < 400) return;
    lastText = performance.now();
    const names = box.querySelectorAll('a[href*="/track/"], a[href*="/artist/"], a[href*="/album/"]');
    (names.length || !inBar ? names : box.querySelectorAll('[data-testid="now-playing-widget-v2"] [dir="auto"]')).forEach(fade); // no links with local files
  }, true);

  // the small cover in the player bar, up to the part that also holds the title: user.css hides it while the big one is
  // pinned. No title (yet), no mark: it would end up on more than the cover
  const tagSlot = () => {
    const img = document.querySelector(WIDGET), bar = img?.closest("aside");
    // the title of a local file isn't marked: it's the first text there
    const title = bar?.querySelector('[data-testid="context-item-link"], [data-testid="context-item-info-title"]')
      || bar?.querySelector('[data-testid="now-playing-widget-v2"] [dir="auto"]');
    for (const e of document.querySelectorAll("[data-cover-slot]")) if (!title || e.contains(title)) e.removeAttribute("data-cover-slot");
    if (!title || img.closest("[data-cover-slot]") || img.contains(title)) return;
    let el = img;
    while (!el.parentElement.contains(title)) el = el.parentElement;
    if (el !== bar) el.setAttribute("data-cover-slot", "");
  };

  // Only the player bar's: the library and other lists are full of covers too. Between two songs there's none for a
  // moment; when that lasts, the song has none, like some local files
  let bare = 0;
  setInterval(() => {
    tagSlot();
    const src = document.querySelector(WIDGET)?.src;
    if (src) bare = 0;
    else if (document.querySelector('aside [data-testid="now-playing-widget-v2"] [dir="auto"]') && ++bare === 6) {
      last = "";
      plain();
      empty();
    }
    if (!src || src === last) return;
    last = src;
    log("cover", src);
    load(src);
    if (pinned()) show(src);
  }, 400);

  addEventListener("cs:settings", e => {
    const changed = id => e.detail.includes(id);
    if ((changed("fixed") || changed("accent")) && (last || bare || html.dataset.accent)) paint();
    if (!last) { // nothing playing yet: the first cover picks up the rest by itself
      if (!html.classList.contains("bd-on")) layers.forEach(l => l.classList.remove("on", "under"));
      return;
    }
    if (changed("dim")) load(last); // redraws the backdrop
    else if (changed("backdrop")) {
      if (html.classList.contains("bd-on")) setBackdrop(lastBd); else layers.forEach(l => l.classList.remove("on", "under"));
    }
  });

  // The address bar never changes in Spotify: its router keeps the page's address, and React hands that router down to
  // everything on the page
  let router = null;
  const address = () => {
    const mv = document.getElementById("main-view");
    if (!router && mv) for (let f = mv[Object.keys(mv).find(k => k.startsWith("__reactFiber$"))]; f && !router; f = f.return) {
      const n = f.memoizedProps?.value?.navigator;
      if (typeof n?.location?.pathname === "string") router = n;
    }
    return router?.location.pathname ?? null;
  };

  // profile pages keep stock Spotify colours
  const checkPage = () => {
    const at = address();
    if (at !== null) return void html.classList.toggle("is-profile", /^\/(user\/[^/]|id\/[^/]+\/username\/)/.test(at));
    const head = (document.querySelector("#main-view main")?.textContent || "").slice(0, 80);
    html.classList.toggle("is-profile", head.includes("Profile"));
  };
  // reading textContent is expensive on big playlists, so only do it when the page changes;
  // "cs:page" comes from header.js and covers page swaps that don't touch the URL
  let path = "", retries = [];
  const pageChanged = () => {
    path = address();
    retries.forEach(clearTimeout);
    checkPage();
    retries = [400, 1200].map(ms => setTimeout(checkPage, ms));
  };
  pageChanged();
  setInterval(() => { if (address() !== path) pageChanged(); }, 700);
  addEventListener("popstate", pageChanged);
  addEventListener("cs:page", pageChanged);

  // The panel sometimes ends up without the cover although the player bar has it, mostly with local files. When that
  // lasts, show the bar's there (user.css)
  let without = 0;
  const lend = () => {
    const slot = document.querySelector('[data-npv-root] [data-testid="cover-art-slot"]'), im = document.querySelector(WIDGET);
    const lacks = !!slot?.querySelector('[data-testid="cover-art-placeholder"]');
    without = lacks ? without + 1 : 0;
    const on = without > 2 && !!im?.naturalWidth;
    if (on) {
      const v = `url(${JSON.stringify(hi(im.currentSrc || im.src))})`;
      if (html.style.getPropertyValue("--npv-cover") !== v) html.style.setProperty("--npv-cover", v);
    } else if (without > 4) html.style.removeProperty("--npv-cover"); // not to be seen again under the next one
    if (slot && slot.hasAttribute("data-lent") !== on) slot.toggleAttribute("data-lent", on);
  };
  setInterval(() => { if (!document.hidden) lend(); }, 400);

  // the cover in the now playing panel, once it's loaded: user.css keeps it in place while the next one loads.
  // Changed only after the fade above, when the image covers it completely
  let newest = null;
  document.addEventListener("load", ({ target: im }) => {
    if (!im.matches?.('[data-npv-root] [data-testid="cover-art-slot"] img')) return;
    newest = im;
    const src = im.currentSrc || im.src;
    Promise.allSettled(im.getAnimations().map(a => a.finished)).then(() => {
      if (newest === im) html.style.setProperty("--npv-cover", `url(${JSON.stringify(src)})`);
    });
  }, true);
})();