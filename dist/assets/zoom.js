// Full-screen page viewer. Without this script each page is a plain link to its image.
(() => {
  const links = [...document.querySelectorAll('[data-zoom]')];
  if (!links.length || !window.HTMLDialogElement) return;

  const box = document.createElement('dialog');
  box.className = 'viewer';
  box.setAttribute('aria-label', 'Larger page');
  box.innerHTML = `
    <div class="viewer-bar">
      <p aria-live="polite"></p>
      <button type="button" data-do="out" aria-label="Zoom out">−</button>
      <button type="button" data-do="in" aria-label="Zoom in">+</button>
      <button type="button" data-do="close" aria-label="Close">×</button>
    </div>
    <div class="viewer-pan" tabindex="0" role="region" aria-label="Page image, scroll to move around"><img alt=""></div>
    <div class="viewer-nav">
      <button type="button" data-do="prev">← Previous</button>
      <button type="button" data-do="next">Next →</button>
    </div>`;
  document.body.append(box);
  const $ = (s) => box.querySelector(s);
  const pan = $('.viewer-pan'), img = $('img'), nav = $('.viewer-nav');
  let group = [], at = 0, zoom = 1, opener = null;

  const size = () => ({ w: +group[at].dataset.w, h: +group[at].dataset.h });
  const fit = () => Math.min(pan.clientWidth / size().w, pan.clientHeight / size().h);
  const most = () => Math.max(3, 1.5 / fit());

  // Keeps the point under (x, y), or the centre, in place while zooming.
  function setZoom(z, x = pan.clientWidth / 2, y = pan.clientHeight / 2) {
    const r = img.getBoundingClientRect(), p = pan.getBoundingClientRect();
    const fx = r.width ? (p.left + x - r.left) / r.width : 0.5, fy = r.height ? (p.top + y - r.top) / r.height : 0.5;
    zoom = Math.min(most(), Math.max(1, z));
    const s = fit() * zoom;
    img.style.width = Math.floor(size().w * s) + 'px';
    img.style.height = Math.floor(size().h * s) + 'px';
    pan.scrollLeft = fx * img.offsetWidth - x;
    pan.scrollTop = fy * img.offsetHeight - y;
    $('[data-do=out]').disabled = zoom <= 1;
    $('[data-do=in]').disabled = zoom >= most();
    pan.classList.toggle('zoomed', zoom > 1);
  }

  function show(i) {
    at = i;
    const a = group[at];
    img.src = a.href;
    img.alt = a.querySelector('img').alt;
    $('.viewer-bar p').textContent = a.dataset.caption;
    nav.hidden = group.length < 2;
    $('[data-do=prev]').disabled = at === 0;
    $('[data-do=next]').disabled = at === group.length - 1;
    setZoom(1);
  }

  function open(link) {
    opener = link;
    group = links.filter((l) => l.dataset.zoom === link.dataset.zoom);
    document.documentElement.classList.add('viewing');
    box.showModal();
    show(group.indexOf(link));
    $('[data-do=close]').focus();
  }

  const act = {
    in: () => setZoom(zoom * 1.5),
    out: () => setZoom(zoom / 1.5),
    close: () => box.close(),
    prev: () => at > 0 && show(at - 1),
    next: () => at < group.length - 1 && show(at + 1),
  };

  document.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    const link = e.target.closest('[data-zoom]');
    if (!link) return;
    e.preventDefault();
    open(link);
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if (b) act[b.dataset.do]();
  });
  let down = null;
  pan.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  img.addEventListener('click', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    const p = pan.getBoundingClientRect();
    setZoom(zoom > 1 ? 1 : 2.25, e.clientX - p.left, e.clientY - p.top);
  });
  box.addEventListener('keydown', (e) => {
    const k = { '+': 'in', '=': 'in', '-': 'out', ArrowLeft: 'prev', ArrowRight: 'next' }[e.key];
    if (!k || e.ctrlKey || e.metaKey || (e.key.startsWith('Arrow') && zoom > 1)) return;
    e.preventDefault();
    act[k]();
  });
  box.addEventListener('close', () => {
    if (box.open) return; // already reopened on another page
    document.documentElement.classList.remove('viewing');
    img.removeAttribute('src');
    opener?.focus();
  });
  addEventListener('resize', () => box.open && setZoom(zoom));
})();
