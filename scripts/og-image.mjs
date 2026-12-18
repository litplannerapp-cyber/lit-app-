// Generates the Open Graph preview image (1200x630 PNG) for articles that have no
// real cover photo — so a link to one of them shared on LinkedIn/WhatsApp/etc. still
// shows a real image instead of a blank preview. Rendered at build time (see
// generateOgImages(), called from build-journal.mjs's regenerateAll()) from the same
// design and colour variants as the on-page typographic cover (see blog-lib.mjs), so
// the two always match. Uses satori (HTML/CSS-to-SVG, no browser needed) + resvg
// (SVG-to-PNG), with the 3 font files in scripts/og-fonts/ committed to the repo so
// this runs the same way in CI/Vercel as it does locally, with no network access.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { hasRealCover, coverVariantForCategory, splitCoverTitle, COVER_COLOR_VARIANTS } from "./blog-lib.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FONTS_DIR = path.join(ROOT, "scripts", "og-fonts");
const BLOG_DIR = path.join(ROOT, "public", "blog");

const WIDTH = 1200;
const HEIGHT = 630;

let fontsCache = null;
function loadFonts() {
  if (!fontsCache) {
    fontsCache = [
      { name: "Fraunces", data: fs.readFileSync(path.join(FONTS_DIR, "Fraunces-Regular.ttf")), weight: 400, style: "normal" },
      { name: "Fraunces", data: fs.readFileSync(path.join(FONTS_DIR, "Fraunces-LightItalic.ttf")), weight: 300, style: "italic" },
      { name: "Instrument Sans", data: fs.readFileSync(path.join(FONTS_DIR, "InstrumentSans-Bold.ttf")), weight: 700, style: "normal" },
    ];
  }
  return fontsCache;
}

function circle(size, style) {
  return {
    type: "div",
    props: {
      style: { position: "absolute", width: size, height: size, borderRadius: "50%", display: "flex", ...style },
      children: [],
    },
  };
}

// satori (more precisely, the Yoga layout it's built on) mis-measures wrapped flex-flow
// text: a title positioned by `justify-content`/`flex-grow`/`marginTop`/`position:
// absolute` + `bottom` can wrap past where the box model says it should, overflowing
// the canvas vertically or (less predictably) horizontally — reproduced by hand against
// satori 0.67 with several real titles. `position: absolute` + an explicit `top` (never
// `bottom`) + an explicit pixel `width` (never `100%`) renders correctly every time;
// capping the title at 2 lines (truncating with an ellipsis) avoids the 3-line case
// entirely rather than trying to confirm it's equally safe.
const CHARS_PER_LINE = 34;
const MAX_TITLE_CHARS = 72;
const LINE_HEIGHT_PX = 60 * 1.18;
const TITLE_BOTTOM_Y = 558; // = HEIGHT - pad, the padded content box's bottom edge

function truncateTitle(main, rest) {
  const full = main + (rest ? " " + rest : "");
  if (full.length <= MAX_TITLE_CHARS) return { main, rest };
  const budget = MAX_TITLE_CHARS - 1; // room for the ellipsis
  if (rest) {
    const restBudget = budget - main.length - 1;
    if (restBudget > 8) {
      const cut = rest.slice(0, restBudget).replace(/\s+\S*$/, "");
      return { main, rest: cut + "\u2026" };
    }
  }
  const cut = main.slice(0, budget).replace(/\s+\S*$/, "");
  return { main: cut + "\u2026", rest: null };
}

function estimatedTitleTop(text) {
  const lines = text.length > CHARS_PER_LINE ? 2 : 1;
  return Math.max(100, Math.round(TITLE_BOTTOM_Y - lines * LINE_HEIGHT_PX));
}

// This static Fraunces instance has no "+" glyph, rendering as a misshapen fallback
// (purely cosmetic — unlike the layout issue above, it doesn't affect measurement).
// Swapped for the OG image only; the real on-page title is untouched.
function sanitizeForOg(text) {
  return text.replace(/\s\+\s/g, " and ").replace(/\+/g, "and");
}

function buildTree(article) {
  const variant = COVER_COLOR_VARIANTS[coverVariantForCategory(article.tag)];
  const split = splitCoverTitle(sanitizeForOg(article.title || ""));
  const { main, rest } = truncateTitle(split.main, split.rest);

  const pad = Math.round(WIDTH * 0.06);
  const lg = Math.round(WIDTH * 0.77);
  const sm = Math.round(WIDTH * 0.24);

  const titleChildren = [main];
  if (rest) {
    titleChildren.push(" ");
    titleChildren.push({
      type: "span",
      props: { style: { fontStyle: "italic", fontWeight: 300, color: variant.accent }, children: rest },
    });
  }

  return {
    type: "div",
    props: {
      style: {
        width: WIDTH,
        height: HEIGHT,
        display: "flex",
        flexDirection: "column",
        padding: pad,
        position: "relative",
        background: variant.bg,
        overflow: "hidden",
      },
      children: [
        circle(lg, { right: -Math.round(lg * 0.39), bottom: -Math.round(lg * 0.39), background: variant.circle }),
        circle(sm, { left: Math.round(WIDTH * 0.12), top: -Math.round(sm * 0.5), background: variant.circle }),
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              position: "relative",
              fontFamily: "Instrument Sans",
              fontWeight: 700,
              fontSize: 22,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: variant.accent,
            },
            children: `LIT JOURNAL${article.tag ? " \u00B7 " + String(article.tag).toUpperCase() : ""}`,
          },
        },
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              flexWrap: "wrap",
              position: "absolute",
              left: pad,
              top: estimatedTitleTop(main + " " + (rest || "")),
              width: WIDTH - pad * 2,
              fontFamily: "Fraunces",
              fontWeight: 400,
              fontSize: 60,
              lineHeight: 1.18,
              letterSpacing: -1.2,
              color: variant.title,
            },
            children: titleChildren,
          },
        },
      ],
    },
  };
}

export async function renderOgPng(article) {
  const svg = await satori(buildTree(article), { width: WIDTH, height: HEIGHT, fonts: loadFonts() });
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: WIDTH } });
  return resvg.render().asPng();
}

// For every article without a real cover photo that has already been published as a
// page, (re)generates public/blog/{slug}/og.png. For one that now HAS a real cover, any
// stale og.png from an earlier no-cover state is removed, so it isn't left pointing at
// a design that no longer matches the article. Returns how many PNGs were written.
export async function generateOgImages(articles) {
  let written = 0;
  for (const article of articles) {
    const dir = path.join(BLOG_DIR, article.slug);
    const ogPath = path.join(dir, "og.png");
    if (hasRealCover(article)) {
      if (fs.existsSync(ogPath)) fs.rmSync(ogPath);
      continue;
    }
    if (!fs.existsSync(dir)) continue;
    const png = await renderOgPng(article);
    fs.writeFileSync(ogPath, png);
    written++;
  }
  return written;
}
