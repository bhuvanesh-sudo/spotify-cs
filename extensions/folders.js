(() => {
  const map = window.__FOLDER_COVERS || {};
  const SEL = '[aria-labelledby*=":folder:"]';

  const nameOf = el => {
    const id = (el.getAttribute("aria-labelledby") || "").split(" ")[0];
    return document.getElementById(id)?.textContent.trim().toLowerCase() || "";
  };

  const coverBox = (card, svg) => {
    let box = svg.parentElement;
    while (box && box !== card) {
      const p = box.parentElement;
      if (!p || p === card || Math.abs(p.offsetWidth - p.offsetHeight) > 2) break;
      box = p;
    }
    return box;
  };

  const run = () => {
    for (const el of document.querySelectorAll(SEL)) {
      const card = el.closest('[data-encore-id="card"]') || el.parentElement;
      if (!card) continue;
      const name = nameOf(el), file = map[name];
      if (card.dataset.fc === (file || "")) continue;
      const svg = card.querySelector("svg");
      const box = svg && coverBox(card, svg);
      if (!box) continue;
      card.dataset.fc = file || "";
      if (file) {
        box.style.cssText += `;background:url("${file}") center/cover no-repeat !important;border-radius:6px`;
        svg.style.display = "none";
      } else {
        box.style.background = "";
        svg.style.display = "";
      }
    }
  };
  setInterval(run, 800);
})();
