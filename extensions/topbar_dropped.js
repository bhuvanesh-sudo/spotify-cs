(() => {
  const root = document.documentElement;
  addEventListener("mousemove", e => root.classList.toggle("nav-show", e.clientY < 56), { passive: true });
  document.addEventListener("mouseleave", () => root.classList.remove("nav-show"));

  const Y = 28;
  const topAt = x => document.elementsFromPoint(x, Y)[0];
  const lca = (a, b) => { for (let n = a; n; n = n.parentElement) if (n.contains(b)) return n; };
  const small = e => e && e.offsetHeight < 60 && e.offsetWidth < 260;

  const lift = (els, tag) => els.forEach(e => e && e.setAttribute("data-lift", tag));

  setInterval(() => {
    if (!document.querySelector('[data-lift="dots"]')) {
      const d = topAt(44);
      if (small(d)) lift([d], "dots");
    }
    if (!document.querySelector('[data-lift="ctrl"]')) {
      const w = innerWidth;
      const t = [137, 83, 27].map(o => topAt(w - o));
      if (t.every(Boolean)) {
        const g = lca(lca(t[0], t[1]), t[2]);
        lift(small(g) ? [g] : t, "ctrl");
      }
    }
  }, 1500);
})();