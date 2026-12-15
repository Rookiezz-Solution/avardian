// Packages a single-page site from a ONE_PAGE=1 build: only the home page and
// its assets, with links to other pages pointed at the matching home sections.
// Usage: node scripts/one-page.mjs <output-dir>
import fs from "node:fs";
import path from "node:path";

const src = path.resolve("_site");
const out = path.resolve(process.argv[2] || "_onepage");

const sections = [
  [/^\/$/, "#top"],
  [/^\/services\//, "#services"],
  [/^\/sectors\//, "#sectors"],
  [/^\/grc\//, "#grc"],
  [/^\/how-we-work\//, "#approach"],
  [/^\/colleges\//, "#colleges"],
  [/^\/contact\//, "#contact"],
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(src, "assets"), path.join(out, "assets"), { recursive: true });
for (const f of ["favicon.svg"]) if (fs.existsSync(path.join(src, f))) fs.copyFileSync(path.join(src, f), path.join(out, f));

const unknown = new Set();
let html = fs.readFileSync(path.join(src, "index.html"), "utf8");
html = html.replace(/(href|src|action)="\/(?!\/)([^"]*)"/g, (m, attr, rest) => {
  const url = "/" + rest;
  if (/^\/(assets\/|favicon)/.test(url)) return `${attr}="${rest}"`; // relative asset path
  const hit = sections.find(([re]) => re.test(url));
  if (!hit) unknown.add(url);
  return `${attr}="${hit ? hit[1] : "#top"}"`;
});
fs.writeFileSync(path.join(out, "index.html"), html);

// Old multi-page URLs land on GitHub's 404: send visitors back to the home page.
fs.writeFileSync(path.join(out, "404.html"), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<title>Redirecting…</title><meta name="robots" content="noindex">
<script>var p=location.pathname.split("/").filter(Boolean);location.replace(location.hostname.endsWith("github.io")&&p.length?"/"+p[0]+"/":"/");</script>
</head><body><p>Redirecting to the <a href="/">home page</a>…</p></body></html>
`);
fs.writeFileSync(path.join(out, ".nojekyll"), "");

if (unknown.size) console.warn("Links without a matching section (sent to #top):", [...unknown].join(", "));
console.log("One-page site written to", out);
