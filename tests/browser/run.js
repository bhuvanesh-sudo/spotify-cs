// node run.js            every test
// node run.js header cat only those
const { spawn } = require("child_process"), fs = require("fs");
const all = fs.readdirSync(__dirname).filter(f => f.endsWith(".test.js")).map(f => f.slice(0, -8));
const asked = process.argv.slice(2), unknown = asked.filter(n => !all.includes(n));
if (unknown.length) { console.log(`no such test: ${unknown.join(", ")}\nthere are: ${all.join(", ")}`); process.exit(1); }

const queue = asked.length ? asked : all, failed = [];
const next = () => {
  const name = queue.shift();
  if (!name) return Promise.resolve();
  return new Promise(done => {
    const started = Date.now(), t = spawn(process.execPath, [`${name}.test.js`], { cwd: __dirname });
    let out = "";
    for (const s of [t.stdout, t.stderr]) s.on("data", d => out += d);
    const stop = setTimeout(() => { out += "FAIL took longer than 4 minutes\n"; t.kill(); }, 240000);
    t.on("close", code => {
      clearTimeout(stop);
      const ok = code === 0 && out.includes("ALL PASSED");
      if (!ok) failed.push(name);
      console.log(`${ok ? "ok  " : "FAIL"} ${name} (${(out.match(/^ok /gm) || []).length} checks, ${Math.round((Date.now() - started) / 1000)}s)`);
      if (!ok) console.log(out.split("\n").filter(l => l && !l.startsWith("ok ")).map(l => "     " + l).join("\n"));
      done();
    });
  }).then(next);
};
// two at a time: some tests watch single frames and need the processor
Promise.all([next(), next()]).then(() => {
  console.log(failed.length ? `\nfailed: ${failed.join(", ")}` : "\nall passed");
  process.exit(failed.length ? 1 : 0);
});
