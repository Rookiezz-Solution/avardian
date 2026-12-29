export default function (eleventyConfig) {
  // Preview builds (AV_PREVIEW=1) also show hidden sample content, clearly badged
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
