// Shared generator library for the Lit marketing site + blog.
// Used by scripts/publish-blog.mjs (daily auto-publish) and scripts/build-journal.mjs
// (prebuild regeneration). Keeping this logic here — instead of duplicated inline in
// each script, or hand-edited into the generated HTML files — is what keeps future
// auto-published articles in the current layout: change the layout here, and the next
// publish (or the next `npm run build`) regenerates every page from it.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  renderTopicNav,
  renderEyebrow,
  renderMeta,
  renderSeasonal,
  renderArticleSectionLink,
  topicPageParts,
  topicUrl,
} from "./journal-sections.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC_DIR = path.join(ROOT, "public");

export const SITE = "https://litplanner.app";

// Maps a manifest article (articles.json's own field names) to the post shape
// journal-sections.mjs expects: { slug, url, title, category, date, readMinutes,
// description, cover, coverAlt }.
export function toPost(a) {
  return {
    slug: a.slug,
    url: `/blog/${a.slug}/`,
    title: a.title,
    category: a.tag,
    date: a.date,
    readMinutes: a.read_time,
    description: a.card_summary,
    cover: a.cover_image,
    coverAlt: a.cover_alt,
  };
}

// Single source of truth for the top nav, shared by the landing page and every /blog
// page. `active` is the link's own label ("Journal", "Pricing", ...) or null.
export const NAV_LINKS = [
  { label: "Product", href: "/#top" },
  { label: "How it works", href: "/#evening" },
  { label: "Journal", href: "/blog/" },
  { label: "Pricing", href: "/#join" },
];

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The real Lit mark — a three-arc gradient ring, identical to the one used on the
// landing page and in the app (same path data and gradient stops as public/index.html's
// #logoGrad). The blog previously approximated it with a flat CSS circle-with-a-gap;
// this renders the actual logo instead, so it matches everywhere the brand appears.
const LOGO_GRADIENT_DEFS = `<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute"><defs><linearGradient id="logoGrad" gradientUnits="userSpaceOnUse" x1="20" y1="10" x2="85" y2="92"><stop offset="0" stop-color="#FFB35C"/><stop offset="0.55" stop-color="#FF6B5E"/><stop offset="1" stop-color="#F4508C"/></linearGradient></defs></svg>`;

function logoRingHtml() {
  return `<svg viewBox="0 0 104 104" aria-hidden="true"><path d="M 75.77,89.03 A 44,44 0 0 1 28.42,89.15 M 22.73,84.85 A 44,44 0 0 1 25.15,17.14 M 30.47,13.63 A 44,44 0 0 1 81.16,84.95" fill="none" stroke="url(#logoGrad)" stroke-width="6" stroke-linecap="round"/></svg>`;
}

/* The blog's own header: a plain, static <header> (no client router) so Journal,
   Pricing etc. are real crawlable links either way. `active` marks the current page
   (coral-deep + semibold) — on blog pages this is always "Journal". The hamburger
   is CSS-only except for one tiny inline toggle script, shared by every blog page. */
export function blogNavHtml(active) {
  const links = NAV_LINKS.map(
    (l) => `<a href="${l.href}"${l.label === active ? ' class="active" aria-current="page"' : ""}>${l.label}</a>`
  ).join("\n        ");
  return `  ${LOGO_GRADIENT_DEFS}
  <header class="site-header">
    <div class="inner">
      <a class="brand" href="/">${logoRingHtml()}Lit</a>
      <nav class="nav" id="nav-links">
        ${links}
        <a class="navlink-login" href="/app">Log in</a>
        <a class="btn" href="/app">Start for free</a>
      </nav>
      <button type="button" class="nav-toggle" id="nav-toggle" aria-label="Menu" aria-expanded="false" aria-controls="nav-links">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
      </button>
    </div>
  </header>
  <script>
    (function () {
      var t = document.getElementById('nav-toggle'), n = document.getElementById('nav-links');
      if (!t || !n) return;
      t.addEventListener('click', function () {
        var open = n.classList.toggle('open');
        t.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    })();
  </script>`;
}

export function blogFooterHtml() {
  return `  <footer class="site-footer">
    <div class="inner">
      <div class="foot-brand">
        <span class="logo">${logoRingHtml()}Lit</span>
        <span class="foot-tag">Light your mind.</span>
      </div>
      <nav class="foot-nav" aria-label="Footer">
        <a href="/">Home</a>
        <a href="/blog/">Journal</a>
        <a href="/#join">Pricing</a>
        <a href="/privacy">Privacy</a>
      </nav>
      <p class="foot-copy">© 2026 Lit · Made in Dublin.</p>
    </div>
  </footer>`;
}

/* Replaces whatever <header class="site-header">...</header> block a page already
   has with the current canonical one — so a page authored against an older nav
   (e.g. an already-queued article) still gets today's nav the moment it's published,
   without anyone having to hand-edit it. Same idea for the footer. */
export function normalizePageChrome(html, active) {
  let out = html.replace(
    /[ \t]*(<svg width="0" height="0"[\s\S]*?<\/svg>\s*)?<header class="site-header">[\s\S]*?<\/header>(\s*<script>[\s\S]*?<\/script>)?\n?/,
    blogNavHtml(active) + "\n"
  );
  out = out.replace(/[ \t]*<footer class="site-footer">[\s\S]*?<\/footer>\n?/, blogFooterHtml() + "\n");
  return out;
}

// Colour variants for the typographic (no-photo) cover, keyed by name. Edit the colours
// here, or change which categories map to which variant in COVER_CATEGORY_VARIANT below —
// everywhere a typographic cover is rendered (cards, homepage, article hero, OG images)
// reads from these two objects, so a change here reaches every surface at once.
export const COVER_COLOR_VARIANTS = {
  dusk: { bg: "#1A1412", title: "#FFF3EA", accent: "#FF9C8F", circle: "rgba(255,107,94,0.16)" },
  cream: { bg: "#F6F1EA", title: "#2E2A26", accent: "#A93C24", circle: "rgba(255,107,94,0.10)" },
  coral: { bg: "#FCE4DA", title: "#2E2A26", accent: "#A93C24", circle: "rgba(255,179,92,0.22)" },
};

const COVER_CATEGORY_VARIANT = {
  organising: "dusk",
  mind: "dusk",
  productivity: "dusk",
  routines: "dusk",
  money: "cream",
  finance: "cream",
  home: "cream",
  seasonal: "coral",
  christmas: "coral",
  holidays: "coral",
  "life events": "coral",
};

export function coverVariantForCategory(tag) {
  if (!tag) return "dusk";
  return COVER_CATEGORY_VARIANT[String(tag).trim().toLowerCase()] || "dusk";
}

// True only when the article has a cover_image path AND the file actually exists on
// disk — a missing, empty, or dangling reference all fall back to the typographic cover.
export function hasRealCover(article) {
  if (!article || !article.cover_image) return false;
  const rel = String(article.cover_image).trim().replace(/^\//, "");
  if (!rel) return false;
  try {
    const stat = fs.statSync(path.join(PUBLIC_DIR, rel));
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

// Splits a title at its first natural break — a colon, a comma, or " with "/" without " —
// so the typographic cover can set the second half in italic. The colon/comma stay
// attached to the first half; "with"/"without" stay attached to the second.
export function splitCoverTitle(title) {
  const text = String(title || "");
  const candidates = [
    { re: /:\s+/, attachToFirst: true },
    { re: /,\s+/, attachToFirst: true },
    { re: /\swith\s+/i, attachToFirst: false },
    { re: /\swithout\s+/i, attachToFirst: false },
  ];
  let best = null;
  for (const c of candidates) {
    const m = c.re.exec(text);
    if (m && (!best || m.index < best.m.index)) best = { c, m };
  }
  if (!best) return { main: text, rest: null };
  const { c, m } = best;
  if (c.attachToFirst) {
    const splitAt = m.index + m[0].length;
    return { main: text.slice(0, splitAt).trimEnd(), rest: text.slice(splitAt).trim() };
  }
  const splitAt = m.index;
  return { main: text.slice(0, splitAt), rest: text.slice(splitAt).trim() };
}

// The typographic cover: pure HTML/CSS (two flat decorative circles, an eyebrow and the
// title, split per splitCoverTitle), used wherever a photo cover would otherwise go —
// cards, the homepage's latest-3, and the article hero. Always aria-hidden: everywhere
// it appears, the real title is already present as text elsewhere on the page.
export function typographicCoverHtml(article, cls) {
  const variant = coverVariantForCategory(article.tag);
  const { main, rest } = splitCoverTitle(article.title || "");
  const titleHtml = rest ? `${escapeHtml(main)} <em>${escapeHtml(rest)}</em>` : escapeHtml(main);
  const category = article.tag ? ` · ${escapeHtml(String(article.tag).toUpperCase())}` : "";
  return `<div class="${cls} cover-type cover-type--${variant}" aria-hidden="true">
        <span class="cover-type-circle cover-type-circle--lg"></span>
        <span class="cover-type-circle cover-type-circle--sm"></span>
        <span class="cover-type-eyebrow">LIT JOURNAL${category}</span>
        <span class="cover-type-title">${titleHtml}</span>
      </div>`;
}

function coverOrFallback(a, cls) {
  if (hasRealCover(a)) {
    return `<img class="${cls}" src="${a.cover_image}" alt="${escapeHtml(a.cover_alt || "")}" loading="lazy" width="1600" height="1200">`;
  }
  return typographicCoverHtml(a, cls);
}

/* The per-article <!--COVER:START-->...<!--COVER:END--> blocks (one og:image meta
   tag in <head>, one <figure> at the top of the article body) are stripped by
   scripts/publish-blog.mjs at publish time when a queued article has no cover.jpg.
   normalizeArticleCover() lets a cover added later (updating articles.json, not the
   page) reach an already-published article the same idempotent way the nav/footer
   do: strip whatever COVER blocks are there, then re-add them from the manifest if
   the article now has one. */
function coverFigureBlock(a) {
  return `      <!--COVER:START-->\n      <figure class="article-cover"><img src="${a.cover_image}" alt="${escapeHtml(a.cover_alt || "")}" width="1600" height="1067" loading="eager"></figure>\n      <!--COVER:END-->`;
}

function coverMetaLine(a) {
  return `  <!--COVER:START--><meta property="og:image" content="${SITE}${a.cover_image}"><!--COVER:END-->`;
}

// No real photo: the article hero gets the typographic cover instead (same treatment
// as cards), and og:image/twitter:image point at the pre-rendered PNG a build-time
// script (scripts/og-image.mjs) generates from that same design, so shared links still
// get a real preview image instead of nothing.
function typographicCoverFigureBlock(a) {
  return `      <!--COVER:START-->\n      <figure class="article-cover">${typographicCoverHtml(a, "article-cover-type")}</figure>\n      <!--COVER:END-->`;
}

function ogImageMetaLine(a) {
  return `  <!--COVER:START--><meta property="og:image" content="${SITE}/blog/${a.slug}/og.png"><!--COVER:END-->`;
}

export function normalizeArticleCover(html, article) {
  let out = html.replace(/[ \t]*<!--COVER:START-->[\s\S]*?<!--COVER:END-->\n?/g, "");
  if (!article) return out;
  if (hasRealCover(article)) {
    out = out.replace(/(<meta name="twitter:card"[^>]*>\n)/, `$1${coverMetaLine(article)}\n`);
    out = out.replace(/(<p class="meta">[^<]*<\/p>\n)\n?/, `$1${coverFigureBlock(article)}\n\n`);
  } else {
    out = out.replace(/(<meta name="twitter:card"[^>]*>\n)/, `$1${ogImageMetaLine(article)}\n`);
    out = out.replace(/(<p class="meta">[^<]*<\/p>\n)\n?/, `$1${typographicCoverFigureBlock(article)}\n\n`);
  }
  return out;
}

// The category label above an article's h1 — was a plain "<div class="eyebrow">Tag</div>",
// now a real link to the post's section (scripts/journal-sections.mjs's
// renderArticleSectionLink). Matches either the old plain form or an
// already-converted link, so it stays correct if sections.json's mapping changes later.
export function normalizeArticleSectionLabel(html, article, config) {
  if (!article) return html;
  const post = toPost(article);
  const replacement = `      ${renderArticleSectionLink(post, config)}`;
  return html.replace(
    /      (<div class="eyebrow">[^<]*<\/div>|<a class="lj-eyebrow lj-eyebrow-link"[^>]*>[^<]*<\/a>)/,
    replacement
  );
}

// The "Keep reading" related-links list at the end of an article: rebuilt from
// whichever hrefs are already there (so it works whether they're still in the old
// plain-title form or already upgraded), each resolved to its manifest article and
// given the same eyebrow + meta line as every other card.
export function normalizeRelatedLinks(html, articlesBySlug, config) {
  return html.replace(/<ul class="related">([\s\S]*?)<\/ul>\s*/, (whole, inner) => {
    const hrefs = [...inner.matchAll(/href="(\/blog\/[a-z0-9-]+\/)"/g)].map((m) => m[1]);
    if (hrefs.length === 0) return whole;
    const items = hrefs
      .map((href) => {
        const slug = href.replace(/^\/blog\//, "").replace(/\/$/, "");
        const a = articlesBySlug.get(slug);
        if (!a) return null;
        const post = toPost(a);
        return `        <li><a href="${href}">${renderEyebrow(post, config)}<span class="rel-title">${escapeHtml(a.title)}</span>${renderMeta(post)}</a></li>`;
      })
      .filter(Boolean);
    if (items.length === 0) return whole;
    return `<ul class="related">\n${items.join("\n")}\n      </ul>\n`;
  });
}

// Links public/blog/journal-sections.css right after blog.css, once, idempotently.
export function ensureJournalSectionsCss(html) {
  if (html.includes("journal-sections.css")) return html;
  return html.replace(
    /(<link rel="stylesheet" href="\/blog\/blog\.css">\n)/,
    `$1  <link rel="stylesheet" href="/blog/journal-sections.css">\n`
  );
}

function featuredHtml(a, config) {
  const post = toPost(a);
  return `    <a class="featured" href="/blog/${a.slug}/">
      <div class="featured-media">${coverOrFallback(a, "featured-img")}</div>
      <div class="featured-body">
        ${renderEyebrow(post, config, { latest: true })}
        <h2>${escapeHtml(a.title)}</h2>
        <p>${escapeHtml(a.card_summary)}</p>
        ${renderMeta(post)}
      </div>
    </a>`;
}

function gridCardHtml(a, config) {
  const post = toPost(a);
  return `      <a class="post-card" href="/blog/${a.slug}/">
        ${coverOrFallback(a, "post-cover")}
        ${renderEyebrow(post, config)}
        <h2>${escapeHtml(a.title)}</h2>
        ${renderMeta(post)}
      </a>`;
}

const CTA_BLOCK_HTML = `      <div class="grid-cta" data-cta-block>
        <h2>Read it. <em>Then try it in Lit.</em></h2>
        <p>Empty your head, pick three, close the ring. Free, in your browser.</p>
        <a class="btn btn-grad" href="/app">Start for free <span aria-hidden="true">→</span></a>
      </div>`;

/* Rebuilds public/blog/index.html from the manifest: nav, hero, the topic tab bar
   (All stories + the 4 editorial sections, see blog/sections.json), the newest
   article as a featured block, the seasonal collection (if switched on and any post
   matches it), then the rest as a grid with a CTA inserted after the 6th card (or at
   the end if there are fewer). */
export function renderBlogIndex(articles, config) {
  const [featured, ...rest] = articles;
  const posts = articles.map(toPost);

  const gridCards = rest.map((a) => gridCardHtml(a, config));
  const ctaIndex = Math.min(6, gridCards.length);
  gridCards.splice(ctaIndex, 0, CTA_BLOCK_HTML);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>The Lit Journal — slow mornings, clear heads, lighter days</title>
  <meta name="description" content="Simple ideas for a calmer, more organised life: brain dumps, Sunday resets, slow mornings and the three things that matter today.">
  <link rel="canonical" href="${SITE}/blog/">
  <meta property="og:type" content="website">
  <meta property="og:title" content="The Lit Journal">
  <meta property="og:description" content="Simple ideas for a calmer, more organised life.">
  <meta property="og:url" content="${SITE}/blog/">
  <meta property="og:site_name" content="Lit">
  <meta name="twitter:card" content="summary">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..500&family=Instrument+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/blog/blog.css">
  <link rel="stylesheet" href="/blog/journal-sections.css">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Blog",
    "name": "The Lit Journal",
    "url": "${SITE}/blog/",
    "publisher": { "@type": "Organization", "name": "Lit", "url": "${SITE}/" }
  }
  </script>
</head>
<body>
${blogNavHtml("Journal")}

  <main>
    <section class="hero">
      <div class="eyebrow">The Lit Journal</div>
      <h1>Light mind, <em>full life.</em></h1>
      <p>Practical ideas for calmer days, a new one every week. No hustle, no productivity guilt.</p>
    </section>

    ${renderTopicNav(config, "all")}

${featured ? featuredHtml(featured, config) : ""}

${renderSeasonal(posts, config)}

    <section class="posts" aria-label="Articles">
${gridCards.join("\n")}
    </section>
  </main>

${blogFooterHtml()}
</body>
</html>
`;
}

/* One of the 4 fixed topic pages (public/blog/topic/<slug>/index.html): same
   layout/header/footer as the Journal index, but the hero and <head> come from
   topicPageParts(section) and the tab bar is active on this section — no featured
   block, no seasonal block, just that section's posts newest-first, with the same
   CTA inserted after the 6th card. */
export function renderTopicPage(section, sectionArticles, config) {
  const { head, hero } = topicPageParts(section, SITE);
  const gridCards = sectionArticles.map((a) => gridCardHtml(a, config));
  const ctaIndex = Math.min(6, gridCards.length);
  gridCards.splice(ctaIndex, 0, CTA_BLOCK_HTML);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${head}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Lit">
  <meta name="twitter:card" content="summary">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..500&family=Instrument+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/blog/blog.css">
  <link rel="stylesheet" href="/blog/journal-sections.css">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "${section.name} — The Lit Journal",
    "url": "${SITE}${topicUrl(section.slug)}",
    "isPartOf": { "@type": "Blog", "name": "The Lit Journal", "url": "${SITE}/blog/" }
  }
  </script>
</head>
<body>
${blogNavHtml("Journal")}

  <main>
    ${hero}

    ${renderTopicNav(config, section.slug)}

    <section class="posts" aria-label="Articles">
${gridCards.join("\n")}
    </section>
  </main>

${blogFooterHtml()}
</body>
</html>
`;
}

/* The homepage's "3 newest articles" grid — written straight into public/index.html
   between the <!-- JOURNAL:START/END --> markers, so the links are in the served
   HTML of "/" with no client-side fetch. Always the 3 most recent from the manifest. */
export function renderHomepageJournalCards(articles, config) {
  return articles
    .slice(0, 3)
    .map((a) => {
      const post = toPost(a);
      return `        <a class="journal-card" href="/blog/${a.slug}/">
          ${coverOrFallback(a, "journal-card-img")}
          ${renderEyebrow(post, config)}
          <h3>${escapeHtml(a.title)}</h3>
          ${renderMeta(post)}
        </a>`;
    })
    .join("\n");
}
