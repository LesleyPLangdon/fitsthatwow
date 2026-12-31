import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { coloringList } from '../src/pages.js';

const { books, extras } = JSON.parse(readFileSync('site-data.json', 'utf8'));
const coloring = coloringList(extras, books);
const read = (f) => readFileSync(f, 'utf8');
const pagesIn = (dir) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => path.join(dir, f));

before(() => {
  execFileSync('node', ['src/build.js']);
  execFileSync('node', ['src/build.js', '--preview']);
});

for (const dir of ['dist', 'preview']) {
  test(`${dir}: every local link, image and anchor exists`, () => {
    for (const page of pagesIn(dir)) {
      const html = read(page);
      const refs = [...html.matchAll(/ (?:href|src)="([^"]+)"/g)].map((m) => m[1])
        .concat([...html.matchAll(/srcset="([^"]+)"/g)].flatMap((m) => m[1].split(', ').map((s) => s.split(' ')[0])));
      for (const ref of refs.filter((r) => !/^(https?|data):/.test(r))) {
        const [p, hash] = ref.replace(/\?v=\w+/, '').split('#');
        let file = p === '' ? page : p.startsWith('/') ? path.join(dir, p) : path.join(path.dirname(page), p);
        if (p.endsWith('/')) file = path.join(file, 'index.html');
        assert.ok(existsSync(file), `${page}: ${ref}`);
        if (hash) assert.match(read(file), new RegExp(`id="${hash}"`), `${page}: ${ref}`);
      }
    }
  });
}

test('Amazon buttons appear only for books that have a link', () => {
  const count = read('dist/index.html').split('View on Amazon').length - 1;
  assert.equal(count, books.filter((b) => b.amazonUrl).length);
});

test('every coloring page is built and linked from the homepage', () => {
  const html = read('dist/index.html');
  for (const p of coloring) {
    assert.ok(html.includes(`href="/color/${p.slug}/"`));
    assert.ok(read(`dist/color/${p.slug}/index.html`).includes(p.src));
  }
});

test('every color map is lossless and holds whole areas', async () => {
  for (const p of coloring.filter((c) => c.mask)) {
    assert.ok(read(`dist/color/${p.slug}/index.html`).includes(`data-mask="${p.mask}"`));
    const { data, info } = await sharp(path.join('dist', p.mask)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const seen = new Set();
    for (let i = 0; i < data.length; i += info.channels) seen.add(data[i] << 16 | data[i + 1] << 8 | data[i + 2]);
    seen.delete(0);
    // Numbers run 1, 2, 3... A blurred or resized map would add stray ones.
    assert.equal(Math.max(...seen), seen.size, p.mask);
  }
});

test('a page with a download links its PDF and social picture', () => {
  for (const p of extras) {
    assert.ok(read('dist/index.html').includes(`href="${p.pdf}"`));
    const html = read(`dist/color/${p.slug}/index.html`);
    assert.ok(html.includes(`href="${p.pdf}"`) && html.includes(p.social + '"'));
    assert.equal(readFileSync('dist' + p.pdf).subarray(0, 5).toString(), '%PDF-');
    assert.ok(existsSync('dist' + p.social));
  }
});

test('the install manifest lists icons that exist at the size it says', async () => {
  const m = JSON.parse(readFileSync('dist/site.webmanifest', 'utf8'));
  for (const i of m.icons) {
    const { width, height } = await sharp('dist' + i.src).metadata();
    assert.equal(`${width}x${height}`, i.sizes);
  }
});
