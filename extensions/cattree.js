(() => {
  // A cat tree beside the progress bar in fullscreen and the expanded now-playing view. cat.js has the cat sleep
  // on it: the tree says where the cushion is (data-x, data-y in tree pixels) and tells it when it comes or goes.
  const W = 44, H = 58; // in its own pixels, which are as big as the cat's
  const root = document.documentElement;
  const tree = document.createElement("div");
  tree.id = "cat-tree";
  tree.hidden = true;
  tree.setAttribute("aria-hidden", "true");
  tree.dataset.x = 26.5 / W; // the sleeping cat is drawn a little right of its middle
  tree.dataset.y = 5 / H;

  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  const INK = "#16130f", WOOD = "#d9c3a0", SHADE = "#b2946c", ROPE = "#e9dcc2", DARK = "#8d7452";
  const px = (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  // a board: outlined, lighter on top, corners knocked off
  const board = (x, y, w, h, top = WOOD, low = SHADE) => {
    px(INK, x + 1, y, w - 2, h);
    px(INK, x, y + 1, w, h - 2);
    px(top, x + 1, y + 1, w - 2, h - 2);
    px(low, x + 1, y + h - 2, w - 2);
  };
  const post = (x, y, h) => { // wrapped in rope
    px(INK, x, y, 7, h);
    px(ROPE, x + 1, y, 5, h);
    for (let i = 1; i < h; i += 2) px(SHADE, x + 1, y + i, 5);
    px(DARK, x + 5, y, 1, h);
  };
  post(25, 9, 44);
  post(9, 30, 9);
  board(2, 26, 25, 6); // step
  board(5, 38, 17, 15); // house
  px(INK, 10, 43, 7, 9);
  px(INK, 11, 42, 5);
  board(1, 52, 42, 6); // base
  board(13, 5, 31, 6); // perch, with the cushion on it
  px(INK, 17, 11, 1, 9); // toy on a string
  px(INK, 16, 20, 3, 1);
  px(INK, 15, 21, 5, 3);
  px(INK, 16, 24, 3, 1);
  tree.append(cv);
  // the coloured parts are elements, so they follow the accent colour by themselves
  for (const [x, y, w, h, cls] of [[15, 2, 27, 1, "ink"], [14, 3, 29, 3, "ink"], [15, 3, 27, 2, ""], [15, 5, 27, 1, "low"], [16, 21, 3, 3, ""], [17, 22, 2, 2, "low"]]) {
    const e = document.createElement("div");
    e.className = cls;
    e.style.cssText = `left:${x / W * 100}%;top:${y / H * 100}%;width:${w / W * 100}%;height:${h / H * 100}%`;
    tree.append(e);
  }
  document.body.append(tree);

  // Whether the song on the left leaves room for it. A long title, like the file name of a local file, ends before the tree
  // instead of taking its place (user.css)
  let known = "", fits = false;
  const room = (bar, end, limit) => {
    const widget = bar.querySelector('[data-testid="now-playing-widget-v2"]');
    const title = widget?.querySelector('[data-testid="context-item-link"], [data-testid="context-item-info-title"], [dir="auto"]');
    let words = title;
    while (words && words.parentElement !== widget) words = words.parentElement;
    const now = [bar.textContent.replace(/[\d:-]+/g, ""), limit, innerWidth].join("|");
    if (now === known && (!words || words.hasAttribute("data-room") === (fits === "cut"))) return !!fits;
    known = now;
    for (const e of document.querySelectorAll("[data-room]")) e.removeAttribute("data-room");
    const right = e => { // of its text, as the element itself may be as wide as its column, which cuts it off
      const all = document.createRange();
      all.selectNodeContents(e);
      const r = (e.matches("[dir=auto]") ? all : e).getBoundingClientRect();
      let col = e;
      while (col.parentElement !== bar && !col.parentElement.querySelector('[data-testid="playback-progressbar"]')) col = col.parentElement;
      return r.width && r.left < end ? Math.min(r.right, col.getBoundingClientRect().right) : 0;
    };
    const song = [...bar.querySelectorAll('a, button, img, [data-testid="now-playing-widget-v2"] [dir="auto"]')].filter(e => !e.closest("[data-cover-slot]"));
    if (Math.max(0, ...song.map(right)) < limit) return fits = true;
    if (!words) return fits = false;
    const r = words.getBoundingClientRect(), after = Math.max(r.right, ...song.filter(e => !words.contains(e)).map(right)) - r.right; // buttons behind it
    const width = limit - after - r.left;
    if (width < 90) return fits = false;
    words.style.setProperty("--room", width + "px");
    words.setAttribute("data-room", "");
    return !!(fits = "cut");
  };

  // between the song on the left and the start of the progress bar, away from the lyrics; no tree where that's too narrow
  const place = () => {
    const on = c => root.classList.contains(c);
    let ok = on("full-look") && !on("np") && !on("no-cat") && !on("no-cat-tree");
    const bar = ok && document.querySelector('aside[data-testid="now-playing-bar"]');
    const line = bar && bar.querySelector('[data-testid="playback-progressbar"]')?.getBoundingClientRect();
    ok &&= !!line?.width;
    if (ok) {
      const d = devicePixelRatio || 1, unit = Math.max(1, Math.round(d)) / d, w = W * unit;
      const end = line.left - 52; // the elapsed time is in between
      const limit = end - w - 12;
      ok = room(bar, end, limit);
      if (ok) {
        const snap = v => Math.round(v * d) / d;
        tree.style.cssText = `left:${snap(end - w)}px;top:${snap(line.top + 8 - H * unit)}px;width:${w}px;height:${H * unit}px`;
      }
    }
    if (!ok) { known = ""; for (const e of document.querySelectorAll("[data-room]")) e.removeAttribute("data-room"); }
    if (tree.hidden === !ok) return;
    tree.hidden = !ok;
    dispatchEvent(new Event("cs:tree"));
  };
  new MutationObserver(place).observe(root, { attributeFilter: ["class"] });
  addEventListener("resize", place);
  setInterval(() => { if (!document.hidden) place(); }, 1000);
})();
