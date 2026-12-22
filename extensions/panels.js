(() => {
  // Spotify stacks the panels on the right: the queue (or friends, devices...) slides in over now playing,
  // and both stay until the animation is over. That's fine with a solid background, but with the backdrop
  // behind this panel both would show at once. So only the one being opened is shown, from the first frame.
  const root = document.documentElement;
  const SEEN = "data-panel"; // "over" (one of the sliding panels), "on" (now playing) or "off"; used in user.css
  let side = null, box = null, top = null; // the column, the element holding the panels, the one on top

  // every panel except now playing sits in a React component with this key
  const over = e => {
    const k = Object.keys(e).find(n => n.startsWith("__reactFiber$"));
    return !!k && e[k]?.return?.key === "panel-overlay";
  };
  // only a few levels down, so looking is cheap
  const findBox = (e, depth = 6) => {
    for (const c of e.children) {
      if (over(c)) return e;
      const b = depth && findBox(c, depth - 1);
      if (b) return b;
    }
    return null;
  };

  const settle = added => {
    const kids = [...box.children];
    const newest = added.filter(e => e.parentElement === box).pop();
    if (newest) top = newest;
    if (!top || top.parentElement !== box) top = kids[kids.length - 1];
    if (!top) return;
    const isOver = over(top); // anything that isn't one of those panels belongs to now playing
    for (const e of kids) {
      const v = isOver ? (e === top ? "over" : "off") : over(e) ? "off" : "on";
      if (e.getAttribute(SEEN) !== v) e.setAttribute(SEEN, v);
    }
  };
  const seen = new MutationObserver(list => {
    if (!box?.isConnected) {
      box = null;
      for (const m of list) for (const e of m.addedNodes) if (!box && e.nodeType === 1 && e.isConnected) box = over(e) ? e.parentElement : findBox(e, 4);
      if (!box) return;
    }
    const mine = list.filter(m => m.target === box);
    if (mine.length || !top?.isConnected) settle(mine.flatMap(m => [...m.addedNodes]).filter(e => e.nodeType === 1));
  });

  const watch = () => {
    if (side?.isConnected) return;
    side = root.classList.contains("bd-panels") ? document.querySelector("[data-side]") : null; // tagged by settings.js
    if (!side) return;
    seen.disconnect();
    seen.observe(side, { childList: true, subtree: true });
    box = findBox(side);
    if (box) settle([]);
  };
  addEventListener("cs:settings", watch);
  setInterval(watch, 1000);
  watch();
})();
