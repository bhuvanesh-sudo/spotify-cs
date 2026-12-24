// Shared by all browser tests: finds Spotify's stylesheets and the theme, starts the browser, reports results.
// The pages in the tests are stand-ins for Spotify's, styled with its own CSS. That CSS is read from the Spotify
// installed on this computer and isn't part of this repository.
const fs = require("fs"), path = require("path"), http = require("http"), zlib = require("zlib");
const { chromium } = require("playwright");

const THEME = process.env.THEME_DIR || path.join(__dirname, "..", "..");
const APPS = path.join(process.env.APPDATA || "", "Spotify", "Apps");

// just enough of a zip reader for xpui.spa: { file name: () => contents }
const unzip = file => {
  const b = fs.readFileSync(file), files = {};
  let end = b.length - 22;
  while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw Error("not a complete zip file");
  for (let i = b.readUInt16LE(end + 10), o = b.readUInt32LE(end + 16); i--;) {
    const method = b.readUInt16LE(o + 10), size = b.readUInt32LE(o + 20), at = b.readUInt32LE(o + 42);
    const name = b.toString("utf8", o + 46, o + 46 + b.readUInt16LE(o + 28));
    files[name] = () => {
      const start = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), data = b.subarray(start, start + size);
      return (method ? zlib.inflateRawSync(data) : data).toString("utf8");
    };
    o += 46 + b.readUInt16LE(o + 28) + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32);
  }
  return files;
};

let spotify = null;
const findSpotify = () => {
  const places = process.env.SPOTIFY_SPA ? [process.env.SPOTIFY_SPA] : [path.join(APPS, "xpui.spa.bak"), path.join(APPS, "xpui.spa")];
  for (const p of places) {
    if (!fs.existsSync(p)) continue;
    try {
      const files = unzip(p);
      if (files["index.html"] && !files["theme.css"]) return files; // the original, not a patched one
    } catch {}
  }
  console.log("Spotify's original xpui.spa not found. Install Spotify, or run python patch.py once.");
  process.exit(1);
};

const offline = css => css.replace(/@import[^;]+;/g, "");
// a style file that this Spotify version no longer has counts as empty
const spotifyCss = (name = "xpui-snapshot.css") => offline((spotify ||= findSpotify())[name]?.() || "");
const catPicture = () => "data:image/gif;base64," + fs.readFileSync(path.join(THEME, "assets", "oneko.gif")).toString("base64");
const themeCss = () => offline(fs.readFileSync(path.join(THEME, "user.css"), "utf8")).replaceAll("assets/oneko.gif", catPicture());
const extension = name => fs.readFileSync(path.join(THEME, "extensions", name + ".js"), "utf8");

// no test may depend on the internet
const launch = () => chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost"] });

// a page with a real address, for tests that reload it. files: { "/path": [type, contents] }; extensions come by themselves
const serve = files => new Promise(done => {
  const server = http.createServer((q, s) => {
    const [type, body] = files[q.url] || (/^\/[a-z]+\.js$/.test(q.url) ? ["text/javascript", extension(q.url.slice(1, -3))] : []);
    if (!type) s.statusCode = 404; else s.setHeader("content-type", type + ";charset=utf-8");
    s.end(body);
  }).listen(0, "localhost", () => done({ url: `http://localhost:${server.address().port}/`, close: () => server.close() }));
});

let bad = 0;
const check = (name, passed, detail) => {
  if (!passed) bad++;
  console.log(passed ? "ok  " : "FAIL", name, passed || detail === undefined ? "" : JSON.stringify(detail));
};
const pageError = e => check("no errors on the page", false, e.message);
const finish = () => {
  console.log(bad ? `${bad} FAILED` : "ALL PASSED");
  process.exit(bad ? 1 : 0);
};
process.on("unhandledRejection", e => { check("test ran to the end", false, e.message.split("\n")[0]); finish(); });

module.exports = { spotifyCss, themeCss, extension, launch, serve, check, pageError, finish };
