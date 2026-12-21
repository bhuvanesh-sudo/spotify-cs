(() => {
  const done = new WeakSet();
  const cands = new Set();
  const SEL = "div, header, section, main";
  let mv = null, mr = null;

  const alpha = c => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return 0;
    const p = m[1].split(",");
    return p.length > 3 ? parseFloat(p[3]) : 1;
  };

  const check = el => {
    if (done.has(el)) return;
    const r = el.getBoundingClientRect();
    if (!r.height) return;
    if (r.width < mr.width * .9 || r.height < 30 || r.height > 3000 || r.top > mr.top + 650) return;
    const s = getComputedStyle(el);
    if (alpha(s.backgroundColor) < .1 && s.backgroundImage === "none") { cands.add(el); return; }
    done.add(el);
    cands.delete(el);
    el.setAttribute("data-nohdr", "");
  };

  const scan = root => {
    mr = mv.getBoundingClientRect();
    if (root.matches(SEL)) check(root);
    root.querySelectorAll(SEL).forEach(check);
  };

  const hook = () => {
    const el = document.getElementById("main-view");
    if (!el || el === mv) return;
    mv = el;
    new MutationObserver(ms => {
      mr = mv.getBoundingClientRect();
      for (const m of ms) {
        if (m.type === "attributes") { if (cands.has(m.target)) check(m.target); continue; }
        for (const n of m.addedNodes) if (n.nodeType === 1) scan(n);
      }
    }).observe(mv, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
    scan(mv);
  };

  hook();
  setInterval(() => {
    hook();
    if (!mv) return;
    mr = mv.getBoundingClientRect();
    for (const el of cands) el.isConnected ? check(el) : cands.delete(el);
  }, 500);
})();