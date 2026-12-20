(() => {
  const root = document.documentElement;
  const toggle = () => root.classList.toggle("fs");
  const PATH = "M6.064 10.229l-2.418 2.418L2 11v4h4l-1.647-1.646 2.418-2.418-.707-.707zM11 2l1.647 1.647-2.418 2.418.707.707 2.418-2.418L15 6V2h-4z";

  addEventListener("keydown", e => {
    if (e.altKey && e.key === "Enter") {
      e.preventDefault();
      toggle();
    } else if (e.key === "Escape" && root.classList.contains("fs")) {
      root.classList.remove("fs");
    }
  });

  setInterval(() => {
    if (document.getElementById("fs-toggle")) return;
    const anchor = document.querySelector('[data-testid="lyrics-button"], button[aria-label="Lyrics"]');
    if (!anchor) return;
    const b = document.createElement("button");
    b.id = "fs-toggle";
    b.title = "Fullscreen lyrics (Alt+Enter)";
    b.setAttribute("aria-label", "Fullscreen lyrics");
    b.innerHTML = `<svg fill="currentColor" height="16" width="16" viewBox="0 0 16 16"><path d="${PATH}"/></svg>`;
    b.onclick = toggle;
    anchor.insertAdjacentElement("afterend", b);
  }, 1000);
})();
