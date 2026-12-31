// Tap-to-fill coloring. Every enclosed white area of the line art is one region.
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
  let history = [], redo = []; // entries are maps of region -> [before, after]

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

  function paint() {
    const rgb = new Uint8Array((count + 1) * 3).fill(255);
    for (const [r, hex] of Object.entries(colors)) for (let i = 0; i < 3; i++) rgb[r * 3 + i] = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    const d = frame.data;
    for (let p = 0; p < SIZE; p++) {
      // Near-white scan noise is treated as clean paper.
      const s = shade[p] > 244 ? 255 : shade[p], r = region[p] * 3;
      d[p * 4] = rgb[r] * s / 255; d[p * 4 + 1] = rgb[r + 1] * s / 255; d[p * 4 + 2] = rgb[r + 2] * s / 255; d[p * 4 + 3] = 255;
    }
    ctx.putImageData(frame, 0, 0);
    button('undo').disabled = !history.length;
    button('redo').disabled = !redo.length;
    button('clear').disabled = !Object.keys(colors).length;
    try { localStorage.setItem(key, JSON.stringify(colors)); } catch { /* private browsing: coloring still works */ }
  }

  const set = (r, hex) => { if (hex) colors[r] = hex; else delete colors[r]; };
  function change(step) {
    if (!Object.keys(step).length) return;
    for (const r in step) set(r, step[r][1]);
    history.push(step);
    redo = [];
    paint();
  }

  function fill(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const r = region[Math.floor(y) * W + Math.floor(x)];
    if (!r) return;
    const hex = root.querySelector('[name=paint]:checked').value;
    const after = hex === '#FFFFFF' ? undefined : hex;
    if (colors[r] !== after) change({ [r]: [colors[r], after] });
  }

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
  pan.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { if (e.cancelable) e.preventDefault(); pinch = spread(e); } }, { passive: false });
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
    undo() { const s = history.pop(); if (s) { for (const r in s) set(r, s[r][0]); redo.push(s); paint(); } },
    redo() { const s = redo.pop(); if (s) { for (const r in s) set(r, s[r][1]); history.push(s); paint(); } },
    clear: () => change(Object.fromEntries(Object.entries(colors).map(([r, hex]) => [r, [hex, undefined]]))), // Undo brings it back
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
    const r = canvas.getBoundingClientRect();
    cursor.hidden = true;
    fill((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H);
  });

  // Keyboard: arrows move a marker, Enter or Space fills.
  const cursor = document.createElement('span');
  cursor.className = 'paint-cursor';
  cursor.hidden = true;
  pan.append(cursor);
  let at = [W / 2, H / 2];
  canvas.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 60 : 15;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) at = [Math.min(W - 1, Math.max(0, at[0] + move[0])), Math.min(H - 1, Math.max(0, at[1] + move[1]))];
    else if (e.key === 'Enter' || e.key === ' ') fill(...at);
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
      const hex = localStorage.getItem('coloring-custom');
      readColor(/^#[0-9a-f]{6}$/i.test(hex) ? hex : mine.value);
    } catch { /* nothing saved */ }
    root.classList.add('ready');
    setZoom(1);
    paint();
  });
})();
