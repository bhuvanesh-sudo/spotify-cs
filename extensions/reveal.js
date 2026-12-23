(() => {
  // Things that come into view while scrolling fade in instead of popping up: shelves, cards, songs and the
  // library. Each does it once. An observer rather than a scroll listener, so nothing runs per scroll step.
  const SHELF = "[data-shelf]";
  const ROW = '[data-encore-id="listRow"], [data-testid="tracklist-row"]';
  const ITEM = '[data-encore-id="card"], ' + ROW;
  const WAIT = "data-wait"; // not seen yet, so invisible (user.css)
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const off = () => calm.matches || root.classList.contains("no-transitions");

  const wait = e => { e.setAttribute(WAIT, ""); io.observe(e); };
  const io = new IntersectionObserver(list => {
    const seen = [];
    for (const m of list) {
      if (m.isIntersecting) seen.push(m.target);
      // Spotify adds most rows before they reach the screen, so those don't pop up: only fade the ones
      // that were too late, as in fast scrolling. Fading every song costs too much
      else if (m.target.matches(ROW)) { io.unobserve(m.target); m.target.removeAttribute(WAIT); }
    }
    if (!seen.length) return;
    // a page that's just opening already fades in as a whole (header.js)
    const quiet = off() || !!document.querySelector("#main-view main")?.getAnimations().length;
    for (const e of seen) {
      io.unobserve(e);
      e.removeAttribute(WAIT);
      const shelf = e.matches(SHELF);
      if (!quiet) e.animate(shelf ? [{ opacity: 0, transform: "translateY(12px)" }, {}] : [{ opacity: 0 }, {}],
        { duration: shelf ? 350 : 250, easing: "ease-out", fill: "backwards" }); // backwards: no flash before the first frame
      if (shelf) for (const c of e.querySelectorAll(ITEM)) if (outer(c) && !inside(c)) wait(c); // further along the row
    }
  });
  const outer = e => !e.parentElement?.closest(ITEM);
  const inside = e => { const r = e.getBoundingClientRect(); return r.width && r.left < innerWidth && r.right > 0 && r.top < innerHeight && r.bottom > 0 && !clipped(e, r); };
  const clipped = (e, r) => { const s = e.closest(SHELF)?.getBoundingClientRect(); return !!s && (r.left >= s.right || r.right <= s.left); };

  const add = n => {
    for (const s of n.matches(SHELF) ? [n] : n.querySelectorAll(SHELF)) wait(s);
    for (const e of n.matches(ITEM) ? [n] : n.querySelectorAll(ITEM)) {
      const shelf = e.closest(SHELF);
      if (outer(e) && !shelf?.hasAttribute(WAIT)) wait(e); // a waiting shelf brings its cards along
    }
  };
  const mo = new MutationObserver(list => {
    if (off()) return;
    for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.isConnected && !n.closest(`[${WAIT}]`)) add(n);
  });

  const hooked = new WeakSet();
  const hook = () => {
    for (const id of ["main-view", "Desktop_LeftSidebar_Id"]) {
      const e = document.getElementById(id);
      if (!e || hooked.has(e)) continue;
      hooked.add(e);
      mo.observe(e, { childList: true, subtree: true });
    }
  };
  hook();
  setInterval(hook, 500);
})();
