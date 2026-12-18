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
import { renderBlogIndex, renderHomepageJournalCards, normalizePageChrome, normalizeArticleCover } from "./blog-lib.mjs";
import { generateOgImages } from "./og-image.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MANIFEST_FILE = path.join(ROOT, "public", "blog", "articles.json");
const INDEX_FILE = path.join(ROOT, "public", "blog", "index.html");
const HOME_FILE = path.join(ROOT, "public", "index.html");
const BLOG_DIR = path.join(ROOT, "public", "blog");

export function readManifest() {
  if (!fs.existsSync(MANIFEST_FILE)) return [];
  return JSON.parse(fs.readFileSync(MANIFEST_FILE, "utf8"));
}

export function writeManifest(articles) {
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(articles, null, 2) + "\n");
}

function regenerateBlogIndex(articles) {
  fs.writeFileSync(INDEX_FILE, renderBlogIndex(articles));
}

function regenerateHomepageSection(articles) {
  let home = fs.readFileSync(HOME_FILE, "utf8");
  const marker = /(<!--\s*JOURNAL:START\s*-->)[\s\S]*?(<!--\s*JOURNAL:END\s*-->)/;
  if (!marker.test(home)) {
    console.warn("Could not find <!-- JOURNAL:START/END --> markers in public/index.html — skipping homepage section.");
    return;
  }
  home = home.replace(marker, (_m, start, end) => `${start}\n${renderHomepageJournalCards(articles)}\n      ${end}`);
  fs.writeFileSync(HOME_FILE, home);
}

function normalizePublishedArticles(activeLabel, articles) {
  const bySlug = new Map(articles.map((a) => [a.slug, a]));
  const slugs = fs
    .readdirSync(BLOG_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  for (const slug of slugs) {
    const file = path.join(BLOG_DIR, slug, "index.html");
    if (!fs.existsSync(file)) continue;
    const before = fs.readFileSync(file, "utf8");
    let after = normalizePageChrome(before, activeLabel);
    after = normalizeArticleCover(after, bySlug.get(slug));
    if (after !== before) fs.writeFileSync(file, after);
  }
}

export async function regenerateAll() {
  const articles = readManifest();
  regenerateBlogIndex(articles);
  regenerateHomepageSection(articles);
  normalizePublishedArticles("Journal", articles);
  await generateOgImages(articles);
  return articles;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const articles = await regenerateAll();
  console.log(`Regenerated blog index + homepage Journal section from ${articles.length} articles in the manifest.`);
}
