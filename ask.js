(function () {
  'use strict';
  const ASK = JSON.parse(document.getElementById('ask-data').textContent);
  const DATA = ASK.items;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (id) => document.getElementById(id);
  const page = $('page'), form = $('form'), q = $('q'), list = $('list'), meta = $('meta');
  const panel = $('panel'), ptitle = $('ptitle'), ptext = $('ptext'), near = $('near'), copyBtn = $('copy'), copyTxt = $('copytxt');

  const PROMPTS = ASK.prompts.length ? ASK.prompts : ['what is your best work?'];

  /* ---------- text helpers ---------- */
  const IRR = { built:'build', led:'lead', shipped:'ship', ships:'ship', shipping:'ship', ran:'run', running:'run', worked:'work' };
  const STOP = new Set(('a an the and or of to in on at for with by from is are was were be been am do did does done you your yours me my i we us it its this that these those what whats which who whom how why when where about tell show give list find any anything something someone some there their then than so as if not no yes can could would should will just also into over under out up one line lines build project projects work works working worked now currently current best result results thing things have has had having like want need needs looking look more most very much many get got make made').split(' '));
  function stem(w) {
    w = w.toLowerCase().replace(/^[^a-z0-9%]+|[^a-z0-9%]+$/g, '');
    if (IRR[w]) return IRR[w];
    if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
    else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
    else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    return w;
  }
  function words(s) { return (s.toLowerCase().match(/[a-z0-9%.+@#-]+/g) || []).map(stem).filter(Boolean); }

  const GROUPS = [
    'mobile app apps ios iphone android swift expo react native testflight',
    'rag retrieval embedding vector chatbot llm search semantic document',
    'llm llms agent agents multi-agent gpt prompt language',
    'research paper study benchmark experiment validation thesis',
    'vision computer image vit vits dinov2 dinov3 sam transformer correspondence backbone',
    'performance cpu memory leak rendering speed slow fast optimize',
    'lead leader team manager lead mentor',
    'drone navigation reliability jetson fault reinforcement',
    'ml machine learning model deep neural xgboost mlp train',
    'time tracking chrona track',
    'security attack mqtt iot embedded protect',
    'route routing optimization heuristic genetic annealing'
  ].map((g) => new Set(g.split(' ').map(stem)));

  /* ---------- index ---------- */
  const items = DATA.map((d, i) => {
    const title = d.title, sub = d.sub || '', text = d.text || '', facts = d.facts || '';
    return Object.assign({}, d, {
      i,
      tTitle: new Set(words(title)),
      tSub: new Set(words(sub)),
      tText: new Set(words(text + ' ' + facts)),
      tYear: d.year || ''
    });
  });
  const df = new Map();
  items.filter((it) => !it.ph).forEach((it) => {
    const all = new Set([...it.tTitle, ...it.tSub, ...it.tText]);
    all.forEach((t) => df.set(t, (df.get(t) || 0) + 1));
  });
  const idf = (t) => 1 + Math.log(items.length / (df.get(t) || 1)) * 0.5;

  const METRIC = /^(\d+(\.\d+)?(%|m|\+)|\d+\.\d+)$/i;

  function analyse(raw) {
    const text = raw.trim();
    const low = text.toLowerCase();
    if (!text) return { mode: 'empty' };
    if (/^paste (a|the|your)? ?job( description)?\.?$/.test(low)) return { mode: 'jd-hint' };
    const rawWords = words(text);
    const terms = [...new Set(rawWords.filter((t) => !STOP.has(t) && t.length > 1))];
    const intent = {
      result: /\b(best|result|results|impact|achievement|proud|number|numbers)\b/.test(low),
      now: /\b(now|currently|these days|lately|latest|today)\b/.test(low),
      research: /\b(research|paper|papers|publication)\b/.test(low)
    };
    const jd = text.length > 140 || /\n/.test(text);
    return { mode: 'search', terms, intent, jd };
  }

  function score(it, a) {
    let s = 0;
    const hits = new Set();
    const w = (t) => (a.jd ? idf(t) : 1) * (a.jd ? 0.5 : 1) + (a.jd ? 0 : 0);
    a.terms.forEach((t) => {
      const wt = a.jd ? idf(t) * 0.45 : 1;
      if (it.tTitle.has(t)) { s += 6 * wt; hits.add(t); }
      if (it.tSub.has(t)) { s += 3 * wt; hits.add(t); }
      if (it.tText.has(t)) { s += 1.6 * wt; hits.add(t); }
      GROUPS.forEach((g) => {
        if (!g.has(t)) return;
        let gs = 0;
        g.forEach((m) => {
          if (m === t) return;
          if (it.tTitle.has(m)) { gs += 2.4; hits.add(m); }
          else if (it.tSub.has(m)) { gs += 1.2; hits.add(m); }
          else if (it.tText.has(m)) { gs += 0.8; hits.add(m); }
        });
        s += Math.min(gs, 3.2) * wt;
      });
    });
    if (a.intent.result) {
      const nums = (it.text.match(/[\d.]+(%|M|\+)|\b\d+\.\d+\b/g) || []).length;
      s += Math.min(nums, 4) * 2.2;
    }
    if (a.intent.now) {
      if (/now/i.test(it.year)) s += 7;
      else if (/2026/.test(it.year)) s += 2.4;
      if (/testflight|in progress/i.test(it.text)) s += 2;
    }
    if (a.intent.research && it.kind === 'Research') s += 5;
    return { s, hits };
  }

  function search(raw) {
    const a = analyse(raw);
    if (a.mode !== 'search') return a;
    const scored = items.filter((it) => !it.ph).map((it) => Object.assign({ it }, score(it, a)));
    scored.sort((x, y) => y.s - x.s || y.it.order - x.it.order);
    const top = scored[0].s;
    const cap = a.intent.research ? 6 : 5;
    const floor = a.terms.length ? 2.5 : 1.5;
    if (top < floor) {
      const near = scored[0].s > 0.5 ? scored[0] : null;
      return { mode: 'none', near, a };
    }
    const keep = scored.filter((x) => x.s >= Math.max(floor, top * 0.28)).slice(0, cap);
    return { mode: 'results', keep, top, a };
  }

  /* ---------- highlighting ---------- */
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function highlight(text, hitStems, a) {
    const parts = text.match(/[A-Za-z0-9%.+@#'-]+|[^A-Za-z0-9%.+@#'-]+/g) || [];
    const flag = parts.map((p) => {
      if (!/[A-Za-z0-9]/.test(p)) return null;
      const st = stem(p);
      if (a && a.intent && a.intent.result && METRIC.test(p.replace(/[.,;]+$/, ''))) return true;
      if (a && a.terms && a.terms.includes(st)) return true;
      if (hitStems.has(st) && !STOP.has(st)) return true;
      return false;
    });
    // bridge single small words between two hits
    for (let i = 0; i < parts.length; i++) {
      if (flag[i] !== false) continue;
      const stopish = STOP.has(stem(parts[i])) || parts[i].length < 4;
      if (!stopish) continue;
      let l = i - 1; while (l >= 0 && flag[l] === null && !/\S/.test(parts[l])) l--;
      let r = i + 1; while (r < parts.length && flag[r] === null && !/\S/.test(parts[r])) r++;
      if (l >= 0 && r < parts.length && flag[l] === true && flag[r] === true) flag[i] = 'bridge';
    }
    let out = '', open = false, idx = 0;
    parts.forEach((p, i) => {
      const f = flag[i];
      const inside = f === true || f === 'bridge';
      if (!inside && f === null && open) {
        // whitespace: keep open only if next non-space is a hit
        let r = i + 1; while (r < parts.length && flag[r] === null) r++;
        const next = r < parts.length ? flag[r] : false;
        if (next === true || next === 'bridge') { out += esc(p); return; }
      }
      if (inside && !open) { out += '<mark style="--i:' + (idx++) + '">'; open = true; }
      if (!inside && open) { out += '</mark>'; open = false; }
      out += esc(p);
    });
    if (open) out += '</mark>';
    return out;
  }

  let hover = null, openCard = null;
  function toggleCard(li) {
    const was = li.classList.contains('open');
    items.forEach((x) => { x.el.classList.remove('open'); const h = x.el.querySelector('.head'); if (h) h.setAttribute('aria-expanded', 'false'); });
    openCard = null;
    if (!was) { li.classList.add('open'); li.querySelector('.head').setAttribute('aria-expanded', 'true'); openCard = li; }
  }
  /* ---------- build cards ---------- */
  items.forEach((it) => {
    const li = document.createElement('li');
    li.className = 'card'; li.dataset.i = it.i;
    li.innerHTML = '<span class="line" aria-hidden="true"></span><p class="year"></p><div class="body"><h2><button class="head" type="button" aria-expanded="true" tabindex="-1"><span class="tt"></span><span class="tog" aria-hidden="true"></span></button></h2><p class="sub"></p><div class="more"><div><p class="txt"></p></div></div></div>';
    if (!it.text) li.classList.add('nodetail');
    li.querySelector('.year').textContent = it.year;
    li.querySelector('.tt').textContent = it.title;
    li.querySelector('.sub').textContent = it.sub;
    if (!it.sub) li.querySelector('.sub').hidden = true;
    if (it.href) li.querySelector('h2').innerHTML = '<a href="' + it.href + '" target="_blank" rel="noopener">' + esc(it.title) + '</a>';
    if (!it.year) li.querySelector('.year').textContent = '';
    li.querySelector('.txt').innerHTML = esc(it.text);
    if (it.study) li.querySelector('.more > div').insertAdjacentHTML('beforeend', '<a class="study" href="' + esc(it.study) + '">Case study \u2192</a>');
    if (!it.text) li.querySelector('.txt').hidden = true;
    const head = li.querySelector('.head');
    if (head) {
      head.addEventListener('click', () => { if (li.classList.contains('gen') && !li.classList.contains('nodetail')) toggleCard(li); });
      li.addEventListener('pointerenter', () => { if (li.classList.contains('gen')) hover = { el: head, kind: 'row' }; });
      li.addEventListener('pointerleave', () => { if (hover && hover.el === head) hover = null; });
    }
    list.appendChild(li);
    it.el = li;
  });

  /* ---------- state machine ---------- */
  let seq = 0, current = null;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function setMeta(t) { meta.textContent = t; }

  function showPanel(title, text, withCopy) {
    ptitle.textContent = title; ptext.textContent = text; copyBtn.hidden = !withCopy;
    panel.classList.remove('on'); void panel.offsetWidth; panel.classList.add('on');
  }
  function hidePanel() { panel.classList.remove('on'); near.classList.remove('on'); list.classList.remove('near'); form.classList.remove('jd'); }

  const cats = $('cats'), cathead = $('cathead'), cattitle = $('cattitle');
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const CATS = [
    { id: 'experience', label: 'Professional experience', type: 'story', f: (it) => it.kind === 'Role' },
    { id: 'education', label: 'Education', type: 'story', f: (it) => it.kind === 'Education' },
    ...ASK.types.map((t) => ({ id: slug(t), label: t, type: 'map', f: (it) => it.kind === t })),
    { id: 'certificates', label: 'Certificates', type: 'story', f: (it) => it.kind === 'Certificate' },
    { id: 'languages', label: 'Languages', type: 'story', f: (it) => it.kind === 'Language' },
    { id: 'contact', label: 'Contact', type: 'story', f: (it) => it.kind === 'Link' }
  ].map((c) => Object.assign(c, { items: items.filter(c.f).sort((x, y) => y.order - x.order) })).filter((c) => c.items.length);
  CATS.forEach((c, i) => {
    const real = c.items.length;
    const a = document.createElement('a');
    a.className = 'cat'; a.href = '#' + c.id; a.style.setProperty('--i', i);
    a.innerHTML = '<span class="l"></span><sup class="c"></sup>';
    a.querySelector('.l').textContent = c.label;
    a.querySelector('.c').textContent = real;
    a.addEventListener('click', (e) => { e.preventDefault(); openCat(c.id); });
    cats.appendChild(a);
  });
  function openCat(id) {
    const c = CATS.find((x) => x.id === id); if (!c) return;
    clearTimeout(deb); q.value = ''; autosize(); updateTab();
    try { if (location.hash !== '#' + id) location.hash = id; } catch (e) {}
    apply('', { cat: c });
  }
  $('back').addEventListener('click', () => { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { try { location.hash = ''; } catch (e2) {} } apply(''); });
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1), c = CATS.find((x) => x.id === id);
    if (c && !(current && current.mode === 'category' && current.cat === c)) apply('', { cat: c });
    else if (!c && current && current.mode === 'category') apply('');
  });

  /* ---------- category views: story and map ---------- */
  const view = $('view'), prose = $('prose'), map = $('map'), trail = $('trail'), axis = $('axis'), detail = $('detail');
  const dh = $('dh'), dm = $('dm'), dt = $('dt');
  const T = (t) => ({ t });
  const STORY = {};
  Object.keys(ASK.stories || {}).forEach((k) => {
    STORY[k] = String(ASK.stories[k]).split(/\[\[(.+?)\]\]/).map((p, i) => (i % 2 ? T(p) : p)).filter(Boolean);
  });
  // A category with no written story still gets a quiet line of names.
  CATS.forEach((c) => {
    if (c.type !== 'story' || STORY[c.id]) return;
    STORY[c.id] = [];
    c.items.forEach((it, n) => { if (n) STORY[c.id].push(' · '); STORY[c.id].push(T(it.title)); });
  });
  const byTitle = (t) => items.find((it) => it.title === t);
  let actBtn = null;
  function showDetail(it, btn) {
    if (actBtn) actBtn.classList.remove('act');
    actBtn = btn; if (btn) btn.classList.add('act');
    dh.textContent = it.title;
    dm.textContent = [it.year, it.sub].filter(Boolean).join(' · ');
    if (it.href) dt.innerHTML = '<a href="' + it.href + '" target="_blank" rel="noopener">' + esc(it.sub) + '</a>';
    else if (/@/.test(it.sub) && it.kind === 'Link') dt.textContent = 'Write to ' + it.sub;
    else dt.textContent = it.text || '';
    if (it.kind === 'Link') dm.textContent = '';
    if (it.study) { dt.appendChild(document.createElement('br')); const a = document.createElement('a'); a.className = 'study'; a.href = it.study; a.textContent = 'Case study \u2192'; dt.appendChild(a); }
    detail.classList.remove('swap'); void detail.offsetWidth; detail.classList.add('swap');
  }
  function renderView(cat) {
    view.className = 'view ' + (cat.type === 'map' ? 'map-on' : 'story');
    prose.textContent = ''; map.querySelectorAll('.node,.axis span').forEach((n) => n.remove());
    trail.setAttribute('points', ''); actBtn = null;
    let firstShow = null; let armed = false; setTimeout(() => { armed = true; }, 1000);
    if (cat.type === 'story') {
      STORY[cat.id].forEach((part) => {
        if (typeof part === 'string') { prose.appendChild(document.createTextNode(part)); return; }
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tok';
        if (part.ph) { b.classList.add('ph'); b.textContent = '[' + part.ph + ']'; b.tabIndex = -1; prose.appendChild(b); return; }
        const it = byTitle(part.t);
        if (!it) { prose.appendChild(document.createTextNode(part.t)); return; }
        b.textContent = it.title === 'Email' ? 'email' : it.title;
        const go = () => showDetail(it, b);
        b.addEventListener('pointerenter', () => { if (armed) go(); }); b.addEventListener('focus', go); b.addEventListener('click', go);
        prose.appendChild(b);
        if (!firstShow || (it.order || 0) >= (firstShow.it.order || 0)) firstShow = { it, b };
      });
    } else {
      const years = new Set(), pts = [];
      const starts = cat.items.map((it) => it.start), y0 = Math.min.apply(null, starts), y1 = Math.max.apply(null, starts);
      const xOf = (y) => (y1 === y0 ? 48 : 8 + (y - y0) / (y1 - y0) * 80);
      const tl = cat.items.slice().sort((a, b) => (a.start - b.start) || (a.order - b.order) || a.title.localeCompare(b.title));
      const yc = {};
      cat.items.forEach((it, i) => {
        const r = tl.indexOf(it), n = tl.length;
        const x = Math.min(88, xOf(it.start) + (yc[it.start] = (yc[it.start] === undefined ? 0 : yc[it.start] + 1)) * 0);
        const y = n > 1 ? 14 + r * (68 / (n - 1)) : 40;
        years.add(it.start); pts.push([x, y]);
        const b = document.createElement('button'); b.type = 'button'; b.className = 'node' + (x > 60 ? ' flip' : '');
        b.style.top = y + '%'; b.style[x > 60 ? 'right' : 'left'] = (x > 60 ? (100 - x) : x) + '%'; b.style.setProperty('--i', i);
        b.innerHTML = '<span class="d"></span><span class="nl"></span>'; b.querySelector('.nl').textContent = it.title;
        const go = () => showDetail(it, b);
        b.addEventListener('pointerenter', () => { if (armed) go(); }); b.addEventListener('focus', go); b.addEventListener('click', go);
        map.appendChild(b);
        if (!firstShow || it.order > firstShow.it.order) firstShow = { it, b };
      });
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      [...years].sort().forEach((y) => { const sp = document.createElement('span'); sp.textContent = y; sp.style.left = xOf(y) + '%'; axis.appendChild(sp); });
    }
    if (firstShow) showDetail(firstShow.it, firstShow.b);
    else { dh.textContent = ''; dm.textContent = ''; dt.textContent = ''; }
    view.classList.add('on');
  }

  async function apply(raw, opts) {
    const my = ++seq;
    const r = opts && opts.cat ? { mode: 'category', cat: opts.cat } : search(raw);
    const visible = items.filter((it) => it.el.classList.contains('on'));
    const general = r.mode === 'empty' || r.mode === 'none';
    const nextIds = r.mode === 'results' ? r.keep.map((x) => x.it.i) : [];

    page.classList.toggle('searching', r.mode !== 'empty');
    setBg(r.mode === 'results' ? 'focus' : r.mode === 'none' ? 'none' : 'idle');
    if (r.mode !== 'empty' && r.mode !== 'category') ripple();
    if (r.mode === 'results' || r.mode === 'none' || r.mode === 'jd-hint') { form.classList.remove('busy'); void form.offsetWidth; form.classList.add('busy'); }

    const leaving = visible.filter((it) => !nextIds.includes(it.i) || (r.mode === 'category') !== it.el.classList.contains('gen'));
    leaving.forEach((it) => it.el.classList.add('leaving'));
    panel.classList.remove('on'); cats.classList.remove('on'); cathead.classList.remove('on'); view.classList.remove('on');
    if ((leaving.length || current) && !reduce.matches) await sleep(230);
    if (my !== seq) return;

    const first = new Map();
    visible.forEach((it) => { if (nextIds.includes(it.i) && !leaving.includes(it)) first.set(it.i, it.el.getBoundingClientRect().top); });

    form.classList.toggle('jd', r.mode === 'jd-hint');
    items.forEach((it) => {
      it.el.classList.remove('leaving');
      if (!nextIds.includes(it.i) || leaving.includes(it)) it.el.classList.remove('on', 'show', 'enter', 'lead', 'gen');
    });

    if (r.mode === 'results') {
      const n = r.keep.length;
      setMeta(n + (n === 1 ? ' match' : ' matches') + (r.a.jd ? ', ranked against your description' : ''));
      r.keep.forEach((x, rank) => {
        const it = x.it, el = it.el;
        const wasOn = el.classList.contains('on');
        el.style.order = rank;
        el.classList.toggle('lead', rank === 0);
        el.classList.add('on');
        if (it.text) el.querySelector('.txt').innerHTML = highlight(it.text, x.hits, r.a);
        el.querySelector('.line').style.width = Math.max(18, Math.round((x.s / r.top) * 92)) + '%';
        if (!wasOn) {
          el.style.setProperty('--d', (rank * 0.09) + 's');
          el.classList.add('enter');
          requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('show')));
        } else { el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
      });
    } else if (r.mode === 'category') {
      setMeta('');
      cattitle.textContent = r.cat.label;
      cathead.classList.add('on');
      renderView(r.cat);
    } else if (general) {
      const none = r.mode === 'none';
      setMeta('');
      let d = none ? 0.35 : 0;
      if (none) showPanel("That isn't on my site yet.", "Here is the general version instead. Or ask me directly and I will tell you.", true);
      cats.style.setProperty('--d', (d + 0.2) + 's'); cats.classList.add('on');
    } else if (r.mode === 'jd-hint') {
      setMeta(''); q.value = ''; autosize();
      showPanel('Paste the job description.', 'Drop the whole thing into the box above. I will match every line of it against my work.', false);
    }

    items.forEach((it) => {
      const hd = it.el.querySelector('.head'), g = it.el.classList.contains('gen');
      if (!hd) { if (!g) it.el.classList.remove('open'); return; }
      hd.tabIndex = g && !it.el.classList.contains('nodetail') ? 0 : -1;
      hd.setAttribute('aria-expanded', g ? String(it.el.classList.contains('open')) : 'true');
      if (!g) it.el.classList.remove('open');
    });
    if (!reduce.matches) {
      items.forEach((it) => {
        if (!first.has(it.i) || !it.el.classList.contains('on')) return;
        const dy = first.get(it.i) - it.el.getBoundingClientRect().top;
        if (Math.abs(dy) < 2) return;
        it.el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' });
      });
    }
    current = r;
  }

  /* ---------- input ---------- */
  function autosize() { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, window.innerHeight * 0.42) + 'px'; }
  let deb = null;
  q.addEventListener('input', () => {
    autosize(); updateTab();
    clearTimeout(deb);
    deb = setTimeout(() => apply(q.value), q.value.length > 140 ? 450 : 260);
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); clearTimeout(deb); apply(q.value || PROMPTS[pi]); if (!q.value) { q.value = PROMPTS[pi]; autosize(); updateTab(); } }
    if (e.key === 'Tab' && !e.shiftKey && !q.value) { e.preventDefault(); take(); }
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(deb); if (!q.value) { q.value = PROMPTS[pi]; autosize(); } updateTab(); apply(q.value); });
  function take() { q.value = PROMPTS[pi]; autosize(); updateTab(); clearTimeout(deb); apply(q.value); }
  function updateTab() { form.classList.toggle('can-tab', !q.value && document.activeElement === q); }
  q.addEventListener('focus', updateTab); q.addEventListener('blur', updateTab);

  copyBtn.addEventListener('click', () => {
    const done = () => { copyTxt.textContent = 'Copied'; setTimeout(() => { copyTxt.textContent = 'Copy ' + ASK.email; }, 1800); };
    try { navigator.clipboard.writeText(ASK.email).then(done, () => { copyTxt.textContent = ASK.email; }); } catch (e) { copyTxt.textContent = ASK.email; }
  });


  /* ---------- background: an embedding map that reacts to the question ---------- */
  const bg = $('bg'), cx = bg.getContext('2d');
  let W = 0, H = 0, DPR = 1, P = [], mx = -9999, my = -9999, last = performance.now();
  const cur = { f: 0, s: 0 }, tgt = { f: 0, s: 0 };
  let baseF = 0; const fc = { x: 0, y: 0, k: 1 }, fcT = { x: 0, y: 0, k: 1 }; let fcInit = false;
  let wave = null;
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gauss(r) { return (r() + r() + r() + r() - 2) / 2; }
  function initBg() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    bg.width = Math.round(W * DPR); bg.height = Math.round(H * DPR);
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const r = rng(7), n = Math.round(Math.min(900, Math.max(280, W * H / 2300)));
    const K = 8, m = Math.min(W, H), cl = [];
    for (let k = 0; k < K; k++) cl.push({ x: W * (0.08 + r() * 0.84), y: H * (0.1 + r() * 0.8), s: m * (0.06 + r() * 0.08) });
    P = [];
    for (let i = 0; i < n; i++) {
      const c = cl[(r() * K) | 0];
      const a = r() * 6.2832, rad = Math.sqrt(r()) * m * 0.3;
      P.push({
        hx: c.x + gauss(r) * c.s * 2.2, hy: c.y + gauss(r) * c.s * 2.2,
        ox: Math.cos(a) * rad * 1.2 + gauss(r) * 18, oy: Math.sin(a) * rad * 0.9 + gauss(r) * 18,
        x: 0, y: 0, ph: r() * 6.28, sp: 0.15 + r() * 0.3, amp: 8 + r() * 22,
        sz: 0.7 + r() * 1.5, al: 0.25 + r() * 0.55, hot: r()
      });
      P[i].x = P[i].hx; P[i].y = P[i].hy;
    }
  }
  function setBg(mode) {
    baseF = mode === 'focus' ? 1 : 0;
    tgt.s = mode === 'none' ? 1 : 0;
  }
  function ripple() {
    const b = q.getBoundingClientRect();
    wave = { t: performance.now(), x: Math.min(W - 40, b.left + 60), y: b.top + b.height / 2 };
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const k1 = 1 - Math.exp(-dt * 1.6);
    let act = hover || (openCard && openCard.classList.contains('open') && openCard.classList.contains('on') ? { el: openCard.querySelector('.head'), kind: 'row' } : null);
    fcT.x = W * 0.72; fcT.y = H * 0.5; fcT.k = 1;
    if (act && act.el.isConnected) {
      const rc = act.el.getBoundingClientRect();
      if (rc.width) {
        if (act.kind === 'word') { fcT.x = rc.left + rc.width / 2; fcT.y = rc.top + rc.height / 2; fcT.k = 0.4; }
        else { fcT.x = W * 0.78; fcT.y = Math.max(80, Math.min(H - 80, rc.top + rc.height / 2)); fcT.k = 0.8; }
      }
    }
    tgt.f = Math.max(baseF, act && act.kind === 'word' ? 0.9 : 0);
    if (!fcInit) { fc.x = fcT.x; fc.y = fcT.y; fc.k = fcT.k; fcInit = true; }
    const k3 = 1 - Math.exp(-dt * 3.2);
    fc.x += (fcT.x - fc.x) * k3; fc.y += (fcT.y - fc.y) * k3; fc.k += (fcT.k - fc.k) * k3;
    cur.f += (tgt.f - cur.f) * k1; cur.s += (tgt.s - cur.s) * k1;
    cx.clearRect(0, 0, W, H);
    const t = now / 1000, f = cur.f, s = cur.s;
    const wr = wave ? (now - wave.t) / 1000 : 9, wrad = wr * 900, wfade = Math.max(0, 1 - wr / 1.7);
    const near = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const bx = p.hx + (fc.x + p.ox * fc.k - p.hx) * f, by = p.hy + (fc.y + p.oy * fc.k - p.hy) * f;
      const amp = p.amp * (1 - 0.55 * f);
      let tx = bx + Math.sin(t * p.sp + p.ph) * amp, ty = by + Math.cos(t * p.sp * 0.9 + p.ph * 1.3) * amp;
      if (s > 0) { tx += (p.hx - W / 2) * 0.55 * s; ty += (p.hy - H / 2) * 0.55 * s; }
      const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
      if (d2 < 19600) { const d = Math.sqrt(d2) || 1, push = Math.pow(1 - d / 140, 2) * 46; tx += dx / d * push; ty += dy / d * push; if (d < 150) near.push({ p, d }); }
      const k2 = 1 - Math.exp(-dt * 3.2);
      p.x += (tx - p.x) * k2; p.y += (ty - p.y) * k2;
      let boost = 0;
      if (wfade > 0) { const wd = Math.abs(Math.hypot(p.x - wave.x, p.y - wave.y) - wrad); if (wd < 70) boost = (1 - wd / 70) * wfade; }
      const red = Math.min(1, f * (0.55 + 0.45 * p.hot) + boost * 0.9);
      const calm = 0.4 + 0.6 * f;
      const a = Math.min(1, (p.al * calm * (1 - 0.65 * s) + 0.1 * f) + boost * 0.8);
      const r = p.sz * (1 + 0.5 * f) + boost * 2.2;
      cx.fillStyle = 'rgba(' + Math.round(242 + (227 - 242) * red) + ',' + Math.round(237 + (17 - 237) * red) + ',' + Math.round(229 + (42 - 229) * red) + ',' + (a * 0.85).toFixed(3) + ')';
      cx.beginPath(); cx.arc(p.x, p.y, r, 0, 6.2832); cx.fill();
    }
    if (near.length && mx > -999) {
      near.sort((a, b) => a.d - b.d);
      cx.lineWidth = 1;
      for (let i = 0; i < Math.min(7, near.length); i++) {
        const o = near[i]; cx.strokeStyle = 'rgba(227,17,42,' + (0.55 * (1 - o.d / 150)).toFixed(3) + ')';
        cx.beginPath(); cx.moveTo(mx, my); cx.lineTo(o.p.x, o.p.y); cx.stroke();
      }
    }
    if (wave && wr > 1.8) wave = null;
    if (running) requestAnimationFrame(frame);
  }
  let running = !reduce.matches;
  initBg();
  window.addEventListener('resize', () => { initBg(); if (!running) frame(performance.now()); });
  window.addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
  window.addEventListener('pointerleave', () => { mx = my = -9999; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else if (!reduce.matches && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); } });
  if (running) requestAnimationFrame(frame); else frame(performance.now());

  /* ---------- typing placeholder ---------- */
  let pi = 0, pl = 0, phase = 'type', hold = 0, timer = null;
  function tick() {
    if (q.value) { q.placeholder = ''; timer = setTimeout(tick, 400); return; }
    const full = PROMPTS[pi];
    let delay = 58;
    if (phase === 'type') { pl++; if (pl >= full.length) { pl = full.length; phase = 'hold'; hold = 0; } delay = 52 + Math.random() * 40; }
    else if (phase === 'hold') { hold++; delay = 110; if (hold > 20) phase = 'del'; }
    else { pl -= 2; delay = 22; if (pl <= 0) { pl = 0; phase = 'type'; pi = (pi + 1) % PROMPTS.length; delay = 320; } }
    q.placeholder = full.slice(0, pl) + (phase === 'hold' && hold % 8 > 4 ? '' : '\u258F');
    timer = setTimeout(tick, delay);
  }
  function startPlaceholder() {
    clearTimeout(timer);
    if (reduce.matches) { q.placeholder = PROMPTS[pi]; timer = setTimeout(() => { pi = (pi + 1) % PROMPTS.length; startPlaceholder(); }, 3500); return; }
    timer = setTimeout(tick, 1500);
  }
  startPlaceholder();
  setTimeout(() => { if (!q.value) apply(''); }, reduce.matches ? 0 : 1500);
  if (reduce.addEventListener) reduce.addEventListener('change', () => { pl = 0; phase = 'type'; startPlaceholder(); });

  /* hot-reload friendly */
})();