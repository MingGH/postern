import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadEnv } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(root, 'dist')
const ssrDir = path.join(root, '.ssr')
const ssrEntry = path.join(ssrDir, 'entry-server.js')

const fileEnv = loadEnv('production', root, 'VITE_')
const siteUrl = (
  process.env.VITE_SITE_URL ??
  fileEnv.VITE_SITE_URL ??
  'https://waxwing.pages.dev'
).replace(/\/+$/, '')
const githubUrl =
  process.env.VITE_GITHUB_URL ??
  fileEnv.VITE_GITHUB_URL ??
  'https://github.com/MingGH/postern'

const DEFAULT_SITE_URL = 'https://waxwing.pages.dev'
const DEFAULT_GITHUB_URL = 'https://github.com/MingGH/postern'

const PAGES = {
  en: {
    htmlLang: 'en',
    route: '/',
    title: 'Waxwing — Post-Quantum File Encryption in Your Browser',
    description:
      'Free, open-source file encryption in your browser. Seal files with post-quantum hybrid keys or a passphrase — no uploads, accounts, ads, or tracking.',
    image: '/og-image.png',
    imageAlt:
      'Waxwing — Seal it before it leaves. Post-quantum hybrid file encryption in your browser.',
    locale: 'en_US',
    alternateLocale: 'zh_CN',
  },
  zh: {
    htmlLang: 'zh-CN',
    route: '/zh/',
    title: 'Waxwing — 浏览器端后量子文件加密，文件不上传',
    description:
      '封好，再发送。免费开源的浏览器端文件加密：支持混合后量子公钥与口令，文件不上传、无需账号、无广告、无跟踪。',
    image: '/og-image-zh.png',
    imageAlt: 'Waxwing — 封好，再发送。浏览器端混合后量子文件加密。',
    locale: 'zh_CN',
    alternateLocale: 'en_US',
  },
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function absolute(pathname) {
  return `${siteUrl}${pathname.startsWith('/') ? pathname : `/${pathname}`}`
}

async function buildHead(locale) {
  const page = PAGES[locale]
  const canonical = absolute(page.route)
  const image = absolute(page.image)
  const jsonLd = JSON.parse(
    await readFile(path.join(root, 'src', 'seo', `jsonld-${locale}.json`), 'utf8'),
  )
  // Keep the graph in sync with any custom production URLs.
  const graphText = JSON.stringify(jsonLd)
    .replaceAll(DEFAULT_SITE_URL, siteUrl)
    .replaceAll(DEFAULT_GITHUB_URL, githubUrl)
  const graph = JSON.parse(graphText)

  const lines = [
    `<title>${escapeHtml(page.title)}</title>`,
    `<meta name="description" content="${escapeHtml(page.description)}" />`,
    '<meta name="robots" content="index, follow, max-image-preview:large" />',
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<link rel="alternate" hreflang="en" href="${escapeHtml(absolute('/'))}" />`,
    `<link rel="alternate" hreflang="zh-CN" href="${escapeHtml(absolute('/zh/'))}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(absolute('/'))}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Waxwing" />',
    `<meta property="og:title" content="${escapeHtml(page.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(page.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${escapeHtml(page.imageAlt)}" />`,
    `<meta property="og:locale" content="${page.locale}" />`,
    `<meta property="og:locale:alternate" content="${page.alternateLocale}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(page.imageAlt)}" />`,
    `<script type="application/ld+json">${JSON.stringify(graph).replaceAll('<', '\\u003c')}</script>`,
  ]

  return lines.join('\n    ')
}

async function main() {
  const template = await readFile(path.join(distDir, 'index.html'), 'utf8')
  const { render } = await import(pathToFileURL(ssrEntry).href)

  const rootHtmlByLocale = {
    en: render('en'),
    zh: render('zh'),
  }

  for (const locale of Object.keys(PAGES)) {
    const page = PAGES[locale]
    const appHtml = rootHtmlByLocale[locale]
    if (!appHtml || appHtml.length < 5000) {
      throw new Error(`SSR output for ${locale} looks empty (${appHtml?.length ?? 0} chars)`)
    }

    let html = template

    // Replace the inline SEO head block while keeping the Vite-injected assets.
    const headPattern = /<!--seo:head:start-->[\s\S]*?<!--seo:head:end-->/
    if (!headPattern.test(html)) throw new Error('SEO head markers were not found in dist/index.html')
    const head = await buildHead(locale)
    html = html.replace(
      headPattern,
      () => `<!--seo:head:start-->\n    ${head}\n    <!--seo:head:end-->`,
    )

    if (!html.includes('<html lang="en">')) throw new Error('Could not find <html lang="en">')
    html = html.replace('<html lang="en">', `<html lang="${page.htmlLang}">`)

    const rootMarker = '<div id="root"></div>'
    if (!html.includes(rootMarker)) throw new Error('Root container was not found in dist/index.html')
    html = html.replace(rootMarker, () => `<div id="root">${appHtml}</div>`)

    if (locale === 'en') {
      await writeFile(path.join(distDir, 'index.html'), html)
    } else {
      const zhDir = path.join(distDir, 'zh')
      await mkdir(zhDir, { recursive: true })
      await writeFile(path.join(zhDir, 'index.html'), html)
    }
  }

  // If the production domain or repo differs from the checked-in defaults,
  // make the built plain-text discoverability files follow the same config.
  const textFiles = [
    'robots.txt',
    'sitemap.xml',
    'llms.txt',
    'llms-full.txt',
    '_headers',
    'site.webmanifest',
  ]
  for (const name of textFiles) {
    const file = path.join(distDir, name)
    try {
      let text = await readFile(file, 'utf8')
      const next = text
        .replaceAll(DEFAULT_SITE_URL, siteUrl)
        .replaceAll(DEFAULT_GITHUB_URL, githubUrl)
      if (next !== text) await writeFile(file, next)
    } catch {
      // Optional public files may not exist in a custom build.
    }
  }

  await rm(ssrDir, { recursive: true, force: true })
  console.log(
    `Prerendered / (en) and /zh/ (zh) with canonical origin ${siteUrl}${siteUrl === DEFAULT_SITE_URL ? ' (placeholder)' : ''}.`,
  )
}

await main()
