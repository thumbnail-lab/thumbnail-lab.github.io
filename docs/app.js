(async function () {
  const D = window.THUMB_DATA || await (await fetch('data.json')).json();
  const $ = s => document.querySelector(s);
  const css = x => getComputedStyle(document.documentElement).getPropertyValue(x).trim();
  const KIND_COL = { stylized: css('--series-1'), platform: css('--series-2'), baseline: css('--series-3'), scene: css('--scene') };
  const KIND_NAME = { stylized: 'Stylized rule (paper)', platform: 'YouTube suggestion', baseline: 'Creator / random', scene: 'Scene frame' };
  const MLONG = { P: 'Predicted click probability', T: 'Expected watchtime', J: 'Joint performance' };
  const MSHORT = { P: 'clicks', T: 'watchtime', J: 'joint performance' };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // Frame timestamps truncate rather than round. Fast-cut videos sample two scenes less than a
  // second apart; rounding made both land on the same m:ss and look like a repeated frame
  // (Ha Long Bay had four such pairs). Truncating separates every pair in every video, and it
  // reads correctly anyway: a frame 50.7 s in is at 0:50. mmss (rounding) still formats durations.
  const tsec = c => { const s = Math.max(0, Math.floor(c.t)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const pct = x => Math.round(x * 100) + '%';
  const pct1 = x => (x * 100).toFixed(1) + '%';
  const COMING_SOON = 0;  // number of "coming soon" placeholder cards after the built videos
  const COLAB_URL = 'https://colab.research.google.com/drive/1eg4w2DcFkeff9x0h6D1rn6myyuTpWh-g';  // Colab notebook for running the pipeline on your own video; card shows "coming soon" while empty

  D.videos.forEach(vd => {
    vd.nTiles = Math.max(...vd.cands.map(c => c.tile)) + 1;
    vd.byK = Object.fromEntries(vd.cands.map(c => [c.k, c]));
    vd.idx = Object.fromEntries(vd.cands.map((c, i) => [c.k, i]));
    vd.actual = vd.cands.find(c => c.key === 'actual_frame');
    vd.yt = vd.cands.find(c => c.key === 'middle_thumbnail_frame');
    vd.sceneCands = vd.cands.filter(c => c.kind === 'scene' && !c.dark);  // near-black frames excluded
    // Frames shown in the sequence strip. Usually the scene candidates; seq_extra adds a frame for a
    // caption region the scene detector merged away (Safari's sunset, hidden by a cross-dissolve).
    // Deliberately a separate list: sceneCands drives the scene count and the best-frame search.
    vd.stripCands = vd.sceneCands.concat((vd.seq_extra || []).map(k => vd.byK[k]).filter(Boolean));
  });

  let v = null, sel = null, w = 1;

  // ---------- objective: mean over viewers of P^a * T^b; w=1 clicks, w=.5 joint (P*T), w=0 watchtime ----------
  // Slider objective: weighted geometric mean of the viewer-averaged metrics, P^w * T^(1-w), i.e. maximize
  // w*log(P) + (1-w)*log(T): a 1% gain in clicks counts w/(1-w) times a 1% gain in watchtime.
  // w = 1: click probability; w = 0: watchtime; w = 0.5: joint performance (P x T, the paper's measure, used exactly).
  const scoreAt = (c, ww) => ww === 1 ? c.P : ww === 0 ? c.T : Math.abs(ww - 0.5) < 1e-9 ? c.J : Math.exp(ww * Math.log(c.P) + (1 - ww) * Math.log(c.T));
  const score = c => scoreAt(c, w);
  const pickAt = ww => v.sceneCands.reduce((b, c) => (scoreAt(c, ww) > scoreAt(b, ww) ? c : b), v.sceneCands[0]);
  const PRESET_M = ww => ww === 1 ? 'P' : ww === 0 ? 'T' : Math.abs(ww - 0.5) < 1e-9 ? 'J' : null;
  const pick = () => { const m = PRESET_M(w); return m && v.best && v.best[m] != null ? v.byK[v.best[m]] : pickAt(w); };
  const goalName = () => w === 1 ? 'clicks' : w === 0 ? 'watchtime' : w === 0.5 ? 'joint performance' : w > 0.5 ? 'clicks, with some weight on watchtime' : 'watchtime, with some weight on clicks';

  function sprite(node, url, idx, cols, n) {
    const rows = Math.ceil(n / cols), c = idx % cols, r = Math.floor(idx / cols);
    node.style.backgroundImage = `url(${url})`;
    node.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
    node.style.backgroundPosition = `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`;
  }
  const candBg = (node, c, vd = v) => sprite(node, `img/${vd.fb}_cands.jpg`, c.tile, vd.cand_cols, vd.nTiles);
    const sceneOf = t => v.scenes.find(s => t >= s.start - 1e-6 && t < s.end + 1e-6) || v.scenes[v.scenes.length - 1];
  // desc === '' means build_site.py's DESC_SUPPRESS deliberately blanked it because the scene
  // description does not match the frame shown; '' must stay empty rather than fall back.
  const descOf = c => (c.desc === '' ? '' : (c.desc || sceneOf(c.t).desc || ''));
  const shortDesc = s => { s = s.split(/,|\. /)[0].replace(/\.$/, ''); return s.charAt(0).toLowerCase() + s.slice(1); };

  // Deltas are computed from the rounded values the page actually prints, not from the raw
  // predictions, so the arithmetic on screen is self-consistent: 32.4% - 29.1% reads +3.3 pp.
  const r2 = x => Number(x.toFixed(2));              // as printed for watchtime / joint
  const r1p = x => Number((x * 100).toFixed(1));     // as printed for click probability
  function rel(a, b) { const r = r2(a) / r2(b) - 1; if (Math.abs(r) < 0.005) return '<span class="d flat">0%</span>'; return `<span class="d ${r > 0 ? 'up' : 'down'}">${r > 0 ? '+' : '−'}${Math.abs(r * 100).toFixed(0)}%</span>`; }
  function diff(a, b) { const d = r2(a) - r2(b); const cls = d > 0.005 ? 'up' : d < -0.005 ? 'down' : 'flat'; return `<span class="d ${cls}">${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}</span>`; }
  // Click probability is a probability, so its change is shown in percentage points; joint
  // performance is an index, so its change is shown as a relative percentage.
  function pp(a, b) { const d = r1p(a) - r1p(b); const cls = d > 0.05 ? 'up' : d < -0.05 ? 'down' : 'flat'; return `<span class="d ${cls}">${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pp</span>`; }
  const show = {
    P: (x, r) => ({ v: pct1(x.P), x: '', d: r ? pp(x.P, r.P) : '' }),
    T: (x, r) => ({ v: x.T.toFixed(2), x: 'periods watched', d: r ? diff(x.T, r.T) : '' }),
    J: (x, r) => ({ v: x.J.toFixed(2), x: '', d: r ? rel(x.J, r.J) : '' }),
  };
  const metricBlock = (x, r) => ['P', 'T', 'J'].map(m => { const s = show[m](x, r);
    return `<div class="metric"><div class="k">${MLONG[m]}</div><div><span class="v">${s.v}</span>${s.d}</div>${s.x ? `<div class="x">${s.x}</div>` : ''}</div>`; }).join('');
  const inspect = c => select(c);

  // ---------- 1. picker ----------
  D.videos.forEach((vd, i) => {
    const b = document.createElement('button');
    b.className = 'pick'; b.setAttribute('role', 'radio');
    b.innerHTML = `<div class="thumb"><span class="ts">${mmss(vd.dur)}</span></div>
      <div><div class="t">${esc(vd.title)}</div></div>`;
    { const th = b.querySelector('.thumb');   // card image: the frame that maximizes joint performance, full resolution
      th.style.backgroundImage = `url(img/${vd.fb}_cover.jpg?t=${vd.cover_t})`; th.style.backgroundSize = 'cover'; th.style.backgroundPosition = 'center'; }
    b.onclick = () => setVideo(i, true);
    $('#picker').appendChild(b);
  });
  for (let i = 0; i < COMING_SOON; i++) {
    const d = document.createElement('div'); d.className = 'pick soon'; d.setAttribute('aria-disabled', 'true');
    d.innerHTML = `<div class="thumb">Coming soon</div><div><div class="cap">Video ${D.videos.length + i + 1}</div><div class="t">Another video from the experiment</div><div class="m">Not built yet</div></div>`;
    $('#picker').appendChild(d);
  }

  (function uploadBanner() {
    const el = $('#upload'); if (!el) return;
    const go = el.querySelector('.go');
    if (COLAB_URL) { go.href = COLAB_URL; go.target = '_blank'; go.rel = 'noopener'; go.textContent = 'Open in Google Colab ↗'; }
    else { go.classList.add('off'); go.textContent = 'Colab notebook coming soon'; }
  })();

  const pk = $('#picker'), stepW = () => (pk.querySelector('.pick')?.offsetWidth || 250) + 16;
  $('#pl').onclick = () => pk.scrollBy({ left: -stepW() * 2, behavior: 'smooth' });
  $('#pr').onclick = () => pk.scrollBy({ left: stepW() * 2, behavior: 'smooth' });
  const navState = () => { $('#pl').style.visibility = pk.scrollLeft > 4 ? 'visible' : 'hidden'; $('#pr').style.visibility = pk.scrollLeft + pk.clientWidth < pk.scrollWidth - 4 ? 'visible' : 'hidden'; };
  pk.addEventListener('scroll', navState); window.addEventListener('resize', navState); setTimeout(navState, 0);

  function setVideo(i, scroll) {
    v = D.videos[i]; drawStrip();
    document.querySelectorAll('.pick:not(.soon)').forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-checked', j === i); });
    document.body.classList.add('chosen');
    history.replaceState(null, '', '#v=' + (i + 1));
    $('#optNote').textContent = `${v.title}: the model considers one frame from each of the video’s scenes and predicts how each would perform as the thumbnail. Choose an objective.`;
    update(); select(v.actual);
    if (scroll) $('#optimize').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function select(c) {
    sel = c;
    document.querySelectorAll('.vcard').forEach(m => m.classList.toggle('sel', +m.dataset.k === c.k));
  }

  // ---------- 2. objective ----------
  const PRESETS = [['P', 1, 'Optimize for clicks'], ['T', 0, 'Optimize for watchtime'], ['J', 0.5, 'Optimize for joint performance']];
  $('#objSeg').innerHTML = PRESETS.map(([m, x, lab]) => `<button data-w="${x}">${lab}</button>`).join('');
  $('#objSeg').onclick = e => { const x = e.target.dataset.w; if (x != null) { w = +x; update(); } };

  function update() {
    document.querySelectorAll('#objSeg button').forEach(b => b.classList.toggle('on', +b.dataset.w === w));
    $('#wNote').innerHTML = w === 1 ? 'The model scores each frame by <b>click probability</b>: the chance a viewer clicks the video.'
      : w === 0 ? 'The model scores each frame by <b>watchtime</b>: how long a viewer who clicks keeps watching, in periods of 10% of the video.'
      : 'The model scores each frame by <b>joint performance</b>: the expected watchtime weighted by the probability of clicking.<br>It is computed for each viewer and then averaged.';
    const best = pick();
    drawVerdict(best); if (sel) select(sel);
  }

  // ---------- frame sequence of the chosen video (stands in for the video itself) ----------
  function drawStrip() {
    const frames = [...v.stripCands].sort((a, b) => a.t - b.t);  // near-black frames excluded
    $('#seqTitle').textContent = `${v.title}: a sequence of sampled frames`;
    $('#strip').innerHTML = frames.map(c => `<div class="st" data-k="${c.k}"><div class="im"></div><span class="tt">${tsec(c)}</span></div>`).join('');
    $('#strip').scrollLeft = 0;
    const big = $('#bigtip');
    $('#strip').querySelectorAll('.st').forEach(el => { const c = v.byK[el.dataset.k]; candBg(el.querySelector('.im'), c);
      el.onmouseenter = () => { candBg(big.querySelector('.im'), c); big.style.display = 'block'; };
      el.onmousemove = e => { big.style.left = Math.min(window.innerWidth - 372, e.clientX + 14) + 'px'; big.style.top = Math.max(8, e.clientY - 220) + 'px'; };
      el.onmouseleave = () => { big.style.display = 'none'; }; });
  }

  const whyBlock = () => { const m = w === 1 ? 'P' : w === 0 ? 'T' : 'J', W = (v.why || {})[m]; if (!W) return '';
    const t = W.text.replace(/^Why (it ranks first|this frame) for [^:]+:\s*/, ''); return `<div class="whycard"><div class="wh">Why this frame?</div>${esc(t.charAt(0).toUpperCase() + t.slice(1))}</div>`; };
  function drawVerdict(best) {
    const cards = [
      { c: v.actual, tag: 'Creator’s thumbnail', sub: 'What viewers saw on YouTube' },
      { c: v.yt, tag: 'YouTube-generated thumbnail', sub: 'The middle of three thumbnail options suggested by YouTube.' },
      { c: best, tag: `★ Best sampled frame for ${w === 1 ? 'clicks' : w === 0 ? 'watchtime' : w === 0.5 ? 'joint performance' : 'your weights'}`, sub: descOf(best), best: true },
    ];
    // Each frame is its own card holding its own metrics. "Why this frame?" comes AFTER the
    // metrics on the best card, so the three metric stacks still start at the same height and
    // stay readable across the row; the grid stretches all three cards to equal height.
    const A = v.actual;
    const el = $('#verdict'); el.style.setProperty('--n', cards.length); el.innerHTML = '';
    cards.forEach(({ c, tag, sub, best: isBest }) => {
      const b = document.createElement('button'); b.className = 'vcard'; b.dataset.k = c.k;
      b.innerHTML = `<div class="thumb"><span class="ts">${tsec(c)}</span></div>
        <div class="tag ${isBest ? 'best' : ''}">${tag}</div><div class="sub">${esc(sub)}</div>
        ${metricBlock(c, c === A ? null : A)}${isBest ? whyBlock() : ''}`;
      candBg(b.querySelector('.thumb'), c);
      b.onclick = () => inspect(c);
      el.appendChild(b);
    });
    const g = best;
    $('#takeaway').innerHTML = g.k === A.k || Math.abs(g.t - A.t) < 0.2
      ? `Optimizing for ${goalName()}, the model keeps the creator’s frame.`
      : `Optimizing for ${goalName()}, the model picks the frame at <b>${tsec(g)}</b>. Compared with the creator’s thumbnail, predicted clicks go from <b>${pct1(A.P)}</b> to <b>${pct1(g.P)}</b>, watchtime from <b>${A.T.toFixed(2)}</b> to <b>${g.T.toFixed(2)}</b> periods, and joint performance from <b>${A.J.toFixed(2)}</b> to <b>${g.J.toFixed(2)}</b> (${rel(g.J, A.J).replace(/<[^>]+>/g, '')}). Differences on the cards are measured against the creator’s thumbnail.`;
  }



  // provenance is in the static footer

  const h = /v=(\d+)/.exec(location.hash);
  if (h && +h[1] >= 1 && +h[1] <= D.videos.length) setVideo(+h[1] - 1, false);
})().catch(err => {
  const el = document.getElementById('picker');
  if (el) el.innerHTML = `<div class="panel" style="grid-column:1/-1;color:var(--down)">The page failed to load: ${String(err && err.message || err).replace(/</g, '&lt;')}. Try reloading; if it persists, send this message to the page owner.</div>`;
  console.error(err);
});
