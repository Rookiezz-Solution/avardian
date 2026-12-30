import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import markdownIt from "markdown-it";

export default function (eleventyConfig) {
  // Security: fill the Content-Security-Policy in .htaccess with the fingerprint of every inline script on the site,
  // so only those exact snippets (and the site's own files) can run. Runs after every build.
  eleventyConfig.on("eleventy.after", ({ dir }) => {
    const out = dir.output, file = join(out, ".htaccess");
    if (!existsSync(file)) return;
    const hashes = new Set(), walk = d => readdirSync(d).forEach(n => { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith(".html")) {
      for (const m of readFileSync(p, "utf8").matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
        if (/type=["']?application\/(ld\+)?json/i.test(m[1])) continue;   // data, not code
        hashes.add("'sha256-" + createHash("sha256").update(m[2], "utf8").digest("base64") + "'");
      }
    } });
    walk(out);
    const settings = JSON.parse(readFileSync("src/_data/settings.json", "utf8"));
    const supa = String(settings.supabaseUrl || "").replace(/\/$/, "");
    writeFileSync(file, readFileSync(file, "utf8").replace("__CSP_SCRIPT_HASHES__", [...hashes].sort().join(" ")).replace("__CSP_SUPABASE__", supa));
  });

  // Preview builds (AV_PREVIEW=1) also show hidden sample content, clearly badged
  // Security: markdown written in the console cannot contain raw HTML (no <script>, no event handlers)
  const md = markdownIt({ html: false });
  md.validateLink = url => !/^\s*(javascript|vbscript|data):/i.test(url) || /^\s*data:image\/(png|jpe?g|gif|webp);/i.test(url);
  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addFilter("md", s => md.render(String(s || "")));
  // Legal pages (edited in the console): markdown plus a few markers for things markdown cannot express.
  //   {company} {email} {address}          company name, contact email link, " | address" when an address is set
  //   ### Heading {#anchor}                a heading other pages can link to (/terms/#anchor)
  //   [[TBC: text]]                        highlighted "to be confirmed" text
  //   [[COOKIE SETTINGS: link text]]       a button that reopens the cookie settings
  const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const legalPost = (html, settings = {}) => html
    .replace(/<(h[2-6])>([\s\S]*?)\s*\{#([a-z0-9-]+)\}<\/\1>/g, '<$1 id="$3">$2</$1>')
    .replace(/<table>/g, '<div class="table-wrap" tabindex="0"><table>').replace(/<\/table>/g, "</table></div>")
    .replace(/<th(?=[ >])/g, '<th scope="col"')
    .replace(/\[\[TBC: ([\s\S]*?)\]\]/g, '<mark class="tbc">$1</mark>')
    .replace(/\[\[COOKIE SETTINGS: ([^\]]*?)\]\]/g, '<button type="button" class="link-btn prose-link" data-cookie-settings>$1</button>')
    .replace(/\{company\}/g, esc(settings.legalName || "Avardian Private Limited"))
    .replace(/\{email\}/g, `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`)
    .replace(/\{address\}/g, settings.address ? " | " + esc(settings.address) : "");
  eleventyConfig.addFilter("legalMd", (s, settings) => legalPost(md.render(String(s || "")), settings));
  // "On this page" list: the summary box, each section (its short menu name, or its heading), and the
  // "### Heading {#anchor}" sub-headings of sections marked "list sub-headings"
  eleventyConfig.addFilter("legalToc", page => {
    const out = page.glance && page.glance.length ? [{ id: "glance", label: page.glanceTitle }] : [];
    for (const s of page.sections || []) {
      if (s.id && s.heading) out.push({ id: s.id, label: s.menu || s.heading });
      if (s.listSubheadings) for (const m of String(s.body || "").matchAll(/^#{3} (.*?) \{#([a-z0-9-]+)\}\s*$/gm)) out.push({ id: m[2], label: m[1] });
    }
    return out;
  });
  eleventyConfig.addFilter("legalInline", (s, settings) => legalPost(md.renderInline(String(s || "")), settings));
  eleventyConfig.addGlobalData("preview", process.env.AV_PREVIEW === "1");
  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy("src/admin");
  eleventyConfig.addPassthroughCopy("src/favicon.svg");
  eleventyConfig.addPassthroughCopy("src/favicon-32.png");
  eleventyConfig.addPassthroughCopy("src/apple-touch-icon.png");
  eleventyConfig.addPassthroughCopy({ "src/htaccess.txt": ".htaccess" });
  eleventyConfig.addPassthroughCopy("src/cms-auth");
  eleventyConfig.addFilter("date", (d) =>
    new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
  );
  eleventyConfig.addFilter("isoDate", (d) => new Date(d).toISOString());
  eleventyConfig.addFilter("limit", (arr, n) => (arr || []).slice(0, n));
  // Look up one item in a list by a field value (Nunjucks selectattr cannot compare values)
  eleventyConfig.addFilter("findBy", (list, key, value) => (list || []).find((x) => x && x[key] === value));
  // Position of item i of n around a circle, as percentage offsets from the centre (first item at the top)
  eleventyConfig.addFilter("orbitPos", (i, n, rx = 40, ry = rx) => { const a = (-90 + (360 / n) * i) * Math.PI / 180; return { x: +(Math.cos(a) * rx).toFixed(2), y: +(Math.sin(a) * ry).toFixed(2) }; });
  eleventyConfig.addFilter("pad2", (n) => String(n).padStart(2, "0"));
  // JSON that is safe to place inside a <script> element
  eleventyConfig.addFilter("jsonScript", (v) => JSON.stringify(v).replace(/</g, "\\u003c"));
  // Services keyed by id, for the chat assistant
  eleventyConfig.addFilter("serviceMap", (items) =>
    Object.fromEntries((items || []).filter((s) => !s.comingSoon).map((s) => [s.id, { title: s.title, summary: s.summary, url: `/services/${s.id}/` }])));
  // Social profile links for schema.org sameAs (WhatsApp is a chat link, not a profile)
  eleventyConfig.addFilter("profileUrls", (socials) =>
    (socials || []).filter((s) => s.url && s.platform !== "whatsapp").map((s) => s.url));
  // News & Updates: newest first, drafts hidden
  eleventyConfig.addCollection("news", (api) =>
    api.getFilteredByGlob("src/news/*.md").filter((p) => !p.data.draft).sort((a, b) => b.date - a.date)
  );
  // Blog: documents with a preview; the full PDF is emailed on request
  eleventyConfig.addCollection("blog", (api) =>
    api.getFilteredByGlob("src/blog/*.md").filter((p) => !p.data.draft).sort((a, b) => b.date - a.date)
  );
  eleventyConfig.addFilter("newsCategories", (posts) => [...new Set((posts || []).map((p) => p.data.category || "News"))]);
  eleventyConfig.addFilter("fileExt", (f) => (String(f || "").split("?")[0].match(/\.([a-z0-9]+)$/i) || [, "file"])[1].toLowerCase());
  eleventyConfig.addFilter("readingTime", (html) => Math.max(1, Math.round(String(html || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length / 200)));
  eleventyConfig.addFilter("isExternal", (u) => /^https?:\/\//.test(String(u || "")));
  // Services marked "coming soon" in the CMS show in menus and lists, but get no page, form option or chat answer yet
  eleventyConfig.addFilter("liveOnly", (items) => (items || []).filter((s) => !s.comingSoon));
  eleventyConfig.addFilter("serviceTags", (items) => [...new Set((items || []).flatMap((s) => s.tags || []))]);
  eleventyConfig.addFilter("exceptUrl", (items, url) => (items || []).filter((p) => p.url !== url));
  eleventyConfig.addFilter("absoluteUrl", (path, base) => new URL(path, base).href);
  return { dir: { input: "src", output: "_site", includes: "_includes", data: "_data" }, markdownTemplateEngine: "njk" };
}
