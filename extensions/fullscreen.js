(() => {
  // Fullscreen look: restyles Spotify's fullscreen, which is also what the Expand arrow on the now-playing panel
  // opens. Blurred cover behind, large cover and title, and beside them the lyrics. Spotify only loads lyrics in
  // its own lyrics mode, so that mode gets the cover added; without lyrics it falls back to artwork by itself.
  // Classes on <html>: full (it's open), full-look (restyled), full-view (our cover shows), full-lyrics, full-idle, full-scrolled.
  // Its other modes (looping video, artist photo) keep their layout. Music videos and ads are left alone.
  const root = document.documentElement;
  const BAR = 'aside[data-testid="now-playing-bar"]';
  const el = cls => { const e = document.createElement("div"); e.className = cls; return e; };
  const view = el(""), art = el("art"), title = el("title"), artist = el("artist");
  view.id = "full-cover";
  view.setAttribute("aria-hidden", "true");
  view.append(art, title, artist);
  document.body.append(view);
  const back = el("");
  back.setAttribute("data-full-back", "");
  // the same picture again over the top and bottom of the lyrics, which so fade out before the header and the controls
  const edge = el("");
  edge.setAttribute("data-full-edge", "");

  const song = () => {
    const bar = document.querySelector(BAR);
    const t = bar?.querySelector('[data-testid="context-item-link"]');
    const by = bar?.querySelector('[data-testid="now-playing-widget-v2-byline"]');
    const meta = navigator.mediaSession?.metadata;
    const plain = bar?.querySelector('[data-testid="now-playing-widget-v2"] [dir="auto"]'); // local files have no link, just text
    const names = new Set([...by?.querySelectorAll('[dir="auto"]') || []].map(a => a.textContent.trim()));
    return {
      ad: !t && !!bar?.querySelector('[data-testid="context-item-info-title"]'),
      title: (t || plain)?.textContent.trim() || meta?.title || "",
      artist: [...names].join(", ") || by?.textContent.trim() || meta?.artist || "",
      cover: bar?.querySelector('img[data-testid="cover-art-image"]')?.src.replace(/ab67616d0000[0-9a-f]{4}/, "ab67616d0000b273") || "",
    };
  };

  let cover = "", gone = 0;
  const draw = s => {
    if (title.textContent !== s.title || artist.textContent !== s.artist) {
      title.textContent = s.title;
      artist.textContent = s.artist;
      if (root.classList.contains("full-view")) for (const e of [title, artist]) e.animate([{ opacity: 0 }, {}], { duration: 600, easing: "ease" });
    }
    if (s.cover) { gone = 0; art.classList.remove("none"); } else { // none for a moment between two songs. Some local files have none at all
      gone ||= performance.now();
      if (performance.now() - gone > 2500 && !art.classList.contains("none")) { cover = ""; art.replaceChildren(); art.classList.add("none"); }
    }
    if (!s.cover || s.cover === cover) return;
    const src = cover = s.cover, im = new Image();
    im.onload = () => {
      if (src !== cover) return; // skipped on already
      const old = [...art.children];
      art.append(im);
      im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: "ease" }).finished.then(() => old.forEach(o => o.remove()), () => {});
    };
    im.onerror = () => setTimeout(() => { if (src === cover) cover = ""; }, 10000); // then it's tried again
    im.src = src;
  };

  // class names change with every Spotify version, so its parts are recognised by what they hold and tagged
  let box = null, bar = null;
  const tag = (e, name) => { if (e && !e.hasAttribute(name)) e.setAttribute(name, ""); };
  const tagParts = () => {
    tag(box, "data-full");
    tag(bar, "data-full-bar");
    for (const e of box.parentElement.children) if (e !== box && getComputedStyle(e).gridColumnStart === "right-sidebar") tag(e, "data-full-side");
    const after = box.querySelector(".over-cinema-scroll"), before = after?.previousElementSibling;
    const scroll = before === edge ? edge.previousElementSibling : before;
    tag(scroll, "data-full-scroll");
    if (scroll && scroll.nextElementSibling !== edge) scroll.after(edge); // over the lyrics, under the header and the Sync button
    // Spotify's gradient is an empty layer behind everything else. For a second or two after opening it's plain grey, until
    // the cover's colours are worked out, so those can't be what it's recognised by
    for (const e of box.querySelectorAll("[data-full-scroll] div:empty:first-child")) {
      if (e.parentElement.hasAttribute("data-full-media")) continue;
      const s = getComputedStyle(e);
      if (s.position === "absolute" && s.zIndex === "-1") tag(e.parentElement, "data-full-media");
    }
    for (const m of box.querySelectorAll('[style*="--cinema-mode-bg-color"]')) tag(m, "data-full-media");
    for (const l of box.querySelectorAll('[data-full-media] > div:not([data-full-lyrics])')) if (l.querySelector('[data-testid="lyrics-line"]')) tag(l, "data-full-lyrics");
    for (const l of box.querySelectorAll('[style*="--lyrics-color-background"]')) { tag(l, "data-full-lyrics"); tag(l.parentElement, "data-full-media"); }
    if (back.parentElement !== box) box.append(back);
    // what follows the picture further up the tree are the cards about the artist
    let below = null;
    for (let e = box.querySelector("[data-full-media]"); e && e !== box; e = e.parentElement) {
      if (e.hasAttribute("data-overlayscrollbars-viewport") || e.hasAttribute("data-full-scroll")) break;
      const n = e.nextElementSibling;
      if (n && !n.querySelector("[data-full-media]") && !n.classList.contains("os-scrollbar") && !e.parentElement.hasAttribute("data-full-media")) below = n;
    }
    tag(below, "data-full-cards");
    // in the player bar everything but the progress line fades when idle
    for (let e = bar?.querySelector('[data-testid="playback-progressbar"]'); e && e !== bar; e = e.parentElement)
      for (const s of e.parentElement.children) if (s !== e) tag(s, "data-full-fade");
  };

  const mode = () => box.querySelector('[role="radiogroup"] [aria-checked="true"]')?.value
    || (box.querySelector('[data-testid="video-player-cinema"]') ? "video" : "artwork");
  const place = () => {
    const r = box.getBoundingClientRect(), end = Math.min(r.bottom, bar?.getBoundingClientRect().top || r.bottom), h = end - r.top;
    const side = root.classList.contains("full-lyrics");
    const s = Math.round(side ? Math.min(r.width * .34, h * .62) : Math.min(r.width * .5, h * .66));
    for (const [k, v] of Object.entries({ x: r.left + r.width * (side ? .27 : .5), y: r.top + h * .52, s })) {
      if (view.style.getPropertyValue("--" + k) !== v + "px") view.style.setProperty("--" + k, v + "px");
    }
    aim?.();
  };

  // The fullscreen button also changes the window's size, and the browser drops Spotify's opening and closing animation
  // when that happens. So there it's skipped, and a copy of the cover (#cover-flight) travels between the small cover and
  // the large one instead. It stays put until the window has its new size.
  const BUTTON = '[data-testid="fullscreen-mode-button"]';
  let toggled = -1e9, resizing = null, sized = () => {}, aim = null, land = null;
  addEventListener("click", e => {
    if (!e.target.closest?.(BUTTON)) return;
    toggled = performance.now();
    resizing = new Promise(r => { sized = r; setTimeout(r, 500); }); // or it doesn't change at all
  }, true);
  document.addEventListener("fullscreenchange", () => { toggled = performance.now(); sized(); }); // Esc comes in here
  // the small cover on screen: pinned, in the now playing panel, or in the player bar
  const small = () => [document.body.classList.contains("cover-pinned") && document.getElementById("cover-pop"),
    document.querySelector('[data-npv-root] [data-testid="cover-art-slot"] img'), document.querySelector(`${BAR} img[data-testid="cover-art-image"]`)]
    .find(e => {
      const r = e && e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect();
      return r?.width && r.left >= 0 && r.right <= innerWidth && r.top + r.height / 2 > 0 && r.top + r.height / 2 < innerHeight;
    });
  const large = () => root.classList.contains("full-view") ? art : null;
  const drawn = () => new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 100); }); // no frames while minimised
  const SIZE = 640; // the copy only ever gets smaller than this, so it stays sharp
  const carry = async (opening, from, src) => {
    land?.();
    const target = opening ? large : small, playing = [];
    const fade = (e, opts) => { const a = e.animate([{ opacity: 0 }, {}], { duration: 300, easing: "ease", fill: "backwards", ...opts }); playing.push(a); return a; };
    let copy = null, over = false;
    const done = land = () => {
      if (over) return;
      over = true;
      if (land === done) land = aim = null;
      copy?.remove();
      root.classList.remove("full-fly");
      for (const a of playing) a.cancel();
      for (const e of document.querySelectorAll("[data-away]")) e.removeAttribute("data-away");
    };
    const at = r => `translate(${r.left}px, ${r.top}px) scale(${r.width / SIZE})`;
    if (from && src) {
      copy = new Image(SIZE, SIZE);
      copy.id = "cover-flight";
      copy.decoding = "sync";
      copy.src = src;
      copy.style.transform = at(from);
      document.body.append(copy);
      root.classList.add("full-fly"); // the large cover itself is out of sight meanwhile (user.css)
    }
    // opening, the view fades in over the page. Closing, the page waits until the window has its size
    const waiting = opening ? [title, artist] : [...document.getElementById("main-view")?.parentElement.children || []].filter(e => !e.querySelector(BAR));
    if (opening && box) fade(box);
    // user.css. The whole slot, as the last cover is kept behind the picture in it too
    const hide = e => (e.closest('[data-testid="cover-art-slot"]') || e).setAttribute("data-away", "");
    if (!opening && copy && small()) hide(small()); // not there twice
    const held = waiting.map(e => { const a = fade(e); a.pause(); return a; });
    await resizing;
    if (over) return;
    await drawn();
    if (over) return;
    update(); // the player bar may have moved after the view did
    for (const a of held) a.play();
    const goal = copy && target();
    if (!goal) {
      if (copy) await copy.animate([{}, { opacity: 0 }], { duration: 200, fill: "forwards" }).finished.catch(() => {});
      return done();
    }
    if (!opening) hide(goal); // it can be another one by now
    const way = () => [{ transform: at(from) }, { transform: at(goal.getBoundingClientRect()) }];
    const flight = copy.animate(way(), { duration: 480, easing: "cubic-bezier(.3, .7, .2, 1)", fill: "forwards" });
    aim = () => flight.effect.setKeyframes(way()); // its place may still change on the way
    await flight.finished.catch(() => {});
    done();
  };
  const animated = document.startViewTransition;
  if (animated) document.startViewTransition = function (...args) {
    const v = animated.apply(this, args);
    if (!/^cinema-(library-)?npv$/.test(root.dataset.transition || "") || root.classList.contains("no-full") || performance.now() - toggled > 1000) return v;
    // the page is still as it was: it changes a moment later
    const opening = !box?.isConnected, cover = opening ? small() : large(), from = cover?.getBoundingClientRect();
    const src = [...art.children].pop()?.src;
    v.ready.catch(() => {});
    v.skipTransition();
    v.updateCallbackDone.then(() => { update(); return carry(opening, from, src); }).catch(e => { land?.(); console.log("[fullscreen]", e.message); });
    return v;
  };

  // start in lyrics mode the first time; after that Spotify remembers whichever mode was picked last
  const FIRST = "fullscreenLyrics";
  let first = false;
  try { first = !localStorage.getItem(FIRST); } catch {}
  const seen = () => { first = false; try { localStorage.setItem(FIRST, "1"); } catch {} };

  const paint = () => {
    const on = document.querySelector(".bd.on"), src = on?.style.backgroundImage || "", drawn = on?.querySelector("canvas") || null;
    for (const e of [back, edge]) {
      if (e.style.backgroundImage !== src) e.style.backgroundImage = src;
      if (e.drawn === drawn) continue; // a picture that can only be drawn, not copied by address (accent.js)
      e.drawn = drawn;
      const copy = drawn?.cloneNode();
      copy?.getContext("2d").drawImage(drawn, 0, 0);
      e.replaceChildren(...copy ? [copy] : []);
    }
  };
  // Spotify brings its controls up whenever the music stops, which includes the gap between two songs, and when a
  // shortcut pauses or skips. Only the mouse (and Tab, to reach the controls) should. It remembers whether they're
  // hidden in one place, and does nothing when told to go where it already is: so while nobody touched the mouse,
  // that place claims they're showing.
  let touched = 0, held = null, tries = 0;
  const touch = () => { touched = performance.now(); };
  let mx = -1, my = -1;
  addEventListener("pointermove", e => {
    if (e.screenX === mx && e.screenY === my) return; // the page moved, not the mouse
    mx = e.screenX;
    my = e.screenY;
    touch();
  }, { capture: true, passive: true });
  for (const t of ["pointerdown", "wheel"]) addEventListener(t, touch, { capture: true, passive: true });
  addEventListener("keydown", e => { if (e.key === "Tab") touch(); }, true);
  const holding = () => !!box?.isConnected && !root.classList.contains("no-hold") && performance.now() - touched > 1000;
  // that place has no name: it's the yes/no React keeps right before the function which it hands down to switch it
  const findHold = () => {
    let f = box[Object.keys(box).find(k => k.startsWith("__reactFiber$"))];
    const handed = new Set();
    for (; f; f = f.return) {
      if (typeof f.memoizedProps?.value === "function") handed.add(f.memoizedProps.value);
      if (!handed.size || !f.memoizedState || typeof f.memoizedState !== "object") continue;
      let before = null;
      for (let h = f.memoizedState; h && typeof h === "object"; before = h, h = h.next) {
        const kept = before?.memoizedState;
        if (Array.isArray(h.memoizedState) && handed.has(h.memoizedState[0]) && kept && typeof kept.current === "boolean") return kept;
      }
    }
    return null;
  };
  const hold = () => {
    if (held || tries >= 10) return;
    tries++;
    held = findHold();
    if (!held) { if (tries === 10) console.log("[fullscreen] controls can't be held back in this Spotify version"); return; }
    let hidden = held.current;
    Object.defineProperty(held, "current", {
      configurable: true,
      get: () => hidden && !holding(),
      set: v => { if (v || !hidden || !holding()) hidden = v; },
    });
  };

  const flag = (c, on) => { if (root.classList.contains(c) !== !!on) root.classList.toggle(c, !!on); };
  const moving = () => /cinema-(library-)?npv/.test(root.dataset.transition || "");
  const update = () => {
    const now = document.querySelector(".over-cinema-scroll")?.parentElement || null;
    if (now !== box) {
      sizes.disconnect();
      parts.disconnect();
      box = now;
      view.style.removeProperty("--scroll");
      if (box) {
        sizes.observe(box);
        parts.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-checked", "style"] });
      }
    }
    const use = box && !root.classList.contains("no-full");
    flag("full", use);
    const s = use && song(), m = use && mode(), look = use && !s.ad && m !== "video";
    if (box) { // even when not restyled: the hidden top bar needs some of the tags
      hold();
      bar = document.querySelector(BAR)?.parentElement || null;
      tagParts();
    }
    if (look) {
      paint();
      draw(s);
    }
    flag("full-look", look);
    flag("full-lyrics", look && m === "lyrics" && box.clientWidth > 900);
    // Spotify only sets this once its controls have faded
    const idle = !!box && !!getComputedStyle(box).getPropertyValue("--bottom-bar-height").trim();
    flag("full-idle", look && idle);
    flag("view-idle", idle); // for topbar.js, restyled or not
    // from the first moment on, as it takes part in Spotify's animation (user.css)
    flag("full-view", look && (m === "artwork" || root.classList.contains("full-lyrics")));
    if (look) place();
    if (!look || m === "lyrics") { flag("full-scrolled", false); view.style.removeProperty("--scroll"); }
    if (look && first && !moving()) {
      const b = box.querySelector('[role="radiogroup"] [value="lyrics"]:not([disabled])');
      if (m === "lyrics") seen(); else if (b) { seen(); b.click(); }
    }
  };
  const sizes = new ResizeObserver(() => { if (box?.isConnected && root.classList.contains("full-look")) place(); });
  const parts = new MutationObserver(list => {
    // of the styles only one matters: the colours a layer gets once Spotify has them, by which it's recognised. In
    // time for the frame that would show them. The rest changes on every frame of an animation
    const late = m => /--(cinema-mode-bg|lyrics)-color/.test(m.target.getAttribute("style") || "") && !m.target.matches("[data-full-media], [data-full-lyrics]");
    // lyrics move on line by line, which changes nothing here
    if (list.some(m => m.attributeName === "style" ? late(m) : !m.target.closest?.("[data-full-lyrics], [data-full-back]"))) update();
  });
  // Spotify adds the view between setting "during" and drawing the next frame, so this is in time for its opening
  // animation (attribute names are stored in lower case)
  new MutationObserver(update).observe(root, { attributeFilter: ["data-transition", "data-cinema-npv-duringenter", "data-cinema-npv-postenter", "data-cinema-library-npv-duringenter"] });
  // without that animation, for example when the window changes size at the same time: the view is added next to the page
  const arrivals = new MutationObserver(update);
  let grid = null;
  const watch = () => {
    const g = document.getElementById("main-view")?.parentElement;
    if (!g || g === grid) return;
    arrivals.disconnect();
    arrivals.observe(grid = g, { childList: true });
  };
  watch();
  addEventListener("cs:settings", update);
  addEventListener("cs:backdrop", () => { if (box) paint(); });
  addEventListener("click", e => { if (e.isTrusted && e.target.closest?.('[role="radiogroup"] [role="radio"]') && box?.contains(e.target)) seen(); }, true);
  // the cover moves off and fades to make room for the cards; beside lyrics it stays
  document.addEventListener("scroll", e => {
    if (!box?.contains(e.target) || root.classList.contains("full-lyrics")) return;
    view.style.setProperty("--scroll", -e.target.scrollTop + "px");
    flag("full-scrolled", e.target.scrollTop > 40);
  }, { capture: true, passive: true });
  setInterval(() => {
    if (document.hidden) return;
    watch();
    update();
    if (!box && !root.classList.contains("no-full")) draw(song()); // so the cover is loaded by the time it opens
  }, 500);
})();
