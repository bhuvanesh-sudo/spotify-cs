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

  const song = () => {
    const bar = document.querySelector(BAR);
    const t = bar?.querySelector('[data-testid="context-item-link"]');
    const by = bar?.querySelector('[data-testid="now-playing-widget-v2-byline"]');
    const meta = navigator.mediaSession?.metadata; // local files, for example, have no link
    const names = new Set([...by?.querySelectorAll('[dir="auto"]') || []].map(a => a.textContent.trim()));
    return {
      ad: !t && !!bar?.querySelector('[data-testid="context-item-info-title"]'),
      title: t?.textContent.trim() || meta?.title || "",
      artist: [...names].join(", ") || by?.textContent.trim() || meta?.artist || "",
      cover: bar?.querySelector('img[data-testid="cover-art-image"]')?.src.replace(/ab67616d0000[0-9a-f]{4}/, "ab67616d0000b273") || "",
    };
  };

  let cover = "";
  const draw = s => {
    if (title.textContent !== s.title) title.textContent = s.title;
    if (artist.textContent !== s.artist) artist.textContent = s.artist;
    if (!s.cover || s.cover === cover) return;
    const src = cover = s.cover, im = new Image();
    im.onload = () => {
      if (src !== cover) return; // skipped on already
      const old = [...art.children];
      art.append(im);
      im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: "ease" }).finished.then(() => old.forEach(o => o.remove()), () => {});
    };
    im.onerror = () => { if (src === cover) cover = ""; }; // tried again on the next look
    im.src = src;
  };

  // class names change with every Spotify version, so its parts are recognised by what they hold and tagged
  let box = null, bar = null;
  const tag = (e, name) => { if (e && !e.hasAttribute(name)) e.setAttribute(name, ""); };
  const tagParts = () => {
    tag(box, "data-full");
    tag(bar, "data-full-bar");
    for (const e of box.parentElement.children) if (e !== box && getComputedStyle(e).gridColumnStart === "right-sidebar") tag(e, "data-full-side");
    tag(box.querySelector(".over-cinema-scroll")?.previousElementSibling, "data-full-scroll");
    for (const m of box.querySelectorAll('[style*="--cinema-mode-bg-color"]')) tag(m, "data-full-media");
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
  };

  // start in lyrics mode the first time; after that Spotify remembers whichever mode was picked last
  const FIRST = "fullscreenLyrics";
  let first = false;
  try { first = !localStorage.getItem(FIRST); } catch {}
  const seen = () => { first = false; try { localStorage.setItem(FIRST, "1"); } catch {} };

  const paint = () => {
    const src = document.querySelector(".bd.on")?.style.backgroundImage || "";
    if (back.style.backgroundImage !== src) back.style.backgroundImage = src;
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
        parts.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-checked"] });
      }
    }
    const use = box && !root.classList.contains("no-full");
    flag("full", use);
    const s = use && song(), m = use && mode(), look = use && !s.ad && m !== "video";
    if (box) { // even when not restyled: the hidden top bar needs some of the tags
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
    flag("full-view", look && !moving() && (m === "artwork" || root.classList.contains("full-lyrics")));
    if (look) place();
    if (!look || m === "lyrics") { flag("full-scrolled", false); view.style.removeProperty("--scroll"); }
    if (look && first && !moving()) {
      const b = box.querySelector('[role="radiogroup"] [value="lyrics"]:not([disabled])');
      if (m === "lyrics") seen(); else if (b) { seen(); b.click(); }
    }
  };
  const sizes = new ResizeObserver(() => { if (box?.isConnected && root.classList.contains("full-look")) place(); });
  const parts = new MutationObserver(list => {
    // lyrics move on line by line, which changes nothing here
    if (list.some(m => !m.target.closest?.("[data-full-lyrics], [data-full-back]"))) update();
  });
  // Spotify adds the view between setting "during" and drawing the next frame, so this is in time for its opening
  // animation (attribute names are stored in lower case)
  new MutationObserver(update).observe(root, { attributeFilter: ["data-transition", "data-cinema-npv-duringenter", "data-cinema-npv-postenter", "data-cinema-library-npv-duringenter"] });
  addEventListener("cs:settings", update);
  addEventListener("cs:backdrop", () => { if (box) paint(); });
  addEventListener("click", e => { if (e.isTrusted && e.target.closest?.('[role="radiogroup"] [role="radio"]') && box?.contains(e.target)) seen(); }, true);
  // the cover moves off and fades to make room for the cards; beside lyrics it stays
  document.addEventListener("scroll", e => {
    if (!box?.contains(e.target) || root.classList.contains("full-lyrics")) return;
    view.style.setProperty("--scroll", -e.target.scrollTop + "px");
    flag("full-scrolled", e.target.scrollTop > 40);
  }, { capture: true, passive: true });
  setInterval(() => { if (!document.hidden) update(); }, 500);
})();
