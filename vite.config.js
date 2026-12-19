import { resolve } from 'node:path'
import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Only the files app/index.html itself references by URL (favicons + the
// apple-touch-icon) — not the rest of public/, which is the landing page,
// the blog and marketing images the native app has no use for.
const NATIVE_ASSET_FILES = ['favicon.ico', 'favicon-16.png', 'favicon-32.png', 'apple-touch-icon-v2.png']

// Native-mode-only plugin: Vite mirrors an HTML entry's own relative path
// into the output dir, so building app/index.html (with base: './') lands at
// dist-native/app/index.html, referencing its assets as '../assets/...'.
// Capacitor's webDir needs index.html at its own root, so this moves it up
// a level, rewrites those now-wrong '../assets/' references down to
// 'assets/', and removes the now-empty app/ folder — then copies just the
// few public/ assets the app actually needs. Does in one
// `vite build --mode native` what used to take a separate build:native
// script with its own cp/rm step.
function nativeOutputLayoutPlugin() {
  return {
    name: 'native-output-layout',
    apply: 'build',
    closeBundle() {
      const outDir = resolve(__dirname, 'dist-native')
      const nestedHtml = resolve(outDir, 'app/index.html')
      if (existsSync(nestedHtml)) {
        // '../assets/...' (Vite's bundled JS/CSS, now one level shallower) and
        // the hand-written '/favicon...'/'/apple-touch-icon...' hrefs (never
        // base-prefixed in the first place — Vite only rewrites asset URLs it
        // resolves against publicDir, which native mode disables) both need
        // to end up relative for base: './' to mean what it says everywhere.
        const html = readFileSync(nestedHtml, 'utf8')
          .replace(/\.\.\/assets\//g, 'assets/')
          .replace(/(href|src)="\/(favicon[^"]*|apple-touch-icon[^"]*)"/g, '$1="$2"')
        writeFileSync(resolve(outDir, 'index.html'), html)
        rmSync(resolve(outDir, 'app'), { recursive: true, force: true })
      }
      mkdirSync(outDir, { recursive: true })
      for (const file of NATIVE_ASSET_FILES) {
        const src = resolve(__dirname, 'public', file)
        if (existsSync(src)) copyFileSync(src, resolve(outDir, file))
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const native = mode === 'native'

  if (native) {
    // The Capacitor (iOS) build: the app only, self-contained at its webDir
    // root — no /app subpath, no landing page, no blog, no PWA service
    // worker/manifest (meaningless inside a WKWebView shell). base: './' so
    // every asset reference is relative, not rooted at '/'.
    return {
      base: './',
      publicDir: false,
      build: {
        outDir: 'dist-native',
        rollupOptions: {
          input: resolve(__dirname, 'app/index.html'),
        },
      },
      plugins: [react(), nativeOutputLayoutPlugin()],
    }
  }

  // The website build (landing page + blog + the app under /app) — unchanged
  // from before native mode existed.
  return {
    // The marketing landing page lives at public/index.html (a static, unbundled
    // file copied verbatim to dist/) — the React app is the only Vite HTML entry,
    // built at /app so the PWA manifest/service-worker injection never touches
    // the landing page.
    build: {
      rollupOptions: {
        input: {
          app: resolve(__dirname, 'app/index.html'),
        },
      },
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        /* push-handler.js (public/) adds the web-push 'push' and
           'notificationclick' listeners to the generated service worker */
        workbox: {
          importScripts: ['/push-handler.js'],
        },
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'apple-touch-icon-v2.png', 'push-handler.js'],
        scope: '/app/',
        manifest: {
          name: 'Lit: Calm Daily Planner',
          short_name: 'Lit',
          description: 'Lit: Calm Daily Planner',
          theme_color: '#FF6B5E',
          background_color: '#FF6B5E',
          display: 'standalone',
          start_url: '/app',
          scope: '/app/',
          icons: [
            {
              src: 'icon-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'icon-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              // full-bleed version with the ring inside the 80% safe zone, so
              // Android's circle/squircle mask never crops it
              src: 'icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
      }),
    ],
  }
})
