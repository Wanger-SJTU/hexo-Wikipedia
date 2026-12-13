// Copy self-hosted frontend dependencies into the built site and rewrite
// CDN URLs so the preview works without access to jsdelivr.
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const publicDir = path.join(root, "public");
const vendorDir = path.join(publicDir, "static", "vendor");
const nodeModules = path.join(root, "node_modules");

const vendorFiles = [
  ["d3/dist/d3.min.js", "d3.min.js"],
  ["pixi.js/dist/pixi.min.js", "pixi.min.js"],
];
const vendorDirs = [["katex/dist", "katex"]];

fs.mkdirSync(vendorDir, { recursive: true });
for (const [src, name] of vendorFiles) {
  fs.copyFileSync(path.join(nodeModules, src), path.join(vendorDir, name));
}
for (const [src, name] of vendorDirs) {
  fs.cpSync(path.join(nodeModules, src), path.join(vendorDir, name), { recursive: true });
}

const replacements = new Map([
  [
    "https://cdn.jsdelivr.net/npm/d3@7.9.2/dist/d3.min.js",
    "/static/vendor/d3.min.js",
  ],
  [
    "https://cdn.jsdelivr.net/npm/pixi.js@8.23.0/dist/pixi.min.js",
    "/static/vendor/pixi.min.js",
  ],
  [
    "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css",
    "/static/vendor/katex/katex.min.css",
  ],
  [
    "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/copy-tex.min.js",
    "/static/vendor/katex/contrib/copy-tex.min.js",
  ],
]);

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(file);
    } else if (entry.name.endsWith(".html") || entry.name.endsWith(".js")) {
      let text = fs.readFileSync(file, "utf8");
      let changed = false;
      for (const [from, to] of replacements) {
        if (text.includes(from)) {
          text = text.split(from).join(to);
          changed = true;
        }
      }
      if (changed) fs.writeFileSync(file, text);
    }
  }
}

walk(publicDir);

// Images are optional and come from an explicit external directory.
// Set HEXWIKI_IMAGES_DIR, or place an image tree under static/images.
const imageLink = path.join(publicDir, "images");
if (fs.existsSync(imageLink) || fs.lstatSync(imageLink, { throwIfNoEntry: false })) {
  fs.rmSync(imageLink, { recursive: true, force: true });
}
const defaultImageDir = path.join(root, "static", "images");
const imageSource = process.env.HEXWIKI_IMAGES_DIR
  ? path.resolve(process.env.HEXWIKI_IMAGES_DIR)
  : fs.existsSync(defaultImageDir)
    ? defaultImageDir
    : null;

if (imageSource && fs.existsSync(imageSource)) {
  fs.symlinkSync(imageSource, imageLink);
  console.log(`[localize-assets] images -> ${imageSource}`);
} else {
  console.warn(
    "[localize-assets] no image directory found; set HEXWIKI_IMAGES_DIR or add static/images/",
  );
}
console.log("[localize-assets] vendor ready");
