(() => {
  const FALLBACK = ["#e8e4da", "#f5f2ea"]; // off-white, for covers with no real colour
  const root = document.documentElement.style;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 48;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  const log = (...a) => console.log("[accent]", ...a);
  const WIDGET = 'aside[data-testid="now-playing-bar"] img[data-testid="cover-art-image"]';
  const ANY = 'img[data-testid="cover-art-image"]';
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

  // blurred cover backdrop: two layers, decoded before crossfading
  const html = document.documentElement;
  html.classList.add("bd-on"); // settings.js takes it off again if the backdrop is switched off
  const layers = [0, 1].map(() => {
    const d = document.createElement("div");
    d.className = "bd";
    document.body.prepend(d);
    return d;
  });
  const bcv = document.createElement("canvas");
  bcv.width = bcv.height = 128;
  const bctx = bcv.getContext("2d");
  // blur, zoom and darken once here at 128px, so the window only has one plain image to draw
  const DIM = .8; // higher is darker; the settings panel overrides it
  const backdrop = img => {
    bctx.filter = "blur(3.6px) saturate(1.3)";
    bctx.drawImage(img, -13, -13, 154, 154);
    bctx.filter = "none";
    bctx.fillStyle = `rgba(10, 11, 13, ${html.dataset.dim || DIM})`;
    bctx.fillRect(0, 0, 128, 128);
    return bcv.toDataURL("image/png");
  };
  let cur = 0, lastBd = "", bdTok = 0;
  const setBackdrop = async bd => {
    if (!bd || !html.classList.contains("bd-on")) return;
    const id = ++bdTok;
    const im = new Image();
    im.src = bd;
    try { await im.decode(); } catch {}
    if (id !== bdTok) return;
    const next = layers[1 - cur];
    next.style.backgroundImage = `url("${bd}")`;
    requestAnimationFrame(() => {
      next.classList.add("on");
      layers[cur].classList.remove("on");
      cur = 1 - cur;
      dispatchEvent(new Event("cs:backdrop")); // fullscreen.js shows it too
    });
  };

  let fromCover = FALLBACK;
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
  };

  const extract = img => {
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
    } catch (e) { log("extract failed", e.message); apply(...FALLBACK); }
  };

  const viaFetch = async src => {
    const r = await fetch(src, { cache: "reload" });
    const bmp = await createImageBitmap(await r.blob());
    try { extract(bmp); } finally { bmp.close(); }
  };

  const load = src => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => extract(im);
    im.onerror = () => viaFetch(src).catch(e => { log("fetch failed", e.message); apply(...FALLBACK); });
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
    im.onerror = () => { if (im.src !== src) { im.onerror = null; im.src = src; } };
    im.onload = () => {
      if (id !== popTok) return;
      (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => {
        if (id !== popTok) return;
        const first = !pop.children.length;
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
  const setPin = on => {
    document.body.classList.toggle("cover-pinned", on);
    try { localStorage.setItem("coverPinned", on ? "1" : ""); } catch {}
    if (on && last) show(last);
  };
  try { if (localStorage.getItem("coverPinned")) document.body.classList.add("cover-pinned"); } catch {}
  pop.addEventListener("click", () => setPin(false));

  window.addEventListener("click", e => {
    const img = document.querySelector(WIDGET);
    if (!img || e.target.closest?.("#cat")) return;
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
    box.querySelectorAll('a[href*="/track/"], a[href*="/artist/"], a[href*="/album/"]').forEach(fade);
  }, true);

  // the small cover in the player bar, up to the part that also holds the title: user.css hides it while the big one is
  // pinned. Text that can't be seen doesn't count as text here, so not while the bar is invisible (now-playing mode)
  const tagSlot = () => {
    const img = document.querySelector(WIDGET), bar = img?.closest("aside");
    if (!img || img.closest("[data-cover-slot]") || !img.checkVisibility({ visibilityProperty: true })) return;
    let el = img;
    while (el.parentElement !== bar && !el.parentElement.innerText.trim()) el = el.parentElement;
    el.setAttribute("data-cover-slot", "");
  };

  setInterval(() => {
    tagSlot();
    const src = (document.querySelector(WIDGET) || document.querySelector(ANY))?.src
      || navigator.mediaSession?.metadata?.artwork?.slice(-1)[0]?.src;
    if (!src || src === last) return;
    last = src;
    log("cover", src);
    load(src);
    if (pinned()) show(src);
  }, 400);

  addEventListener("cs:settings", e => {
    const changed = id => e.detail.includes(id);
    if ((changed("fixed") || changed("accent")) && (last || html.dataset.accent)) paint();
    if (!last) return; // nothing playing yet: the first cover picks up the rest by itself
    if (changed("dim")) load(last); // redraws the backdrop
    else if (changed("backdrop")) {
      if (html.classList.contains("bd-on")) setBackdrop(lastBd); else layers.forEach(l => l.classList.remove("on"));
    }
  });

  // profile pages keep stock Spotify colours
  const checkPage = () => {
    const head = (document.querySelector("#main-view main")?.textContent || "").slice(0, 80);
    html.classList.toggle("is-profile", /^\/user\//.test(location.pathname) || head.includes("Profile"));
  };
  // reading textContent is expensive on big playlists, so only do it when the page changes;
  // "cs:page" comes from header.js and covers page swaps that don't touch the URL
  let path = "", retries = [];
  const pageChanged = () => {
    path = location.pathname;
    retries.forEach(clearTimeout);
    checkPage();
    retries = [400, 1200].map(ms => setTimeout(checkPage, ms));
  };
  pageChanged();
  setInterval(() => { if (location.pathname !== path) pageChanged(); }, 700);
  addEventListener("popstate", pageChanged);
  addEventListener("cs:page", pageChanged);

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