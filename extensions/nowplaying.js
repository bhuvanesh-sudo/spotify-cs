(() => {
  // Now-playing mode: after a while without input, Spotify fades out and leaves the cover, title, artist
  // and cat over the backdrop. Any input brings it back. Alt+N starts it right away.
  // settings.js puts the wait in minutes on <html data-idle>, or nothing when the mode is off.
  const root = document.documentElement;
  const BAR = 'aside[data-testid="now-playing-bar"]';
  const el = (cls, tag = "div") => { const e = document.createElement(tag); e.className = cls; return e; };
  const view = el(""), art = el("art"), title = el("title"), artist = el("artist");
  view.id = "now-playing";
  view.setAttribute("aria-hidden", "true");
  view.append(art, title, artist);
  document.body.append(view);

  const song = () => {
    const bar = document.querySelector(BAR);
    if (!bar) return null;
    // songs and podcasts first, then the different markup Spotify uses for ads
    const t = bar.querySelector('[data-testid="context-item-link"]') || bar.querySelector('[data-testid="context-item-info-title"]');
    const by = bar.querySelector('[data-testid="now-playing-widget-v2-byline"]') || t?.nextElementSibling;
    const meta = navigator.mediaSession?.metadata; // local files have no link, just text
    const text = (t || bar.querySelector('[data-testid="now-playing-widget-v2"] [dir="auto"]'))?.textContent.trim() || meta?.title;
    if (!text) return null;
    // a set, because scrolling text can hold a second copy of the names
    const names = new Set([...by?.querySelectorAll('[dir="auto"]') || []].map(a => a.textContent.trim()));
    return {
      title: text,
      artist: [...names].join(", ") || by?.textContent.trim() || meta?.artist || "",
      cover: bar.querySelector('img[data-testid="cover-art-image"]')?.src.replace(/ab67616d0000[0-9a-f]{4}/, "ab67616d0000b273") || "",
    };
  };

  let cover = "", gone = 0;
  const draw = () => {
    const s = song();
    if (!s) return false;
    if (title.textContent !== s.title || artist.textContent !== s.artist) {
      title.textContent = s.title;
      artist.textContent = s.artist;
      if (on) for (const e of [title, artist]) e.animate([{ opacity: 0 }, {}], { duration: 600, easing: "ease" });
    }
    if (s.cover) { gone = 0; art.classList.remove("none"); } else { // none for a moment between two songs. Some local files have none at all
      gone ||= performance.now();
      if (performance.now() - gone > 2500 && !art.classList.contains("none")) { cover = ""; art.replaceChildren(); art.classList.add("none"); }
    }
    if (s.cover && s.cover !== cover) {
      cover = s.cover;
      const im = new Image();
      im.onload = () => {
        if (im.src !== cover) return; // skipped on already
        const old = [...art.querySelectorAll("img")];
        art.append(im);
        im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: "ease" }).finished.then(() => old.forEach(o => o.remove()));
      };
      im.onerror = () => setTimeout(() => { if (im.src === cover) cover = ""; }, 10000); // then it's tried again
      im.src = cover;
      cover = im.src;
    }
    return true;
  };

  document.addEventListener("visibilitychange", () => { if (!document.hidden) lastInput = performance.now(); }); // back from minimised
  const first = () => { gone = -Infinity; return draw(); }; // starting on a song without a cover: the note right away
  let on = false, lastInput = performance.now(), mx = 0, my = 0;
  const change = v => { on = v; root.classList.toggle("np", v); dispatchEvent(new Event("cs:np")); };
  const start = () => {
    const full = document.fullscreenElement; // topbar.js sometimes claims <html> is, which doesn't count
    if (on || (full && full !== root) || document.querySelector("#theme-settings:not([hidden])") || !first()) return void console.log("[nowplaying] can't start: panel open, fullscreen, or no song found");
    change(true);
  };

  addEventListener("keydown", e => {
    if (!on && e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && !e.repeat && e.code === "KeyN") {
      e.preventDefault();
      e.stopImmediatePropagation();
      return start();
    }
    if (on && (e.key === "Alt" || e.repeat)) return; // still held from Alt+N, or the start of Alt+S
    wake();
  }, true);
  const wake = () => { lastInput = performance.now(); if (on) change(false); };
  for (const t of ["mousedown", "wheel", "touchstart"]) addEventListener(t, wake, { capture: true, passive: true });
  addEventListener("mousemove", e => {
    // the page changing under a still pointer also sends mousemove, and a bumped desk moves it a little
    if (Math.hypot(e.screenX - mx, e.screenY - my) < (on ? 8 : 1)) return;
    mx = e.screenX; my = e.screenY;
    wake();
  }, { capture: true, passive: true });

  // playing means the elapsed time keeps changing: works in every language, unlike the button's label
  let time = "", ticked = -1e9;
  // reading along counts as being here: in the expanded view (from fullscreen.js) or on the lyrics page, not the small preview
  const reading = () => [...(document.querySelector("[data-full]") || document).querySelectorAll('[data-testid="lyrics-line"]')].some(e => {
    if (e.closest('[data-testid="lyrics-npv-section"]') || !e.checkVisibility({ visibilityProperty: true })) return false;
    const r = e.getBoundingClientRect();
    return r.height && r.bottom > 0 && r.top < innerHeight;
  });
  setInterval(() => {
    if (document.hidden) return;
    if (on) return void draw();
    const wait = +root.dataset.idle;
    if (!wait) return;
    const now = performance.now(), t = document.querySelector(BAR + ' [data-testid="playback-position"]')?.textContent || "";
    if (t !== time) { time = t; ticked = now; }
    // looked at a little early, as the lyrics are gone for a moment between two songs
    if (now - lastInput >= wait * 60000 - 5000 && reading()) return void (lastInput = now);
    if (now - lastInput >= wait * 60000 && now - ticked < 3000) start();
  }, 1000);
})();
