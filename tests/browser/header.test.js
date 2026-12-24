// Column header of lists, and the switch between a page and the fullscreen view.
const { spotifyCss, themeCss, extension, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch();
  for (const inner of [false, true]) {
    const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
    p.on("pageerror", pageError);
    await p.setContent(
      `<!doctype html><html class="encore-dark-theme bd-on"><style>${spotifyCss("xpui-snapshot.css")}</style><style>${themeCss()}</style><body style="margin:0;color:#fff"><div id="main-view" style="height:700px;overflow:hidden"><div id=vp style="height:100%;overflow:auto"><div id=wr><main style="display:block"></main></div></div></div></body></html>`,
    );
    // an inner element that counts as scrolling, but isn't the one that scrolls
    if (inner)
      await p.evaluate(() => {
        const g = getComputedStyle;
        window.getComputedStyle = (e, q) =>
          e.id === "wr" ? new Proxy(g(e, q), { get: (t, k) => (k === "overflowY" ? "auto" : t[k]) }) : g(e, q);
      });
    await p.addScriptTag({ content: extension("header") });
    await p.evaluate(() => {
      window.page = (n, stuck) => {
        document.querySelector("main").innerHTML =
          '<section data-testid="album-page" data-test-uri="' +
          n +
          '"><div style="height:300px"><h1>' +
          n +
          '</h1></div><div role=grid aria-colcount=4 class="CZ8iCvJmvbL4HX68y0KW"><div id=hd class="rrn0EjHTu7eCxn9G0Rrc' +
          (stuck ? " iPo4a2lbrsxW9Iedav3h" : "") +
          '" style="top:0"><div><div class="wa2PCV98IHUuN_LjuUV8" role=row><div role=columnheader># Title</div></div></div></div>' +
          '<div role=row><div data-testid="tracklist-row" style="height:56px">song</div></div>'.repeat(60) +
          "</div></section>";
      };
      window.bg = () => {
        const s = getComputedStyle(hd);
        return [s.backgroundColor, s.borderBottomColor, s.boxShadow].join(" | ");
      };
    });
    const clear = (s) => s.startsWith("rgba(0, 0, 0, 0)") && s.endsWith("none");
    const load = (n) =>
      p.evaluate(async (n) => {
        const out = [];
        page(n, true);
        for (let i = 0; i < 20; i++) {
          await new Promise((r) =>
            requestAnimationFrame(() => {
              const c = new MessageChannel();
              c.port1.onmessage = r;
              c.port2.postMessage(0);
            }),
          );
          if (i === 8) hd.classList.remove("iPo4a2lbrsxW9Iedav3h");
          out.push(bg());
        }
        return out;
      }, n);
    await p.waitForTimeout(600);
    let r = await load("one");
    check("page opening: band never shows", r.every(clear), r.filter((x) => !clear(x)).length + " of " + r.length + " frames: " + r[1]);
    await p.evaluate(() => {
      vp.scrollTop = 800;
    });
    await p.waitForTimeout(100);
    await p.evaluate(() => hd.classList.add("iPo4a2lbrsxW9Iedav3h"));
    let q = await p.evaluate(() => bg());
    check("scrolled: solid band as before", !clear(q), q);
    r = await p.evaluate(async () => {
      const out = [];
      page("two", true);
      vp.scrollTop = 0;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) =>
          requestAnimationFrame(() => {
            const c = new MessageChannel();
            c.port1.onmessage = r;
            c.port2.postMessage(0);
          }),
        );
        if (i === 8) hd.classList.remove("iPo4a2lbrsxW9Iedav3h");
        out.push(bg());
      }
      return out;
    });
    check("opening another page from a scrolled one", r.slice(1).every(clear), r.map(clear));
    await p.evaluate(() => {
      vp.scrollTop = 900;
    });
    await p.waitForTimeout(100);
    await p.evaluate(() => hd.classList.add("iPo4a2lbrsxW9Iedav3h"));
    check("and scrolling there works too", !clear(await p.evaluate(() => bg())));
    await p.evaluate(() => {
      vp.scrollTop = 0;
    });
    await p.waitForTimeout(100);
    const n = await p.evaluate(async () => {
      let n = 0;
      const m = new MutationObserver((l) => (n += l.length));
      m.observe(hd, { attributes: true, attributeFilter: ["data-colhead"] });
      for (let i = 1; i < 60; i++) {
        vp.scrollTop = i * 30;
        await new Promise((r) => requestAnimationFrame(r));
      }
      m.disconnect();
      return n;
    });
    check("one change per scroll past the header, not one per step", n === 1, n);
    await p.evaluate(() => {
      vp.scrollTop = 150;
    });
    await p.waitForTimeout(100);
    q = await p.evaluate(() => bg());
    check("slightly scrolled, wrongly stuck: no band", clear(q), q);
    await p.evaluate(() => {
      hd.style.top = "64px";
      vp.scrollTop = 220;
    });
    await p.waitForTimeout(100);
    check("below the 64px bar: still resting", clear(await p.evaluate(() => bg())));
    await p.evaluate(() => {
      vp.scrollTop = 400;
    });
    await p.waitForTimeout(100);
    check("stuck under the 64px bar: band", !clear(await p.evaluate(() => bg())));
    await p.evaluate(() => {
      vp.scrollTop = 0;
    });
    await p.waitForTimeout(100);

    check(
      "its thin line stays",
      await p.evaluate(() => getComputedStyle(hd.querySelector("[role=row]")).borderBottomColor !== "rgba(0, 0, 0, 0)"),
    );
    await p.close();
  }
  // closing and opening fullscreen: the page's picture before and after, held mid-way
  const q2 = await b.newPage({ viewport: { width: 900, height: 400 } });
  await q2.setContent(
    `<!doctype html><html class="bd-on"><style>${spotifyCss("xpui-snapshot.css")}</style><style>${themeCss()}</style><style>::view-transition-group(*){animation-duration:60s!important}html,body{background:#000!important}::view-transition-group(root){animation:none}</style><body style="margin:0"><div class="R1kU6b2KxZc8FWfbYf3m" id="main-view" style="position:absolute;left:0;top:0;width:900px;height:400px;background:transparent!important;border:0"><div id=txt style="position:absolute;left:100px;top:100px;width:60px;height:40px;background:#fff"></div></div></body></html>`,
  );
  const shot = async (dir) => {
    await q2.evaluate(async (dir) => {
      const h = document.documentElement;
      [...h.attributes].forEach((a) => /^data-/.test(a.name) && h.removeAttribute(a.name));
      txt.style.left = "100px";
      h.setAttribute("data-transition", "cinema-npv");
      h.setAttribute("data-cinema-npv-pre" + dir, "");
      window.v = document.startViewTransition(() => {
        h.removeAttribute("data-cinema-npv-pre" + dir);
        h.setAttribute("data-cinema-npv-during" + dir, "");
        txt.style.left = "400px";
      });
      await v.ready;
    }, dir);
    await q2.waitForTimeout(150);
    const png = await q2.screenshot();
    await q2.evaluate(() => v.skipTransition());
    await q2.waitForTimeout(100);
    const u = "data:image/png;base64," + png.toString("base64");
    return q2.evaluate(async (u) => {
      const i = new Image();
      i.src = u;
      await i.decode();
      const c = document.createElement("canvas");
      c.width = 900;
      c.height = 400;
      const x = c.getContext("2d");
      x.drawImage(i, 0, 0);
      const at = (X) => x.getImageData(X, 120, 1, 1).data[0] > 100;
      return { old: at(130), neu: at(430) };
    }, u);
  };
  let v = await shot("Exit");
  check("closing fullscreen: only the new picture", !v.old && v.neu, v);
  v = await shot("Enter");
  check("opening: only the old picture", v.old && !v.neu, v);
  await b.close();
  finish();
})();
