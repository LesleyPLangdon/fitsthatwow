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

To offer a page for online coloring, add it to that book's `coloring` list with a `slug`, `title`, image path, size and `alt` text, or leave the list empty as `[]`. Art with closed, dark outlines works best, since a gap in a line lets color run through. If you change a picture that is already on the site, give the file a new name: saved coloring belongs to the file, and browsers keep the old picture for a while. Anything on the site can be copied, so use only pages you are happy to give away, at screen size (about 900 pixels wide).

A page can also have a `mask`: a hidden PNG of the same size that says where each color goes, so nothing leaks through gaps. Each area has its own number, stored as red × 65536 + green × 256 + blue. 0 cannot be colored, such as the background and the whites of the eyes. Never resize the mask or save it as JPEG or WebP.

The first three books stand on the homepage podium. Every book gets its own card and sample pages.

## Add a holiday fit

Pages that belong to no book go in `extras` in `site-data.json`. They come first under Color online. Each has the same picture and `mask` as above, plus a `note`, a `description`, a `pdf` to download and a `social` picture (1200 × 630) that shows when someone shares the link. Their files are in `static/extras/`.

## Timed fits

`/daily/` shows fits that unlock on set dates, at midnight New York time. The server decides what is open (`src/daily/`, PHP), and the homepage links to the page only while a fit is open. The art and dates are not in this repository. They are in a folder called `daily-private` in the Bluehost home folder, beside `public_html` and never inside it, so nobody can open a fit early. A fit stays open to color until the end of the next month; its page to print is there on its day only.

## Publish

The finished site is in `dist/`, which is checked in. `npm test` rebuilds it, so run that and commit `dist/` with every change.

Publish only after Lesley approves:

1. Merge the change into `main`.
2. In Bluehost's cPanel, open Git Version Control, then Manage, then Pull or Deploy.
3. Click Update from Remote, then Deploy HEAD Commit.

`.cpanel.yml` then copies `dist/` into `public_html/website_6afaacae`, the folder Bluehost made for this domain. Clone the repository to a folder outside `public_html`, so that the source files are not served. Files removed from `dist/` stay on the server until someone deletes them there.

The `.htaccess` file sends `http` and `www` visitors to https://fitsthatwow.com, so the SSL certificate must stay on.

## Files

- `site-data.json`: every book's text, images, links and sizes
- `static/`: the supplied artwork
- `src/`: page templates and the build
- `dist/`: the finished site, made by the build
- `assets/`: styles, page viewer, fonts and icons. `assets/icons/` has the browser tab icons and the ones for people who add the site to their phone or computer; `static/site.webmanifest` lists those
