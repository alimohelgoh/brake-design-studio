/* SciPlot: small SVG plotting library for publication-style graphs.
 * Rules: direct curve labels (no key), one cue per curve (line style), outward ticks,
 * 1-2-5 tick steps, separated axes, curves bolder than axes, no grid lines. */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const FONT = "'Segoe UI', Arial, Helvetica, sans-serif";
  const DASH = { solid: '', dash: '7 4', dot: '1.6 3', dashdot: '8 3 1.6 3', longdash: '13 5' };
  const PALETTE = ['#1f4e8c', '#b5491f', '#2f7d4f', '#7a4b9e', '#8a6d1d', '#4d4d4d'];
  const opts = { mono: true, readout: true, width: 1.9 };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // rich text: "m_r", "x^2", "µ_s" and greek handled by caller; _x / ^x become sub/superscripts
  function rich(s) {
    return esc(s).replace(/_\{([^}]+)\}|_([A-Za-z0-9]+)/g, (m, a, b) => `<tspan baseline-shift="sub" font-size="80%">${a || b}</tspan>`)
      .replace(/\^\{([^}]+)\}|\^([A-Za-z0-9\-]+)/g, (m, a, b) => `<tspan baseline-shift="super" font-size="75%">${a || b}</tspan>`);
  }
  function plain(s) { return String(s).replace(/[_^]\{([^}]+)\}|[_^]([A-Za-z0-9\-]+)/g, '$1$2'); }
  const tw = (s, size) => plain(s).length * (size || 11) * 0.56;

  function niceStep(range, target) {
    const raw = range / Math.max(1, target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }
  function axisRange(vals, fixMin, fixMax, target, zero) {
    let lo = fixMin != null ? fixMin : Math.min(...vals), hi = fixMax != null ? fixMax : Math.max(...vals);
    if (zero && fixMin == null && lo > 0) lo = 0;
    if (!isFinite(lo) || !isFinite(hi)) { lo = 0; hi = 1; }
    if (hi - lo < 1e-12) { hi = lo + (Math.abs(lo) || 1) * 0.1; lo = lo - (Math.abs(lo) || 1) * 0.1; }
    const step = niceStep(hi - lo, target || 5);
    const a = fixMin != null ? fixMin : Math.floor(lo / step + 1e-9) * step;
    const b = fixMax != null ? fixMax : Math.ceil(hi / step - 1e-9) * step;
    const ticks = [];
    for (let t = Math.ceil(a / step - 1e-9) * step; t <= b + step * 1e-6; t += step) ticks.push(+t.toPrecision(12));
    return { min: a, max: b, step, ticks };
  }
  function tickFmt(v, step) {
    const d = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step) - 1e-9));
    const s = v.toFixed(d);
    return s === '-0' ? '0' : s.replace('-', '−');
  }
  function fmtSig(v, n) {
    if (v == null || !isFinite(v)) return '–';
    const a = Math.abs(v);
    const d = a >= 1000 ? 0 : a >= 100 ? 1 : a >= 10 ? 2 : 3;
    return v.toFixed(Math.min(n == null ? 3 : n, d)).replace('-', '−');
  }

  function line(el, spec) {
    const W = Math.max(280, el.clientWidth || 480);
    const H = Math.round(Math.min(spec.maxHeight || 520, W * (spec.aspect || 0.82)));
    const series = (spec.series || []).filter(s => s.data && s.data.length);
    const xs = [], ys = [];
    series.forEach(s => s.data.forEach(p => { if (isFinite(p[0]) && isFinite(p[1])) { xs.push(p[0]); ys.push(p[1]); } }));
    (spec.hlines || []).forEach(h => ys.push(h.y)); (spec.vlines || []).forEach(v => xs.push(v.x));
    (spec.points || []).forEach(p => { xs.push(p.x); ys.push(p.y); });
    if (!xs.length) { el.innerHTML = '<div class="plot-empty">No data</div>'; return null; }
    const X = axisRange(xs, spec.x.min, spec.x.max, spec.x.ticks || 5, spec.x.zero);
    const Y = axisRange(ys, spec.y.min, spec.y.max, spec.y.ticks || 5, spec.y.zero !== false);
    const yLabW = Math.max(...Y.ticks.map(t => tw(tickFmt(t, Y.step), 11)));
    const lab = series.filter(s => s.label !== false);
    const labW = lab.length ? Math.max(...lab.map(s => tw(s.name, 11))) + 12 : 8;
    const m = { l: yLabW + 40, r: Math.max(14, spec.labelsInside ? 14 : labW), t: 14, b: 46 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const sx = (v) => m.l + (v - X.min) / (X.max - X.min) * pw;
    const sy = (v) => m.t + ph - (v - Y.min) / (Y.max - Y.min) * ph;
    const off = 7, axisC = '#222', ink = '#111';
    let s = `<svg xmlns="${NS}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}" font-size="11" class="sciplot">`;
    s += `<rect width="${W}" height="${H}" fill="#fff"/>`;
    s += `<defs><clipPath id="c${el.id || 'p'}"><rect x="${m.l - 1}" y="${m.t - 2}" width="${pw + 2}" height="${ph + 4}"/></clipPath></defs>`;
    // axes (separated)
    const xb = m.t + ph + off, yl = m.l - off;
    s += `<g stroke="${axisC}" stroke-width="1" fill="none" shape-rendering="crispEdges"><line x1="${sx(X.ticks[0]).toFixed(1)}" y1="${xb}" x2="${sx(X.ticks[X.ticks.length - 1]).toFixed(1)}" y2="${xb}"/><line x1="${yl}" y1="${sy(Y.ticks[0]).toFixed(1)}" x2="${yl}" y2="${sy(Y.ticks[Y.ticks.length - 1]).toFixed(1)}"/>`;
    X.ticks.forEach(t => { s += `<line x1="${sx(t).toFixed(1)}" y1="${xb}" x2="${sx(t).toFixed(1)}" y2="${xb + 4}"/>`; });
    Y.ticks.forEach(t => { s += `<line x1="${yl}" y1="${sy(t).toFixed(1)}" x2="${yl - 4}" y2="${sy(t).toFixed(1)}"/>`; });
    s += '</g><g fill="#222">';
    X.ticks.forEach(t => { s += `<text x="${sx(t).toFixed(1)}" y="${xb + 17}" text-anchor="middle">${tickFmt(t, X.step)}</text>`; });
    Y.ticks.forEach(t => { s += `<text x="${yl - 7}" y="${(sy(t) + 3.8).toFixed(1)}" text-anchor="end">${tickFmt(t, Y.step)}</text>`; });
    const xl = spec.x.label + (spec.x.unit ? ` (${spec.x.unit})` : ''), ylb = spec.y.label + (spec.y.unit ? ` (${spec.y.unit})` : '');
    s += `<text x="${(m.l + pw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="12">${rich(xl)}</text>`;
    s += `<text transform="translate(${13},${(m.t + ph / 2).toFixed(1)}) rotate(-90)" text-anchor="middle" font-size="12">${rich(ylb)}</text></g>`;
    // reference lines
    s += `<g clip-path="url(#c${el.id || 'p'})" font-size="10.5" fill="#555">`;
    (spec.hlines || []).forEach(h => { if (h.y < Y.min || h.y > Y.max) return; const y = sy(h.y).toFixed(1); s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${y}" y2="${y}" stroke="#8a8a8a" stroke-width="1" stroke-dasharray="${DASH[h.dash || 'dash']}"/>${h.label ? `<text x="${m.l + pw - 2}" y="${(+y - 4).toFixed(1)}" text-anchor="end">${rich(h.label)}</text>` : ''}`; });
    (spec.vlines || []).forEach((v, i) => { if (v.x < X.min || v.x > X.max || !isFinite(v.x)) return; const x = sx(v.x).toFixed(1); s += `<line x1="${x}" x2="${x}" y1="${m.t}" y2="${m.t + ph}" stroke="#8a8a8a" stroke-width="1" stroke-dasharray="${DASH[v.dash || 'dash']}"/>${v.label ? `<text x="${(+x + 4).toFixed(1)}" y="${m.t + 10 + (v.row || 0) * 13}">${rich(v.label)}</text>` : ''}`; });
    s += '</g>';
    // curves
    s += `<g clip-path="url(#c${el.id || 'p'})" fill="none" stroke-linejoin="round" stroke-linecap="round">`;
    series.forEach((se, i) => {
      const col = opts.mono ? (se.grey ? '#777' : ink) : (se.color || PALETTE[i % PALETTE.length]);
      let d = '', pen = false;
      se.data.forEach(p => { if (!isFinite(p[0]) || !isFinite(p[1])) { pen = false; return; } d += (pen ? 'L' : 'M') + sx(p[0]).toFixed(2) + ',' + sy(p[1]).toFixed(2); pen = true; });
      se._col = col;
      s += `<path d="${d}" stroke="${col}" stroke-width="${se.width || opts.width}" stroke-dasharray="${DASH[se.dash || 'solid']}"/>`;
    });
    s += '</g>';
    // points
    (spec.points || []).forEach(p => {
      if (!isFinite(p.x) || !isFinite(p.y)) return;
      s += `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="3.6" fill="${p.filled === false ? '#fff' : ink}" stroke="${ink}" stroke-width="1.3"/>`;
      if (p.label) s += `<text x="${(sx(p.x) + (p.anchor === 'end' ? -7 : 7)).toFixed(1)}" y="${(sy(p.y) - 6).toFixed(1)}" text-anchor="${p.anchor || 'start'}" font-size="10.5" fill="#333">${rich(p.label)}</text>`;
    });
    // direct labels
    const L = [];
    lab.forEach(se => {
      let pt = null;
      if (typeof se.labelAt === 'number') pt = interp(se.data, se.labelAt);
      if (!pt) { for (let k = se.data.length - 1; k >= 0; k--) { const p = se.data[k]; if (isFinite(p[1]) && p[0] <= X.max && p[0] >= X.min && p[1] <= Y.max && p[1] >= Y.min) { pt = p; break; } } }
      if (!pt) return;
      L.push({ se, x: sx(pt[0]), y: sy(pt[1]), ty: sy(pt[1]) });
    });
    L.sort((a, b) => a.y - b.y);
    for (let it = 0; it < 40; it++) { for (let i = 1; i < L.length; i++) { const gap = L[i].ty - L[i - 1].ty; if (gap < 13) { const mv = (13 - gap) / 2; L[i].ty += mv; L[i - 1].ty -= mv; } } L.forEach(l => { l.ty = Math.max(m.t + 4, Math.min(m.t + ph, l.ty)); }); }
    L.forEach(l => {
      const inside = spec.labelsInside || typeof l.se.labelAt === 'number' || (m.l + pw) - l.x > 46;
      if (inside) { l.ty = l.y - 6; if (l.x + tw(l.se.name, 11) + 8 > m.l + pw + m.r) l.x = m.l + pw + m.r - tw(l.se.name, 11) - 10; }
      const tx = inside ? l.x + 6 : m.l + pw + 6;
      if (!inside && Math.abs(l.x - (m.l + pw)) > 6) s += `<line x1="${l.x.toFixed(1)}" y1="${l.y.toFixed(1)}" x2="${(m.l + pw + 3).toFixed(1)}" y2="${l.ty.toFixed(1)}" stroke="#bbb" stroke-width=".8"/>`;
      s += `<text x="${tx.toFixed(1)}" y="${(l.ty + 3.8).toFixed(1)}" fill="${l.se._col}" font-size="11">${rich(l.se.name)}</text>`;
    });
    s += `<g class="ro" pointer-events="none"></g><rect class="hit" x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent"/></svg>`;
    el.innerHTML = s;
    const obj = { el, spec, svg: () => el.querySelector('svg').outerHTML.replace(/<g class="ro"[^]*?<\/g>/, '<g/>').replace(/<rect class="hit"[^>]*>(<\/rect>)?/, ''), csv: () => toCSV(spec, series) };
    if (opts.readout && spec.readout !== false) attachReadout(el, { sx, sy, X, Y, m, pw, ph, series, spec });
    return obj;
  }

  function interp(data, x) {
    for (let i = 1; i < data.length; i++) {
      const a = data[i - 1], b = data[i];
      if ((a[0] - x) * (b[0] - x) <= 0 && b[0] !== a[0]) return [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])];
    }
    return null;
  }
  function attachReadout(el, g) {
    const svg = el.querySelector('svg'), hit = svg.querySelector('.hit'), ro = svg.querySelector('.ro');
    let tip = el.querySelector('.plot-tip'); if (!tip) { tip = document.createElement('div'); tip.className = 'plot-tip'; el.appendChild(tip); }
    const monotone = g.series.every(se => se.data.every((p, i) => i === 0 || p[0] >= se.data[i - 1][0]));
    hit.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect(), k = svg.viewBox.baseVal.width / r.width;
      const px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
      const xv = g.X.min + (px - g.m.l) / g.pw * (g.X.max - g.X.min);
      let rows = '', dots = '';
      if (monotone) {
        g.series.forEach(se => { const p = interp(se.data, xv); if (!p) return; dots += `<circle cx="${g.sx(p[0]).toFixed(1)}" cy="${g.sy(p[1]).toFixed(1)}" r="3" fill="#fff" stroke="${se._col}" stroke-width="1.4"/>`; rows += `<tr><td>${esc(plain(se.name))}</td><td>${fmtSig(p[1])}</td></tr>`; });
        ro.innerHTML = `<line x1="${px.toFixed(1)}" x2="${px.toFixed(1)}" y1="${g.m.t}" y2="${g.m.t + g.ph}" stroke="#999" stroke-width=".8"/>` + dots;
        tip.innerHTML = `<b>${esc(plain(g.spec.x.label))} ${fmtSig(xv)}${g.spec.x.unit ? ' ' + esc(plain(g.spec.x.unit)) : ''}</b><table>${rows}</table>`;
      } else {
        let best = null;
        g.series.forEach(se => se.data.forEach(p => { const d = Math.hypot(g.sx(p[0]) - px, g.sy(p[1]) - py); if (!best || d < best.d) best = { d, p, se }; }));
        if (!best || best.d > 30) { ro.innerHTML = ''; tip.style.display = 'none'; return; }
        ro.innerHTML = `<circle cx="${g.sx(best.p[0]).toFixed(1)}" cy="${g.sy(best.p[1]).toFixed(1)}" r="3.4" fill="#fff" stroke="${best.se._col}" stroke-width="1.4"/>`;
        tip.innerHTML = `<b>${esc(plain(best.se.name))}</b><table><tr><td>${esc(plain(g.spec.x.label))}</td><td>${fmtSig(best.p[0])}</td></tr><tr><td>${esc(plain(g.spec.y.label))}</td><td>${fmtSig(best.p[1])}</td></tr></table>`;
      }
      if (!rows && monotone) { tip.style.display = 'none'; return; }
      tip.style.display = 'block';
      const left = (e.clientX - el.getBoundingClientRect().left) + 14, top = (e.clientY - el.getBoundingClientRect().top) + 10;
      tip.style.left = Math.min(left, el.clientWidth - tip.offsetWidth - 4) + 'px'; tip.style.top = top + 'px';
    });
    hit.addEventListener('mouseleave', () => { ro.innerHTML = ''; tip.style.display = 'none'; });
  }

  // horizontal bar chart, sorted, mid-grey bars, values printed (no axis)
  function bars(el, spec) {
    const items = spec.items.slice().filter(i => i.value > 0).sort((a, b) => b.value - a.value);
    const W = Math.max(280, el.clientWidth || 420);
    const bh = 15, gap = 7, labW = Math.max(...items.map(i => tw(i.label, 11.5))) + 14, valW = 64;
    const H = 10 + items.length * (bh + gap) + 6;
    const maxV = Math.max(...items.map(i => i.value), 1e-9);
    const bw = W - labW - valW;
    let s = `<svg xmlns="${NS}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}" font-size="11.5" class="sciplot"><rect width="${W}" height="${H}" fill="#fff"/>`;
    items.forEach((it, i) => {
      const y = 8 + i * (bh + gap), w = Math.max(1, it.value / maxV * bw);
      s += `<text x="${labW - 8}" y="${y + bh / 2 + 4}" text-anchor="end" fill="#222">${rich(it.label)}</text>`;
      s += `<rect x="${labW}" y="${y}" width="${w.toFixed(1)}" height="${bh}" fill="#8c8c8c"/>`;
      s += `<text x="${(labW + w + 6).toFixed(1)}" y="${y + bh / 2 + 4}" fill="#222">${spec.fmt ? spec.fmt(it.value) : fmtSig(it.value)}</text>`;
    });
    s += `<line x1="${labW}" x2="${labW}" y1="4" y2="${H - 4}" stroke="#222" stroke-width="1" shape-rendering="crispEdges"/></svg>`;
    el.innerHTML = s;
    return { el, svg: () => el.querySelector('svg').outerHTML, csv: () => 'item,value\n' + items.map(i => `"${plain(i.label)}",${i.value}`).join('\n') };
  }

  function toCSV(spec, series) {
    const lines = [];
    series.forEach(se => {
      lines.push(`# ${plain(se.name)}`);
      lines.push(`${plain(spec.x.label)}${spec.x.unit ? ' (' + plain(spec.x.unit) + ')' : ''},${plain(spec.y.label)}${spec.y.unit ? ' (' + plain(spec.y.unit) + ')' : ''}`);
      se.data.forEach(p => lines.push(`${+p[0].toPrecision(8)},${+p[1].toPrecision(8)}`));
      lines.push('');
    });
    return lines.join('\n');
  }
  function toPNG(svgText, scale) {
    return new Promise((res, rej) => {
      const img = new Image(); const blob = new Blob([svgText], { type: 'image/svg+xml' }); const url = URL.createObjectURL(blob);
      img.onload = () => { const c = document.createElement('canvas'); c.width = img.width * (scale || 2); c.height = img.height * (scale || 2); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/png')); };
      img.onerror = rej; img.src = url;
    });
  }
  root.SciPlot = { line, bars, toPNG, opts, rich, plain, fmtSig, niceStep };
})(this);
