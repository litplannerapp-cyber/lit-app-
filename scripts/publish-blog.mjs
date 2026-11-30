// Publishes scheduled blog posts (runs daily) from blog-queue/ into public/blog/.
// A post is published when its date (meta.json "date", YYYY-MM-DD) is today or earlier,
// using the Europe/Dublin calendar day. Safe to run any number of times.
//
// Each queue folder: blog-queue/<YYYY-MM-DD>-<slug>/article.html + meta.json
// Optional: cover.jpg (cover image) and any other images used in the article.
// If cover.jpg is missing, the cover blocks (<!--COVER:START--> ... <!--COVER:END-->) are removed.
// Test a future date locally: PUBLISH_DATE=2026-12-01 node scripts/publish-blog.mjs

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const QUEUE_DIR = path.join(ROOT, "blog-queue");
const BLOG_DIR = path.join(ROOT, "public", "blog");
const INDEX_FILE = path.join(BLOG_DIR, "index.html");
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

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cardHtml(meta, hasCover) {
  const cover = hasCover
    ? [`        <img class="post-cover" src="/blog/${meta.slug}/cover.jpg" alt="${escapeHtml(meta.cover_alt || "")}" loading="lazy" width="1600" height="1067">`]
    : [];
  return [
    `      <a class="post-card" href="/blog/${meta.slug}/">`,
    ...cover,
    `        <span class="tag">${escapeHtml(meta.tag)}</span>`,
    `        <h2>${escapeHtml(meta.title)}</h2>`,
    `        <p>${escapeHtml(meta.card_summary)}</p>`,
    `        <span class="meta">${escapeHtml(meta.date_human)} · ${meta.read_time} min read</span>`,
    `      </a>`,
  ].join("\n");
}

function addCardToIndex(meta, hasCover) {
  let index = fs.readFileSync(INDEX_FILE, "utf8");
  if (index.includes(`href="/blog/${meta.slug}/"`)) return false;

  const card = cardHtml(meta, hasCover);
  const marker = /<!--\s*NOVO ARTIGO[\s\S]*?-->/;
  const section = /<section class="posts"[^>]*>/;

  if (marker.test(index)) {
    index = index.replace(marker, (m) => `${m}\n${card}`);
  } else if (section.test(index)) {
    index = index.replace(section, (m) => `${m}\n${card}`);
  } else {
    throw new Error("Could not find where to insert the card in public/blog/index.html");
  }
  fs.writeFileSync(INDEX_FILE, index);
  return true;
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

function main() {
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

    const target = path.join(BLOG_DIR, meta.slug);
    fs.mkdirSync(target, { recursive: true });

    const hasCover = fs.existsSync(path.join(dir, "cover.jpg"));
    let page = fs.readFileSync(articlePath, "utf8");
    if (!hasCover) {
      page = page.replace(/[ \t]*<!--COVER:START-->[\s\S]*?<!--COVER:END-->\n?/g, "");
    }
    fs.writeFileSync(path.join(target, "index.html"), page);

    for (const file of fs.readdirSync(dir)) {
      if (["article.html", "meta.json", "IMAGE_PROMPT.md"].includes(file)) continue;
      fs.copyFileSync(path.join(dir, file), path.join(target, file));
    }

    addCardToIndex(meta, hasCover);
    addToSitemap(meta);
    fs.rmSync(dir, { recursive: true, force: true });

    published.push(`${meta.date} /blog/${meta.slug}/`);
  }

  if (published.length === 0) {
    console.log(`Nothing due on ${today}.`);
  } else {
    console.log(`Published on ${today}:\n` + published.join("\n"));
  }
}

main();
