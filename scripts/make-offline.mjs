// Builds an "offline" copy of the site that opens by double-clicking index.html
// (file://), by rewriting root-relative links like /services/ to relative ones.
import fs from "node:fs";
import path from "node:path";

const src = path.resolve("_site");
const out = path.resolve(process.argv[2] || "offline");
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });
// The CMS needs a real website, so leave it out of the double-click offline copy only.
if (path.basename(out) === "offline") fs.rmSync(path.join(out, "admin"), { recursive: true, force: true });

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

for (const file of walk(out).filter((f) => f.endsWith(".html"))) {
  const dir = path.dirname(file);
  let html = fs.readFileSync(file, "utf8");
  html = html.replace(/(href|src|action)="\/(?!\/)([^"#?]*)([^"]*)"/g, (m, attr, p, rest) => {
    let target = path.join(out, p);
    if (p === "" || p.endsWith("/")) target = path.join(target, "index.html");
    else if (!path.extname(p) && fs.existsSync(path.join(target, "index.html"))) target = path.join(target, "index.html");
    let rel = path.relative(dir, target).split(path.sep).join("/");
    if (!rel.startsWith(".")) rel = "./" + rel;
    return `${attr}="${rel}${rest}"`;
  });
  fs.writeFileSync(file, html);
}
fs.writeFileSync(path.join(out, ".nojekyll"), "");
console.log("Static site with relative links written to", out);
