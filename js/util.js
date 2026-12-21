/* Utilitários: datas (America/Sao_Paulo), durações, formatação, CSV, ícones. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = (A.u = {});

  // America/Sao_Paulo = UTC-3 fixo (o Brasil não adota horário de verão desde 2019).
  const OFFSET = -3 * 3600 * 1000;
  const DAY = 86400000;
  const pad = (n, l = 2) => String(Math.trunc(n)).padStart(l, '0');
  u.pad = pad;

  u.now = () => Date.now();
  u.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  u.uid = (p = '') => p + (window.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Math.random().toString(16).slice(2, 10) + Date.now().toString(16));
  u.norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  /* ---------- Datas (YYYY-MM-DD) ---------- */
  u.spParts = (ts) => {
    const d = new Date(ts + OFFSET);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: (d.getUTCDay() + 6) % 7 };
  };
  u.dateOf = (ts) => { const p = u.spParts(ts); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
  u.today = () => u.dateOf(u.now());
  const split = (ds) => ds.split('-').map(Number);
  u.dayStart = (ds) => { const [y, m, d] = split(ds); return Date.UTC(y, m - 1, d) - OFFSET; };
  u.addDays = (ds, n) => { const [y, m, d] = split(ds); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  u.diffDays = (a, b) => { const [y1, m1, d1] = split(a); const [y2, m2, d2] = split(b); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY); };
  u.weekdayIdx = (ds) => { const [y, m, d] = split(ds); return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; }; // 0 = segunda
  u.weekStart = (ds) => u.addDays(ds, -u.weekdayIdx(ds));
  u.isValidDate = (ds) => {
    if (typeof ds !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ds)) return false;
    const [y, m, d] = split(ds);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };
  u.range = (a, b) => { const out = []; for (let d = a; d <= b; d = u.addDays(d, 1)) out.push(d); return out; };
  u.fmtDate = (ds) => (ds ? ds.slice(8, 10) + '/' + ds.slice(5, 7) + '/' + ds.slice(0, 4) : '—');
  u.fmtDM = (ds) => (ds ? ds.slice(8, 10) + '/' + ds.slice(5, 7) : '—');
  u.WEEKDAYS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
  u.WEEKDAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  u.MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  u.weekdayName = (ds) => u.WEEKDAYS[u.weekdayIdx(ds)];
  u.fmtTime = (ts) => { const p = u.spParts(ts); return pad(p.h) + ':' + pad(p.mi); };
  u.tsAt = (ds, hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return u.dayStart(ds) + (h * 60 + m) * 60000; };
  u.parseDateBR = (s) => {
    s = String(s || '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    let y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else return null;
    const ds = `${y}-${pad(mo)}-${pad(d)}`;
    return u.isValidDate(ds) ? ds : null;
  };

  /* ---------- Durações (segundos inteiros) ---------- */
  u.fmtHMS = (sec) => {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    return pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor((sec % 3600) / 60)) + ':' + pad(sec % 60);
  };
  // 1h30min · 45min · 6h · 127h45min
  u.fmtDur = (sec, opts = {}) => {
    sec = Math.floor(Number(sec) || 0);
    if (sec < 0) return '-' + u.fmtDur(-sec, opts);
    if (sec > 0 && sec < 60) return sec + 's';
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    const sp = opts.space ? ' ' : '';
    if (h === 0) return m + 'min';
    if (m === 0) return opts.padMin ? h + 'h' + sp + '00min' : h + 'h';
    return h + 'h' + sp + pad(m) + 'min';
  };
  u.fmtDurSigned = (sec) => (sec >= 0 ? '+' : '-') + u.fmtDur(Math.abs(sec));
  u.fmtNum = (n, dec = 1) => (Number.isFinite(n) ? n.toFixed(dec).replace('.', ',') : '—');
  u.fmtPct = (n, dec = 1) => (n == null || !Number.isFinite(n) ? '—' : u.fmtNum(n, dec) + '%');
  u.fmtHours = (sec, dec = 1) => u.fmtNum(sec / 3600, dec) + 'h';
  u.pct = (a, b) => (b > 0 ? (a / b) * 100 : null);
  u.clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  u.hmsToSec = (h, m, s) => Math.round((Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0));

  /* ---------- Entrada/saída ---------- */
  u.download = (filename, text, mime = 'text/plain') => {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  u.copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fallback abaixo */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  };
  u.csvCell = (v) => {
    const s = v == null ? '' : String(v);
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  u.toCSV = (rows) => '\ufeff' + rows.map((r) => r.map(u.csvCell).join(';')).join('\r\n') + '\r\n';
  u.parseCSV = (text, delim) => {
    text = String(text).replace(/^\ufeff/, '');
    if (!delim) {
      const first = text.split(/\r?\n/).find((l) => l.trim()) || '';
      const counts = { ';': 0, ',': 0, '\t': 0, '|': 0 };
      let q = false;
      for (const ch of first) { if (ch === '"') q = !q; else if (!q && ch in counts) counts[ch]++; }
      delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      if (!counts[delim]) delim = ',';
    }
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = ''; rows.push(row); row = [];
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  };
  u.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  u.sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);

  /* ---------- Ícones SVG (traço, herdam currentColor) ---------- */
  const P = {
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    home: '<path d="M4 11l8-7 8 7v8a1.5 1.5 0 01-1.5 1.5H5.5A1.5 1.5 0 014 19z"/><path d="M9.5 20.5v-6h5v6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
    timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5"/>',
    book: '<path d="M5 4.5A1.5 1.5 0 016.5 3H19v15H6.5A1.5 1.5 0 005 19.5z"/><path d="M5 19.5A1.5 1.5 0 006.5 21H19v-3"/>',
    list: '<path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20"/><circle cx="4.5" cy="6.5" r=".8" fill="currentColor"/><circle cx="4.5" cy="12" r=".8" fill="currentColor"/><circle cx="4.5" cy="17.5" r=".8" fill="currentColor"/>',
    history: '<path d="M3.5 12a8.5 8.5 0 108.5-8.5A8.5 8.5 0 005.6 6.4"/><path d="M3.5 3.5v3.2h3.2M12 7.5V12l3 1.8"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9v.1a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    download: '<path d="M12 3.5v12M7 11l5 5 5-5M4.5 20.5h15"/>',
    upload: '<path d="M12 16.5v-12M7 9.5l5-5 5 5M4.5 20.5h15"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>',
    edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 00-3-3L5 17z"/><path d="M14.5 7.5l3 3"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5v-2a2 2 0 00-2-2h-7a2 2 0 00-2 2v7a2 2 0 002 2h2"/>',
    more: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
    left: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
    right: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
    up: '<path d="M5.5 14.5L12 8l6.5 6.5"/>',
    down: '<path d="M5.5 9.5L12 16l6.5-6.5"/>',
    focus: '<path d="M4 9V5.5A1.5 1.5 0 015.5 4H9M15 4h3.5A1.5 1.5 0 0120 5.5V9M20 15v3.5a1.5 1.5 0 01-1.5 1.5H15M9 20H5.5A1.5 1.5 0 014 18.5V15"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.3v.2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    restore: '<path d="M4 12a8 8 0 108-8 8 8 0 00-5.7 2.4L4 8.7"/><path d="M4 3.8v5h5"/>',
    drag: '<circle cx="9" cy="6" r="1.2" fill="currentColor"/><circle cx="15" cy="6" r="1.2" fill="currentColor"/><circle cx="9" cy="12" r="1.2" fill="currentColor"/><circle cx="15" cy="12" r="1.2" fill="currentColor"/><circle cx="9" cy="18" r="1.2" fill="currentColor"/><circle cx="15" cy="18" r="1.2" fill="currentColor"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    flag: '<path d="M5 21V4M5 4h11l-1.8 4L16 12H5"/>',
    swap: '<path d="M7 4l-4 4 4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>'
  };
  u.icon = (name, size = 18) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] || ''}</svg>`;
  u.ic = u.icon;
})();
