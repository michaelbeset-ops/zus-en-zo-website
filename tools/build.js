// =============================================================
// Bouwt de website voor snelle weergave (vooral op mobiel).
//
//   npm install      (eenmalig)
//   npm run build
//
// Wat het doet:
// 1. Vertaalt de .jsx-bestanden in src/ vooraf naar gewone JavaScript en
//    plakt ze, samen met React, in één klein bestand: js/site.js.
//    Zo hoeft de telefoon van de bezoeker geen 3 MB aan Babel te downloaden.
// 2. Maakt van elke foto in assets/ een lichte .webp-versie ernaast
//    (max. 2000 px breed; logo's kleiner) en laat site.js die gebruiken.
// 3. Zet in index.html een nieuw versienummer achter site.js en styles.css,
//    zodat bezoekers altijd de nieuwste versie krijgen.
//
// Na elke wijziging in src/, styles.css of assets/ opnieuw bouwen. Op GitHub
// doet de workflow .github/workflows/build.yml dit ook automatisch.
// beheer.html gebruikt nog de losse bestanden en hoeft niet gebouwd te worden.
// =============================================================
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const babel = require("@babel/core");
const { minify } = require("terser");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const r = (...p) => path.join(ROOT, ...p);

// Volgorde is belangrijk: zelfde volgorde als vroeger in index.html.
const SOURCES = [
  "src/config.js",
  "src/data.jsx",
  "src/menus.jsx",
  "src/chrome.jsx",
  "src/reserve-api.js",
  "src/reserve.jsx",
  "src/page-home.jsx",
  "src/page-lunch.jsx",
  "src/page-hightea.jsx",
  "src/order.jsx",
  "src/page-bezorging.jsx",
  "src/page-diner.jsx",
  "src/page-contact.jsx",
  "src/page-legal.jsx",
  "src/page-annuleren.jsx",
  "src/app.jsx",
];

// Bestanden die precies zo moeten blijven (icoontjes, deelafbeelding).
const SKIP_IMAGES = /^(favicon|apple-touch-icon|og-)/;

async function optimizeImages() {
  const dir = r("assets");
  const made = new Map(); // "naam.png" -> "naam.webp"
  // Vingerafdruk per bronfoto, zodat alleen gewijzigde foto's opnieuw gaan.
  const manifestFile = path.join(dir, "webp-manifest.json");
  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")); } catch (e) { /* eerste keer */ }
  const next = {};
  for (const name of fs.readdirSync(dir).sort()) {
    if (!/\.(png|jpe?g)$/i.test(name) || SKIP_IMAGES.test(name)) continue;
    const src = path.join(dir, name);
    const outName = name.replace(/\.(png|jpe?g)$/i, ".webp");
    const out = path.join(dir, outName);
    made.set(name, outName);
    const fp = hash(fs.readFileSync(src));
    next[name] = fp;
    if (fs.existsSync(out) && manifest[name] === fp) continue;
    const isLogo = /^logo/.test(name);
    let img = sharp(src).rotate();
    img = isLogo
      ? img.resize({ height: 200, withoutEnlargement: true })
      : img.resize({ width: 2000, withoutEnlargement: true });
    await img.webp({ quality: isLogo ? 90 : 78, effort: 6, alphaQuality: 90 }).toFile(out);
    const kb = (f) => Math.round(fs.statSync(f).size / 1024);
    console.log(`  foto  ${name}  ${kb(src)} KB -> ${kb(out)} KB`);
  }
  fs.writeFileSync(manifestFile, JSON.stringify(next, null, 2) + "\n");
  return made;
}

// Verwijzingen naar foto's in de code omzetten naar de .webp-versie.
function useWebp(code, made) {
  const names = [...made.keys()];
  // Volledige paden, ook binnen srcSet-teksten: "assets/x.jpg 1200w, ..."
  code = code.replace(/assets\/([^"'`,\n]+?\.(?:png|jpe?g))/gi, (m, name) =>
    made.has(name) ? "assets/" + made.get(name) : m);
  // Losse bestandsnaam-eindjes, zoals HERO_S + "162842.png".
  code = code.replace(/(["'])([^"'`\/\n]+?\.(?:png|jpe?g))\1/gi, (m, q, tail) => {
    const hits = names.filter((n) => n.endsWith(tail));
    return hits.length === 1 ? q + tail.replace(/\.(png|jpe?g)$/i, ".webp") + q : m;
  });
  return code;
}

async function buildJs(made) {
  const parts = [
    fs.readFileSync(r("node_modules/react/umd/react.production.min.js"), "utf8"),
    fs.readFileSync(r("node_modules/react-dom/umd/react-dom.production.min.js"), "utf8"),
  ];
  for (const file of SOURCES) {
    const code = fs.readFileSync(r(file), "utf8");
    const out = babel.transformSync(code, {
      filename: file,
      babelrc: false,
      configFile: false,
      presets: [["@babel/preset-react", { runtime: "classic" }]],
      // Losse <script>-bestanden deelden vroeger één globale ruimte waarin
      // const/let als var werkten; dat gedrag houden we zo.
      plugins: ["@babel/plugin-transform-block-scoping"],
    }).code;
    parts.push(`/* ${file} */\n${useWebp(out, made)}`);
  }
  // React staat al geminimaliseerd; de eigen code apart minimaliseren.
  const own = parts.slice(2).join("\n;\n");
  const min = await minify(own, { compress: { passes: 2 }, mangle: { toplevel: false }, format: { comments: false } });
  const bundle = parts[0] + "\n" + parts[1] + "\n" + min.code + "\n";
  fs.mkdirSync(r("js"), { recursive: true });
  fs.writeFileSync(r("js/site.js"), bundle);
  console.log(`  js    js/site.js  ${Math.round(bundle.length / 1024)} KB`);
  return bundle;
}

function hash(s) { return crypto.createHash("sha1").update(s).digest("hex").slice(0, 10); }

async function main() {
  console.log("Bouwen…");
  const made = await optimizeImages();
  const bundle = await buildJs(made);
  const css = fs.readFileSync(r("styles.css"), "utf8");
  let html = fs.readFileSync(r("index.html"), "utf8");
  html = html
    .replace(/js\/site\.js(\?v=[\w]*)?/, "js/site.js?v=" + hash(bundle))
    .replace(/styles\.css(\?v=[\w]*)?/, "styles.css?v=" + hash(css));
  // Hero-foto van de homepage alvast laden.
  html = useWebp(html, made);
  fs.writeFileSync(r("index.html"), html);
  console.log("Klaar.");
}

main().catch((e) => { console.error(e); process.exit(1); });
