// The daily page and its coloring page. Which days are out is decided by the server, in New York time.
(async () => {
  const demo = window.DAILY_DEMO; // only in private previews: a pretend server
  const load = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })));
  const root = document.querySelector('[data-daily]');
  const base = root.dataset.daily; // address of the daily folder
  const file = (fit, kind) => demo ? demo.file(fit, kind) : `${base}file.php?id=${fit}&kind=${kind}`;
  const say = (date, opts) => new Date(date + 'T12:00').toLocaleDateString('en-US', opts);
  const $ = (s) => root.querySelector(s);

  let data;
  try {
    data = demo ? demo.days() : await fetch(base + 'days.php', { cache: 'no-store' }).then((r) => { if (!r.ok) throw r; return r.json(); });
  } catch { root.classList.add('failed'); return; }
  const { today, days } = data;

  if (root.classList.contains('paint')) {
    const id = location.hash.slice(1);
    const d = id ? days.find((x) => x.fit === id) : days.at(-1);
    if (!d) return location.replace(root.dataset.home);
    addEventListener('hashchange', () => location.reload());
    const art = $('.paint-art'), label = `${d.look}, ${d.theme}`;
    root.dataset.picture = d.fit;
    $('h1').textContent = d.look;
    document.title = `Color ${d.look} | Fits That Wow!`;
    $('canvas').setAttribute('aria-label', `Coloring page: ${label}. Use the arrow keys to move and Enter to fill.`);
    document.querySelector('.finished [download]').download = `fits-that-wow-${d.date}.png`;
    art.alt = label;
    art.dataset.mask = await file(d.fit, 'mask');
    art.src = await file(d.fit, 'art');
    return load(root.dataset.color);
  }

  const now = days.find((d) => d.date === today);
  const color = (d) => `${root.dataset.page}#${d.fit}`;
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const picture = async (d, kind) => el('img', { src: await file(d.fit, kind), width: 1024, height: 1536, alt: `${d.look}, ${d.theme}, ready to color`, loading: kind === 'thumb' ? 'lazy' : 'eager' });

  if (now) {
    $('.today-date').textContent = say(today, { weekday: 'long', month: 'long', day: 'numeric' });
    $('.today-look').textContent = now.look;
    $('.today-theme').textContent = now.theme;
    $('.today-color').href = $('.today-art').href = color(now);
    const [y, m] = today.split('-').map(Number), end = new Date(y, m + 1, 0); // the last day of next month
    $('.today-until').textContent = `Open to color until ${end.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.`;
    $('.print-title').textContent = now.print.title;
    $('.today-print').href = await file(now.print.id, 'print');
    $('.today-art').replaceChildren(await picture(now, 'art'));
  }
  root.classList.add(now ? 'has-today' : 'no-today');

  const past = days.filter((d) => d !== now).reverse();
  $('h1').textContent = now || !past.length ? 'Today’s fit' : 'Fits to color';
  $('.is-quiet').textContent = past.length ? 'No new fit today, but these are still open.' : 'The next fit is still getting dressed. Come back soon!';
  $('.past').hidden = !past.length;
  const months = new Map();
  for (const d of past) { const m = d.date.slice(0, 7); months.set(m, [...(months.get(m) ?? []), d]); }
  for (const [m, list] of months) {
    const ul = el('ul');
    for (const d of list) ul.append(el('li', {}, el('a', { href: color(d) }, await picture(d, 'thumb'),
      el('span', {}, el('small', { textContent: say(d.date, { month: 'short', day: 'numeric' }) }), el('strong', { textContent: d.look })))));
    $('.past-months').append(el('h3', { textContent: say(m + '-01', { month: 'long', year: 'numeric' }) }), ul);
  }

  // A page left open overnight picks up the new fit when someone comes back to it.
  if (!demo) document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    const r = await fetch(base + 'days.php', { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
    if (r && r.today !== today) location.reload();
  });
})();
