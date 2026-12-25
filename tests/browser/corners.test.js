// The black window border: no backdrop may show behind the round corners of the panels at the window's edge.
const { launch, check, finish } = require("./setup");
const { openPlayer } = require("./player");
(async () => {
  const b = await launch();
  for (const scale of [1, 1.25]) {
    const p = await openPlayer(b, { cls: "bd-on nav-hide", scale });
    // a backdrop nothing else looks like
    await p.addStyleTag({ content: ".bd, html, body { background: #f0f !important; opacity: 1 !important } .bd::after { display: none }" });
    await p.evaluate(
      () =>
        document.querySelector(".bd") ||
        document.querySelector("#main").prepend(Object.assign(document.createElement("div"), { className: "bd on" })),
    );
    await p.waitForTimeout(400);
    const png = (await p.screenshot()).toString("base64");
    const pink = await p.evaluate(
      async ([png, scale]) => {
        const i = new Image();
        i.src = "data:image/png;base64," + png;
        await i.decode();
        const c = Object.assign(document.createElement("canvas"), { width: i.width, height: i.height }),
          x = c.getContext("2d");
        x.drawImage(i, 0, 0);
        const library = document.querySelector("#Desktop_LeftSidebar_Id").getBoundingClientRect();
        const count = (left, top) => {
          const d = x.getImageData(Math.round(left * scale), Math.round(top * scale), Math.round(5 * scale), Math.round(5 * scale)).data;
          let n = 0;
          for (let k = 0; k < d.length; k += 4) if (d[k] > 90 && d[k + 2] > 90 && d[k + 1] < d[k] / 2) n++;
          return n;
        };
        return { bottomLeft: count(library.left, library.bottom - 5) };
      },
      [png, scale],
    );
    check(`${scale * 100}%: library's outer corner is filled in`, pink.bottomLeft === 0, pink);

    await p.close();
  }
  await b.close();
  finish();
})();
