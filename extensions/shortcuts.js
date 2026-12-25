(() => {
  // Shortcuts: Alt+H home, Alt+K search, Alt+P profile, Alt+, Spotify's settings, Alt+F fullscreen.
  // They press Spotify's own buttons, so they do exactly what clicking those does, hidden top bar or not.
  const root = document.documentElement;
  const find = id => document.querySelector(`[data-testid="${id}"]`);

  const home = () => find("home-button")?.click();

  // in and out. While the expanded view is idle topbar.js claims the page is fullscreen already: drop that first, or
  // this would only try to leave it
  const fullscreen = () => {
    const button = find("fullscreen-mode-button");
    if (!button) return;
    delete document.fullscreenElement;
    button.click();
  };

  // topbar.js brings the bar down when the box gets the cursor
  const search = () => {
    const box = document.querySelector('[role="search"] input') || document.querySelector('input[data-testid="search-input"]');
    box?.focus();
    box?.select();
  };

  // Profile and Settings are entries in the menu behind the profile picture. Their names depend on the language,
  // so they're recognised by where they lead: the link itself, or what React was told
  const leadsTo = item => {
    const href = item.getAttribute("href") || item.querySelector("[href]")?.getAttribute("href");
    if (href) return href;
    let f = item[Object.keys(item).find(k => k.startsWith("__reactFiber$"))];
    for (let i = 0; f && i < 6; i++, f = f.return) {
      const to = f.memoizedProps?.to;
      if (to) return typeof to === "string" ? to : to.pathname || "";
    }
    return "";
  };
  let busy = false;
  const viaMenu = async where => {
    const button = find("user-widget-link");
    if (!button || busy) return;
    busy = true;
    root.classList.add("menu-jump"); // the menu stays unseen (user.css)
    try {
      if (button.getAttribute("aria-expanded") !== "true") button.click();
      for (let i = 0; i < 40; i++) { // up to a second; if the entry isn't there the menu is simply left open
        const item = [...document.querySelectorAll('[data-testid="user-widget-menu"] [role^="menuitem"]')].find(e => where.test(leadsTo(e)));
        if (item) { item.click(); await new Promise(r => setTimeout(r, 250)); return; } // while the menu fades out
        await new Promise(r => setTimeout(r, 25));
      }
    } finally {
      busy = false;
      root.classList.remove("menu-jump");
    }
  };

  const KEYS = {
    KeyF: fullscreen,
    KeyH: home,
    KeyK: search,
    KeyP: () => viaMenu(/^\/(user|id)\//), // newer accounts have /id/...
    Comma: () => viaMenu(/^\/preferences/),
  };
  // by key position, so it works in any keyboard language
  addEventListener("keydown", e => {
    if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || e.repeat || !KEYS[e.code]) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    KEYS[e.code]();
  }, true);
})();
