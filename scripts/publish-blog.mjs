// Publishes scheduled blog posts (runs daily) from blog-queue/ into public/blog/.
// A post is published when its date (meta.json "date", YYYY-MM-DD) is today or earlier,
// using the Europe/Dublin calendar day. Safe to run any number of times.
//
// Each queue folder: blog-queue/<YYYY-MM-DD>-<slug>/article.html + meta.json
// Optional: cover.jpg (cover image) and any other images used in the article.
// If cover.jpg is missing, the cover blocks (<!--COVER:START--> ... <!--COVER:END-->) are removed.
// Test a future date locally: PUBLISH_DATE=2026-12-01 node scripts/publish-blog.mjs
//
// The blog index, the homepage's "3 newest articles" section, and the nav/footer
// chrome on every published article are all regenerated from public/blog/articles.json
// (see scripts/build-journal.mjs) — never hand-edited here, so a future layout change
// there reaches every auto-published article without further changes to this file.

import fs from "node:fs";
import path from "node:path";
import { normalizePageChrome } from "./blog-lib.mjs";
import { readManifest, writeManifest, regenerateAll } from "./build-journal.mjs";

const ROOT = process.cwd();
const QUEUE_DIR = path.join(ROOT, "blog-queue");
const BLOG_DIR = path.join(ROOT, "public", "blog");
const SITEMAP_FILE = path.join(ROOT, "public", "sitemap.xml");
const SITE = "https://litplanner.app";

function todayInDublin() {
  if (process.env.PUBLISH_DATE) return process.env.PUBLISH_DATE;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Dublin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addToSitemap(meta) {
  if (!fs.existsSync(SITEMAP_FILE)) return false;
  let sitemap = fs.readFileSync(SITEMAP_FILE, "utf8");
  const loc = `${SITE}/blog/${meta.slug}/`;
  if (sitemap.includes(`<loc>${loc}</loc>`)) return false;

  const entry = `  <url><loc>${loc}</loc><lastmod>${meta.date}</lastmod></url>\n`;
  sitemap = sitemap.replace("</urlset>", `${entry}</urlset>`);
  sitemap = sitemap.replace(
    /(<loc>https:\/\/litplanner\.app\/blog\/<\/loc><lastmod>)[^<]*(<\/lastmod>)/,
    `$1${meta.date}$2`
  );
  fs.writeFileSync(SITEMAP_FILE, sitemap);
  return true;
}

async function main() {
  if (!fs.existsSync(QUEUE_DIR)) {
    console.log("No blog-queue folder. Nothing to publish.");
    return;
  }

  const today = todayInDublin();
  const folders = fs
    .readdirSync(QUEUE_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const manifest = readManifest();
  const published = [];

  for (const folder of folders) {
    const dir = path.join(QUEUE_DIR, folder);
    const metaPath = path.join(dir, "meta.json");
    const articlePath = path.join(dir, "article.html");
    if (!fs.existsSync(metaPath) || !fs.existsSync(articlePath)) {
      console.warn(`Skipping ${folder}: missing meta.json or article.html`);
      continue;
    }

    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    if (meta.date > today) continue;
    if (manifest.some((a) => a.slug === meta.slug)) { fs.rmSync(dir, { recursive: true, force: true }); continue; }

    const target = path.join(BLOG_DIR, meta.slug);
    fs.mkdirSync(target, { recursive: true });

    const hasCover = fs.existsSync(path.join(dir, "cover.jpg"));
    let page = fs.readFileSync(articlePath, "utf8");
    if (!hasCover) {
      page = page.replace(/[ \t]*<!--COVER:START-->[\s\S]*?<!--COVER:END-->\n?/g, "");
    }
    page = normalizePageChrome(page, "Journal");
    fs.writeFileSync(path.join(target, "index.html"), page);

    for (const file of fs.readdirSync(dir)) {
      if (["article.html", "meta.json", "IMAGE_PROMPT.md"].includes(file)) continue;
      fs.copyFileSync(path.join(dir, file), path.join(target, file));
    }

    manifest.unshift({
      slug: meta.slug,
      date: meta.date,
      date_human: meta.date_human,
      tag: meta.tag,
      title: meta.title,
      card_summary: meta.card_summary,
      read_time: meta.read_time,
      cover_image: hasCover ? `/blog/${meta.slug}/cover.jpg` : null,
      cover_alt: meta.cover_alt || "",
    });

    addToSitemap(meta);
    fs.rmSync(dir, { recursive: true, force: true });

    published.push(`${meta.date} /blog/${meta.slug}/`);
  }

  manifest.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  writeManifest(manifest);
  await regenerateAll();

  if (published.length === 0) {
    console.log(`Nothing due on ${today}.`);
  } else {
    console.log(`Published on ${today}:\n` + published.join("\n"));
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
