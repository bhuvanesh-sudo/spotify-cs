// A stand-in for Spotify's window with the player bar and the fullscreen / expanded view. S holds its state; render() redraws it.
const { spotifyCss, themeCss, extension, pageError } = require("./setup");
const cov = (c, d) =>
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><rect width="640" height="640" fill="${c}"/><circle cx="200" cy="230" r="150" fill="${d}"/><path d="M0 640L640 300V640Z" fill="#223"/></svg>`,
  );
const A = cov("#b4472e", "#f0c040"),
  B = cov("#1d4f8a", "#9fd0e8");
const openPlayer = async (
  b,
  { cls = "", size = { width: 1600, height: 900 }, scale = 1, extensions = ["accent", "fullscreen", "settings"] } = {},
) => {
  const p = await b.newPage({ viewport: size, deviceScaleFactor: scale });
  p.on("pageerror", pageError);
  await p.setContent(
    `<!doctype html><html class="encore-dark-theme spotify__container--is-desktop ${cls}"><head><style>${spotifyCss("xpui-snapshot.css")}</style><style>${themeCss()}</style></head><body style="margin:0"><div id=main style="height:100vh"><div class="Root" style="--panel-gap:8px;height:100%"><div id=grid class="LiEjwLua6RNBCvlysAT2" style="box-sizing:border-box;height:100vh"><div class="Ho539Cb0LwVdYEIDfHCW" id=nav>nav</div><div id="Desktop_LeftSidebar_Id" class="yQCyOSVcMCen_NJKPHB6" style="--left-sidebar-width:200">LIBRARY</div><div id="main-view" class="R1kU6b2KxZc8FWfbYf3m">MAINVIEW</div><div class="XvuTwlgQRqJ5NnVLN9ZH"><aside data-testid="now-playing-bar" style="height:72px;display:flex;align-items:center;justify-content:space-between;color:#fff"><div id=w style="width:300px"><img data-testid="cover-art-image" src="${A}" width=48 height=48><span id=ti><a data-testid="context-item-link">First song</a></span><div data-testid="now-playing-widget-v2-byline"><a dir=auto>Some Artist</a></div></div><div style="width:600px"><div id=btns style="text-align:center">PLAY PAUSE</div><div style="display:flex;gap:8px;align-items:center"><span id=t0>0:20</span><div data-testid="playback-progressbar" style="flex:1;height:12px"><div style="height:4px;margin-top:4px;background:#e8e4da"></div></div><span>-1:36</span></div></div><div id=r>VOL</div></aside></div></div></div></div></body></html>`,
  );
  await p.evaluate(() => {
    const m = {};
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: (k) => m[k] ?? null,
        setItem: (k, v) => {
          m[k] = v;
        },
        removeItem: (k) => {
          delete m[k];
        },
      },
    });
    const words = [
      "",
      "",
      "Placeholder line one",
      "Another line that is a little longer than the first",
      "A third line",
      "The line being sung right now, quite long so that it wraps",
      "The next one",
      "One after that",
      "And another placeholder",
      "More words here",
      "Nearly done",
      "Last line",
    ];
    window.slot = document.getElementById("grid"); // the view is added right beside the page
    window.S = { mode: "artwork", lyr: true, amb: false, full: true, ad: false, vid: false };
    window.render = () => {
      const s = S,
        mode = s.vid ? "video" : s.mode === "lyrics" && !s.lyr ? "artwork" : s.mode;
      const h = document.documentElement;
      let box = document.querySelector(".WDGCR4wjBcw7jSoDr1ei");
      if (!s.open) {
        box?.remove();
        return;
      }
      if (!box) {
        box = document.createElement("div");
        slot.append(box);
      }
      box.className =
        "WDGCR4wjBcw7jSoDr1ei hWhY_hHpdvPpf3Z7K9ju" + (s.amb ? " YtT1oBJ3pomfrOqSKbku" : "") + (s.full ? " K0fxnHXUmhClOuLEYs6w" : "");
      // S.plain: Spotify hasn't worked out the cover's colours yet
      const bg = s.plain ? "" : "--cinema-mode-bg-color-from:#555;--cinema-mode-bg-color-to:#333;--background-base:#444";
      const lyr =
        '<div class="wYWhVPZoG93lR7ogMIug cSIWSgUMcF8HPK7APt9g" style="' +
        (s.plain ? "" : "--lyrics-color-active:#fff;--lyrics-color-inactive:#000;--lyrics-color-background:#844") +
        '"><div class="Ii0P5lvVrAzHgsutQTVz"></div><div class="u42Yq3ZaAiFZXbkvIpwy f4UI3r53JBIYeMkkW2Rd"><div class="z5jGVvMKwt3RUCcmlwby"><div>' +
        words
          .map(
            (w, i) =>
              '<div data-testid="lyrics-line" class="J4_kkGYm5hjbZlztykxr ' +
              (i < 5 ? "l_p6nU70V4sJ7XaycCp3" : i === 5 ? "SOT5gG00YqnGQ4uR7PwQ" : "y45YX8smwP4lW13IQulz") +
              (w ? "" : " YtTJm1ld5AeUmuu75urR") +
              '"><div class="Dn2b5rh5_6c7YvX5uyak">' +
              w +
              "</div></div>",
          )
          .join("") +
        "</div></div></div></div>";
      const html =
        '<div class="XsSWx3aR_OYA3GMIEk7S Ke_cNZcH3Yvd2QEbgKJk ' +
        (s.amb ? "WbCufbzXXf_kgHu5plr_" : "") +
        '"><div>unc</div><div style="margin-left:auto">' +
        (s.vid
          ? ""
          : "<div role=radiogroup>" +
            ["artwork", "canvas", "hero", "lyrics"]
              .map(
                (v) =>
                  "<button role=radio value=" +
                  v +
                  " aria-checked=" +
                  (v === mode) +
                  (v === "lyrics" && !s.lyr ? " disabled" : "") +
                  ' onclick="S.mode=this.value;render()">' +
                  v +
                  "</button>",
              )
              .join("") +
            "</div>") +
        "</div></div>" +
        '<div class="wtCMUhX_QmNKSCghbq4h" data-overlayscrollbars-host style="overflow:hidden"><div data-overlayscrollbars-viewport id=vp style="height:100%;overflow-y:auto"><div class="jGYHNMjn1dKKjOUSxUdN"><div class="YepOqryEOKTckAXc9H_m"><div class="frs5ZPluzLbWTu5dCHr0"><div class="SJ6kQcks6OWaQD8WvlrE KQ5SDwOFi3U9EYsWMAag" style="' +
        bg +
        '"><div class="f5IimFOcWI6VZcJ1ilua"></div>' +
        (mode === "lyrics" ? lyr : "") +
        '<div class="uRpr5LrqAsucAgaGRb9W pKmdBOn7ebTQsdS1O1xg" id=own>' +
        (mode === "artwork"
          ? '<div><img id=sa class="jJ2WrAc0zo7qrUl1gywD" src="' + (s.b ? "B" : "A") + '" alt="x artwork"></div>'
          : mode === "canvas"
            ? '<div id=cv class="LH54vLwaUPTD6zgOYHLu">CANVAS</div>'
            : mode === "video"
              ? '<div data-testid="video-player-cinema">VIDEO</div>'
              : "") +
        "</div>" +
        (s.amb && mode !== "lyrics" ? '<div class="rXpwd1cl8T0XDWfkxwnh" id=at>AMBIENT TITLE</div>' : "") +
        "</div></div></div></div>" +
        '<div class="YaVchbVvG6RBwF_yjk9X UXuMpdHD7YJTnRQSddJH" id=cards><div style="transform:translateY(-72px)">' +
        (mode !== "lyrics"
          ? '<div class="JMBrYteJ5gh_i6Z73GRT"><div style="width:900px;height:500px;margin:auto;background:#16181c;border-radius:16px">About the artist</div></div>'
          : "") +
        '</div></div></div></div><div class="over-cinema-scroll">' +
        (mode === "lyrics"
          ? '<div class="rxth_Ddcp6DIwLpwR4ZW ROfvcnNlxs6JfVH_rwuP" style="opacity:1!important;animation:none"><button id=sync style="height:32px;width:100px">Sync</button></div>'
          : "") +
        "</div>";
      box.innerHTML = html;
      const im = document.getElementById("sa");
      if (im) im.src = document.querySelector("[data-testid=cover-art-image]").src;
      document.querySelector(".SOT5gG00YqnGQ4uR7PwQ")?.scrollIntoView({ block: "center" });
    };
  });
  for (const f of extensions) await p.addScriptTag({ content: extension(f) });
  await p.waitForTimeout(1300);
  return p;
};

module.exports = { openPlayer, A, B };
