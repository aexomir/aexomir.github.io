// aexomir.me — the little behaviour the pages need. No dependencies.
(function () {
  var root = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // Project filters: a short crossfade instead of rows popping in and out.
  // Updates can run out of order when clicks overlap, so each one applies the latest choice, not its own.
  var wanted = null;
  var apply = function () {
    document.querySelectorAll('[data-filter]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === wanted)); });
    document.querySelectorAll('.proj').forEach(function (row) {
      row.hidden = wanted.dataset.filter !== 'All' && row.dataset.type !== wanted.dataset.filter;
    });
  };
  document.querySelectorAll('[data-filter]').forEach(function (b) {
    b.addEventListener('click', function () {
      wanted = b;
      if (!document.startViewTransition || reduce.matches) return apply();
      root.classList.add('vt-soft');
      var t = document.startViewTransition(apply);
      t.ready.catch(function () {}); // a quick second click skips the first transition; that's fine, not an error
      t.finished.finally(function () { root.classList.remove('vt-soft'); });
    });
  });

  // "← Projects" goes back in history when the previous entry in this tab is the list, so its scroll position comes back too.
  // Without the Navigation API we can't see the previous entry, so it stays a plain link.
  var back = document.querySelector('[data-back]');
  if (back && window.navigation && navigation.currentEntry) back.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    var prev = navigation.entries()[navigation.currentEntry.index - 1];
    if (prev && prev.url === back.href) { e.preventDefault(); history.back(); }
  });

  // ---------------------------------------------------------------------------------------------
  // Home: the semantic-correspondence demo.
  // Move over the left photo; the same spot is marked on the right one, joined by a dotted string.
  //
  // PREVIEW DATA: the matches below are hand-placed landmark pairs, smoothed with a thin-plate spline.
  // To show real matcher output, replace match() with a lookup into a precomputed grid of
  // { ax, ay, bx, by } produced by the model, and drop the "placed by hand" line in build.mjs.
  // ---------------------------------------------------------------------------------------------
  var demo = document.querySelector('[data-demo]');
  if (!demo) return;

  var PW = 400, PH = 600;                         // both photos are 400 × 600
  // [name, x in A, y in A, x in B, y in B] in photo pixels. A names a spot that gets a handwritten label.
  var PAIRS = [
    ['left ear', 107, 90, 97, 48], ['right ear', 327, 115, 277, 36],
    ['', 115, 160, 122, 100], ['', 285, 165, 268, 105],
    ['forehead', 195, 190, 165, 150],
    ['left eye', 155, 263, 104, 211], ['right eye', 247, 273, 200, 212],
    ['nose', 202, 332, 116, 264], ['mouth', 200, 352, 125, 295], ['chin', 200, 372, 140, 315],
    ['', 85, 280, 88, 255], ['', 295, 300, 255, 262],
    ['chest', 170, 430, 190, 360], ['', 100, 475, 130, 400], ['', 300, 450, 300, 390], ['', 215, 570, 215, 525],
    // Anchors keep the far field calm: the corners and edge midpoints map to themselves.
    ['', 0, 0, 0, 0], ['', 400, 0, 400, 0], ['', 0, 600, 0, 600], ['', 400, 600, 400, 600],
    ['', 200, 0, 200, 0], ['', 0, 300, 0, 300], ['', 400, 300, 400, 300], ['', 200, 600, 200, 600]
  ];
  // Where the cat is in photo A. Outside this outline there is nothing to match.
  var CAT = [[70, 250], [75, 102], [105, 86], [165, 160], [240, 150], [318, 112], [336, 122], [304, 215], [336, 300], [400, 440], [400, 600], [62, 600], [66, 430]];
  var TOUR = ['left eye', 'right eye', 'nose', 'mouth', 'right ear', 'left ear', 'forehead', 'chin'];
  var NOTES = {
    soft: 'Soft match: the point lands between patches, which is what my soft-argmax decoder adds.',
    hard: 'Hard match: the point snaps to the nearest patch of the feature grid.'
  };
  var COLS = 20, ROWS = 30;

  // Thin-plate spline through the pairs, in units of 400 px. Returns f(x, y) → [x', y'].
  var U = function (a, b, c, d) { var r2 = (a - c) * (a - c) + (b - d) * (b - d); return r2 ? r2 * Math.log(r2) / 2 : 0; };
  var warp = (function () {
    var P = PAIRS.map(function (p) { return [p[1] / PW, p[2] / PW, p[3] / PW, p[4] / PW]; });
    var n = P.length, N = n + 3, M = [], i, j, r, c;
    for (i = 0; i < N; i++) M.push(new Array(N + 2).fill(0));
    for (i = 0; i < n; i++) {
      for (j = 0; j < n; j++) M[i][j] = U(P[i][0], P[i][1], P[j][0], P[j][1]) + (i === j ? 1e-4 : 0);
      M[i][n] = 1; M[i][n + 1] = P[i][0]; M[i][n + 2] = P[i][1];
      M[i][N] = P[i][2]; M[i][N + 1] = P[i][3];
    }
    for (j = 0; j < n; j++) { M[n][j] = 1; M[n + 1][j] = P[j][0]; M[n + 2][j] = P[j][1]; }
    for (i = 0; i < N; i++) {
      var p = i, t;
      for (r = i + 1; r < N; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
      t = M[i]; M[i] = M[p]; M[p] = t;
      for (r = i + 1; r < N; r++) {
        var f = M[r][i] / M[i][i];
        if (f) for (j = i; j < N + 2; j++) M[r][j] -= f * M[i][j];
      }
    }
    var W = [new Array(N), new Array(N)];
    for (c = 0; c < 2; c++) for (i = N - 1; i >= 0; i--) {
      var s = M[i][N + c];
      for (j = i + 1; j < N; j++) s -= M[i][j] * W[c][j];
      W[c][i] = s / M[i][i];
    }
    return function (x, y) {
      var out = [0, 0];
      for (var k = 0; k < 2; k++) {
        var v = W[k][n] + W[k][n + 1] * x + W[k][n + 2] * y;
        for (var q = 0; q < n; q++) v += W[k][q] * U(x, y, P[q][0], P[q][1]);
        out[k] = v;
      }
      return out;
    };
  })();

  var inCat = function (fx, fy) {
    var x = fx * PW, y = fy * PH, inside = false;
    for (var i = 0, j = CAT.length - 1; i < CAT.length; j = i++) {
      var a = CAT[i], b = CAT[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  };
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  // Photo A fractions in, photo B fractions out.
  var match = function (fx, fy) {
    var o = warp(fx * PW / PW, fy * PH / PW);
    return { x: clamp(o[0], 0.02, 0.98), y: clamp(o[1] * PW / PH, 0.02, 0.98) };
  };
  var nearest = function (fx, fy) {
    var best = null, d = 22 / PW;                   // within about 22 px of a named spot
    PAIRS.forEach(function (p) {
      if (!p[0]) return;
      var dist = Math.hypot(fx - p[1] / PW, (fy - p[2] / PH) * PH / PW);
      if (dist < d) { d = dist; best = p[0]; }
    });
    return best;
  };
  var spot = function (name) {
    for (var i = 0; i < PAIRS.length; i++) if (PAIRS[i][0] === name) return { x: PAIRS[i][1] / PW, y: PAIRS[i][2] / PH };
  };

  var stage = demo.querySelector('.stage');
  var photoA = demo.querySelector('[data-a]'), photoB = demo.querySelector('[data-b]');
  var ringA = demo.querySelector('[data-ring-a]'), ringB = demo.querySelector('[data-ring-b]');
  var part = demo.querySelector('[data-part]'), path = demo.querySelector('[data-link] path');
  var note = demo.querySelector('[data-mode-note]');

  var tgt = spot('left eye'), cur = { x: tgt.x, y: tgt.y }, b = match(cur.x, cur.y), bt = b, cell = { c: 0, r: 0 };
  var mode = 'soft', auto = !reduce.matches, tourAt = 0, nextHop = 0, last = 0, raf = 0, visible = true, resume = 0;

  var size = function () {
    [photoA, photoB].forEach(function (el) { el.style.setProperty('--w', el.offsetWidth + 'px'); el.style.setProperty('--h', el.offsetHeight + 'px'); });
  };
  var setMode = function (m) {
    mode = m;
    demo.dataset.mode = m;
    note.textContent = NOTES[m];
    demo.querySelectorAll('[data-mode]').forEach(function (btn) { btn.setAttribute('aria-pressed', String(btn.dataset.mode === m)); });
    wake();
  };

  var draw = function () {
    photoA.style.setProperty('--x', cur.x.toFixed(4)); photoA.style.setProperty('--y', cur.y.toFixed(4));
    photoB.style.setProperty('--bx', b.x.toFixed(4)); photoB.style.setProperty('--by', b.y.toFixed(4));
    photoB.style.setProperty('--cx', cell.c); photoB.style.setProperty('--cy', cell.r);
    var s = stage.getBoundingClientRect(), ra = ringA.getBoundingClientRect(), rb = ringB.getBoundingClientRect();
    var ax = ra.left + ra.width / 2 - s.left, ay = ra.top + ra.height / 2 - s.top;
    var bx = rb.left + rb.width / 2 - s.left, by = rb.top + rb.height / 2 - s.top;
    var lift = 36 + Math.abs(bx - ax) * 0.18, dx = (bx - ax) * 0.4;
    path.setAttribute('d', 'M' + ax.toFixed(1) + ' ' + ay.toFixed(1) + ' C' + (ax + dx).toFixed(1) + ' ' + (ay - lift).toFixed(1) + ' ' + (bx - dx).toFixed(1) + ' ' + (by - lift).toFixed(1) + ' ' + bx.toFixed(1) + ' ' + by.toFixed(1));
    var name = demo.dataset.on === 'true' ? nearest(cur.x, cur.y) : null;
    if (name) part.textContent = name;
    part.classList.toggle('show', !!name);
  };

  var frame = function (now) {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    var dt = last ? Math.min(64, now - last) : 16; last = now;
    if (auto && now > nextHop) { tgt = spot(TOUR[tourAt++ % TOUR.length]); nextHop = now + 1900; }
    var ease = function (k) { return reduce.matches ? 1 : 1 - Math.pow(1 - k, dt / 16.7); };
    var ka = ease(0.24);
    cur.x += (tgt.x - cur.x) * ka; cur.y += (tgt.y - cur.y) * ka;
    demo.dataset.on = String(inCat(cur.x, cur.y));
    var m = match(cur.x, cur.y);
    if (mode === 'hard') {
      cell.c = Math.min(COLS - 1, Math.floor(m.x * COLS)); cell.r = Math.min(ROWS - 1, Math.floor(m.y * ROWS));
      bt = { x: (cell.c + 0.5) / COLS, y: (cell.r + 0.5) / ROWS };
    } else bt = m;
    var kb = ease(mode === 'hard' ? 0.3 : 0.14);
    b = { x: b.x + (bt.x - b.x) * kb, y: b.y + (bt.y - b.y) * kb };
    draw();
    var moving = Math.abs(tgt.x - cur.x) + Math.abs(tgt.y - cur.y) + Math.abs(bt.x - b.x) + Math.abs(bt.y - b.y) > 0.0006;
    if (moving || auto) raf = requestAnimationFrame(frame); else last = 0;
  };
  var wake = function () { if (!raf) raf = requestAnimationFrame(frame); };

  var pause = function () { auto = false; clearTimeout(resume); };
  var later = function () { clearTimeout(resume); if (!reduce.matches) resume = setTimeout(function () { auto = true; nextHop = 0; wake(); }, 3500); };
  var aim = function (e) {
    pause();
    tgt = { x: clamp(e.offsetX / photoA.offsetWidth, 0, 1), y: clamp(e.offsetY / photoA.offsetHeight, 0, 1) };
    wake();
  };
  photoA.addEventListener('pointerenter', pause);
  photoA.addEventListener('pointermove', aim);
  photoA.addEventListener('pointerdown', aim);
  photoA.addEventListener('pointerleave', later);
  photoA.addEventListener('pointercancel', later);
  photoA.addEventListener('focus', pause);
  photoA.addEventListener('blur', later);
  photoA.addEventListener('keydown', function (e) {
    var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); pause();
    tgt = { x: clamp(tgt.x + d[0] * 0.04, 0, 1), y: clamp(tgt.y + d[1] * 0.04, 0, 1) };
    wake();
  });
  demo.querySelectorAll('[data-mode]').forEach(function (btn) { btn.addEventListener('click', function () { setMode(btn.dataset.mode); }); });

  if ('ResizeObserver' in window) new ResizeObserver(function () { size(); draw(); }).observe(photoA);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) wake(); }).observe(demo);
  document.addEventListener('visibilitychange', wake);
  reduce.addEventListener('change', function (e) { auto = !e.matches; if (auto) { nextHop = 0; wake(); } });

  size();
  setMode('soft');
  demo.dataset.on = 'true';
  draw();
  wake();
})();
