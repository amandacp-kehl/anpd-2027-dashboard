/* Aplicação: shell, roteamento por hash, tema, inicialização. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, C = A.config, esc = u.esc;

  const ROUTES = [
    { path: 'visao-geral', view: 'overview', label: 'Visão geral', icon: 'home' },
    { path: 'hoje', view: 'today', label: 'Hoje', icon: 'sun' },
    { path: 'cronometro', view: 'timer', label: 'Cronômetro', icon: 'timer' },
    { path: 'disciplinas', view: 'subjects', label: 'Disciplinas', icon: 'book' },
    { path: 'cronograma', view: 'schedule', label: 'Cronograma', icon: 'calendar' },
    { path: 'historico', view: 'history', label: 'Histórico', icon: 'history' },
    { path: 'relatorios', view: 'reports', label: 'Relatórios', icon: 'chart' },
    { path: 'desempenho', view: 'performance', label: 'Desempenho', icon: 'target' },
    { path: 'caderno-de-erros', view: 'notebook', label: 'Caderno de erros', icon: 'flag' },
    { path: 'configuracoes', view: 'settings', label: 'Configurações', icon: 'settings' }
  ];
  A.routes = ROUTES;

  /* ---------- Tema ---------- */
  A.setTheme = function (t) {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('anpd.theme', t); } catch (e) { /* ignore */ }
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0B1120' : '#F5F7FB';
    renderChrome();
  };
  A.actions.toggleTheme = () => A.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  A.actions.setThemeRadio = (el) => A.setTheme(el.value);
  A.on('themeReload', () => { let t = 'dark'; try { t = localStorage.getItem('anpd.theme') || 'dark'; } catch (e) { /* ignore */ } A.setTheme(t); });

  /* ---------- Sidebar ---------- */
  A.actions.toggleSidebar = () => {
    const c = document.documentElement.classList.toggle('sb-collapsed');
    try { localStorage.setItem('anpd.sidebar', c ? '1' : '0'); } catch (e) { /* ignore */ }
  };
  A.actions.moreMenu = (el) => {
    ui.menu(el, ROUTES.filter((r) => !['overview', 'today', 'timer', 'subjects'].includes(r.view)).map((r) => ({ label: r.label, icon: r.icon, fn: () => (location.hash = '#/' + r.path) }))
      .concat([{ sep: true }, { label: document.documentElement.dataset.theme === 'dark' ? 'Modo claro' : 'Modo escuro', icon: document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', fn: () => A.actions.toggleTheme() }, { label: 'Fazer backup', icon: 'download', fn: () => A.actions.backupNow() }]));
  };

  function renderChrome() {
    const route = current().route;
    const dark = document.documentElement.dataset.theme === 'dark';
    const nav = document.getElementById('nav');
    nav.innerHTML = ROUTES.map((r) => `<a class="nav-item ${r.view === route.view ? 'on' : ''}" href="#/${r.path}" ${r.view === route.view ? 'aria-current="page"' : ''} data-tip-nav="${esc(r.label)}" title="${esc(r.label)}">${u.icon(r.icon, 18)}<span class="nav-l">${esc(r.label)}</span>${r.view === 'timer' && S.active ? '<span class="nav-dot" aria-label="cronômetro ativo"></span>' : ''}</a>`).join('');
    const foot = document.getElementById('sb-foot');
    foot.innerHTML = `<button class="nav-item" data-action="toggleTheme" title="Alternar tema" aria-label="Alternar modo claro/escuro">${u.icon(dark ? 'sun' : 'moon', 18)}<span class="nav-l">${dark ? 'Modo claro' : 'Modo escuro'}</span></button>
      <button class="nav-item" data-action="backupNow" title="Fazer backup" aria-label="Fazer backup">${u.icon('download', 18)}<span class="nav-l">Fazer backup</span></button>
      <a class="nav-item" href="#/configuracoes" title="Configurações">${u.icon('settings', 18)}<span class="nav-l">Configurações</span></a>
      <div class="ver">v${C.APP_VERSION}</div>`;
    const tb = document.getElementById('tabbar');
    const tabs = ROUTES.slice(0, 4);
    tb.innerHTML = tabs.map((r) => `<a class="tab ${r.view === route.view ? 'on' : ''}" href="#/${r.path}">${u.icon(r.icon, 20)}<span>${r.view === 'overview' ? 'Visão' : esc(r.label)}</span>${r.view === 'timer' && S.active ? '<span class="nav-dot"></span>' : ''}</a>`).join('') + `<button class="tab ${['schedule', 'history', 'reports', 'performance', 'settings'].includes(route.view) ? 'on' : ''}" data-action="moreMenu" data-menu aria-haspopup="menu">${u.icon('menu', 20)}<span>Mais</span></button>`;
  }

  function renderTopbar() {
    const m = A.calc.metrics(), st = S.settings;
    const el = document.getElementById('topinfo');
    const left = m.daysToExam > 0 ? `${m.daysToExam} ${m.daysToExam === 1 ? 'dia' : 'dias'} para a prova` : m.daysToExam === 0 ? 'Dia da prova' : 'Prova realizada';
    el.innerHTML = `<span class="ti-date">${u.icon('calendar', 15)}<b>${u.weekdayName(m.today)}</b>, ${u.fmtDate(m.today)}</span><span class="ti-sep" aria-hidden="true"></span><span class="ti-exam" title="Prova em ${u.fmtDate(st.examDate)}">${u.icon('flag', 15)}${left}</span><span class="ti-sep" aria-hidden="true"></span><span class="ti-phase">${m.phase ? `Fase ${m.phase.number} · ${esc(m.phase.name)}` : m.beforeStart ? 'Antes do início' : 'Fase final concluída'}</span>`;
    document.getElementById('brand-name').textContent = st.projectName || 'ANPD 2027';
  }

  /* ---------- Roteamento ---------- */
  function current() {
    const h = (location.hash || '').replace(/^#\/?/, '');
    const parts = h.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
    const route = ROUTES.find((r) => r.path === parts[0]) || ROUTES[0];
    return { route, params: parts.slice(1) };
  }
  let lastToday = null, rafPending = false;

  function render() {
    if (!S.ready) return;
    const { route, params } = current();
    const view = A.views[route.view];
    const root = document.getElementById('view');
    const ae = document.activeElement;
    const keep = ae && root.contains(ae) && ae.id ? { id: ae.id, s: ae.selectionStart, e: ae.selectionEnd } : null;
    const scroll = document.getElementById('main').scrollTop;
    try { root.innerHTML = view.render(params); } catch (e) { console.error(e); root.innerHTML = `<div class="card"><h2>Erro ao exibir esta tela</h2><p class="muted">${esc(e.message)}</p></div>`; }
    renderChrome(); renderTopbar();
    if (A.timerUI) { A.timerUI.renderCompact(); A.timerUI.renderFocus(); }
    if (view.after) { try { view.after(root, params); } catch (e) { console.error(e); } }
    if (keep) { const n = document.getElementById(keep.id); if (n) { n.focus(); try { if (keep.s != null) n.setSelectionRange(keep.s, keep.e); } catch (e) { /* ignore */ } } }
    document.getElementById('main').scrollTop = scroll;
    if (!S.active) document.title = `${view.title} — ANPD 2027`;
    lastToday = u.today();
    if (A.timerUI) A.timerUI.tick();
  }
  A.rerender = render;
  const schedule = () => {
    if (rafPending) return; rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      if (document.querySelector('.dragging')) { setTimeout(schedule, 250); return; } // não recria a tela no meio de um arrastar-e-soltar
      render();
    });
  };

  let lastHashRoute = null;
  window.addEventListener('hashchange', () => {
    const { route } = current();
    if (route.view !== lastHashRoute) document.getElementById('main').scrollTop = 0;
    lastHashRoute = route.view;
    ui.closeMenu();
    render();
  });
  A.on('change', schedule);

  // Atualização periódica leve enquanto há cronômetro rodando ou o dia virou
  let ticks = 0;
  A.on('tick', () => {
    ticks++;
    const dayChanged = lastToday && u.today() !== lastToday;
    const periodic = S.active && S.active.state === 'running' && ticks % 20 === 0;
    if (!(dayChanged || periodic)) return;
    const ae = document.activeElement;
    const typing = ae && ae.closest && ae.closest('#view') && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName);
    if (dayChanged || (!typing && !document.querySelector('.dragging') && !document.querySelector('.menu'))) render();
  });

  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-submit]');
    if (!f) return;
    e.preventDefault();
    const fn = A.actions[f.dataset.submit];
    if (fn) Promise.resolve(fn(f, e)).catch((err) => { console.error(err); ui.toast('Erro: ' + err.message, { type: 'err' }); });
  });

  /* ---------- Inicialização ---------- */
  function fatal(msg) {
    document.getElementById('view').innerHTML = `<div class="card fatal"><h2>Não foi possível iniciar o banco de dados local</h2><p>${esc(msg)}</p><p class="muted">O aplicativo precisa do IndexedDB do navegador (não funciona em janelas anônimas de alguns navegadores). Seus dados anteriores, se existirem, não foram alterados.</p><button class="btn primary" onclick="location.reload()">Tentar novamente</button></div>`;
  }

  async function boot() {
    try { if (localStorage.getItem('anpd.sidebar') === '1') document.documentElement.classList.add('sb-collapsed'); } catch (e) { /* ignore */ }
    if (!('indexedDB' in window)) { fatal('IndexedDB indisponível neste navegador.'); return; }
    try { await A.initDB(); } catch (e) { console.error(e); fatal(e && e.message ? e.message : String(e)); return; }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
    A.on('dbclosed', () => ui.toast('O banco foi atualizado em outra aba. Recarregue esta página.', { type: 'err', timeout: 0 }));
    const rec = A.timer.recoveryInfo(); // antes de startLoop(), que atualiza o marcador de atividade
    A.timer.startLoop();
    lastHashRoute = current().route.view;
    if (!location.hash) history.replaceState(null, '', '#/visao-geral');
    render();
    if (A.firstRun) ui.toast('Bem-vinda! Metas, 26 disciplinas, fases e a Semana 1 já foram cadastradas. Dados ficam só neste navegador.', { type: 'ok', timeout: 9000 });
    // recuperação de cronômetro ativo
    if (rec) { A.timer._prompting = true; A.timerUI.recovery(rec); }
    else if (S.active) A.timer.checkpoint();
    // cópia local de recuperação diária
    try {
      const snaps = await A.data.listSnapshots();
      if (A.calc.validSessions().length && (!snaps.length || u.now() - snaps[0].createdAt > 86400000)) A.data.snapshot('automática');
    } catch (e) { /* ignore */ }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.ready) { A.data.load().then(() => A.emit('change', {})); } });
  }
  window.addEventListener('error', (e) => console.error('Erro não tratado:', e.message));
  window.addEventListener('unhandledrejection', (e) => console.error('Promise rejeitada:', e.reason));
  document.addEventListener('DOMContentLoaded', boot);
})();
