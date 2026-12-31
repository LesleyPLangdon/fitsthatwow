// Coloring with a paint bucket, which fills one area at a tap, and a brush.
(() => {
  const root = document.querySelector('.paint');
  const canvas = root.querySelector('canvas'), art = root.querySelector('.paint-art'), pan = root.querySelector('.paint-pan');
  const done = document.querySelector('.finished');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const W = canvas.width, H = canvas.height, SIZE = W * H;
  const button = (name) => root.querySelector(`[data-do=${name}]`);
  const key = 'coloring:' + root.dataset.picture;
  const PAPER = 200;    // brightness from which a pixel counts as paper, not line
  const SPECK = 25;     // smaller areas join their neighbour

  // A page can bring a hidden map of its areas, the same size as the picture.
  const mask = art.dataset.mask && Object.assign(new Image(), { src: art.dataset.mask });

  let shade, region, count = 0, frame;
  let colors = {};             // region -> hex
  // Brush paint lies over the areas: one number per pixel, 0 = none, otherwise the color + 1.
  const layer = new Int32Array(SIZE);
  let history = [], redo = []; // steps: { areas: region -> [before, after], px: { at, from, to } } with lists of pixels
  const INK = 120;            // darker than this is line, not paper

  const near = (p, visit) => {
    const x = p % W;
    if (x) visit(p - 1);
    if (x < W - 1) visit(p + 1);
    if (p >= W) visit(p - W);
    if (p < SIZE - W) visit(p + W);
  };

  function findRegions() {
    ctx.drawImage(art, 0, 0, W, H);
    frame = ctx.getImageData(0, 0, W, H);
    const d = frame.data;
    shade = new Uint8Array(SIZE);
    for (let p = 0; p < SIZE; p++) shade[p] = (d[p * 4] * 77 + d[p * 4 + 1] * 150 + d[p * 4 + 2] * 29) >> 8;

    region = new Int32Array(SIZE);
    if (mask) {
      // The map holds one color code per area. 0 cannot be painted (eye whites, locked background).
      ctx.drawImage(mask, 0, 0);
      const m = ctx.getImageData(0, 0, W, H).data;
      for (let p = 0; p < SIZE; p++) { region[p] = m[p * 4] << 16 | m[p * 4 + 1] << 8 | m[p * 4 + 2]; if (region[p] > count) count = region[p]; }
      return;
    }
    const queue = new Int32Array(SIZE);
    for (let s = 0; s < SIZE; s++) {
      if (region[s] || shade[s] < PAPER) continue;
      let head = 0, tail = 0;
      region[s] = ++count;
      queue[tail++] = s;
      while (head < tail) near(queue[head++], (q) => {
        if (!region[q] && shade[q] >= PAPER) { region[q] = count; queue[tail++] = q; }
      });
      if (tail < SPECK) for (let i = 0; i < tail; i++) region[queue[i]] = -1;
    }
    // Grow every region under the lines, so color meets the ink with no white halo
    // and a tap that lands on a line still fills the closest area.
    let head = 0, tail = 0;
    for (let p = 0; p < SIZE; p++) if (region[p] > 0) queue[tail++] = p;
    while (head < tail) {
      const p = queue[head++];
      near(p, (q) => { if (region[q] <= 0) { region[q] = region[p]; queue[tail++] = q; } });
    }
  }

  function draw(x0 = 0, y0 = 0, x1 = W, y1 = H) {
    const rgb = new Uint8Array((count + 1) * 3).fill(255);
    for (const [r, hex] of Object.entries(colors)) for (let i = 0; i < 3; i++) rgb[r * 3 + i] = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    const d = frame.data;
    for (let y = y0; y < y1; y++) for (let p = y * W + x0; p < y * W + x1; p++) {
      // Near-white scan noise is treated as clean paper.
      const s = shade[p] > 244 ? 255 : shade[p], r = region[p] * 3, c = layer[p] - 1;
      d[p * 4] = (c < 0 ? rgb[r] : c >> 16) * s / 255;
      d[p * 4 + 1] = (c < 0 ? rgb[r + 1] : c >> 8 & 255) * s / 255;
      d[p * 4 + 2] = (c < 0 ? rgb[r + 2] : c & 255) * s / 255;
      d[p * 4 + 3] = 255;
    }
    ctx.putImageData(frame, 0, 0, x0, y0, x1 - x0, y1 - y0);
  }

  // Brush paint is saved as runs: how many pixels, then which color.
  function packLayer() {
    const names = [0], out = [];
    for (let p = 0; p < SIZE;) {
      const v = layer[p], from = p;
      while (p < SIZE && layer[p] === v) p++;
      let k = names.indexOf(v);
      if (k < 0) k = names.push(v) - 1;
      out.push((p - from).toString(36) + '.' + k.toString(36));
    }
    return out.length > 1 || layer[0] ? names.join() + '|' + out.join(' ') : '';
  }
  function unpackLayer(text) {
    const [names, runs] = text.split('|'), list = names.split(',').map(Number);
    let p = 0;
    for (const run of runs.split(' ')) { const [n, k] = run.split('.').map((x) => parseInt(x, 36)); layer.fill(list[k] || 0, p, p += n); }
  }
  const note = root.querySelector('.paint-note');
  function save(brushed) {
    try {
      localStorage.setItem(key, JSON.stringify(colors));
      if (brushed) { const text = packLayer(); if (text) localStorage.setItem('brush:' + root.dataset.picture, text); else localStorage.removeItem('brush:' + root.dataset.picture); }
      note.hidden = true;
    } catch { note.hidden = false; } // no room, or private browsing: coloring still works
  }

  let painted = false; // is there any brush paint
  function after(step) { // after any change
    painted = step?.px ? layer.some(Boolean) : painted;
    button('undo').disabled = !history.length;
    button('redo').disabled = !redo.length;
    button('clear').disabled = !Object.keys(colors).length && !painted;
    save(!!step?.px);
  }
  function apply(step, side) { // 0 = before, 1 = after
    for (const r in step.areas) if (step.areas[r][side]) colors[r] = step.areas[r][side]; else delete colors[r];
    if (step.px) { const { at, from, to } = step.px; for (let i = 0; i < at.length; i++) layer[at[i]] = side ? (to.length ? to[i] : to) : from[i]; }
    draw();
    after(step);
  }
  function remember(step) { history.push(step); if (history.length > 150) history.shift(); redo = []; }
  function change(step) {
    if (!Object.keys(step.areas).length && !step.px) return;
    remember(step);
    apply(step, 1);
  }
  // A step that wipes the brush paint where `inside` says so.
  function wipe(inside) {
    const at = [];
    if (painted) for (let p = 0; p < SIZE; p++) if (layer[p] && inside(p)) at.push(p);
    return at.length ? { at: Int32Array.from(at), from: Int32Array.from(at, (p) => layer[p]), to: 0 } : undefined;
  }

  const paintHex = () => root.querySelector('[name=paint]:checked').value;
  /** The closest pixel to a spot that passes a test, for taps that land on a line. */
  function closest(x, y, reach, ok) {
    let best, far = reach * reach + 1;
    for (let j = Math.max(0, Math.ceil(y - reach)); j <= Math.min(H - 1, y + reach); j++)
      for (let i = Math.max(0, Math.ceil(x - reach)); i <= Math.min(W - 1, x + reach); i++) {
        const q = (i - x) ** 2 + (j - y) ** 2;
        if (q < far && ok(j * W + i)) { far = q; best = j * W + i; }
      }
    return best;
  }
  const perPixel = () => W / canvas.getBoundingClientRect().width; // picture pixels to a screen pixel

  function fill(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    let p = Math.floor(y) * W + Math.floor(x);
    if (!region[p] && shade[p] < INK) p = closest(x, y, 6 * perPixel(), (q) => region[q] > 0) ?? p;
    const r = region[p];
    if (!r) return;
    const hex = paintHex(), after = hex === '#FFFFFF' ? undefined : hex;
    const px = wipe((q) => region[q] === r);
    if (colors[r] !== after || px) change({ areas: colors[r] === after ? {} : { [r]: [colors[r], after] }, px });
  }

  // The brush. It keeps to the area where the stroke starts, unless "In lines" is off.
  const SIZES = [4, 10, 22]; // radius on the screen, so zooming in paints finer
  let tool = 'fill', size = 1, lines = true, stroke;
  function spot(p) { // an area the paint bucket does not know, such as an eye or a missed bit
    const inside = new Uint8Array(SIZE), queue = [p];
    inside[p] = 1;
    while (queue.length) near(queue.pop(), (q) => { if (!inside[q] && !region[q] && shade[q] >= INK) { inside[q] = 1; queue.push(q); } });
    let edge = [];
    for (let q = 0; q < SIZE; q++) if (inside[q]) edge.push(q);
    for (let i = 0; i < 3; i++) { // reach under the line, so no white rim is left
      const next = [];
      for (const q of edge) near(q, (z) => { if (!inside[z] && !region[z]) { inside[z] = 1; next.push(z); } });
      edge = next;
    }
    return (q) => inside[q];
  }
  function startStroke(x, y) {
    let p = Math.min(H - 1, Math.max(0, Math.floor(y))) * W + Math.min(W - 1, Math.max(0, Math.floor(x)));
    if (!region[p] && shade[p] < INK) p = closest(x, y, 8 * perPixel(), (q) => region[q] > 0 || shade[q] >= INK) ?? p;
    const r = region[p];
    stroke = { can: !lines ? () => true : r ? (q) => region[q] === r : spot(p), was: new Map(), color: parseInt(paintHex().slice(1), 16) + 1, radius: SIZES[size] * perPixel(), last: [x, y] };
    moveStroke(x, y);
  }
  function moveStroke(x, y) {
    const { can, was, color, radius: R, last: [a, b] } = stroke, dx = x - a, dy = y - b, len = dx * dx + dy * dy || 1;
    const x0 = Math.max(0, Math.floor(Math.min(a, x) - R)), x1 = Math.min(W, Math.ceil(Math.max(a, x) + R) + 1);
    const y0 = Math.max(0, Math.floor(Math.min(b, y) - R)), y1 = Math.min(H, Math.ceil(Math.max(b, y) + R) + 1);
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const t = Math.min(1, Math.max(0, ((i - a) * dx + (j - b) * dy) / len)), p = j * W + i;
      if ((i - a - t * dx) ** 2 + (j - b - t * dy) ** 2 > R * R || layer[p] === color || !can(p)) continue;
      if (!was.has(p)) was.set(p, layer[p]);
      layer[p] = color;
    }
    stroke.last = [x, y];
    if (x1 > x0 && y1 > y0) draw(x0, y0, x1, y1);
  }
  function endStroke(keep = true) {
    if (!stroke) return;
    const { was, color } = stroke;
    stroke = undefined;
    if (!was.size) return;
    const px = { at: Int32Array.from(was.keys()), from: Int32Array.from(was.values()), to: color };
    if (!keep) { for (let i = 0; i < px.at.length; i++) layer[px.at[i]] = px.from[i]; return draw(); }
    const step = { areas: {}, px };
    remember(step);
    after(step);
  }
  const place = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  let finger;
  canvas.addEventListener('pointerdown', (e) => {
    if (tool !== 'brush' || !e.isPrimary || e.button) return;
    finger = e.pointerId;
    canvas.setPointerCapture(finger);
    cursor.hidden = true;
    startStroke(...place(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (stroke && e.pointerId === finger) for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) moveStroke(...place(m));
  });
  canvas.addEventListener('pointerup', (e) => { if (e.pointerId === finger) endStroke(); });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === finger) endStroke(); });
  function pressed() {
    root.classList.toggle('brushing', tool === 'brush');
    for (const b of root.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === tool);
    for (const b of root.querySelectorAll('[data-size]')) b.setAttribute('aria-pressed', +b.dataset.size === size);
    button('lines').setAttribute('aria-pressed', lines);
  }
  root.querySelector('.paint-kit').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.tool) tool = b.dataset.tool;
    if (b?.dataset.size) size = +b.dataset.size;
    if (b?.dataset.do === 'lines') lines = !lines;
    pressed();
  });

  // Custom color. The page draws its own picker, because the one on some phones only offers a few set colors.
  const custom = root.querySelector('.custom'), mine = custom.querySelector('input');
  const mixer = document.querySelector('.mixer'), square = mixer.querySelector('.mix-square'), hue = mixer.querySelector('[type=range]');
  let sat = 0.9, light = 0.88; // both 0 to 1; the hue lives in the slider
  const toHex = (h, s, v) => '#' + [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0');
  }).join('').toUpperCase();
  function showColor(hex) {
    mine.value = hex;
    custom.style.setProperty('--c', hex);
    mixer.style.setProperty('--c', hex);
    mixer.style.setProperty('--hue', toHex(+hue.value, 1, 1));
    mixer.style.setProperty('--x', sat * 100 + '%');
    mixer.style.setProperty('--y', (1 - light) * 100 + '%');
    square.setAttribute('aria-valuenow', Math.round(light * 100));
    square.setAttribute('aria-valuetext', `${Math.round(sat * 100)}% strong, ${Math.round(light * 100)}% bright`);
  }
  function mix() {
    mine.checked = true;
    showColor(toHex(+hue.value, sat, light));
    try { localStorage.setItem('coloring-custom', mine.value); } catch { /* not remembered */ }
  }
  function readColor(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const v = Math.max(r, g, b), c = v - Math.min(r, g, b);
    light = v; sat = v ? c / v : 0;
    if (c) hue.value = Math.round(60 * (v === r ? (g - b) / c + 6 : v === g ? (b - r) / c + 2 : (r - g) / c + 4) % 360);
    showColor(hex.toUpperCase());
  }
  const openMixer = () => { mine.checked = true; if (!mixer.open) mixer.showModal(); };
  // Arrow keys move between colors and also send a click, with detail 0; only a real tap opens the picker.
  mine.addEventListener('click', (e) => { if (e.detail) openMixer(); });
  mine.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMixer(); } });
  hue.addEventListener('input', mix);
  const limit = (n) => Math.min(1, Math.max(0, n));
  function pick(e) {
    const r = square.getBoundingClientRect();
    sat = limit((e.clientX - r.left) / r.width);
    light = 1 - limit((e.clientY - r.top) / r.height);
    mix();
  }
  square.addEventListener('pointerdown', (e) => { square.setPointerCapture(e.pointerId); pick(e); });
  square.addEventListener('pointermove', (e) => { if (square.hasPointerCapture(e.pointerId)) pick(e); });
  square.addEventListener('keydown', (e) => {
    const move = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
    if (!move) return;
    e.preventDefault();
    sat = limit(sat + move[0]); light = limit(light + move[1]);
    mix();
  });
  mixer.addEventListener('click', (e) => { if (e.target === mixer) mixer.close(); }); // a tap outside

  // Zoom: the canvas gets larger inside a box that scrolls with one finger. The point under `from` ends up under `to`.
  let zoom = 1;
  function setZoom(z, from, to = from) {
    const box = pan.getBoundingClientRect(), old = canvas.getBoundingClientRect();
    from ??= [box.left + box.width / 2, box.top + box.height / 2];
    to ??= from;
    const u = (from[0] - old.left) / (old.width || 1), v = (from[1] - old.top) / (old.height || 1);
    zoom = Math.min(5, Math.max(1, z));
    const s = Math.min(pan.clientWidth / W, pan.clientHeight / H) * zoom;
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
    const now = canvas.getBoundingClientRect();
    pan.scrollLeft += now.left + u * now.width - to[0];
    pan.scrollTop += now.top + v * now.height - to[1];
    button('out').disabled = zoom <= 1;
    button('in').disabled = zoom >= 5;
  }

  // Two fingers zoom the picture only. Without this the phone enlarges the whole page and pushes the colors off screen.
  let pinch;
  const spread = ({ touches: [a, b] }) => ({
    size: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
    mid: [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2],
  });
  pan.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { endStroke(false); if (e.cancelable) e.preventDefault(); pinch = spread(e); } }, { passive: false });
  pan.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    const now = spread(e);
    setZoom(zoom * now.size / pinch.size, pinch.mid, now.mid);
    pinch = now;
  }, { passive: false });
  for (const end of ['touchend', 'touchcancel']) pan.addEventListener(end, () => { pinch = undefined; });
  root.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone
  // A trackpad pinch arrives as a wheel with Ctrl held.
  pan.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY / 200), [e.clientX, e.clientY]); } }, { passive: false });

  const act = {
    in: () => setZoom(zoom * 1.6),
    out: () => setZoom(zoom / 1.6),
    undo() { const s = history.pop(); if (s) { redo.push(s); apply(s, 0); } },
    redo() { const s = redo.pop(); if (s) { history.push(s); apply(s, 1); } },
    clear: () => change({ areas: Object.fromEntries(Object.entries(colors).map(([r, hex]) => [r, [hex, undefined]])), px: wipe(() => true) }), // Undo brings it back
    save() {
      const url = canvas.toDataURL('image/png');
      done.querySelector('img').src = url;
      done.querySelector('[download]').href = url;
      done.showModal();
    },
    print: () => window.print(),
    close: () => done.close(),
    mixed: () => mixer.close(),
  };
  document.addEventListener('click', (e) => act[e.target.closest('[data-do]')?.dataset.do]?.());

  canvas.addEventListener('click', (e) => {
    if (tool === 'brush') return;
    cursor.hidden = true;
    fill(...place(e));
  });

  // Keyboard: arrows move a marker, Enter or Space fills or dabs.
  const cursor = document.createElement('span');
  cursor.className = 'paint-cursor';
  cursor.hidden = true;
  pan.append(cursor);
  let at = [W / 2, H / 2];
  canvas.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 60 : 15;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) at = [Math.min(W - 1, Math.max(0, at[0] + move[0])), Math.min(H - 1, Math.max(0, at[1] + move[1]))];
    else if (e.key === 'Enter' || e.key === ' ') { if (tool === 'brush') { startStroke(...at); endStroke(); } else fill(...at); }
    else return;
    e.preventDefault();
    cursor.hidden = false;
    cursor.style.left = canvas.offsetLeft + at[0] / W * canvas.offsetWidth + 'px';
    cursor.style.top = canvas.offsetTop + at[1] / H * canvas.offsetHeight + 'px';
    cursor.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !done.open && !mixer.open) { e.preventDefault(); act[e.shiftKey ? 'redo' : 'undo'](); }
  });

  addEventListener('resize', () => setZoom(zoom));
  Promise.all([art.decode(), mask && mask.decode()]).then(() => {
    findRegions();
    try {
      for (const [r, hex] of Object.entries(JSON.parse(localStorage.getItem(key)) ?? {}))
        if (+r > 0 && +r <= count && /^#[0-9A-F]{6}$/.test(hex)) colors[r] = hex;
      const brushed = localStorage.getItem('brush:' + root.dataset.picture);
      if (brushed) { unpackLayer(brushed); painted = true; }
      const hex = localStorage.getItem('coloring-custom');
      readColor(/^#[0-9a-f]{6}$/i.test(hex) ? hex : mine.value);
    } catch { /* nothing saved */ }
    root.classList.add('ready');
    setZoom(1);
    pressed();
    draw();
    after();
  });
})();
