/* Gráficos em SVG/HTML puros (sem bibliotecas). Cada marca tem tooltip (data-tip) e rótulo acessível. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, esc = u.esc;
  const ch = (A.charts = {});

  const STEPS_H = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 600, 700, 800, 1000];
  /** Escala "bonita" em segundos: retorna {max, ticks:[...]}. */
  ch.scale = function (maxSec) {
    const h = Math.max(0.5, maxSec / 3600);
    let step = STEPS_H.find((s) => s >= h / 4) || Math.ceil(h / 4);
    if (h < 1) step = 0.25;
    let n = Math.ceil(h / step - 1e-9);
    if (n < 2) n = 2;
    const ticks = []; for (let i = 0; i <= n; i++) ticks.push(i * step * 3600);
    return { max: n * step * 3600, ticks };
  };
  const axisFmt = (sec) => { const h = sec / 3600; return (h % 1 === 0 ? h : u.fmtNum(h, 2).replace(/0$/, '')) + 'h'; };
  const shortDur = (sec) => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? (m ? h + 'h' + u.pad(m) : h + 'h') : m + 'min'; };
  ch.shortDur = shortDur;

  /** Barras verticais. data: [{label, sub, value, goal, tip, color, aria}] */
  ch.bar = function (o) {
    const W = o.width || 560, H = o.height || 230, L = 40, R = 10, T = 22, B = o.twoLine ? 40 : 30;
    const data = o.data, n = data.length;
    const maxV = Math.max(1, ...data.map((d) => Math.max(d.value || 0, d.goal || 0)));
    const sc = ch.scale(maxV), iw = W - L - R, ih = H - T - B;
    const y = (v) => T + ih - (v / sc.max) * ih;
    const bw = Math.min(46, (iw / n) * 0.62), step = iw / n;
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || o.title || 'Gráfico de barras')}" preserveAspectRatio="xMidYMid meet">`;
    sc.ticks.forEach((t) => { s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${L - 6}" y="${y(t) + 3.5}" text-anchor="end">${axisFmt(t)}</text>`; });
    data.forEach((d, i) => {
      const cx = L + step * i + step / 2, v = d.value || 0, bh = Math.max(v > 0 ? 2 : 0, (v / sc.max) * ih);
      const col = d.color || o.color || 'var(--blue)';
      const label = d.aria || d.tip || '';
      s += `<g class="mark" tabindex="0" data-tip="${esc(d.tip || '')}" aria-label="${esc(label.replace(/\n/g, ', '))}">
        <rect class="hit" x="${cx - step / 2}" y="${T}" width="${step}" height="${ih + B}" fill="transparent"/>
        <rect class="b" x="${cx - bw / 2}" y="${T + ih - bh}" width="${bw}" height="${bh}" rx="4" fill="${col}"/>`;
      if (d.goal) s += `<line class="goalmark" x1="${cx - Math.min(step / 2 - 2, bw / 2 + 8)}" x2="${cx + Math.min(step / 2 - 2, bw / 2 + 8)}" y1="${y(d.goal)}" y2="${y(d.goal)}"/>`;
      if (v > 0 && n <= 12) s += `<text class="val" x="${cx}" y="${T + ih - bh - 5}" text-anchor="middle">${shortDur(v)}</text>`;
      s += `<text class="axis" x="${cx}" y="${H - B + 15}" text-anchor="middle">${esc(d.label)}</text>`;
      if (d.sub) s += `<text class="axis sub" x="${cx}" y="${H - B + 28}" text-anchor="middle">${esc(d.sub)}</text>`;
      s += '</g>';
    });
    return s + '</svg>';
  };

  /** Linhas. series: [{name,color,dash,values:[number|null]}], xLabels:[text|''], tips:[text] */
  ch.line = function (o) {
    const W = o.width || 620, H = o.height || 240, L = 44, R = 12, T = 16, B = 28;
    const n = o.xLabels.length, iw = W - L - R, ih = H - T - B;
    const all = o.series.flatMap((s) => s.values.filter((v) => v != null));
    const unit = o.unit || (o.percent ? 'pct' : 'sec');
    let sc, ticks;
    if (unit === 'sec') {
      const minV = o.allowNegative ? Math.min(0, ...all) : 0;
      let maxV = Math.max(1, ...all);
      if (o.yMax) maxV = Math.max(maxV, o.yMax);
      if (o.allowNegative && minV < 0) {
        const sca = ch.scale(Math.max(maxV, -minV)); const stepS = sca.ticks[1] || 3600;
        const lo = Math.floor(minV / stepS) * stepS, hi = Math.max(Math.ceil(maxV / stepS) * stepS, stepS);
        ticks = []; for (let v = lo; v <= hi + 1; v += stepS) ticks.push(v);
        sc = { min: lo, max: hi };
      } else { const sca = ch.scale(maxV); sc = { min: 0, max: sca.max }; ticks = sca.ticks; }
    } else {
      let lo = o.yMin != null ? o.yMin : Math.min(0, ...all), hi = o.yMax != null ? Math.max(o.yMax, ...all) : Math.max(1, ...all);
      const rng = Math.max(1e-9, hi - lo);
      const step = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200].find((x) => rng / x <= 5) || 200;
      lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
      ticks = []; for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
      sc = { min: lo, max: hi };
    }
    const yFn = (v) => T + ih - ((v - sc.min) / (sc.max - sc.min || 1)) * ih;
    const xFn = (i) => L + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
    const fmtY = unit === 'pct' ? (v) => Math.round(v) + '%' : unit === 'num' ? (v) => String(Math.round(v * 100) / 100).replace('.', ',') : (v) => (v < 0 ? '-' : '') + axisFmt(Math.abs(v));
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || o.title || 'Gráfico de linhas')}" preserveAspectRatio="xMidYMid meet">`;
    ticks.forEach((t) => { s += `<line class="grid${t === 0 && sc.min < 0 ? ' zero' : ''}" x1="${L}" x2="${W - R}" y1="${yFn(t)}" y2="${yFn(t)}"/><text class="axis" x="${L - 6}" y="${yFn(t) + 3.5}" text-anchor="end">${fmtY(t)}</text>`; });
    o.xLabels.forEach((t, i) => { if (t) s += `<text class="axis" x="${xFn(i)}" y="${H - 8}" text-anchor="middle">${esc(t)}</text>`; });
    o.series.forEach((se) => {
      let d = '', pen = false, last = null;
      se.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + xFn(i).toFixed(1) + ' ' + yFn(v).toFixed(1) + ' '; pen = true; last = i; });
      if (se.area && d) {
        const first = se.values.findIndex((v) => v != null);
        s += `<path d="${d} L${xFn(last).toFixed(1)} ${yFn(Math.max(sc.min, 0))} L${xFn(first).toFixed(1)} ${yFn(Math.max(sc.min, 0))} Z" fill="${se.color}" opacity="0.10"/>`;
      }
      s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"${se.dash ? ` stroke-dasharray="${se.dash}"` : ''}/>`;
      if (last != null && n < 40) s += `<circle cx="${xFn(last)}" cy="${yFn(se.values[last])}" r="3.5" fill="${se.color}"/>`;
      else if (last != null) s += `<circle cx="${xFn(last)}" cy="${yFn(se.values[last])}" r="4" fill="${se.color}" stroke="var(--card)" stroke-width="2"/>`;
    });
    const bw = n > 1 ? iw / (n - 1) : iw;
    for (let i = 0; i < n; i++) {
      const tip = o.tips ? o.tips[i] : '';
      if (!tip) continue;
      s += `<g class="mark linehit" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip.replace(/\n/g, ', '))}"><rect x="${xFn(i) - bw / 2}" y="${T}" width="${bw}" height="${ih}" fill="transparent"/><line class="hl" x1="${xFn(i)}" x2="${xFn(i)}" y1="${T}" y2="${T + ih}"/>`;
      o.series.forEach((se) => { if (se.values[i] != null) s += `<circle class="dot" cx="${xFn(i)}" cy="${yFn(se.values[i])}" r="4" fill="${se.color}" stroke="var(--card)" stroke-width="2"/>`; });
      s += '</g>';
    }
    return s + '</svg>';
  };

  /** Rosca. slices: [{label,value,color,tip}] */
  ch.donut = function (o) {
    const size = 190, cx = size / 2, cy = size / 2, R = 78, th = 24;
    const total = o.slices.reduce((a, x) => a + x.value, 0);
    let s = `<svg class="chart donut" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(o.aria || 'Distribuição')}">`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--card2)" stroke-width="${th}"/>`;
    if (total > 0) {
      let a0 = -Math.PI / 2;
      o.slices.forEach((sl) => {
        if (sl.value <= 0) return;
        const frac = sl.value / total, a1 = a0 + frac * Math.PI * 2 - (frac < 1 ? 0.025 : 0);
        const p = (a) => [cx + R * Math.cos(a), cy + R * Math.sin(a)];
        const [x0, y0] = p(a0), [x1, y1] = p(a1);
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const d = frac >= 0.9999 ? `M${cx} ${cy - R} A${R} ${R} 0 1 1 ${cx - 0.01} ${cy - R}` : `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
        s += `<path class="mark" tabindex="0" d="${d}" fill="none" stroke="${sl.color}" stroke-width="${th}" data-tip="${esc(sl.tip || sl.label)}" aria-label="${esc((sl.tip || sl.label).replace(/\n/g, ', '))}"/>`;
        a0 += frac * Math.PI * 2;
      });
    }
    if (o.center) s += `<text class="d-big" x="${cx}" y="${cy + 2}" text-anchor="middle">${esc(o.center.big)}</text><text class="axis" x="${cx}" y="${cy + 20}" text-anchor="middle">${esc(o.center.small || '')}</text>`;
    return s + '</svg>';
  };

  /** Mapa de calor de consistência (estilo calendário de contribuições). */
  ch.heatmap = function (o) {
    const { start, end } = o, idx = o.idx;
    const first = u.weekStart(start), weeks = Math.floor(u.diffDays(first, end) / 7) + 1;
    const cell = 15, gap = 4, L = 30, T = 20, W = L + weeks * (cell + gap) + 4, H = T + 7 * (cell + gap) + 2;
    const today = u.today();
    let s = `<svg class="chart heat" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || 'Mapa de calor de consistência')}" style="min-width:${Math.min(W, 520)}px">`;
    ['Seg', '', 'Qua', '', 'Sex', '', 'Dom'].forEach((t, i) => { if (t) s += `<text class="axis" x="0" y="${T + i * (cell + gap) + 11}">${t}</text>`; });
    let lastMonth = -1;
    for (let w = 0; w < weeks; w++) {
      const ws = u.addDays(first, w * 7), mo = Number(ws.slice(5, 7));
      if (mo !== lastMonth && ws.slice(8, 10) <= '14' || (w === 0)) { lastMonth = mo; s += `<text class="axis" x="${L + w * (cell + gap)}" y="11">${u.MONTHS[mo - 1].slice(0, 3)}</text>`; }
      for (let d = 0; d < 7; d++) {
        const ds = u.addDays(ws, d);
        if (ds < start || ds > end) continue;
        const sec = idx.perDay[ds] ? idx.perDay[ds].sec : 0, goal = A.calc.dayGoal(ds) || 6 * 3600;
        const ratio = sec / goal;
        const lvl = sec <= 0 ? 0 : ratio < 0.34 ? 1 : ratio < 0.67 ? 2 : ratio < 1 ? 3 : 4;
        const fut = ds > today;
        const tip = `${u.weekdayName(ds)}, ${u.fmtDate(ds)}\n${fut ? 'Dia futuro' : 'Estudado: ' + u.fmtDur(sec)}\nMeta: ${u.fmtDur(A.calc.dayGoal(ds))}`;
        s += `<rect class="cell l${lvl}${fut ? ' fut' : ''}${ds === today ? ' today' : ''}" tabindex="0" x="${L + w * (cell + gap)}" y="${T + d * (cell + gap)}" width="${cell}" height="${cell}" rx="3.5" data-tip="${esc(tip)}" aria-label="${esc(tip.replace(/\n/g, ', '))}"/>`;
        if (lvl === 4 && !fut) s += `<path d="M${L + w * (cell + gap) + 4} ${T + d * (cell + gap) + 8} l2.6 2.6 l5 -5.2" fill="none" stroke="var(--on-accent)" stroke-width="1.6" stroke-linecap="round" pointer-events="none"/>`;
      }
    }
    return s + '</svg>';
  };

  /** Barras horizontais em HTML. rows: [{label, sub, value, max, color, right, tip, planned}] */
  ch.hbars = function (rows, o = {}) {
    const max = o.max || Math.max(1, ...rows.map((r) => Math.max(r.value || 0, r.planned || 0)));
    return `<div class="hbars">` + rows.map((r) => `<div class="hrow" ${r.tip ? `tabindex="0" data-tip="${esc(r.tip)}"` : ''}>
      <div class="hl-label"><span class="hl-name">${r.sid || ''}${esc(r.label)}</span>${r.sub ? `<span class="muted xs">${esc(r.sub)}</span>` : ''}</div>
      <div class="hl-track"><span class="hl-plan" style="width:${u.clamp(((r.planned || 0) / max) * 100, 0, 100)}%"></span><span class="hl-fill" style="width:${u.clamp(((r.value || 0) / max) * 100, 0, 100)}%;background:${r.color || 'var(--blue)'}"></span></div>
      <div class="hl-val">${r.right != null ? r.right : u.fmtDur(r.value)}</div></div>`).join('') + '</div>';
  };

  ch.legend = (items) => `<ul class="legend">${items.map((i) => `<li><span class="sw ${i.kind || ''}" style="${i.kind === 'line' || i.kind === 'dash' ? 'border-color' : 'background'}:${i.color}"></span>${esc(i.label)}${i.value != null ? ` <b>${i.value}</b>` : ''}</li>`).join('')}</ul>`;

  /** Cartão de gráfico com título, legenda e tabela de dados acessível. */
  ch.card = function (o) {
    const table = o.table ? `<details class="datatable"><summary>${u.icon('list', 14)} Ver dados em tabela</summary><div class="tscroll"><table class="table compact"><thead><tr>${o.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${o.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : '';
    return `<section class="card chart-card ${o.cls || ''}" aria-labelledby="${o.id}-h"><header class="card-h"><div><h3 id="${o.id}-h">${esc(o.title)}</h3>${o.subtitle ? `<p class="muted xs">${esc(o.subtitle)}</p>` : ''}</div>${o.right || ''}</header><div class="chart-body">${o.body}</div>${o.legend || ''}${o.note ? `<p class="note xs">${o.note}</p>` : ''}${table}</section>`;
  };
})();
