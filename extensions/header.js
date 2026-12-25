(() => {
  const done = new WeakSet();
  const cands = new Set();
  const SEL = "div, header, section, main";
  // never page headers: rows and cards (many of them, added while scrolling), tracklists, the top bar
  const SKIP = '[data-testid="tracklist-row"], [aria-colcount], [data-encore-id="card"], [data-testid="topbar"], '
    + '[data-testid="background-image"], [data-pic]'; // user.css handles these
  let mv = null, mr = null, mo = null;

  const alpha = c => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return 0;
    const p = m[1].split(",");
    return p.length > 3 ? parseFloat(p[3]) : 1;
  };

  // home chips row: an empty layer behind sticky content, which has to stay opaque
  const isBar = (el, s) => !el.childElementCount && s.position === "absolute"
    && getComputedStyle(el.parentElement).position === "sticky";

  // reads only; returns the attribute to set, so writes can happen together afterwards
  const check = el => {
    if (done.has(el)) return;
    const r = el.getBoundingClientRect();
    if (!r.height) return;
    if (r.width < mr.width * .9 || r.height < 30 || r.height > 3000 || r.top > mr.top + 650) return;
    const s = getComputedStyle(el);
    if (isBar(el, s)) return "data-bar";
    if (alpha(s.backgroundColor) < .1 && s.backgroundImage === "none") { cands.add(el); return; }
    return "data-nohdr";
  };

  const run = els => {
    mr = mv.getBoundingClientRect();
    const hits = [];
    for (const el of els) {
      const attr = check(el);
      if (attr) hits.push([el, attr]);
    }
    for (const [el, attr] of hits) {
      done.add(el);
      cands.delete(el);
      el.setAttribute(attr, "");
    }
  };

  const collect = (root, out) => {
    if (root.closest(SKIP)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, n =>
      n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    for (let n = root; n; n = w.nextNode()) if (n.matches(SEL)) out.add(n);
  };

  // <main> stays mounted while Spotify swaps the page inside it, so a CSS animation on it only
  // ever plays once. Play it from here whenever the page's identity changes instead.
  let pageKey = null, shown = null, name = "";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const checkPage = () => {
    const main = mv.querySelector("main");
    const page = main?.querySelector('section[data-testid], [data-testid$="-page"]') || main?.querySelector("section");
    if (!page) return;
    // playlists/artists carry their uri, the rest are told apart by title
    const title = page.querySelector("h1")?.textContent || "";
    const key = `${page.dataset.testid}|${page.dataset.testUri || title}`;
    if (key === pageKey) return;
    const late = page === shown && (!name || name === title); // the same page, which only now got its title
    pageKey = key;
    shown = page;
    name = title;
    if (!late && !calm.matches && !document.documentElement.classList.contains("no-transitions")) main.animate(
      [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
      { duration: 320, easing: "cubic-bezier(.2, .7, .2, 1)" });
    dispatchEvent(new Event("cs:page"));
  };

  // tell user.css whether the top bar's play button and title are showing. On pages where they
  // fade in, pointer-events: all marks them as shown (it flips at once, the rest is animated)
  const TITLE = '[data-testid="topbar-content"]';
  const syncBar = () => {
    const bar = mv.querySelector('[data-testid="topbar"]');
    if (!bar) return;
    const item = bar.querySelector(TITLE)?.firstElementChild;
    let state = null;
    if (item) {
      const s = getComputedStyle(item);
      const on = s.transitionProperty.includes("visibility") ? s.pointerEvents === "all" : s.visibility === "visible";
      state = on ? "on" : "off";
    }
    if (state === bar.getAttribute("data-title")) return;
    if (state) bar.setAttribute("data-title", state); else bar.removeAttribute("data-title");
  };

  // picture headers: mark their frame, and the unnamed tint right after the picture. Done here because the CSS for "the div
  // after the picture" makes the browser re-check every div on the page while scrolling
  const tagTints = () => {
    for (const e of mv.querySelectorAll('[data-testid="background-image"]')) {
      e.parentElement.setAttribute("data-pic", "");
      e.nextElementSibling?.setAttribute("data-tint", "");
    }
  };

  // the "# Title" row that sticks to the top in lists, a few layers above the names in it
  const tagHeads = () => {
    for (const g of mv.querySelectorAll("[aria-colcount]")) {
      let e = g.querySelector("[data-colhead]") ? null : g.querySelector('[role="columnheader"]');
      while (e && e !== g && getComputedStyle(e).position !== "sticky") e = e.parentElement;
      if (e && e !== g) e.setAttribute("data-colhead", "");
    }
  };

  // tell user.css which of them are still in their own place: once stuck to the top, they move away from the
  // start of their list (which has a 1px border). Only the change is written, not every scroll step
  const syncHeads = () => {
    if (!mv) return;
    for (const h of mv.querySelectorAll("[data-colhead]")) {
      const prev = h.previousElementSibling;
      const start = prev ? prev.getBoundingClientRect().bottom : h.parentElement.getBoundingClientRect().top;
      const state = h.getBoundingClientRect().top - start < 3 ? "rest" : "";
      if (state !== h.getAttribute("data-colhead")) h.setAttribute("data-colhead", state);
    }
  };
  document.addEventListener("scroll", e => { if (mv?.contains(e.target)) syncHeads(); }, { capture: true, passive: true });

  // everything that mutates in a frame is handled once, just before that frame is painted
  const added = new Set(), changed = new Set();
  let queued = false, swapped = false;
  const flush = () => {
    if (!queued) return;
    queued = swapped = false;
    if (added.size) { tagTints(); tagHeads(); }
    const els = new Set(changed);
    for (const n of added) if (n.isConnected) collect(n, els);
    added.clear();
    changed.clear();
    checkPage();
    syncHeads();
    syncBar();
    if (els.size) run(els);
  };

  const hook = () => {
    const el = document.getElementById("main-view");
    if (!el || el === mv) return;
    mv = el;
    mo?.disconnect();
    mo = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === "attributes") {
          if (cands.has(m.target)) changed.add(m.target);
          else if (m.attributeName === "data-test-uri" || m.target.matches(TITLE)) swapped = true;
        } else for (const n of m.addedNodes) n.nodeType === 1 ? added.add(n) : swapped = true;
      }
      // a new page starts to fade in right away: waiting for the next frame would show it for a moment first
      if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && n.isConnected && (n.matches("section, main") || n.querySelector("section"))))) checkPage();
      if (queued || !(swapped || added.size || changed.size)) return;
      queued = true;
      requestAnimationFrame(flush);
      setTimeout(flush, 1000); // there are no frames while minimised, and all of this would pile up
    });
    mo.observe(mv, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "data-test-uri"] });
    added.add(mv);
    queued = true;
    flush();
  };

  hook();
  setInterval(() => {
    hook();
    if (!mv || document.hidden) return;
    checkPage();
    for (const el of cands) if (!el.isConnected) cands.delete(el);
    if (cands.size) run([...cands]);
  }, 500);
})();
