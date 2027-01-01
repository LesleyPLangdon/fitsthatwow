// Homepage: shows the way to the timed fits, but only while at least one is open.
(async () => {
  const band = document.querySelector('[data-today]');
  try {
    const r = await fetch(band.dataset.today + 'days.php', { cache: 'no-store' });
    const { today, days } = await r.json(), last = days.at(-1);
    if (!last) return;
    const isNew = last.date === today;
    band.querySelector('h2').textContent = isNew ? `Today’s fit: ${last.look}` : `${last.theme} fits to color`;
    band.querySelector('p').textContent = isNew ? 'Color it online. There is a page to print too, today only.' : 'They are still open. Pick one and color it online.';
    if (!isNew) band.querySelector('a').textContent = 'See them';
    band.hidden = false;
  } catch { /* no timed fits here, such as in a preview */ }
})();
