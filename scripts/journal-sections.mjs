// Lit Journal — editorial sections.
// Groups the many post categories into 4 fixed sections and renders the
// topic tab bar, the seasonal collection, card meta lines and topic pages.
// Pure functions: the blog generator imports them and keeps its own layout.
//
// Expected post shape (map your generator's fields to this):
// { slug, url, title, category, date, readMinutes, description, cover, coverAlt }

import { readFileSync } from 'node:fs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function loadSections(path = 'blog/sections.json') {
  const config = JSON.parse(readFileSync(path, 'utf8'));
  const slugs = new Set(config.sections.map((s) => s.slug));
  if (!slugs.has(config.defaultSection)) {
    throw new Error(`sections.json: defaultSection "${config.defaultSection}" is not a section slug`);
  }
  return config;
}

const norm = (s) => String(s ?? '').trim().toLowerCase();

// Category -> section. An unmapped category never breaks the build:
// the post goes to the default section and a warning is logged.
export function sectionFor(category, config, postSlug = '') {
  const hit = config.sections.find((s) => s.categories.some((c) => norm(c) === norm(category)));
  if (hit) return hit;
  console.warn(`[journal] Unmapped category "${category}"${postSlug ? ` on "${postSlug}"` : ''}: using "${config.defaultSection}". Add it to blog/sections.json.`);
  return config.sections.find((s) => s.slug === config.defaultSection);
}

export function formatDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function sortNewestFirst(posts) {
  return [...posts].sort((a, b) => new Date(b.date) - new Date(a.date));
}

export function groupBySection(posts, config) {
  const groups = Object.fromEntries(config.sections.map((s) => [s.slug, []]));
  for (const post of sortNewestFirst(posts)) {
    groups[sectionFor(post.category, config, post.slug).slug].push(post);
  }
  return groups;
}

export const topicUrl = (slug) => `/blog/topic/${slug}/`;
export const topicOutputPath = (slug, publicDir = 'public') => `${publicDir}/blog/topic/${slug}/index.html`;

// Tab bar: "All stories" + the 4 sections. Real links, no counts.
export function renderTopicNav(config, activeSlug = 'all') {
  const tabs = [{ slug: 'all', name: 'All stories', href: '/blog/' }]
    .concat(config.sections.map((s) => ({ slug: s.slug, name: s.name, href: topicUrl(s.slug) })));
  const links = tabs.map((t) => {
    const active = t.slug === activeSlug;
    return `<a class="lj-tab${active ? ' is-active' : ''}" href="${t.href}"${active ? ' aria-current="page"' : ''}>${escapeHtml(t.name)}</a>`;
  }).join('');
  return `<nav class="lj-tabs" aria-label="Journal sections">${links}</nav>`;
}

// Eyebrow above a card title: the section name only.
export function renderEyebrow(post, config, { latest = false } = {}) {
  const name = sectionFor(post.category, config, post.slug).name;
  return `<div class="lj-eyebrow">${latest ? 'Latest · ' : ''}${escapeHtml(name)}</div>`;
}

// Line under a card title, the same on every card: "16 Dec 2026 · 4 min read".
export function renderMeta(post) {
  const parts = [formatDate(post.date)];
  if (post.readMinutes) parts.push(`${post.readMinutes} min read`);
  return `<div class="lj-meta">${parts.filter(Boolean).join(' · ')}</div>`;
}

// Label above the h1 on an article page, linking to its section.
export function renderArticleSectionLink(post, config) {
  const s = sectionFor(post.category, config, post.slug);
  return `<a class="lj-eyebrow lj-eyebrow-link" href="${topicUrl(s.slug)}">${escapeHtml(s.name)}</a>`;
}

// Seasonal collection block for /blog/, after the featured article.
// Returns '' when switched off or when no post has the seasonal category.
export function renderSeasonal(posts, config) {
  const season = config.seasonal;
  if (!season || !season.show) return '';
  const picks = sortNewestFirst(posts).filter((p) => norm(p.category) === norm(season.category));
  if (picks.length === 0) return '';
  const rows = picks.map((p) => `
      <a class="lj-season-row" href="${p.url}">
        <span class="lj-season-title">${escapeHtml(p.title)}</span>
        <span class="lj-season-time">${p.readMinutes ? `${p.readMinutes} min` : 'Read'} →</span>
      </a>`).join('');
  return `
<section class="lj-season" aria-labelledby="lj-season-title">
  <div class="lj-season-card">
    <div class="lj-season-intro">
      <div class="lj-eyebrow">${escapeHtml(season.eyebrow)}</div>
      <h2 id="lj-season-title" class="lj-season-headline">${season.headline}</h2>
      <p class="lj-season-line">${escapeHtml(season.line)}</p>
    </div>
    <div class="lj-season-list">${rows}
    </div>
  </div>
</section>`;
}

// <head> tags and hero for a topic page. The generator wraps these in its
// normal page layout and renders the section's posts with its own card markup.
export function topicPageParts(section, siteUrl = 'https://litplanner.app') {
  const title = `${section.name} — The Lit Journal`;
  return {
    head: `<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(section.description)}">
<link rel="canonical" href="${siteUrl}${topicUrl(section.slug)}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(section.description)}">
<meta property="og:url" content="${siteUrl}${topicUrl(section.slug)}">`,
    hero: `<section class="lj-topic-hero">
  <div class="lj-eyebrow">The Lit Journal</div>
  <h1 class="lj-topic-title">${escapeHtml(section.name)}</h1>
  <p class="lj-topic-line">${escapeHtml(section.description)}</p>
</section>`,
  };
}

// Sitemap <url> entries for the 4 topic pages.
export function topicSitemapEntries(config, siteUrl = 'https://litplanner.app', lastmod = new Date()) {
  const day = (lastmod instanceof Date ? lastmod : new Date(lastmod)).toISOString().slice(0, 10);
  return config.sections.map((s) => `  <url>
    <loc>${siteUrl}${topicUrl(s.slug)}</loc>
    <lastmod>${day}</lastmod>
  </url>`).join('\n');
}
