# Fits That Wow!

The website for the Fits That Wow! fashion coloring book, at https://fitsthatwow.com. It is a static site: no server, database, tracking or accounts.

## See it on your computer

Needs [Node.js](https://nodejs.org) 20 or newer.

```
npm ci
npm run preview
```

Then open `preview/index.html` in a browser. `npm test` builds the site and checks links and purchase buttons.

## Add an Amazon link

In `site-data.json`, replace `null` with the full link: `"amazonUrl": "https://www.amazon.com/dp/..."`. The **View on Amazon** button stays hidden while the value is `null`.

## Add a book

1. Put its images in a new folder under `static/`, as `.webp` files.
2. In `site-data.json`, copy a whole book entry to the end of `books` and change its text, image paths and image sizes. `id` must be new, in lowercase with hyphens.
3. Run `npm test`. The build stops with a message if an image is missing or a size is wrong.

To offer a page for online coloring, add it to that book's `coloring` list with a `slug`, `title`, image path, size and `alt` text, or leave the list empty as `[]`. Art with closed, dark outlines works best, since a gap in a line lets color run through. Anything on the site can be copied, so use only pages you are happy to give away, at screen size (about 900 pixels wide).

The first three books stand on the homepage podium. Every book gets its own card and sample pages.

## Publish

Publish only after Lesley approves.

1. Run `npm ci && npm test`. This leaves the finished site in `dist/`.
2. Zip the contents of `dist/`, including the hidden `.htaccess` file.
3. In Bluehost's File Manager, open the site's folder (usually `public_html`), upload the zip and extract it there, so that `index.html` sits directly in that folder.
4. Delete the uploaded zip from the server.

The SSL certificate must be on before you upload. The `.htaccess` file sends `http` and `www` visitors to https://fitsthatwow.com.

## Files

- `site-data.json`: every book's text, images, links and sizes
- `static/`: the supplied artwork
- `src/`: page templates and the build
- `assets/`: styles, page viewer, fonts and icon
