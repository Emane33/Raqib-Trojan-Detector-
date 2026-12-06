// ---------------------------------------------------------------
// Hero: animated oscilloscope-style sweep behind the headline.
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
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }

  // A stylised current trace: a flat Normal level that steps up when the
  // Trojan payload starts, with short spikes, like the measured recording.
  function drawTrace() {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(232, 179, 57, 0.8)';
    ctx.lineWidth = 1.5;
    const low = h * 0.68, high = h * 0.42;
    const stepX = ((t * 40) % (w + 400)) - 200;
    for (let x = 0; x <= w; x += 2) {
      let y = x < stepX ? high : low;
      y += (Math.random() - 0.5) * (x < stepX ? 6 : 2);
      if (x < stepX && Math.random() < 0.012) y -= h * 0.18;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function frame() {
    ctx.clearRect(0, 0, w, h);
    drawGrid();
    drawTrace();
    t += prefersReducedMotion ? 0 : 0.25;
    if (!prefersReducedMotion) requestAnimationFrame(frame);
  }
  frame();
})();

// ---------------------------------------------------------------
// Live device monitor
//   * Raspberry Pi: Server-Sent Events from live_server.py (GET /stream),
//     each message {"samples": [[sample_number, volts], ...]}.
//   * ESP32-S3: Web Serial at 115200 baud, parsing the firmware's
//     state and temperature lines.
// Starts in the "No device connected" state.
// ---------------------------------------------------------------
(function liveMonitor() {
  const SHUNT_OHMS = 1.0;
  const WINDOW = 250;        // samples per window, as in the detector
  const KEEP = 3000;         // samples kept for the plot
  const BASELINE_RISE = 0.15; // live indicator: >15% above the Normal baseline

  const $ = (id) => document.getElementById(id);
  const canvas = $('monitor-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const logEl = $('monitor-log');
  const pill = $('device-pill');
  const pillText = $('device-pill-text');
  const heroStatus = $('hero-device-status');
  const btnPi = $('btn-pi');
  const btnEsp = $('btn-esp');
  const btnBase = $('btn-baseline');
  const piUrl = $('pi-url');

  const state = {
    pi: null,            // EventSource
    piOpen: false,
    port: null,          // SerialPort
    reader: null,
    espOpen: false,
    samples: [],         // current in mA
    count: 0,
    baseline: null,
    deviceState: null,
    temp: null,
  };

  // If the page is served by the Pi itself, connect to the same origin.
  if (location.protocol === 'http:') piUrl.value = location.origin;

  let w, h;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function log(msg) {
    const time = new Date().toLocaleTimeString();
    if (logEl.dataset.started !== '1') { logEl.textContent = ''; logEl.dataset.started = '1'; }
    logEl.textContent += `[${time}] ${msg}\n`;
    const lines = logEl.textContent.split('\n');
    if (lines.length > 300) logEl.textContent = lines.slice(-300).join('\n');
    logEl.scrollTop = logEl.scrollHeight;
  }

  function updateStatus() {
    const parts = [];
    if (state.piOpen) parts.push('Raspberry Pi');
    if (state.espOpen) parts.push('ESP32-S3');
    const connected = parts.length > 0;
    pill.classList.toggle('connected', connected);
    pillText.textContent = connected ? parts.join(' + ') + ' connected' : 'No device connected';
    heroStatus.textContent = connected ? 'CONNECTED' : 'NOT CONNECTED';
    heroStatus.className = 'readout-value ' + (connected ? 'status-ok' : 'status-idle');
    btnPi.textContent = state.pi ? 'Disconnect Raspberry Pi' : 'Connect Raspberry Pi';
    btnEsp.textContent = state.port ? 'Disconnect ESP32-S3' : 'Connect ESP32-S3 (USB)';
    btnBase.disabled = state.samples.length < WINDOW;
    btnBase.textContent = state.baseline ? `Normal baseline: ${state.baseline.toFixed(3)} mA (reset)` : 'Set Normal baseline';
  }

  function mean(arr) { let s = 0; for (const v of arr) s += v; return s / arr.length; }

  function updateReadings() {
    const n = state.samples.length;
    $('r-current').textContent = n ? state.samples[n - 1].toFixed(3) + ' mA' : '—';
    $('r-count').textContent = state.count ? state.count.toLocaleString() : '—';
    const ind = $('r-indicator');
    ind.className = '';
    if (n >= WINDOW) {
      const m = mean(state.samples.slice(-WINDOW));
      $('r-mean').textContent = m.toFixed(3) + ' mA';
      if (state.baseline) {
        const above = m > state.baseline * (1 + BASELINE_RISE);
        ind.textContent = above ? 'Above Normal baseline' : 'Within Normal baseline';
        ind.className = above ? 'alert' : 'ok';
      } else {
        ind.textContent = 'Set a Normal baseline';
      }
    } else {
      $('r-mean').textContent = '—';
      ind.textContent = '—';
    }
    $('r-state').textContent = state.deviceState || '—';
    $('r-temp').textContent = state.temp !== null ? state.temp.toFixed(1) + ' °C' : '—';
    updateStatus();
  }

  function draw() {
    if (!w) return;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(51,64,63,0.5)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    const data = state.samples;
    if (data.length < 2) {
      ctx.fillStyle = '#93A0A3';
      ctx.textAlign = 'center';
      ctx.font = '600 16px "IBM Plex Mono", monospace';
      const msg = (state.piOpen || state.espOpen)
        ? (state.piOpen ? 'Connected — waiting for samples…' : 'ESP32-S3 connected — current comes from the Raspberry Pi')
        : 'No device connected';
      ctx.fillText(msg, w / 2, h / 2);
      if (!state.piOpen && !state.espOpen) {
        ctx.font = '12px "IBM Plex Mono", monospace';
        ctx.fillText('Connect the Raspberry Pi or the ESP32-S3 to start', w / 2, h / 2 + 24);
      }
      return;
    }

    let lo = Infinity, hi = -Infinity;
    for (const v of data) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (state.baseline) { lo = Math.min(lo, state.baseline); hi = Math.max(hi, state.baseline * (1 + BASELINE_RISE)); }
    const pad = Math.max((hi - lo) * 0.1, 0.05);
    lo -= pad; hi += pad;
    const left = 56, right = 10, top = 10, bottom = 22;
    const pw = w - left - right, ph = h - top - bottom;
    const X = (i) => left + (i / (KEEP - 1)) * pw;
    const Y = (v) => top + (1 - (v - lo) / (hi - lo)) * ph;

    // y-axis labels
    ctx.fillStyle = '#93A0A3';
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    for (let k = 0; k <= 4; k++) {
      const v = lo + (hi - lo) * (k / 4);
      ctx.fillText(v.toFixed(2), left - 6, Y(v) + 4);
    }
    ctx.save();
    ctx.translate(12, top + ph / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center'; ctx.fillText('current (mA)', 0, 0);
    ctx.restore();
    ctx.textAlign = 'right';
    ctx.fillText(`last ${data.length.toLocaleString()} samples`, w - right, h - 6);

    // baseline and threshold
    if (state.baseline) {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#3E8E8C';
      ctx.beginPath(); ctx.moveTo(left, Y(state.baseline)); ctx.lineTo(w - right, Y(state.baseline)); ctx.stroke();
      ctx.strokeStyle = 'rgba(193,72,59,0.8)';
      const th = state.baseline * (1 + BASELINE_RISE);
      ctx.beginPath(); ctx.moveTo(left, Y(th)); ctx.lineTo(w - right, Y(th)); ctx.stroke();
      ctx.setLineDash([]);
    }

    // trace
    const offset = KEEP - data.length;
    ctx.strokeStyle = '#E8B339';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const x = X(i + offset), y = Y(data[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  let pending = false;
  function scheduleDraw() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; draw(); updateReadings(); });
  }

  function pushCurrent(mA) {
    if (!isFinite(mA)) return;
    state.samples.push(mA);
    state.count++;
    if (state.samples.length > KEEP) state.samples.splice(0, state.samples.length - KEEP);
  }

  // ---------------- Raspberry Pi (Server-Sent Events) ----------------
  function connectPi() {
    let base = piUrl.value.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(base)) base = 'http://' + base;
    if (location.protocol === 'https:' && base.startsWith('http:')) {
      log('This page is on https, so the browser blocks the Pi\'s plain-http stream. ' +
          'Open the site from the Pi (http://raspberrypi.local:8000) or as a local file, then connect.');
      return;
    }
    log(`Connecting to ${base}/stream …`);
    const es = new EventSource(base + '/stream');
    state.pi = es;
    updateStatus();
    es.onopen = () => { state.piOpen = true; log('Raspberry Pi connected. Streaming shunt samples.'); scheduleDraw(); };
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.info) log(msg.info);
        if (Array.isArray(msg.samples)) {
          for (const s of msg.samples) pushCurrent((s[1] * 1000) / SHUNT_OHMS); // volts -> mA
          scheduleDraw();
        }
      } catch (e) { /* ignore malformed lines */ }
    };
    es.onerror = () => {
      if (!state.piOpen) {
        log(`Could not reach the Raspberry Pi at ${base}. Is live_server.py running?`);
        disconnectPi();
      } else {
        log('Connection to the Raspberry Pi was interrupted; retrying…');
      }
    };
  }
  function disconnectPi() {
    if (state.pi) state.pi.close();
    if (state.piOpen) log('Raspberry Pi disconnected.');
    state.pi = null; state.piOpen = false;
    scheduleDraw();
  }

  // ---------------- ESP32-S3 (Web Serial) ----------------
  function parseEspLine(line) {
    const t = line.trim();
    if (!t) return;
    const up = t.toUpperCase();
    let changed = true;
    if (up.startsWith('COOLING - DONE')) state.deviceState = 'Normal (cooled)';
    else if (up.includes('COOLING CPU')) state.deviceState = 'Cooling';
    else if (up.includes('ACTIVE TROJAN')) state.deviceState = 'Active Trojan';
    else if (up.includes('DORMANT TROJAN')) state.deviceState = 'Dormant Trojan';
    else if (up.includes('NORMAL')) state.deviceState = 'Normal';
    else changed = false;
    const m = t.match(/Temperature[^=]*=\s*(-?\d+(?:\.\d+)?)/i);
    if (m) state.temp = parseFloat(m[1]);
    if (/^-?\d+(\.\d+)?$/.test(t) && !state.piOpen) pushCurrent(parseFloat(t)); // optional: raw mA values
    if (changed || m || !/^[-=]+$/.test(t)) log('ESP32-S3: ' + t);
    scheduleDraw();
  }

  async function connectEsp() {
    if (!('serial' in navigator)) {
      log('Web Serial is not available here. Use Chrome or Edge on a computer, from an https page, localhost or a local file.');
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      state.port = port; state.espOpen = true;
      log('ESP32-S3 connected over USB (115200 baud).');
      updateStatus(); scheduleDraw();
      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable).catch(() => {});
      const reader = decoder.readable.getReader();
      state.reader = reader;
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          parseEspLine(buf.slice(0, idx));
          buf = buf.slice(idx + 1);
        }
      }
    } catch (e) {
      if (e && e.name !== 'NotFoundError') log('ESP32-S3: ' + (e.message || e));
    }
    await disconnectEsp(true);
  }
  async function disconnectEsp(silent) {
    try { if (state.reader) await state.reader.cancel(); } catch (e) {}
    try { if (state.port) await state.port.close(); } catch (e) {}
    if (state.espOpen && !silent) log('ESP32-S3 disconnected.');
    if (state.espOpen && silent) log('ESP32-S3 connection closed.');
    state.reader = null; state.port = null; state.espOpen = false;
    scheduleDraw();
  }

  btnPi.addEventListener('click', () => (state.pi ? disconnectPi() : connectPi()));
  btnEsp.addEventListener('click', () => (state.port ? disconnectEsp(false) : connectEsp()));
  btnBase.addEventListener('click', () => {
    if (state.baseline) { state.baseline = null; log('Normal baseline cleared.'); }
    else if (state.samples.length >= WINDOW) {
      state.baseline = mean(state.samples.slice(-Math.min(state.samples.length, 2000)));
      log(`Normal baseline set to ${state.baseline.toFixed(3)} mA. Windows more than ${BASELINE_RISE * 100}% above it are marked.`);
    }
    scheduleDraw();
  });

  window.addEventListener('resize', resize);
  resize();
  updateReadings();
})();

// ---------------------------------------------------------------
// Results chart: mean supply current per state (recording 3).
// ---------------------------------------------------------------
(function resultsChart() {
  const svg = document.getElementById('results-chart');
  if (!svg) return;

  const DATA = [
    { state: 'Normal', mA: 1.24, color: '#3E8E8C' },
    { state: 'Trojan', mA: 2.27, color: '#C1483B' },
    { state: 'Cooling', mA: 1.96, color: '#E8B339' },
  ];

  const W = 520, H = 300, M = { top: 24, right: 16, bottom: 40, left: 52 };
  const plotW = W - M.left - M.right, plotH = H - M.top - M.bottom;
  const yMax = 2.5;
  const y = (v) => M.top + (1 - v / yMax) * plotH;
  const ns = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, text) => {
    const e = document.createElementNS(ns, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    svg.appendChild(e);
    return e;
  };
  const mono = { 'font-family': 'IBM Plex Mono, monospace', fill: '#93A0A3' };

  for (let v = 0; v <= yMax + 1e-9; v += 0.5) {
    el('line', { x1: M.left, x2: W - M.right, y1: y(v), y2: y(v), stroke: 'rgba(147,160,163,0.15)' });
    el('text', { ...mono, x: M.left - 8, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 10 }, v.toFixed(1));
  }
  el('text', { ...mono, x: -(M.top + plotH / 2), y: 14, transform: 'rotate(-90)', 'text-anchor': 'middle', 'font-size': 11 }, 'mean current (mA)');

  const slot = plotW / DATA.length, bw = slot * 0.42;
  DATA.forEach((d, i) => {
    const cx = M.left + slot * (i + 0.5);
    const top = y(d.mA), base = y(0), r = 4;
    const x0 = cx - bw / 2, x1 = cx + bw / 2;
    el('path', {
      d: `M${x0},${base} L${x0},${top + r} Q${x0},${top} ${x0 + r},${top} L${x1 - r},${top} Q${x1},${top} ${x1},${top + r} L${x1},${base} Z`,
      fill: d.color,
    }).appendChild(Object.assign(document.createElementNS(ns, 'title'), { textContent: `${d.state}: ${d.mA} mA` }));
    el('text', { x: cx, y: top - 8, 'text-anchor': 'middle', 'font-size': 12, 'font-family': 'IBM Plex Mono, monospace', fill: '#E7E2D6', 'font-weight': 600 }, d.mA.toFixed(2));
    el('text', { ...mono, x: cx, y: H - M.bottom + 20, 'text-anchor': 'middle', 'font-size': 11 }, d.state);
  });
  el('line', { x1: M.left, x2: W - M.right, y1: y(0), y2: y(0), stroke: '#93A0A3' });
})();


// ---------------------------------------------------------------
// Contact form: sends the message to the team inbox through
// FormSubmit (https://formsubmit.co) and shows "Sent" on success.
// ---------------------------------------------------------------
(function contactForm() {
  const TO = 'emane6860@gmail.com';
  const form = document.getElementById('contact-form');
  if (!form) return;
  const status = document.getElementById('cf-status');
  const button = document.getElementById('cf-send');

  function show(text, kind) {
    status.textContent = text;
    status.className = 'form-status ' + (kind || '');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    const email = form.email.value.trim();
    const message = form.message.value.trim();
    if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      show('Please fill in your name, a valid email and a message.', 'error');
      return;
    }
    if (form._honey.value) return; // spam bot filled the hidden field
    if (location.protocol === 'file:') {
      show('The form only works on the live website (raqibs.site), not when the file is opened from your computer.', 'error');
      return;
    }

    button.disabled = true;
    button.textContent = 'Sending…';
    show('');
    try {
      const res = await fetch('https://formsubmit.co/ajax/info@raqibs.site' + TO, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          name, email, message,
          _subject: 'RAQIB website message from ' + name,
          _replyto: email,
          _template: 'table',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && String(data.success) === 'true') {
        show('Sent', 'ok');
        form.reset();
      } else if (data.message && /activat/i.test(data.message)) {
        show('Almost ready: the form is waiting for the site owner to confirm it (check the inbox of ' + TO + ' for an "Activate Form" email).', 'error');
      } else {
        console.warn('FormSubmit replied', res.status, data);
        show('Could not send (' + (data.message || ('error ' + res.status)) + '). Please email us directly.', 'error');
      }
    } catch (err) {
      console.warn('FormSubmit request failed', err);
      show('Could not reach the mail service. An ad blocker or privacy setting may be blocking formsubmit.co. Please email us directly.', 'error');
    } finally {
      button.disabled = false;
      button.textContent = 'Send';
    }
  });
})();
