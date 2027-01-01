// Builds the static site from site-data.json.
//   npm run build     -> dist/     root-relative paths, ready for the host
//   npm run preview   -> preview/  relative paths, opens by double-clicking index.html
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { coloringList, coloringPage, coloringPath, dailyColorPage, dailyPage, homePage, notFoundPage } from './pages.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preview = process.argv.includes('--preview');
const out = path.join(root, preview ? 'preview' : 'dist');
const { site, books, extras } = JSON.parse(await readFile(path.join(root, 'site-data.json'), 'utf8'));

const coloring = coloringList(extras, books); // the extras come first
const WIDTHS = [360, 640];
const variant = (src, w) => src.replace(/\.webp$/, `-${w}.webp`);

function check() {
  const ids = new Set();
  for (const b of books) {
    if (!/^[a-z0-9-]+$/.test(b.id) || ids.has(b.id)) throw new Error(`Book id "${b.id}" must be unique, lowercase and hyphenated`);
    ids.add(b.id);
    if (b.amazonUrl !== null) {
      const u = new URL(b.amazonUrl);
      if (u.protocol !== 'https:' || !/(^|\.)amazon\.[a-z.]+$/.test(u.hostname)) throw new Error(`${b.id}: amazonUrl must be an https Amazon link or null`);
    }
  }
}

const imagesOf = (b) => [b.cover, ...b.preview.sets.flatMap((s) => s.images)];

// Every path in the templates starts at the site root; the preview rewrites them.
function linker(from) {
  const up = '../'.repeat(from.split('/').filter(Boolean).length);
  return (target) => {
    if (!preview || !target.startsWith('/')) return target;
    const [p, hash] = target.split('#');
    const file = p.endsWith('/') ? p + 'index.html' : p;
    return up + file.slice(1) + (hash ? '#' + hash : '');
  };
}

// Browsers may keep an old script or stylesheet, which breaks a new page. The address changes with the content.
const versions = Object.fromEntries(await Promise.all(['site.css', 'color.js', 'zoom.js', 'daily.js', 'today.js'].map(async (f) =>
  [`/assets/${f}`, createHash('sha256').update(await readFile(path.join(root, 'assets', f))).digest('hex').slice(0, 8)])));

function context(from) {
  const url = linker(from);
  const asset = (p) => url(p) + (preview ? '' : `?v=${versions[p]}`);
  const srcset = (img) => [...WIDTHS.filter((w) => w < img.width).map((w) => `${url(variant(img.src, w))} ${w}w`), `${url(img.src)} ${img.width}w`].join(', ');
  return { site, books, coloring, url, asset, srcset, preview };
}

async function page(file, html) {
  const dest = path.join(out, file);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, html);
}

check();
await rm(out, { recursive: true, force: true });
await cp(path.join(root, 'static'), out, { recursive: true });
await cp(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });

for (const img of [...books.flatMap(imagesOf), ...coloring]) {
  const src = path.join(root, 'static', img.src);
  const { width, height } = await sharp(src).metadata();
  if (width !== img.width || height !== img.height) throw new Error(`${img.src} is ${width}×${height}, site-data.json says ${img.width}×${img.height}`);
  for (const w of WIDTHS) if (w < width) await sharp(src).resize(w).webp({ quality: 82 }).toFile(path.join(out, variant(img.src, w)));
}
// Social apps handle JPEG more reliably than WebP.
await sharp(path.join(root, 'static', books[0].cover.src)).jpeg({ quality: 86 }).toFile(path.join(out, 'assets/social-cover.jpg'));

await page('index.html', homePage(context('/')));
for (const p of coloring) {
  const at = coloringPath(p);
  // Browsers block reading pixels of image files opened from disk, so the preview embeds the picture.
  const data = preview && `data:image/webp;base64,${await readFile(path.join(root, 'static', p.src), 'base64')}`;
  if (p.mask) {
    const m = await sharp(path.join(root, 'static', p.mask)).metadata();
    if (m.width !== p.width || m.height !== p.height) throw new Error(`${p.mask} must be the same size as ${p.src}`);
  }
  const mask = preview && p.mask && `data:image/png;base64,${await readFile(path.join(root, 'static', p.mask), 'base64')}`;
  await page(at + 'index.html', coloringPage(context(at), p, data, mask));
}

await page('daily/index.html', dailyPage(context('/daily/')));
await page('daily/color/index.html', dailyColorPage(context('/daily/color/')));
if (!preview) await cp(path.join(root, 'src/daily'), path.join(out, 'daily'), { recursive: true });

if (!preview) {
  await page('404.html', notFoundPage(context('/')));
  const urls = ['/', ...coloring.map(coloringPath)];
  await page('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${site.url}${u}</loc></url>`).join('')}</urlset>\n`);
  await cp(path.join(root, 'src/htaccess'), path.join(out, '.htaccess')); // for Apache hosts such as Bluehost
  await page('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`);
}
console.log(`Built ${path.relative(root, out)}/ with ${books.length} books`);
