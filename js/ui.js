/* Componentes de interface: modais, confirmações, toasts, tooltips, menus e delegação de eventos. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, C = A.config;
  const ui = (A.ui = {});
  A.actions = {};
  const esc = u.esc;

  /* ---------- Delegação de eventos ---------- */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    const fn = A.actions[el.dataset.action];
    if (!fn) { console.warn('Ação desconhecida:', el.dataset.action); return; }
    if (el.tagName !== 'A') e.preventDefault();
    if (!ui._menuOpening) ui.closeMenu();
    Promise.resolve(fn(el, e)).catch((err) => { console.error(err); ui.toast('Ocorreu um erro: ' + (err && err.message ? err.message : err), { type: 'err' }); });
  });
  ['change', 'input'].forEach((evt) => document.addEventListener(evt, (e) => {
    const el = e.target.closest('[data-' + evt + ']');
    if (!el) return;
    const fn = A.actions[el.dataset[evt]];
    if (fn) Promise.resolve(fn(el, e)).catch((err) => console.error(err));
  }));
  document.addEventListener('mousedown', (e) => { if (menuEl && !menuEl.contains(e.target) && !e.target.closest('[data-menu]')) ui.closeMenu(); });

  /* ---------- Modais ---------- */
  const stack = [];
  let seq = 0;
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  ui.modal = function (o) {
    const root = document.getElementById('modals');
    const id = 'modal-' + ++seq;
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${o.size || 'md'} ${o.className || ''}" role="dialog" aria-modal="true" aria-labelledby="${id}-t">
      <header class="modal-h"><h2 id="${id}-t">${esc(o.title || '')}</h2>${o.hideClose ? '' : `<button type="button" class="icon-btn" data-modal-close aria-label="Fechar">${u.icon('x')}</button>`}</header>
      <div class="modal-body">${o.body || ''}</div>${o.footer ? `<footer class="modal-f">${o.footer}</footer>` : ''}</div>`;
    const prev = document.activeElement;
    const m = { el: wrap, id, dismissible: o.dismissible !== false, prev, onClose: o.onClose };
    m.body = wrap.querySelector('.modal-body');
    m.close = (result) => {
      const i = stack.indexOf(m);
      if (i < 0) return;
      stack.splice(i, 1);
      wrap.remove();
      if (!stack.length) document.documentElement.classList.remove('modal-open');
      if (prev && prev.focus && document.contains(prev)) { try { prev.focus(); } catch (e) { /* ignore */ } }
      if (m.onClose) m.onClose(result);
    };
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap && m.dismissible && o.backdropClose !== false && o.backdropClose) m.close(); });
    wrap.addEventListener('click', (e) => { if (e.target.closest('[data-modal-close]')) { e.preventDefault(); m.close(); } });
    root.appendChild(wrap);
    stack.push(m);
    document.documentElement.classList.add('modal-open');
    const first = wrap.querySelector('[autofocus]') || wrap.querySelector('.modal-body input:not([type=hidden]):not([type=checkbox]):not([type=radio]), .modal-body select, .modal-body textarea') || wrap.querySelector('.modal-f button.primary, .modal-f button') || wrap.querySelector('[data-modal-close]');
    if (first) setTimeout(() => { try { first.focus(); } catch (e) { /* ignore */ } }, 30);
    return m;
  };
  ui.topModal = () => stack[stack.length - 1] || null;
  ui.hasModal = () => stack.length > 0;
  ui.closeAll = () => { while (stack.length) stack[stack.length - 1].close(); };

  document.addEventListener('keydown', (e) => {
    const m = stack[stack.length - 1];
    if (!m) return;
    if (e.key === 'Escape' && m.dismissible) { e.preventDefault(); m.close(); return; }
    if (e.key === 'Tab') {
      const f = Array.from(m.el.querySelectorAll(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /** Modal com formulário. onSubmit(formData, form) → string (erro, mantém aberto) | undefined (fecha). */
  ui.formModal = function (o) {
    const fid = 'f' + ++seq;
    const m = ui.modal({
      title: o.title, size: o.size, dismissible: o.dismissible, className: o.className,
      body: `<form id="${fid}" novalidate autocomplete="off">${o.body}<div class="form-error" role="alert" aria-live="assertive"></div></form>`,
      footer: `${o.extraFooter || ''}<span class="spacer"></span><button type="button" class="btn" data-modal-close>${esc(o.cancelLabel || 'Cancelar')}</button><button type="submit" form="${fid}" class="btn ${o.danger ? 'danger' : 'primary'}">${esc(o.submitLabel || 'Salvar')}</button>`,
      onClose: o.onClose
    });
    const form = m.el.querySelector('form');
    const errEl = form.querySelector('.form-error');
    m.showError = (msg) => { errEl.textContent = msg || ''; errEl.classList.toggle('on', !!msg); if (msg) errEl.scrollIntoView({ block: 'nearest' }); };
    let busy = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      const btn = m.el.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        const err = await o.onSubmit(new FormData(form), form, m);
        if (typeof err === 'string' && err) { m.showError(err); } else m.close(true);
      } catch (ex) { console.error(ex); m.showError('Erro ao salvar: ' + (ex && ex.message ? ex.message : ex)); }
      busy = false; btn.disabled = false;
    });
    form.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); form.requestSubmit(); } });
    if (o.onOpen) o.onOpen(m, form);
    return m;
  };

  ui.confirm = function (o) {
    return new Promise((resolve) => {
      let done = false;
      const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const m = ui.modal({
        title: o.title || 'Confirmar', size: 'sm', onClose: () => fin(false),
        body: `<div class="confirm-msg">${o.html ? o.message : esc(o.message || '')}</div>`,
        footer: `<span class="spacer"></span><button type="button" class="btn" data-c="no">${esc(o.cancelLabel || 'Cancelar')}</button>${(o.extra || []).map((x, i) => `<button type="button" class="btn" data-c="x${i}">${esc(x.label)}</button>`).join('')}<button type="button" class="btn ${o.danger ? 'danger' : 'primary'}" data-c="yes">${esc(o.confirmLabel || 'Confirmar')}</button>`
      });
      m.el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-c]');
        if (!b) return;
        const c = b.dataset.c;
        fin(c === 'yes' ? true : c === 'no' ? false : (o.extra[Number(c.slice(1))].value));
        m.close();
      });
      const yes = m.el.querySelector('[data-c=yes]');
      if (yes) setTimeout(() => yes.focus(), 40);
    });
  };
  /** Confirmação que exige digitar uma palavra. */
  ui.confirmTyped = function (o) {
    return new Promise((resolve) => {
      let done = false;
      const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const m = ui.modal({
        title: o.title, size: 'sm', onClose: () => fin(false),
        body: `<div class="confirm-msg">${o.message}</div><label class="field"><span>Digite <strong>${esc(o.word)}</strong> para confirmar</span><input id="typed-confirm" type="text" autocomplete="off"></label>`,
        footer: `<span class="spacer"></span><button class="btn" type="button" data-c="no">Cancelar</button><button class="btn danger" type="button" data-c="yes" disabled>${esc(o.confirmLabel || 'Apagar')}</button>`
      });
      const inp = m.el.querySelector('#typed-confirm'), yes = m.el.querySelector('[data-c=yes]');
      inp.addEventListener('input', () => { yes.disabled = inp.value.trim().toUpperCase() !== o.word.toUpperCase(); });
      m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { fin(b.dataset.c === 'yes'); m.close(); } });
    });
  };

  /* ---------- Toasts ---------- */
  ui.toast = function (msg, o = {}) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + (o.type || 'info');
    el.innerHTML = `<span class="t-ic">${u.icon(o.type === 'err' ? 'alert' : o.type === 'ok' ? 'check' : 'info', 16)}</span><span class="t-msg">${esc(msg)}</span>`;
    if (o.action) {
      const b = document.createElement('button');
      b.className = 'btn sm'; b.type = 'button'; b.textContent = o.action.label;
      b.addEventListener('click', () => { o.action.fn(); el.remove(); });
      el.appendChild(b);
    }
    const x = document.createElement('button');
    x.className = 'icon-btn sm'; x.type = 'button'; x.setAttribute('aria-label', 'Dispensar'); x.innerHTML = u.icon('x', 14);
    x.addEventListener('click', () => el.remove());
    el.appendChild(x);
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    const to = o.timeout != null ? o.timeout : o.type === 'err' ? 8000 : 4000;
    if (to) setTimeout(() => el.remove(), to);
    return el;
  };

  /* ---------- Tooltip ---------- */
  let tipEl = null, tipTarget = null;
  function tipShow(t, x, y) {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    const txt = t.getAttribute('data-tip');
    if (tipTarget !== t) { tipEl.textContent = txt; tipTarget = t; }
    tipEl.classList.add('on');
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    let left = x + 14, top = y + 16;
    if (left + w > window.innerWidth - 8) left = Math.max(8, x - w - 14);
    if (top + h > window.innerHeight - 8) top = Math.max(8, y - h - 14);
    tipEl.style.left = left + 'px'; tipEl.style.top = top + 'px';
  }
  function tipHide() { if (tipEl) tipEl.classList.remove('on'); tipTarget = null; }
  document.addEventListener('pointermove', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) tipShow(t, e.clientX, e.clientY); else tipHide(); });
  document.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-tip]'); if (t) { const b = t.getBoundingClientRect(); tipShow(t, b.left + b.width / 2, b.top); } });
  document.addEventListener('focusout', tipHide);
  document.addEventListener('scroll', tipHide, true);

  /* ---------- Menu suspenso ---------- */
  let menuEl = null;
  ui.closeMenu = () => { if (menuEl) { menuEl.remove(); menuEl = null; } };
  ui.menu = function (anchor, items) {
    ui.closeMenu();
    ui._menuOpening = true; setTimeout(() => (ui._menuOpening = false), 0);
    menuEl = document.createElement('div');
    menuEl.className = 'menu'; menuEl.setAttribute('role', 'menu');
    items.filter(Boolean).forEach((it) => {
      if (it.sep) { const s = document.createElement('div'); s.className = 'sep'; menuEl.appendChild(s); return; }
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'menuitem'); b.className = 'menu-item' + (it.danger ? ' danger' : '');
      b.innerHTML = (it.icon ? u.icon(it.icon, 16) : '') + `<span>${esc(it.label)}</span>`;
      b.addEventListener('click', () => { ui.closeMenu(); it.fn(); });
      menuEl.appendChild(b);
    });
    document.body.appendChild(menuEl);
    const b = anchor.getBoundingClientRect(), w = menuEl.offsetWidth, h = menuEl.offsetHeight;
    let left = Math.min(window.innerWidth - w - 8, Math.max(8, b.right - w));
    let top = b.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, b.top - h - 4);
    menuEl.style.left = left + 'px'; menuEl.style.top = top + 'px';
    const f = menuEl.querySelector('button'); if (f) f.focus();
    menuEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { ui.closeMenu(); anchor.focus(); }
      const bs = Array.from(menuEl.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    });
  };

  /* ---------- Fragmentos de HTML reutilizáveis ---------- */
  ui.subjectColor = (sub) => {
    if (!sub) return 'var(--text2)';
    if (sub.color) return sub.color;
    const g = C.GROUPS.find((x) => x.id === sub.group);
    const fallback = g ? `var(${g.cssVar})` : 'var(--text2)';
    return /^[A-Z]{2}\d{2}$/.test(sub.id) ? `var(--s-${sub.id}, ${fallback})` : fallback; // cor própria de cada disciplina (css/styles.css)
  };
  ui.groupColor = (gid) => { const g = C.GROUPS.find((x) => x.id === gid); return g ? `var(${g.cssVar})` : 'var(--text2)'; };
  ui.bar = (pct, o = {}) => {
    const v = pct == null ? 0 : pct;
    return `<div class="bar ${o.size || ''} ${v > 100 ? 'over' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(u.clamp(v, 0, 100))}"${o.label ? ` aria-label="${esc(o.label)}"` : ''}><span class="fill" style="width:${u.clamp(v, 0, 100)}%;background:${o.color || 'var(--accent)'}"></span>${o.marker != null ? `<i class="marker" style="left:${u.clamp(o.marker, 0, 100)}%" title="Planejado até ontem"></i>` : ''}</div>`;
  };
  ui.empty = (icon, title, text, action = '') => `<div class="empty"><span class="empty-ic">${u.icon(icon, 26)}</span><strong>${esc(title)}</strong><p>${esc(text || '')}</p>${action}</div>`;
  ui.subjectOptions = function (selected, o = {}) {
    let html = '';
    C.GROUPS.forEach((g) => {
      const subs = S.subjects.filter((s) => s.group === g.id && (!s.archived || s.id === selected || o.archived));
      if (!subs.length) return;
      html += `<optgroup label="${esc(g.name)}">` + subs.map((s) => `<option value="${esc(s.id)}"${s.id === selected ? ' selected' : ''}>${esc(s.id)} — ${esc(s.name)}${s.archived ? ' (arquivada)' : ''}</option>`).join('') + '</optgroup>';
    });
    return html;
  };
  ui.typeOptions = (selected) => (S.settings.activityTypes || C.ACTIVITY_TYPES).filter((t) => !t.hidden || t.id === selected)
    .map((t) => `<option value="${esc(t.id)}"${t.id === selected ? ' selected' : ''}>${esc(t.label)}</option>`).join('');
  ui.topicList = (subjectId) => {
    const sub = S.maps.subjects.get(subjectId);
    return (sub ? sub.topics : []).map((t) => `<option value="${esc(t.name)}"></option>`).join('');
  };
  ui.subjectChip = (sub) => sub ? `<span class="sid" style="--sc:${ui.subjectColor(sub)}">${esc(sub.id)}</span>` : '<span class="sid">?</span>';
  ui.pill = (text, cls = '') => `<span class="pill ${cls}">${esc(text)}</span>`;
  ui.statusPill = (st) => {
    const map = { planned: ['Planejada', 'p-muted', 'clock'], in_progress: ['Em andamento', 'p-blue', 'play'], partial: ['Parcial', 'p-orange', 'timer'], done: ['Concluída', 'p-green', 'check'], postponed: ['Adiada', 'p-muted', 'swap'], cancelled: ['Cancelada', 'p-red', 'x'] };
    const [l, c, i] = map[st] || map.planned;
    return `<span class="pill ${c}">${u.icon(i, 12)}${l}</span>`;
  };
  ui.paceBadge = (level) => {
    const map = { ahead: ['Adiantada', 'p-green', 'trend'], ok: ['Dentro do planejamento', 'p-blue', 'check'], attention: ['Atenção', 'p-orange', 'alert'], late: ['Atrasada', 'p-red', 'alert'], none: ['Sem dias encerrados', 'p-muted', 'clock'] };
    const [l, c, i] = map[level] || map.none;
    return `<span class="pill ${c}">${u.icon(i, 12)}${l}</span>`;
  };
  ui.iconBtn = (icon, action, label, data = '', cls = '') => `<button type="button" class="icon-btn ${cls}" data-action="${action}" ${data} aria-label="${esc(label)}" title="${esc(label)}">${u.icon(icon, 16)}</button>`;
  ui.hms = (id, sec = 0) => {
    sec = Math.max(0, Math.floor(sec));
    return `<div class="hms"><label class="field sm"><span>Horas</span><input type="number" min="0" max="999" step="1" name="${id}_h" id="${id}_h" value="${Math.floor(sec / 3600)}" inputmode="numeric"></label>
      <label class="field sm"><span>Minutos</span><input type="number" min="0" max="59" step="1" name="${id}_m" id="${id}_m" value="${Math.floor((sec % 3600) / 60)}" inputmode="numeric"></label>
      <label class="field sm"><span>Segundos</span><input type="number" min="0" max="59" step="1" name="${id}_s" id="${id}_s" value="${sec % 60}" inputmode="numeric"></label></div>`;
  };
  ui.readHms = (fd, id) => u.hmsToSec(fd.get(id + '_h'), fd.get(id + '_m'), fd.get(id + '_s'));

  ui.playSound = function () {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx(), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 660; g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.65);
      setTimeout(() => ctx.close(), 900);
    } catch (e) { /* som é opcional */ }
  };
})();
