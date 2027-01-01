const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// One book reads as "Meet the book", several as "Compare the books".
const booksTitle = (c) => (c.books.length > 1 ? 'Compare the books' : 'Meet the book');
const fullName = (b) => (b.edition ? `${b.title} ${b.edition}` : b.title);
const shortName = (b) => b.edition ?? b.title;
const star = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.700l-6.100 3.400 1.400-6.800L2.200 9.600l6.900-.8z"/></svg>';

function layout(c, { title, description, path, body, script = '/assets/zoom.js', image = '/assets/social-cover.jpg', imageAlt = c.books[0].cover.alt }) {
  const { site, url } = c;
  const canonical = path ? `
<link rel="canonical" href="${site.url}${path}">
<meta property="og:type" content="website">
<meta property="og:url" content="${site.url}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${site.url}${image}">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">${c.preview ? '\n<meta name="claude:search" content="Preview of a book website for fashion coloring books. Open sample pages full screen and color a page online. Plum, magenta and gold like the covers.">' : ''}${c.preview || !path ? '\n<meta name="robots" content="noindex">' : ''}${canonical}
<meta name="theme-color" content="#32094E">
<link rel="icon" href="${url('/assets/icons/favicon-48.png')}" sizes="48x48" type="image/png">
<link rel="icon" href="${url('/assets/icons/favicon-96.png')}" sizes="96x96" type="image/png">
<link rel="apple-touch-icon" href="${url('/assets/icons/icon-180.png')}">
<meta name="apple-mobile-web-app-title" content="Fits That Wow!">${c.preview ? '' : '\n<link rel="manifest" href="/site.webmanifest">'}
<link rel="stylesheet" href="${c.asset('/assets/site.css')}">
<script src="${c.asset(script)}" defer></script>
</head>
<body>
${body}
<footer class="band footer">
  <nav aria-label="Footer">
    <a href="${url('/#books')}">${booksTitle(c)}</a>
    <a href="${url('/#peek')}">Peek inside</a>
    ${c.coloring.length ? `<a href="${url('/#color')}">Color online</a>` : ''}
  </nav>
  <p>© ${site.year} ${esc(site.author)}. All rights reserved.</p>
</footer>
</body>
</html>
`;
}

// A plain link to the full image, so it still works without JavaScript.
function zoomable(c, img, { group, caption, sizes }) {
  return `<a class="page" href="${c.url(img.src)}" data-zoom="${esc(group)}" data-caption="${esc(caption)}" data-w="${img.width}" data-h="${img.height}">
        <img src="${c.url(img.src)}" srcset="${c.srcset(img)}" sizes="${sizes}" width="${img.width}" height="${img.height}" alt="${esc(img.alt)}" loading="lazy" decoding="async">
        <span class="sr">Open larger</span>
      </a>`;
}

const coverImg = (c, b, sizes, attrs) =>
  `<img src="${c.url(b.cover.src)}" srcset="${c.srcset(b.cover)}" sizes="${sizes}" width="${b.cover.width}" height="${b.cover.height}" alt="${esc(b.cover.alt)}" ${attrs}>`;

function heroStage(c) {
  const shown = c.books.slice(0, 3);
  const tallest = Math.max(...shown.map((b) => b.trim[1]));
  return `<div class="stage" style="--total:${shown.reduce((n, b) => n + b.trim[0], 0)}">
    ${shown.map((b) => `<a class="stand" href="#${b.id}" style="--w:${b.trim[0]}">
      ${coverImg(c, b, `(min-width: 900px) ${b.trim[1] === tallest ? 320 : 230}px, 52vw`, 'fetchpriority="high"')}
      <span class="podium">${b.trim[0]} × ${b.trim[1]} in</span>
    </a>`).join('\n    ')}
  </div>`;
}

function bookCard(c, b) {
  return `<article class="book" id="${b.id}">
      <div class="book-cover">${coverImg(c, b, '(min-width: 1100px) 230px, (min-width: 560px) 220px, 60vw', 'loading="lazy" decoding="async"')}</div>
      <div class="book-text">
        <h3>${esc(fullName(b))}</h3>
        <p class="subtitle">${esc(b.subtitle)}</p>
        <p class="tagline">${esc(b.tagline)}</p>
        <p>${esc(b.description)}</p>
        <p class="pill">${b.highlights.map((h) => `<span>${esc(h)}</span>`).join(' ')}</p>
        <ul class="facts">${b.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <p class="actions">
          <a class="btn primary" href="#peek-${b.id}">${esc(b.preview.button)}</a>${b.amazonUrl ? `
          <a class="btn outline" href="${esc(b.amazonUrl)}" rel="noopener">View on Amazon<span class="sr">: ${esc(fullName(b))}</span></a>` : ''}
        </p>
      </div>
    </article>`;
}

function previewBlock(c, b) {
  const sizes = ['(min-width: 900px) 360px, 92vw', '(min-width: 900px) 250px, 30vw'];
  return `<section class="peek-book" id="peek-${b.id}" aria-labelledby="peek-${b.id}-title">
    <div class="peek-head">
      <div>
        <h3 id="peek-${b.id}-title">${esc(fullName(b))}</h3>
        <p>${esc(b.preview.intro)}</p>
      </div>
    </div>
    <div class="sets">
    ${b.preview.sets.map((s) => `<figure class="set">
      <figcaption><h4>${esc(s.theme)}</h4>${s.prompt ? `<p>${esc(s.prompt)}</p>` : ''}</figcaption>
      <div class="pages">
      ${s.images.map((img, i) => `<div class="leaf">${zoomable(c, img, { group: b.id, caption: `${s.theme} · ${img.caption}`, sizes: sizes[Math.min(i, 1)] })}
      <p>${esc(img.caption)}</p></div>`).join('\n      ')}
      </div>
    </figure>`).join('\n    ')}
    </div>
  </section>`;
}

export const coloringPath = (p) => `/color/${p.slug}/`;

/** Every page to color: the extras, such as a holiday fit, then the pages from the books. */
export const coloringList = (extras, books) => [...extras, ...books.flatMap((b) => b.coloring.map((p) => ({
  ...p, note: `From ${shortName(b)}`, description: `Color a page from ${fullName(b)} online. Pick a color and tap a shape to fill it in.`,
})))];

function colorBand(c) {
  if (!c.coloring.length) return '';
  return `
<section class="band color-band" id="color" aria-labelledby="color-title">
  <h2 id="color-title">Color online</h2>
  <p>Pick a color and tap a shape to fill it in.</p>
  <ul>
    ${c.coloring.map((p) => `<li><a href="${c.url(coloringPath(p))}">
      <img src="${c.url(p.src)}" srcset="${c.srcset(p)}" sizes="150px" width="${p.width}" height="${p.height}" alt="${esc(p.alt)}" loading="lazy" decoding="async">
      <span><strong>${esc(p.title)}</strong> ${esc(p.note)}<span class="btn primary">Start coloring</span></span>
    </a>${p.pdf ? `<a class="btn outline" href="${c.url(p.pdf)}">Download the PDF<span class="sr">: ${esc(p.title)}</span></a>` : ''}</li>`).join('\n    ')}
  </ul>
</section>`;
}

// Hidden until assets/today.js hears from the server that a timed fit is open.
const todayBand = (c) => `<section class="band today-band" data-today="${c.url('/daily/').replace(/index\.html$/, '')}" aria-labelledby="today-title" hidden>
  <div><h2 id="today-title"></h2><p></p></div>
  <a class="btn primary" href="${c.url('/daily/')}">See it</a>
  <script src="${c.asset('/assets/today.js')}" defer></script>
</section>`;

export function homePage(c) {
  const { site, books } = c;
  return layout(c, {
    title: site.title, description: site.description, path: '/',
    body: `<main>
<header class="band hero">
  <div class="hero-text">
    <h1 class="logo">Fits That <span>Wow!</span></h1>
    <p class="question">Which fit gets five stars?</p>
    <p>${esc(site.intro)}</p>
    <p class="actions"><a class="btn gold" href="#books">${booksTitle(c)}</a> <a class="btn ghost" href="#peek">Peek inside</a></p>
  </div>
  ${heroStage(c)}
</header>
${todayBand(c)}

<section class="band play" aria-labelledby="play-title">
  <h2 id="play-title">How to play</h2>
  <ol>
    <li><h3>Meet the challenge.</h3><p>A fit is an outfit. See how each contestant takes on the same theme.</p></li>
    <li><h3>Make it yours.</h3><p>Try a pattern, a patch or a designer logo.</p></li>
    <li><h3>Give it stars.</h3><p>Color in one to five stars for each outfit. Which detail won you over?</p></li>
  </ol>
  <p class="belong">${star}<span><strong>Every body belongs on the runway!</strong> Give stars to the outfit, never to the person wearing it.</span></p>
</section>

<section class="band books" id="books" aria-labelledby="books-title">
  <h2 id="books-title">${booksTitle(c)}</h2>
  <div class="shelf">
    ${books.map((b) => bookCard(c, b)).join('\n    ')}
  </div>
</section>

<section class="band peek" id="peek" aria-labelledby="peek-title">
  <h2 id="peek-title">Peek inside</h2>
  ${books.map((b) => previewBlock(c, b)).join('\n  ')}
</section>
${colorBand(c)}
</main>`,
  });
}

// name, value. The first is the eraser: paper white.
const PAINTS = [
  ['White', '#FFFFFF'], ['Red', '#E3263A'], ['Coral', '#FF7A66'], ['Orange', '#FF9A2E'], ['Gold', '#FFDA47'], ['Pale yellow', '#FFF2A8'],
  ['Lime', '#A8DC4B'], ['Green', '#2FA35B'], ['Mint', '#A9EBCB'], ['Turquoise', '#42E6E4'], ['Teal', '#0E8A94'], ['Sky blue', '#8FCBFF'],
  ['Blue', '#2F6BE0'], ['Navy', '#263C86'], ['Lavender', '#CDB4F5'], ['Purple', '#8A44C8'], ['Magenta', '#E0148C'], ['Pink', '#FFB0D4'],
  ['Light peach', '#FFE0C7'], ['Peach', '#F6C29A'], ['Tan', '#D99B68'], ['Brown', '#A8683C'], ['Deep brown', '#74432A'], ['Dark brown', '#4F2F24'],
  ['Light gray', '#D5D3DB'], ['Gray', '#8C8896'], ['Charcoal', '#4A4553'],
];

// Sits second, under White on a phone, so it is in view without scrolling the row.
const CUSTOM = `<label class="custom"><input type="radio" name="paint" value="#E0148C" aria-label="My own color"></label>
      `;

export function coloringPage(c, p, data, mask) {
  return layout(c, {
    title: `Color ${p.title} | ${c.books[0].title}`,
    description: p.description,
    ...(p.social && { image: p.social, imageAlt: p.alt }),
    path: coloringPath(p),
    script: '/assets/color.js',
    body: `<main class="paint" data-picture="${esc(p.src.split('/').pop().replace('.webp', ''))}">
  <div class="paint-bar">
    <a href="${c.url('/#color')}" aria-label="Back to the homepage">←</a>
    <h1>${esc(p.title)}</h1>${p.pdf ? `
    <a class="pdf" href="${c.url(p.pdf)}" aria-label="Download the PDF to print">PDF</a>` : ''}
    <button type="button" data-do="out" aria-label="Zoom out">−</button>
    <button type="button" data-do="in" aria-label="Zoom in">+</button>
  </div>
  <div class="paint-pan">
    <canvas width="${p.width}" height="${p.height}" tabindex="0" role="application" aria-label="Coloring page: ${esc(p.alt)}. Use the arrow keys to move and Enter to fill."></canvas>
    <img class="paint-art"${p.mask ? ` data-mask="${mask || c.url(p.mask)}"` : ''} src="${data || c.url(p.src)}" width="${p.width}" height="${p.height}" alt="${esc(p.alt)}">
  </div>
  <div class="paint-tools">
    <p class="paint-note" role="status" hidden>This browser has no room to remember your coloring. Tap Save to keep it.</p>
    <div class="paint-kit">
      <button type="button" data-tool="fill" aria-label="Paint bucket" title="Paint bucket"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3l8.500 8.500-7.200 7.200a2 2 0 0 1-2.800 0L3.800 14a2 2 0 0 1 0-2.800L11 4M4 12.500h13.500"/><path class="drop" d="M20.500 14.500c1.200 1.800 1.800 2.900 1.800 3.800a1.800 1.800 0 0 1-3.600 0c0-.9.600-2 1.800-3.800z"/></svg></button>
      <button type="button" data-tool="brush" aria-label="Brush" title="Brush"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.500 3.500c-4 1.500-8.500 5.500-10.500 9l2 2c3.500-2 7.300-6.700 8.500-11z"/><path class="drop" d="M9 13.500c-2.200 0-3.300 1.500-3.500 3.200-.2 1.600-1.200 2.500-2.500 2.800 3.500 1.800 8.300.6 8.300-3.500z"/></svg></button>
      ${['Small', 'Medium', 'Large'].map((n, i) => `<button type="button" class="for-brush" data-size="${i}" aria-label="${n} brush"><i></i></button>`).join('\n      ')}
      <button type="button" class="for-brush" data-do="lines" title="Keep the brush inside the lines">In lines</button>
    </div>
    <div class="paints" role="radiogroup" aria-label="Colors">
      ${PAINTS.map(([name, hex], i) => `${i === 1 ? CUSTOM : ''}<label style="--c:${hex}"><input type="radio" name="paint" value="${hex}"${name === 'Turquoise' ? ' checked' : ''}><span class="sr">${name}</span></label>`).join('\n      ')}
    </div>
    <div class="paint-actions">
      <button type="button" data-do="undo">Undo</button>
      <button type="button" data-do="redo">Redo</button>
      <button type="button" data-do="clear">Start over</button>
      <button type="button" data-do="save" class="gold">Save</button>
    </div>
  </div>
  <noscript><p class="band">Coloring online needs JavaScript. You can still <a href="${c.url(p.src)}">look at the page</a>.</p></noscript>
</main>
<dialog class="mixer" aria-label="Mix your own color">
  <div class="mix-square" tabindex="0" role="slider" aria-label="Strength and brightness" aria-valuemin="0" aria-valuemax="100"><span></span></div>
  <input type="range" min="0" max="359" value="324" aria-label="Color">
  <p><span class="mix-now"></span><button type="button" class="btn primary" data-do="mixed">Use this color</button></p>
</dialog>
<dialog class="finished" aria-labelledby="finished-title">
  <h2 id="finished-title">Your fit is ready!</h2>
  <p>On a phone, press and hold the picture to save it.</p>
  <img alt="Your colored picture">
  <p class="actions">
    <a class="btn primary" download="fits-that-wow-${esc(p.slug)}.png">Download</a>
    <button type="button" class="btn outline" data-do="print">Print</button>
    <button type="button" class="btn outline" data-do="close">Keep coloring</button>
  </p>
</dialog>`,
  });
}

export function notFoundPage(c) {
  return layout(c, {
    title: `Page not found | ${c.books[0].title}`, description: 'This page is not on the runway.',
    body: `<main><header class="band lost"><h1>This page is not on the runway</h1>
  <p class="actions"><a class="btn gold" href="/">Go to the homepage</a></p></header></main>`,
  });
}

// The daily fit. The pages are empty frames: assets/daily.js fills them with what the server says is unlocked.
export function dailyPage(c) {
  return layout(c, {
    title: 'Today’s fit | Fits That Wow!', description: 'Special fits to color online, each with a different page to print on its day.',
    path: '/daily/', script: '/assets/daily.js',
    body: `<main data-daily="${c.url('/daily/').replace(/index\.html$/, '')}" data-page="${c.url('/daily/color/')}">
<section class="band daily-band" aria-labelledby="daily-title">
  <div>
    <p><a href="${c.url('/')}">Fits That Wow!</a></p>
    <h1 id="daily-title">Today’s fit</h1>
    <div class="is-today">
      <p class="today-date"></p>
      <p class="today-look"></p>
      <p class="today-theme"></p>
      <p class="actions"><a class="btn primary today-color" href="#">Color it online</a></p>
      <p class="today-until"></p>
      <div class="today-extra">
        <h2>Today’s download</h2>
        <p class="print-title"></p>
        <p>A different page to print and color on paper. Here today only.</p>
        <p><a class="btn outline today-print" href="#" download>Download PDF</a></p>
      </div>
    </div>
    <p class="is-quiet"></p>
    <p class="is-failed">Today’s fit did not load. Please refresh the page.</p>
    <noscript><p>Today’s fit needs JavaScript.</p></noscript>
  </div>
  <a class="today-art is-today" href="#" aria-label="Color today’s fit"></a>
</section>
<section class="band past" aria-labelledby="past-title" hidden>
  <h2 id="past-title">More fits to color</h2>
    <div class="past-months"></div>
</section>
</main>`,
  });
}

export function dailyColorPage(c) {
  const p = { title: 'Today’s fit', src: '/daily/fit.webp', slug: 'daily', width: 1024, height: 1536, alt: 'Today’s fit' };
  return coloringPage(c, p)
    .replace(/<link rel="canonical"[\s\S]*?summary_large_image">/, '<meta name="robots" content="noindex">')
    .replace(c.asset('/assets/color.js'), c.asset('/assets/daily.js'))
    .replace('<main class="paint"', `<main class="paint" data-daily="${c.url('/daily/').replace(/index\.html$/, '')}" data-home="${c.url('/daily/')}" data-color="${c.asset('/assets/color.js')}"`)
    .replace(`href="${c.url('/#color')}" aria-label="Back to the homepage"`, `href="${c.url('/daily/')}" aria-label="Back to today’s fit"`)
    .replace(` src="${c.url(p.src)}"`, '')
    .replace(/ You can still <a[^]*?<\/a>\./, '');
}
