// ---------------------------------------------------------------
// Hero: animated oscilloscope-style sweep behind the headline.
// A single orchestrated moment, not decoration scattered everywhere.
// ---------------------------------------------------------------
(function heroScope() {
  const canvas = document.getElementById('scope-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w, h, dpr;

  function resize() {
    dpr = window.devicePixelRatio || 1;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let t = 0;
  function drawGrid() {
    ctx.strokeStyle = 'rgba(51, 64, 63, 0.4)';
    ctx.lineWidth = 1;
    const step = 40;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }

  function drawTrace(offset, amp, freq, color, noise) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    const midY = h * 0.55;
    for (let x = 0; x <= w; x += 2) {
      const n = (Math.random() - 0.5) * noise;
      const y = midY + Math.sin((x * freq) + offset) * amp + n;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);
    drawGrid();
    drawTrace(t, h * 0.12, 0.012, 'rgba(232, 179, 57, 0.8)', 3);   // amber signal trace
    drawTrace(t * 0.7 + 2, h * 0.05, 0.02, 'rgba(62, 142, 140, 0.4)', 5); // teal secondary trace
    t += prefersReducedMotion ? 0 : 0.04;
    if (!prefersReducedMotion) requestAnimationFrame(frame);
  }
  frame();
})();

// ---------------------------------------------------------------
// Hero readout: cycles strength + status so the panel feels alive.
// ---------------------------------------------------------------
(function heroReadout() {
  const strengthEl = document.getElementById('strength-readout');
  const statusEl = document.getElementById('status-readout');
  if (!strengthEl || !statusEl) return;

  const sequence = [
    { strength: 0, status: 'NORMAL', cls: 'status-ok' },
    { strength: 15, status: 'NORMAL', cls: 'status-ok' },
    { strength: 40, status: 'NORMAL', cls: 'status-ok' },
    { strength: 70, status: 'FLAGGED', cls: 'status-flagged' },
    { strength: 100, status: 'FLAGGED', cls: 'status-flagged' },
  ];
  let i = 0;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) return;

  setInterval(() => {
    i = (i + 1) % sequence.length;
    const s = sequence[i];
    strengthEl.innerHTML = s.strength + '<span class="unit">%</span>';
    statusEl.textContent = s.status;
    statusEl.className = 'readout-value ' + s.cls;
  }, 2200);
})();

// ---------------------------------------------------------------
// Interactive demo: slider controls a simplified simulated trace
// and verdict. Illustrative only - not real hardware data (noted
// in the page copy).
// ---------------------------------------------------------------
(function demoWidget() {
  const canvas = document.getElementById('demo-canvas');
  const slider = document.getElementById('demo-slider');
  const valEl = document.getElementById('demo-strength-val');
  const verdictEl = document.getElementById('demo-verdict');
  if (!canvas || !slider) return;

  const ctx = canvas.getContext('2d');
  let w, h, dpr;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function render(strength) {
    ctx.clearRect(0, 0, w, h);
    // grid
    ctx.strokeStyle = 'rgba(51,64,63,0.5)';
    for (let x = 0; x < w; x += 30) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke(); }
    for (let y = 0; y < h; y += 30) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }

    const midY = h / 2;
    const baseAmp = h * 0.08;
    const burstAmp = baseAmp + (h * 0.32) * (strength / 100);
    const noise = 2 + (strength / 100) * 1.5;

    ctx.beginPath();
    ctx.strokeStyle = strength > 55 ? '#C1483B' : '#E8B339';
    ctx.lineWidth = 1.6;
    for (let x = 0; x <= w; x++) {
      const inBurst = x > w * 0.45 && x < w * 0.75;
      const amp = inBurst ? burstAmp : baseAmp;
      const n = (Math.random() - 0.5) * noise;
      const y = midY + Math.sin(x * 0.07) * amp * 0.3 + n - (inBurst ? amp * 0.4 : 0);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function update() {
    const strength = parseInt(slider.value, 10);
    valEl.textContent = strength + '%';
    render(strength);
    const flagged = strength > 55; // illustrative threshold only
    verdictEl.textContent = flagged ? 'TROJAN FLAGGED' : 'NORMAL';
    verdictEl.classList.toggle('flagged', flagged);
  }

  slider.addEventListener('input', update);
  update();
})();

// ---------------------------------------------------------------
// Results chart: renders RESULTS_DATA as an SVG line chart.
// Replace RESULTS_DATA with your real measured AUC-vs-strength
// values once you have them (see rpi_measurement/detectability_curve.py).
// ---------------------------------------------------------------
(function resultsChart() {
  const svg = document.getElementById('results-chart');
  if (!svg) return;

  // PLACEHOLDER DATA - replace with your real sweep results
  const RESULTS_DATA = [
    { strength: 5, auc: 0.58 },
    { strength: 10, auc: 0.64 },
    { strength: 20, auc: 0.74 },
    { strength: 40, auc: 0.85 },
    { strength: 60, auc: 0.93 },
    { strength: 80, auc: 0.97 },
    { strength: 100, auc: 0.99 },
  ];

  const W = 640, H = 320, M = { top: 20, right: 30, bottom: 44, left: 52 };
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;

  const xMax = 100, yMin = 0.4, yMax = 1.0;
  const xScale = (v) => M.left + (v / xMax) * plotW;
  const yScale = (v) => M.top + (1 - (v - yMin) / (yMax - yMin)) * plotH;

  const ns = 'http://www.w3.org/2000/svg';
  function el(tag, attrs) {
    const e = document.createElementNS(ns, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  // gridlines
  for (let gy = yMin; gy <= yMax + 0.001; gy += 0.1) {
    svg.appendChild(el('line', {
      x1: M.left, x2: W - M.right, y1: yScale(gy), y2: yScale(gy),
      stroke: 'rgba(147,160,163,0.15)', 'stroke-width': 1,
    }));
    const label = el('text', {
      x: M.left - 8, y: yScale(gy) + 4, 'text-anchor': 'end',
      fill: '#93A0A3', 'font-size': '10', 'font-family': 'IBM Plex Mono, monospace',
    });
    label.textContent = gy.toFixed(1);
    svg.appendChild(label);
  }
  [0, 20, 40, 60, 80, 100].forEach((gx) => {
    const label = el('text', {
      x: xScale(gx), y: H - M.bottom + 20, 'text-anchor': 'middle',
      fill: '#93A0A3', 'font-size': '10', 'font-family': 'IBM Plex Mono, monospace',
    });
    label.textContent = gx + '%';
    svg.appendChild(label);
  });

  // chance line at AUC 0.5
  svg.appendChild(el('line', {
    x1: M.left, x2: W - M.right, y1: yScale(0.5), y2: yScale(0.5),
    stroke: '#93A0A3', 'stroke-width': 1, 'stroke-dasharray': '4 4',
  }));

  // the curve itself
  const pathData = RESULTS_DATA.map((d, i) =>
    (i === 0 ? 'M' : 'L') + xScale(d.strength) + ',' + yScale(d.auc)
  ).join(' ');
  svg.appendChild(el('path', {
    d: pathData, fill: 'none', stroke: '#E8B339', 'stroke-width': 2,
  }));

  RESULTS_DATA.forEach((d) => {
    svg.appendChild(el('circle', {
      cx: xScale(d.strength), cy: yScale(d.auc), r: 3.5, fill: '#E8B339',
    }));
  });

  // axis titles
  const xTitle = el('text', {
    x: M.left + plotW / 2, y: H - 6, 'text-anchor': 'middle',
    fill: '#93A0A3', 'font-size': '11', 'font-family': 'IBM Plex Mono, monospace',
  });
  xTitle.textContent = 'Trojan payload strength';
  svg.appendChild(xTitle);

  const yTitle = el('text', {
    x: -(M.top + plotH / 2), y: 14, 'text-anchor': 'middle',
    transform: 'rotate(-90)',
    fill: '#93A0A3', 'font-size': '11', 'font-family': 'IBM Plex Mono, monospace',
  });
  yTitle.textContent = 'Detection AUC';
  svg.appendChild(yTitle);
})();
