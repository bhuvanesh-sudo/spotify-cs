(() => {
  // The three dots and minimise / maximise / close aren't page elements: Spotify's native window
  // draws them, vertically centred in a title bar whose height the page reports (64px normally).
  // Reporting their own height puts them flush in the corners. 
  const HEIGHT = 40; // 1-127
  const STRIP = 10;  // black strip left at the top while the bar is hidden
  const SERVICE = "spotify.desktop.update_ui_esperanto.proto.DesktopUpdateUi";
  const log = (...a) => console.log("[topbar]", ...a);

  // same framing Spotify uses: service, method and protobuf payload, each prefixed with its length
  const frame = parts => {
    const buf = new ArrayBuffer(parts.reduce((n, p) => n + 4 + p.length, 0));
    const view = new DataView(buf), out = new Uint8Array(buf);
    let at = 0;
    for (const p of parts) {
      view.setInt32(at, p.length);
      out.set(p, at + 4);
      at += 4 + p.length;
    }
    return buf;
  };

  const native = window.executeEsperantoCall;
  const enc = new TextEncoder();
  const message = (method, payload) => frame([enc.encode(SERVICE), enc.encode(method), new Uint8Array(payload)]);
  const call = (method, payload) => {
    if (typeof native !== "function") return log("native bridge not available");
    try {
      native.call(window, {
        request: message(method, payload),
        persistent: false,
        onSuccess: () => {},
        onFailure: (code, msg) => log(method, "failed", code, msg),
      });
    } catch (e) { log(method, "failed", e.message); }
  };

  // The strip is too thin for the window buttons, so they come and go with the bar. They stay on
  // whenever the bar isn't being hidden, so the window can always be closed.
  const root = document.documentElement;
  let nav = null, shown = null;
  const wanted = () => !root.classList.contains("np") // now-playing mode shows nothing but the song
      && (!root.classList.contains("nav-hide") || root.classList.contains("nav-show"));
  const fullscreen = () => !!document.fullscreenElement && document.fullscreenElement !== root; // <html> is our own claim below
  const visibility = on => on ? [8, 1] : []; // false is protobuf's default, sent as nothing
  const buttons = force => {
    const on = wanted();
    if (on && fullscreen()) return; // hiding is fine there, so they aren't back for a moment when leaving it
    if (on) resize(); // before they show, so they don't jump
    if (on !== shown || force) call("SetButtonsVisibility", visibility(shown = on));
    if (!on) resize();
  };
  const always = () => root.classList.contains("show-topbar"); // from the settings panel
  // Hidden buttons still react to the mouse: Close would lie over the panel on the right. They're centred
  // in the title bar, so while they're hidden it's made as low as possible, which moves them off the page
  let tall = 0;
  const height = () => [8, tall = always() ? 64 : wanted() ? HEIGHT : 1];
  const resize = force => { const was = tall, h = height(); if (force || was !== tall) call("UpdateTitlebarHeight", h); };
  const send = () => { resize(true); buttons(true); };

  // Spotify also makes these two calls itself, for example showing the buttons when the library expands.
  // Swap in what the bar's state calls for; every other call goes through untouched
  const MAX = message("UpdateTitlebarHeight", [8, 255, 1]).byteLength;
  if (typeof native === "function") window.executeEsperantoCall = r => {
    try {
      if (r.request.byteLength <= MAX) {
        const text = new TextDecoder().decode(r.request);
        if (text.includes(SERVICE)) {
          if (text.includes("SetButtonsVisibility")) r = { ...r, request: message("SetButtonsVisibility", visibility(shown = wanted())) };
          else if (text.includes("UpdateTitlebarHeight")) r = { ...r, request: message("UpdateTitlebarHeight", height()) };
        }
      }
    } catch (e) { log("couldn't read a call", e.message); }
    return native.call(window, r);
  };
  // That misses calls made through a reference Spotify took earlier. Unless the page is fullscreen, it shows the
  // buttons right after the expanded library or now-playing view has finished opening or closing, and when the
  // controls in that view come back after the mouse was idle. Hiding them afterwards would flash, so while the
  // bar is hidden, claim to be fullscreen at those moments
  const claim = () => {
    if (!document.fullscreenElement) Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => root });
  };
  // back to the browser's own, but not before Spotify has looked
  const release = () => setTimeout(() => { if (!idle() || wanted()) delete document.fullscreenElement; }, 0);
  const idle = () => root.classList.contains("view-idle"); // from fullscreen.js
  // the first moment: Spotify takes data-transition off <html>, this runs, then it shows them
  new MutationObserver(() => {
    if (root.hasAttribute("data-transition")) return;
    if (!wanted()) { claim(); release(); }
    [0, 100, 500].forEach(ms => setTimeout(() => buttons(true), ms)); // and in case it got through
  }).observe(root, { attributeFilter: ["data-transition"] });
  // the second comes without warning, on the first mouse move, so claim it for as long as the view is idle
  let wasIdle = false;
  new MutationObserver(() => {
    if (idle() === wasIdle) return;
    wasIdle = idle();
    if (wasIdle && !wanted()) claim(); else release();
  }).observe(root, { attributeFilter: ["class"] });
  document.addEventListener("fullscreenchange", () => [0, 50, 200, 600].forEach(ms => setTimeout(() => buttons(true), ms)));

  // Spotify sets its own height while starting up and may again when the window or zoom changes
  [0, 1000, 3000, 8000].forEach(ms => setTimeout(send, ms));
  let t = 0;
  addEventListener("resize", () => { clearTimeout(t); t = setTimeout(send, 300); });

  // Hidden top bar: only a thin black strip stays. Hovering the spot in it where a button sits (home,
  // search, profile, the window buttons...) slides the bar down over the page.
  // The window buttons swallow the mouse, so the page watches the pointer on its way in: either moving
  // through the corner around them, or leaving the page there. The window-drag strip gets no mouse
  // events either, so each hover spot is cut out of it; the gaps between them still drag the window.
  const LEFT = 72, RIGHT = 184, BAR = 72;
  let y = Infinity, hideT = 0; // not over the bar until the mouse says so

  // hover spots as [left, right] in page pixels
  let spots = [], spotSig = "";
  const holes = document.createElement("div");
  holes.id = "nav-spots";
  document.body.appendChild(holes);
  const findSpots = () => {
    const PAD = 10, W = innerWidth, all = [[0, px(LEFT)], [W - px(RIGHT), W]];
    for (const e of nav.querySelectorAll('button, a, input, [role="search"]')) {
      const r = e.getBoundingClientRect();
      if (r.width && r.width < W * .6) all.push([r.left - PAD, r.right + PAD]);
    }
    all.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [l, r] of all) {
      const last = out[out.length - 1];
      if (last && l <= last[1]) last[1] = Math.max(last[1], r); else out.push([l, r]);
    }
    const sig = out.map(s => s.map(Math.round)).join("|");
    if (sig === spotSig) return;
    spotSig = sig;
    spots = out;
    holes.replaceChildren(...out.map(([l, r]) => {
      const d = document.createElement("div");
      d.style.left = l + "px";
      d.style.width = r - l + "px";
      return d;
    }));
  };

  // The window buttons ignore Spotify's zoom (Ctrl +/-) but the page doesn't, so HEIGHT, LEFT and
  // RIGHT are converted to page pixels here
  let zoom = 1;
  const px = n => Math.ceil(n / zoom);
  const measure = () => {
    let z = 0;
    for (const e of nav?.querySelectorAll("*") || []) {
      z = parseFloat(getComputedStyle(e).getPropertyValue("--zoom-level")) / 100;
      if (z) break;
    }
    if (!z || z === 1) z = outerWidth / innerWidth;
    zoom = z > .4 && z < 3 ? z : 1;
    root.style.setProperty("--strip", px(STRIP) + "px");
    if (nav) findSpots();
  };

  let found = null;
  // Spotify places the bar on "global-nav", or on "top-banner / global-nav" in its other layout
  const isNavRow = e => { const s = getComputedStyle(e); return s.gridRowStart === "global-nav" || s.gridRowEnd === "global-nav"; };
  const isNavBox = e => {
    if (!e.querySelector('[role="search"], [data-testid="home-button"]')) return false;
    const r = e.getBoundingClientRect();
    return r.top < 20 && r.height > 30 && r.height < 120 && r.width > innerWidth * .9;
  };
  const tag = () => {
    if (nav?.isConnected) { // buttons come and go
      if (!document.hidden) { findSpots(); buttons(!wanted()); }
      return;
    }
    nav = null;
    const main = document.getElementById("main-view");
    // walk up from the main view until a level that also holds the bar
    for (let grid = main?.parentElement; grid && !nav; grid = grid.parentElement) {
      const kids = [...grid.children].filter(e => !e.contains(main));
      nav = kids.find(isNavRow) || kids.find(isNavBox) || null;
      if (nav) { nav.setAttribute("data-nav", ""); grid.setAttribute("data-navgrid", ""); }
    }
    if (nav) measure();
    if (main && !!nav !== found) log((found = !!nav) ? "bar found" : "bar not found");
    layout();
  };
  // no bar found, or set to always visible: leave Spotify's layout alone
  const layout = () => { root.classList.toggle("nav-hide", !!nav && !always()); buttons(); };
  tag();
  addEventListener("cs:np", () => { root.classList.remove("nav-show"); buttons(); });
  addEventListener("cs:settings", e => { if (e.detail.includes("topbar")) { layout(); send(); } });
  setInterval(tag, 1000);
  addEventListener("resize", measure);

  // stay open while typing in the search box or while one of the bar's menus is open
  const busy = () => nav && (nav.querySelector('[aria-expanded="true"]')
    || (nav.contains(document.activeElement) && document.activeElement.matches("input")));
  const show = () => { clearTimeout(hideT); hideT = 0; root.classList.add("nav-show"); buttons(); };
  const hide = () => { root.classList.remove("nav-show"); buttons(); };
  const hideSoon = () => {
    if (hideT || !root.classList.contains("nav-show")) return;
    hideT = setTimeout(() => { hideT = 0; if (y > BAR && !busy()) hide(); }, 250);
  };
  // not in real fullscreen, where the top edge is just the edge
  const inSpot = (e, h) => !fullscreen() && e.clientY < h && spots.some(([l, r]) => e.clientX >= l && e.clientX <= r);

  addEventListener("mousemove", e => {
    y = e.clientY;
    if (y > BAR) hideSoon();
    else if (!e.buttons && inSpot(e, px(STRIP) + 2)) show();
  }, { passive: true });
  root.addEventListener("mouseleave", e => { if (!e.buttons && inSpot(e, px(STRIP) + 16)) { y = 0; show(); } });
  // Ctrl+K and similar put the cursor in the hidden search box
  document.addEventListener("focusin", e => { if (nav?.contains(e.target) && e.target.matches("input")) show(); });
  document.addEventListener("focusout", () => { if (y > BAR) hideSoon(); });
  addEventListener("blur", () => { if (!busy()) hide(); });
})();
