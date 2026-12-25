// Fullscreen / expanded view while idle: a new song or a shortcut may not bring the controls up, the mouse does.
const { extension, launch, check, pageError, finish } = require("./setup");

(async () => {
  const b = await launch(),
    p = await b.newPage({ viewport: { width: 800, height: 500 } });
  p.on("pageerror", pageError);
  await p.setContent('<!doctype html><html><body><div id="view"><div></div><div class="over-cinema-scroll"></div></div></body></html>');
  // Spotify's side of it, as React keeps it: a component that remembers whether the controls are hidden, right before
  // the function that switches it, which it hands down to the view. Other yes/nos and functions lie around it
  await p.evaluate(() => {
    const view = document.getElementById("view"),
      hidden = { current: false };
    const change = (v) => {
      if (hidden.current !== v) window.shown = !v;
      hidden.current = v;
    };
    window.shown = true;
    window.wake = () => change(false);
    window.rest = () => change(true);
    const hooks = (list) => list.reduceRight((next, memoizedState) => ({ memoizedState, next }), null);
    const other = () => {};
    const provider = {
      memoizedState: hooks([true, { current: "x" }, { current: true }, null, hidden, [change, []], { current: false }, [() => {}, []]]),
      return: null,
    };
    view.__reactFiber$test = {
      memoizedState: null,
      return: { memoizedProps: { value: other }, memoizedState: null, return: { memoizedProps: { value: change }, return: provider } },
    };
    // like Spotify: any mouse movement, and only Tab of all keys
    document.addEventListener("pointermove", wake);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Tab") wake();
    });
  });
  await p.addScriptTag({ content: extension("fullscreen") });
  const shown = () => p.evaluate(() => window.shown);
  const settle = async () => {
    await p.waitForTimeout(1200);
    await p.evaluate(() => rest());
  };

  await settle();
  check("hides when idle", !(await shown()));
  await p.evaluate(() => wake()); // what Spotify does when the music stops for a moment
  check("a new song leaves them hidden", !(await shown()));
  await p.evaluate(() => {
    rest();
    wake();
    rest();
    wake();
  });
  check("and the next ones too", !(await shown()));
  for (const key of ["Space", "Control+ArrowRight", "Alt+k", "m"]) await p.keyboard.press(key);
  await p.evaluate(() => wake());
  check("so do shortcuts", !(await shown()));

  await p.mouse.move(300, 200);
  check("the mouse brings them up", await shown());
  await settle();
  await p.evaluate(() =>
    document.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, screenX: 300, screenY: 200, clientX: 300, clientY: 200 })),
  );
  check("not when the page moves under a still mouse", !(await shown()));
  await p.mouse.move(310, 200);
  check("a small movement is enough", await shown());
  await settle();
  await p.keyboard.press("Tab");
  check("Tab does too, to reach them without a mouse", await shown());

  await settle();
  await p.evaluate(() => document.documentElement.classList.add("no-hold"));
  await p.evaluate(() => wake());
  check("switched off: as Spotify does it", await shown());
  await p.evaluate(() => document.documentElement.classList.remove("no-hold"));
  await settle();
  await p.evaluate(() => {
    document.getElementById("view").remove();
  });
  await p.waitForTimeout(700);
  await p.evaluate(() => wake());
  check("nothing is held back once it's closed", await shown());
  await b.close();
  finish();
})();
