(() => {
  // Theme settings: Alt+S opens the panel. Each switch puts a class on <html>, which user.css and the
  // other extensions look at. To add one: a line in LIST, and html.<class> / html:not(.<class>) in user.css.
  // "when" is the state in which the class is present, so the defaults need no classes at all
  // (bd-on is the exception: accent.js sets it itself, so the backdrop works without this file).
  // `text` in a description marks a key.
  const LIST = [
    ["Appearance"],
    { id: "backdrop", name: "Blurred backdrop", desc: "Show the current cover, blurred, behind everything. You can also press `Alt` `B`.", def: true, cls: "bd-on", when: true },
    { id: "dim", name: "Backdrop darkness", desc: "Further right is darker.", def: 80, type: "range", min: 40, max: 95, needs: "backdrop" },
    { id: "panels", name: "Backdrop behind queue panel", desc: "Let it show through the panel on the right.", def: false, cls: "bd-panels", when: true, needs: "backdrop" },
    { id: "fixed", name: "Fixed accent colour", desc: "Use one colour instead of taking it from the cover.", def: false },
    { id: "accent", name: "Accent colour", desc: "Click the swatch to choose.", def: "#1ed760", type: "color", needs: "fixed" },
    { id: "font", name: "Figtree font", desc: "Off, it's Spotify's own.", def: true, cls: "spotify-font", when: false },
    { id: "frame", name: "Black window border", desc: "A thin black edge around the window.", def: true, cls: "no-frame", when: false },
    { id: "pictures", name: "Picture headers", desc: "Pictures at the top of artists, On Repeat and mixes.", def: true, cls: "no-pictures", when: false },
    { id: "folders", name: "Folder covers", desc: "Your own pictures on playlist folders.", def: true, cls: "no-folder-covers", when: false },
    { id: "lyricsCard", name: "Lyrics preview", desc: "The lyrics card in the now playing panel.", def: true, cls: "no-lyrics-card", when: false },
    { id: "transitions", name: "Page transitions", desc: "Fade between pages, and as things scroll into view.", def: true, cls: "no-transitions", when: false },
    { id: "start", name: "Loading page", desc: "While Spotify starts, the cat runs along the progress bar until everything is there.", def: true },
    { id: "startEyes", name: "Eyes on the loading page", desc: "They watch the cat, and close when Spotify is ready.", def: true, needs: "start" },
    { id: "cat", name: "Cat", desc: "Lives on the progress bar.", def: true, cls: "no-cat", when: false },
    { id: "catRuns", name: "Cat runs around", desc: "Off, it sleeps on the progress bar. You can also click the cat.", def: true, cls: "cat-naps", when: false, needs: "cat" },
    { id: "catHops", name: "Cat movement", desc: "How it runs.", def: "big", type: "select", options: { big: "Original", medium: "Smaller hops", tiny: "Smooth" }, needs: "cat" },
    { id: "catAway", name: "Cat naps while you're away", desc: "It sleeps when another window has been in use for a few seconds. Saves power.", def: true, cls: "cat-always", when: false, needs: "cat" },
    { id: "catTree", name: "Cat tree", desc: "Somewhere to sleep in fullscreen and the expanded now-playing view.", def: true, cls: "no-cat-tree", when: false, needs: "cat" },
    ["Fullscreen"],
    { id: "full", name: "Fullscreen look", desc: "Blurred cover, large artwork and lyrics side by side. Off, it's Spotify's own.", def: true, cls: "no-full", when: false },
    { id: "hold", name: "Keep the controls hidden", desc: "Only moving the mouse brings them up, not a new song or a shortcut.", def: true, cls: "no-hold", when: false },
    ["Now-playing mode"],
    { id: "idle", name: "Start by itself", desc: "Show only the cover and title when you're away and music is playing, but not while lyrics are open. Press `Alt` `N` to start it any time.", def: false },
    { id: "idleAfter", name: "Start after", desc: "How long without touching Spotify.", def: 1, type: "select", options: { 1: "1 minute", 2: "2 minutes", 5: "5 minutes", 10: "10 minutes" }, needs: "idle" },
    ["Hidden by the theme"],
    { id: "topbar", name: "Top bar", desc: "Keep it visible instead of sliding down when you hover.", def: false, cls: "show-topbar", when: true },
    { id: "headers", name: "Header colours", desc: "Spotify's coloured fade at the top of pages.", def: false, cls: "show-headers", when: true },
    { id: "scrollbar", name: "Scrollbar", desc: "Show it all the time.", def: false, cls: "show-scrollbar", when: true },
    { id: "edges", name: "Row edge shadows", desc: "The dark fade at the sides of rows that scroll sideways.", def: false, cls: "show-edges", when: true },
    { id: "previews", name: "Track previews button", desc: "The small picture next to play.", def: false, cls: "show-previews", when: true },
    { id: "whatsnew", name: "What's New", desc: "The bell in the top bar.", def: false, cls: "show-whatsnew", when: true },
    { id: "friends", name: "Friend Activity", desc: "The friends button in the top bar.", def: false, cls: "show-friends", when: true },
    { id: "browse", name: "Browse", desc: "The button beside the search box.", def: false, cls: "show-browse", when: true },
    { id: "madefor", name: "Made For shelves", desc: "The \"Made For\" rows on Home.", def: false, cls: "show-madefor", when: true },
    { id: "banners", name: "Home banners", desc: "Promotions at the top of Home.", def: false, cls: "show-banners", when: true },
  ];
  const ITEMS = LIST.filter(s => s.id);
  const byId = Object.fromEntries(ITEMS.map(s => [s.id, s]));
  const root = document.documentElement;

  // only what differs from the defaults is stored; anything unreadable or out of range is ignored
  const KEY = "themeSettings";
  const valid = (s, v) => typeof v === typeof s.def
    && (s.type !== "range" || (v >= s.min && v <= s.max))
    && (s.type !== "select" || v in s.options)
    && (s.type !== "color" || /^#[0-9a-f]{6}$/i.test(v));
  let saved = {};
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    for (const s of ITEMS) if (valid(s, raw[s.id])) saved[s.id] = raw[s.id];
    if (localStorage.getItem("bdOff") === "1") saved.backdrop = false; // from before this panel existed
    localStorage.removeItem("bdOff");
  } catch {}
  const get = id => id in saved ? saved[id] : byId[id].def;
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };

  const apply = ids => {
    for (const s of ITEMS) if (s.cls) root.classList.toggle(s.cls, get(s.id) === s.when);
    root.dataset.dim = get("dim") / 100;
    root.dataset.catHops = get("catHops");
    if (get("fixed")) root.dataset.accent = get("accent"); else delete root.dataset.accent;
    if (get("idle")) root.dataset.idle = get("idleAfter"); else delete root.dataset.idle;
    dispatchEvent(new CustomEvent("cs:settings", { detail: ids }));
  };
  const set = (id, v) => {
    if (v === byId[id].def) delete saved[id]; else saved[id] = v;
    store();
    apply([id]);
    refresh();
  };

  // changes made outside the panel, like clicking the cat
  addEventListener("cs:set", ({ detail: { id, value } }) => { if (byId[id] && valid(byId[id], value)) set(id, value); });

  // the panel
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const inputs = {};
  const text = (name, desc) => el("div", { className: "text" }, el("span", { className: "name", textContent: name }),
    el("span", { className: "desc" }, ...desc.split("`").map((t, i) => i % 2 ? el("kbd", { textContent: t }) : t)));
  const row = s => {
    const type = s.type || "checkbox";
    const input = inputs[s.id] = type === "select"
      ? el("select", {}, ...Object.entries(s.options).map(([value, textContent]) => el("option", { value, textContent })))
      : el("input", { type });
    if (type === "range") Object.assign(input, { min: s.min, max: s.max, step: 5 });
    if (type === "checkbox") input.setAttribute("role", "switch");
    // a colour or slider reports every step while dragging: wait for a short pause
    let t = 0;
    input.addEventListener("input", () => {
      if (type === "checkbox") return set(s.id, input.checked);
      clearTimeout(t);
      const v = typeof s.def === "number" ? +input.value : input.value;
      t = setTimeout(() => set(s.id, v), 120);
    });
    return el("label", {}, text(s.name, s.desc), input);
  };
  const reset = el("button", { type: "button", textContent: "Reset" });
  reset.addEventListener("click", () => { saved = {}; store(); apply(ITEMS.map(s => s.id)); refresh(); });
  // features this Spotify version may have broken, found by patch.py
  const missing = window.__THEME_MISSING || [];
  const box = el("div", { className: "box", tabIndex: -1 },
    el("h2", { textContent: "Theme settings" }),
    ...LIST.map(s => s.id ? row(s) : el("h3", { textContent: s[0] })),
    el("div", { className: "end" }, text("Reset to defaults", "Undo every change made here."), reset),
    ...missing.length ? [el("div", { className: "missing" }, el("h3", { textContent: "May not work" }),
      el("p", { textContent: "This Spotify version changed something these need:" }),
      el("ul", {}, ...missing.map(textContent => el("li", { textContent }))))] : []);
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Theme settings");
  const panel = el("div", { id: "theme-settings", hidden: true }, box);
  document.body.append(panel);

  const refresh = () => {
    for (const s of ITEMS) {
      const i = inputs[s.id];
      if (i.type === "checkbox") i.checked = get(s.id); else i.value = get(s.id);
      i.disabled = !!s.needs && !get(s.needs);
    }
  };

  let back = null;
  const toggle = open => {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    if (open) { back = document.activeElement; refresh(); box.focus(); }
    else { if (back?.isConnected) back.focus(); back = null; }
  };
  panel.addEventListener("mousedown", e => { if (e.target === panel) toggle(false); });
  // by key position, so it works in any keyboard language. Caught first, and nothing typed in the
  // panel reaches Spotify's own shortcuts (space would pause the music)
  addEventListener("keydown", e => {
    const alt = e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && !e.repeat;
    if (alt && e.code === "KeyS") { e.preventDefault(); e.stopImmediatePropagation(); return toggle(panel.hidden); }
    if (alt && e.code === "KeyB") { e.preventDefault(); e.stopImmediatePropagation(); return set("backdrop", !get("backdrop")); }
    if (panel.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); toggle(false); }
    if (e.key === "Tab") { // stay inside the panel
      const f = [...box.querySelectorAll(":is(input, select):not(:disabled), button")], i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
    e.stopImmediatePropagation();
  }, true);

  // the queue panel has no stable name, but it always sits in this column next to the main view
  const tagSides = () => {
    if (!get("panels")) return;
    const main = document.getElementById("main-view");
    for (const e of document.querySelector("[data-navgrid]")?.children || []) {
      if (!e.hasAttribute("data-side") && !e.contains(main) && getComputedStyle(e).gridColumnStart === "right-sidebar") e.setAttribute("data-side", "");
    }
  };
  addEventListener("cs:settings", tagSides);
  setInterval(tagSides, 1000);

  apply(ITEMS.map(s => s.id));
})();
