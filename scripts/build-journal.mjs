// Regenerates every page the blog manifest drives: the magazine blog index, the
// "3 newest articles" section on the homepage, and the shared nav/footer chrome on
// every already-published article page. Idempotent — safe to run on every build and
// every publish, so a layout change here reaches old and new articles alike without
// anyone hand-editing a generated file.
//
// Usage: node scripts/build-journal.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  renderBlogIndex,
  renderHomepageJournalCards,
  renderTopicPage,
  normalizePageChrome,
  normalizeArticleCover,
  normalizeArticleSectionLabel,
  normalizeRelatedLinks,
  ensureJournalSectionsCss,
  toPost,
  SITE,
} from "./blog-lib.mjs";
import { generateOgImages } from "./og-image.mjs";
import { loadSections, groupBySection, topicOutputPath, topicSitemapEntries } from "./journal-sections.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MANIFEST_FILE = path.join(ROOT, "public", "blog", "articles.json");
const INDEX_FILE = path.join(ROOT, "public", "blog", "index.html");
const HOME_FILE = path.join(ROOT, "public", "index.html");
const BLOG_DIR = path.join(ROOT, "public", "blog");
const SITEMAP_FILE = path.join(ROOT, "public", "sitemap.xml");

export function readManifest() {
  if (!fs.existsSync(MANIFEST_FILE)) return [];
  return JSON.parse(fs.readFileSync(MANIFEST_FILE, "utf8"));
}

export function writeManifest(articles) {
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(articles, null, 2) + "\n");
}

function regenerateBlogIndex(articles, config) {
  fs.writeFileSync(INDEX_FILE, renderBlogIndex(articles, config));
}

// public/index.html has no /blog/blog.css link to anchor off (it's a separate page
// with its own inline stylesheet), so journal-sections.css is linked here directly
// rather than via ensureJournalSectionsCss.
function ensureHomeJournalCss(html) {
  if (html.includes("journal-sections.css")) return html;
  return html.replace("</head>", '  <link rel="stylesheet" href="/blog/journal-sections.css">\n</head>');
}

function regenerateHomepageSection(articles, config) {
  let home = fs.readFileSync(HOME_FILE, "utf8");
  home = ensureHomeJournalCss(home);
  const marker = /(<!--\s*JOURNAL:START\s*-->)[\s\S]*?(<!--\s*JOURNAL:END\s*-->)/;
  if (!marker.test(home)) {
    console.warn("Could not find <!-- JOURNAL:START/END --> markers in public/index.html — skipping homepage section.");
    fs.writeFileSync(HOME_FILE, home);
    return;
  }
  home = home.replace(marker, (_m, start, end) => `${start}\n${renderHomepageJournalCards(articles, config)}\n      ${end}`);
  fs.writeFileSync(HOME_FILE, home);
}

function normalizePublishedArticles(activeLabel, articles, config) {
  const bySlug = new Map(articles.map((a) => [a.slug, a]));
  const slugs = fs
    .readdirSync(BLOG_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((slug) => slug !== "topic");
  for (const slug of slugs) {
    const file = path.join(BLOG_DIR, slug, "index.html");
    if (!fs.existsSync(file)) continue;
    const article = bySlug.get(slug);
    const before = fs.readFileSync(file, "utf8");
    let after = normalizePageChrome(before, activeLabel);
    after = normalizeArticleCover(after, article);
    after = normalizeArticleSectionLabel(after, article, config);
    after = normalizeRelatedLinks(after, bySlug, config);
    after = ensureJournalSectionsCss(after);
    if (after !== before) fs.writeFileSync(file, after);
  }
}

// The 4 fixed topic pages (public/blog/topic/<slug>/index.html), fully regenerated
// from the manifest every run — same editorial sections as the tab bar and the
// seasonal collection (blog/sections.json), each with that section's posts
// newest-first, no featured block, no seasonal block.
function regenerateTopicPages(articles, config) {
  const bySlug = new Map(articles.map((a) => [a.slug, a]));
  const posts = articles.map(toPost);
  const groups = groupBySection(posts, config);
  for (const section of config.sections) {
    const sectionArticles = (groups[section.slug] || []).map((p) => bySlug.get(p.slug)).filter(Boolean);
    const outPath = path.join(ROOT, topicOutputPath(section.slug, "public"));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, renderTopicPage(section, sectionArticles, config));
  }
}

// Idempotently (re)inserts the 4 topic pages' <url> entries into sitemap.xml: any
// previously-inserted block is stripped first, so re-running never duplicates them.
// lastmod is the newest article's own date, not "now" — so a build with nothing new
// published doesn't touch the sitemap on every run.
function regenerateTopicSitemapEntries(articles, config) {
  if (!fs.existsSync(SITEMAP_FILE)) return;
  let sitemap = fs.readFileSync(SITEMAP_FILE, "utf8");
  sitemap = sitemap.replace(/ {2}<url>\n {4}<loc>https:\/\/litplanner\.app\/blog\/topic\/[^<]*<\/loc>\n {4}<lastmod>[^<]*<\/lastmod>\n {2}<\/url>\n/g, "");
  const lastmod = articles[0]?.date || new Date().toISOString().slice(0, 10);
  const entries = topicSitemapEntries(config, SITE, lastmod);
  sitemap = sitemap.replace("</urlset>", `${entries}\n</urlset>`);
  fs.writeFileSync(SITEMAP_FILE, sitemap);
}

export async function regenerateAll() {
  const articles = readManifest();
  const config = loadSections("blog/sections.json");
  regenerateBlogIndex(articles, config);
  regenerateHomepageSection(articles, config);
  normalizePublishedArticles("Journal", articles, config);
  regenerateTopicPages(articles, config);
  regenerateTopicSitemapEntries(articles, config);
  await generateOgImages(articles);
  return articles;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const articles = await regenerateAll();
  console.log(`Regenerated blog index + homepage Journal section from ${articles.length} articles in the manifest.`);
}
