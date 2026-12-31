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
    const hex = root.querySelector('[name=paint]:checked').value;
    const after = hex === '#FFFFFF' ? undefined : hex;
    if (colors[r] !== after) change({ [r]: [colors[r], after] });
  }

  // Custom color: opening the picker also selects it, so the last choice can be reused.
  const picker = root.querySelector('[type=color]'), custom = picker.closest('label'), mine = custom.querySelector('[type=radio]');
  function choose(hex) {
    mine.value = hex.toUpperCase();
    custom.style.setProperty('--c', hex);
    try { localStorage.setItem('coloring-custom', hex); } catch { /* not remembered */ }
  }
  picker.addEventListener('click', () => { mine.checked = true; });
  picker.addEventListener('input', () => { mine.checked = true; choose(picker.value); });

  // Zoom: the canvas gets larger inside a box that scrolls with one finger.
  let zoom = 1;
  function setZoom(z) {
    const cx = (pan.scrollLeft + pan.clientWidth / 2) / pan.scrollWidth, cy = (pan.scrollTop + pan.clientHeight / 2) / pan.scrollHeight;
    zoom = Math.min(5, Math.max(1, z));
    const s = Math.min(pan.clientWidth / W, pan.clientHeight / H) * zoom;
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
    pan.scrollLeft = cx * pan.scrollWidth - pan.clientWidth / 2;
    pan.scrollTop = cy * pan.scrollHeight - pan.clientHeight / 2;
    button('out').disabled = zoom <= 1;
    button('in').disabled = zoom >= 5;
  }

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
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !done.open) { e.preventDefault(); act[e.shiftKey ? 'redo' : 'undo'](); }
  });

  addEventListener('resize', () => setZoom(zoom));
  art.decode().then(() => {
    findRegions();
    try {
      for (const [r, hex] of Object.entries(JSON.parse(localStorage.getItem(key)) ?? {}))
        if (+r > 0 && +r <= count && /^#[0-9A-F]{6}$/.test(hex)) colors[r] = hex;
      const hex = localStorage.getItem('coloring-custom');
      if (/^#[0-9a-f]{6}$/.test(hex)) { picker.value = hex; choose(hex); }
    } catch { /* nothing saved */ }
    root.classList.add('ready');
    setZoom(1);
    paint();
  });
})();
