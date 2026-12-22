(() => {
  // Covers for playlist folders. patch.py puts the images from the project's folders/ directory in
  // window.__FOLDER_COVERS as { file name without extension: url }; the name says which folder it is for.
  // Windows doesn't allow \ / : * ? " < > | in file names, so those are left out of the comparison.
  const norm = s => s.normalize("NFC").toLowerCase().replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().replace(/\.+$/, "");
  const covers = new Map(Object.entries(window.__FOLDER_COVERS || {}).map(([name, url]) => [norm(name), url]));
  if (!covers.size) return;

  const URI = /spotify:user:[^:\s]+:folder:\w+/;
  const HIT = '[id*=":folder:"], [aria-labelledby*=":folder:"]';
  const TITLE = '[id^="listrow-title"], [id^="card-title"], [data-encore-id="cardTitle"], a[href*="/folder/"]';
  const CARD = '[data-encore-id="card"]', ROW = '[role="row"], [role="listitem"], [data-encore-id="listRow"]';
  const uriOf = e => (e.id.match(URI) || (e.getAttribute("aria-labelledby") || "").match(URI) || [])[0];

  // The covers-only library puts neither the name nor the id on the page (just in the hover popup), but
  // React keeps the data each element was made from: go up from the element to the item it belongs to
  // React keeps two versions of its data and an element may point at the old one. The current version is
  // the one reached from the root, so walk there and back down the same path
  const isCurrent = fiber => {
    const path = [];
    for (let f = fiber; f; f = f.return) path.unshift(f);
    let at = path[0].stateNode?.current;
    for (const step of path.slice(1)) {
      let c = at?.child;
      while (c && c !== step && c !== step.alternate) c = c.sibling;
      at = c;
    }
    return at === fiber;
  };
  const dataOf = e => {
    const key = Object.keys(e).find(k => k.startsWith("__reactFiber$"));
    for (let f = e[key], i = 0; f && i < 30; f = f.return, i++) {
      const p = f.memoizedProps;
      if (typeof p?.uri !== "string" || typeof p.name !== "string") continue;
      const q = f.alternate?.memoizedProps;
      return q && (q.uri !== p.uri || q.name !== p.name) && !isCurrent(f) ? q : p;
    }
    return null;
  };

  // and as a fallback, remember names from when they were on the page
  const KEY = "folderNames";
  let names = {};
  try { names = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}

  // the box around the folder icon: the first parent clearly bigger than the icon itself
  const iconBox = item => {
    const icon = [...item.querySelectorAll("svg")].find(s => !s.closest("button"));
    const size = icon?.getBoundingClientRect().width;
    if (!size) return null;
    for (let e = icon.parentElement; e && e !== item; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      if (r.width >= size * 1.3) return Math.abs(r.width - r.height) < 4 ? [e, icon] : null;
    }
    return null;
  };

  const painted = new Map(); // box -> { item, uri, icon, url }
  const clear = (box, p) => {
    box.removeAttribute("data-folder-cover");
    box.style.removeProperty("--folder-cover");
    p.icon.removeAttribute("data-folder-icon");
    painted.delete(box);
  };

  const run = () => {
    const items = new Map(); // element -> { uri, name }
    const add = (e, uri, name) => {
      const row = e.closest(ROW);
      const item = e.closest(CARD) || row?.querySelector(CARD) || row;
      if (item && !items.has(item)) items.set(item, { uri, name: item.querySelector(TITLE)?.textContent.trim() || name });
    };
    for (const e of document.querySelectorAll(`${CARD}, ${ROW}`)) {
      if (e.closest("#main-view")) continue; // folders are only listed in the library
      const d = dataOf(e);
      if (d && URI.test(d.uri)) add(e, d.uri, d.name);
    }
    for (const e of document.querySelectorAll(HIT)) add(e, uriOf(e));
    // Spotify reuses rows, so a painted one may show something else by now
    for (const [box, p] of painted) if (!box.isConnected || !p.icon.isConnected || items.get(p.item)?.uri !== p.uri) clear(box, p);
    let learned = false;
    for (const [item, { uri, name }] of items) {
      if (name && names[uri] !== name) { names[uri] = name; learned = true; }
      const url = covers.get(norm(names[uri] || ""));
      const old = [...painted].find(([, p]) => p.item === item);
      if (old && old[1].url === url) continue;
      if (old) clear(...old);
      const found = url && iconBox(item);
      if (!found) continue;
      const [box, icon] = found;
      box.style.setProperty("--folder-cover", `url("${url}")`);
      box.setAttribute("data-folder-cover", "");
      icon.setAttribute("data-folder-icon", "");
      painted.set(box, { item, uri, icon, url });
    }
    if (learned) try { localStorage.setItem(KEY, JSON.stringify(names)); } catch {}
  };

  let queued = false;
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; run(); }); } };
  setInterval(() => { if (!document.hidden) run(); }, 700);
  // new rows appear while the library scrolls; scrolling a page has nothing to do with it
  document.addEventListener("scroll", e => { if (!e.target.closest?.("#main-view")) soon(); }, { capture: true, passive: true });
})();
