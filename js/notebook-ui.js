/* Caderno de erros — interface (visão geral, disciplinas, questões, revisões, evolução e modo prática).
 * Somente leitura ao abrir; gravações só por ação do usuário, via A.data.mutateNotebook (atômico). Todo texto é escapado. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, esc = u.esc, L = A.lucide;
  const NB = A.notebook, n = NB.n, today = NB.today;
  const { nbOf, allItems, groupSubject, groupLabel, subj, subjName, label, overdue, getIt, mutItem, CAUSES } = NB;
  const effResult = NB.effResult, groupOf = NB.groupOf;

  const TABS = [['visao', 'Visão geral', 'layout-grid'], ['disciplinas', 'Disciplinas', 'library'], ['questoes', 'Questões', 'list'], ['revisoes', 'Revisões', 'repeat'], ['evolucao', 'Evolução', 'trending-up']];
  const ICON = { CB01: 'languages', CB02: 'badge-check', CB03: 'landmark', CB04: 'scale', CB05: 'lock', CB06: 'users', CB07: 'globe', CB08: 'file-text', CB09: 'shield-check', CE01: 'chart-column', CE02: 'sigma', CE03: 'trending-up', CE04: 'code-xml', CE05: 'table', CE06: 'brain', CE07: 'network', CE08: 'sparkles', CE09: 'database', CE10: 'layers', CE11: 'coins', CE12: 'gavel', DI01: 'pen-line', DI02: 'notebook-pen', DI03: 'repeat', SI01: 'clipboard-list', SI02: 'circle-x' };
  const gIcon = (g) => (g === 'CE09:BD' ? 'server' : ICON[groupSubject(g)] || 'book-open');
  const gColor = (g) => (g === 'CE09:BD' ? 'color-mix(in srgb, var(--s-CE09, #14b8a6) 50%, #06b6d4)' : ui.subjectColor(subj(groupSubject(g))));
  const tile = (g, size = 40) => `<span class="nb2-tile" style="--sc:${gColor(g)};--ts:${size}px" aria-hidden="true">${L(gIcon(g), Math.round(size * 0.5))}</span>`;
  const LEARN = { nao_entendi: 'Ainda não entendi', preciso_revisar: 'Preciso revisar', entendi: 'Entendi', dominei: 'Dominei' };
  const LEARN_STATUS = { nao_entendi: 'a_revisar', preciso_revisar: 'em_revisao', entendi: 'em_revisao', dominei: 'dominado' };
  const STATUS = NB.STATUS, ANS = { C: 'Certo', E: 'Errado', branco: 'Em branco' };
  const plural = (k, a, b) => `${k} ${k === 1 ? a : b}`;

  /* ---------- Estado da interface (apenas memória) ---------- */
  const V = { tab: 'visao', subject: null, theme: null, metric: 'erro', series: 'liquida', sort: 'erros', limit: 12, fopen: false, more: {}, q: { q: '', g: '', tema: '', week: '', event: '', prova: '', res: '', mark: '', learn: '', due: '' } };
  let P = null; // sessão de prática

  /* ---------- Conjuntos e métricas ---------- */
  const live = () => allItems().filter((it) => !it.archived);
  const exam = () => live().filter((it) => it.kind !== 'reforco');
  const isE = (it) => effResult(it) === 'erro', isB = (it) => effResult(it) === 'branco', isP = (it) => effResult(it) === 'pendente';
  const study = (it) => it.status !== 'dominado' && (isE(it) || isB(it));
  const wrongAtt = (it) => (it.attempts || []).filter((a) => !a.correct).length;
  const weekStart = (d) => u.weekStart(d);
  const weekName = (ws) => { const k = calc.weekNumber(ws); return k ? `Semana ${u.pad(k)}` : `Semana de ${u.fmtDM(ws)}`; };
  const eventName = (it) => (it.source === 'manual' ? it.examName || 'Registro manual' : `Simulado de ${u.fmtDM(it.eventDate)}`);
  const stat = (items) => {
    const t = { total: items.length, erro: 0, branco: 0, pend: 0, dom: 0, open: 0, due: 0, wrong: 0, temas: new Set(), events: new Set() };
    items.forEach((it) => { if (isE(it)) t.erro++; else if (isB(it)) t.branco++; else if (isP(it)) t.pend++; if (it.status === 'dominado') t.dom++; if (study(it)) { t.open++; t.temas.add(n(it.tema)); } if (overdue(it)) t.due++; t.wrong += wrongAtt(it); t.events.add(it.event); });
    t.score = (items.filter((it) => it.status !== 'dominado' && isE(it)).length) * 2 + items.filter((it) => it.status !== 'dominado' && isB(it)).length + t.wrong * 2 + t.due * 2 + (t.events.size > 1 ? 3 : 0);
    t.prog = t.total ? t.dom / t.total : 0;
    return t;
  };
  const level = (sc) => (sc >= 6 ? ['Alta', 'hi'] : sc >= 3 ? ['Média', 'md'] : ['Baixa', 'lo']);
  const TIP = 'Prioridade = erros ×2 + brancos + novas tentativas erradas ×2 + revisões vencidas ×2 + 3 se o tema aparece em mais de um simulado (apenas itens ainda não dominados). É uma ordenação sua, sem peso de edital.';
  const groupsOf = (items) => { const m = new Map(); items.forEach((it) => { const g = groupOf(it); if (!m.has(g)) m.set(g, []); m.get(g).push(it); }); return m; };
  const gOrder = new Map();
  const ordG = (g) => { if (!gOrder.size) S.subjects.forEach((s, i) => gOrder.set(s.id, i)); return gOrder.get(groupSubject(g)) ?? 999; };
  const themesOf = (items) => { const m = new Map(); items.forEach((it) => { const k = n(it.tema) || '—'; if (!m.has(k)) m.set(k, { key: k, name: it.tema || 'Sem tema', items: [] }); m.get(k).items.push(it); }); return [...m.values()]; };
  const go = (tab) => { const h = '#/caderno-de-erros' + (tab && tab !== 'visao' ? '/' + tab : ''); V.tab = tab; if (location.hash === h || (!tab && location.hash === '#/caderno-de-erros')) A.rerender(); else location.hash = h; };

  /* ---------- Peças visuais ---------- */
  const resPill = (it) => { const r = effResult(it); return r ? `<span class="nb2-pill ${r}">${r === 'erro' ? 'Erro' : r === 'branco' ? 'Em branco' : 'Aguardando confirmação'}</span>` : '<span class="nb2-pill ref">Reforço</span>'; };
  const stPill = (it) => `<span class="nb2-pill st-${it.status}">${esc(STATUS[it.status])}</span>`;
  const bar = (v, color, lab) => `<div class="nb2-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v * 100)}" aria-label="${esc(lab || 'Progresso')}"><span style="width:${Math.round(v * 100)}%;${color ? `background:${color}` : ''}"></span></div>`;
  const empty = (icon, title, text, actions) => `<div class="nb2-empty">${L(icon, 36)}<h3>${esc(title)}</h3><p>${esc(text)}</p>${actions || ''}</div>`;

  /* ---------- Cabeçalho ---------- */
  function headerHtml() {
    const k = exam().filter(study).length, sess = nbOf().session;
    return `<div class="nb2-head"><div><h1>Caderno de erros</h1><p class="nb2-sub">${k ? `${plural(k, 'questão', 'questões')} para estudar` : exam().length ? 'Nada pendente de estudo agora' : 'Comece importando ou adicionando questões'}${sess ? ` · prática em andamento` : ''}</p></div>
      <div class="nb2-head-act"><button class="btn primary lg" data-action="nbStart" data-s="smart" ${k ? '' : 'disabled'}>${L('play', 17)} Iniciar revisão</button><button class="btn lg" data-action="nbNew">${L('plus', 17)} Adicionar questão</button>
      <details class="nb2-more"><summary class="btn lg icon" aria-label="Mais ações">${L('ellipsis', 18)}</summary><div class="nb2-menu" role="menu"><button role="menuitem" data-action="nbImport">${L('upload', 16)} Importar TXT ou JSON</button><button role="menuitem" data-action="nbExport">${L('download', 16)} Exportar (privado)</button><button role="menuitem" data-action="nbPrint">${L('printer', 16)} Imprimir lista de reforço</button>${nbOf().adjSource ? `<button role="menuitem" data-action="nbAdjOpen">${L('calendar-clock', 16)} Ajustes de revisão do plano</button>` : ''}${Object.keys(nbOf().adjustments || {}).length ? `<button role="menuitem" data-action="nbAdjUndo">${L('rotate-ccw', 16)} Desfazer ajustes aplicados</button>` : ''}</div></details></div></div>
      <nav class="nb2-tabs" role="tablist" aria-label="Seções do caderno">${TABS.map(([id, t, ic]) => `<button role="tab" class="nb2-tab ${V.tab === id ? 'on' : ''}" aria-selected="${V.tab === id}" data-action="nbTab" data-t="${id}">${L(ic, 16)}<span>${t}</span></button>`).join('')}</nav>`;
  }

  /* ---------- Visão geral ---------- */
  function kpiHtml() {
    const ex = exam(), e = ex.filter(isE).length, b = ex.filter(isB).length, due = live().filter(overdue).length, dom = live().filter((it) => it.status === 'dominado').length;
    const k = (cls, icon, num, lab, act) => `<button class="nb2-kpi ${cls}" data-action="nbKpi" data-k="${act}"><span class="nb2-kpi-i">${L(icon, 20)}</span><span class="nb2-kpi-n">${num}</span><span class="nb2-kpi-l">${lab}</span></button>`;
    const pend = ex.filter(isP), ch = ex.filter((it) => it.flag === 'chute').length, du = ex.filter((it) => it.flag === 'duvida').length;
    return `<div class="nb2-kpis">${k('red', 'circle-x', e, 'Erros', 'erro')}${k('amb', 'circle-dashed', b, 'Em branco', 'branco')}${k('blu', 'calendar-clock', due, 'Revisar hoje', 'hoje')}${k('grn', 'circle-check', dom, 'Dominados', 'dominado')}</div>
      ${pend.length ? `<div class="nb2-note">${L('triangle-alert', 16)}<span>${pend.length === 1 ? `${esc(label(pend[0]))} aguarda sua confirmação (não conta como erro nem branco).` : `${pend.length} questões aguardam sua confirmação.`}</span>${pend.length === 1 ? `<button class="btn sm" data-action="nbResolve" data-occ="${esc(pend[0].occ)}" data-v="E">Marquei E</button><button class="btn sm" data-action="nbResolve" data-occ="${esc(pend[0].occ)}" data-v="branco">Deixei em branco</button>` : '<button class="btn sm" data-action="nbKpi" data-k="pendente">Ver</button>'}</span></div>` : ''}
      ${ch || du ? `<p class="nb2-minor">${ch ? `<button class="nb2-link" data-action="nbKpi" data-k="chute">${plural(ch, 'chute', 'chutes')}</button>` : ''}${ch && du ? ' · ' : ''}${du ? `<button class="nb2-link" data-action="nbKpi" data-k="duvida">${plural(du, 'dúvida', 'dúvidas')}</button>` : ''}</p>` : ''}`;
  }
  function barsHtml() {
    const rows = [...groupsOf(exam()).entries()].map(([g, items]) => { const t = stat(items); return { g, t, v: V.metric === 'erro' ? t.erro : V.metric === 'branco' ? t.branco : t.erro + t.branco }; }).filter((r) => r.v > 0).sort((a, b) => b.v - a.v || ordG(a.g) - ordG(b.g));
    const max = Math.max(1, ...rows.map((r) => r.v));
    const seg = (m, t) => `<button class="nb2-seg ${V.metric === m ? 'on' : ''}" data-action="nbMetric" data-m="${m}" aria-pressed="${V.metric === m}">${t}</button>`;
    return `<section class="nb2-card"><header class="nb2-ch"><div><h3>Onde estou errando mais?</h3><p>Quantidade de questões no caderno — não é taxa de erro.</p></div><div class="nb2-segs">${seg('erro', 'Erros')}${seg('branco', 'Em branco')}${seg('total', 'Total')}</div></header>
      ${rows.length ? `<ol class="nb2-hbars">${rows.slice(0, 10).map((r) => `<li><button data-action="nbGoSubject" data-g="${esc(r.g)}" aria-label="${esc(groupLabel(r.g))}: ${r.v}. Abrir disciplina">${tile(r.g, 30)}<span class="nb2-hb-n">${esc(groupLabel(r.g))}</span><span class="nb2-hb-t"><span style="width:${(r.v / max) * 100}%;background:${gColor(r.g)}"></span></span><b>${r.v}</b></button></li>`).join('')}</ol>${rows.length > 10 ? `<button class="nb2-link" data-action="nbTab" data-t="disciplinas">Ver todas as ${rows.length} disciplinas</button>` : ''}` : '<p class="nb2-muted">Nada para mostrar nesta métrica.</p>'}</section>`;
  }
  function donutHtml() {
    const its = live(), c = { a_revisar: 0, em_revisao: 0, dominado: 0 }; its.forEach((it) => c[it.status]++);
    const tot = its.length, cols = { a_revisar: 'var(--red)', em_revisao: 'var(--orange)', dominado: 'var(--green)' };
    const slices = Object.keys(c).map((k) => ({ label: STATUS[k], value: c[k], color: cols[k], tip: `${STATUS[k]}: ${c[k]}` }));
    return `<section class="nb2-card"><header class="nb2-ch"><div><h3>Situação das revisões</h3><p>Como cada questão está no seu aprendizado.</p></div></header>
      <div class="nb2-donut">${A.charts.donut({ slices, center: { big: String(tot), small: tot === 1 ? 'questão' : 'questões' }, aria: `Situação das revisões: ${slices.map((s) => `${s.label} ${s.value}`).join(', ')}` })}
      <ul class="nb2-leg">${Object.keys(c).map((k) => `<li><span class="sw" style="background:${cols[k]}"></span><span>${STATUS[k]}</span><b>${c[k]}</b><em>${tot ? Math.round((c[k] / tot) * 100) : 0}%</em></li>`).join('')}</ul></div></section>`;
  }
  function weeklyPoints() {
    const nb = nbOf(), items = allItems(), by = new Map();
    const get = (ws) => { if (!by.has(ws)) by.set(ws, { ws, ac: 0, er: 0, br: 0, ev: 0, open: 0, an: 0, ak: 0 }); return by.get(ws); };
    Object.values(nb.events).forEach((ev) => {
      if (!ev.summary) return;
      const P2 = Object.values(ev.summary.provas), w = get(weekStart(ev.date)), pend = items.filter((it) => it.event === ev.id && it.result === 'pendente');
      w.ac += P2.reduce((s, p) => s + (p.acertos || 0), 0); w.er += P2.reduce((s, p) => s + (p.erros || 0), 0) + pend.filter((it) => it.resolution === 'E').length; w.br += P2.reduce((s, p) => s + (p.brancos || 0), 0) + pend.filter((it) => it.resolution === 'branco').length; w.open += pend.filter((it) => !it.resolution).length; w.ev++;
    });
    items.forEach((it) => (it.attempts || []).forEach((a) => { const w = get(weekStart(a.date)); w.an++; if (a.correct) w.ak++; }));
    return [...by.values()].sort((a, b) => (a.ws < b.ws ? -1 : 1));
  }
  const SERIES = { liquida: ['Líquida', (w) => (w.ev ? w.ac - w.er : null), (v) => String(v)], erros: ['Erros', (w) => (w.ev ? w.er : null), (v) => String(v)], brancos: ['Brancos', (w) => (w.ev ? w.br : null), (v) => String(v)], aprov: ['Aproveitamento', (w) => (w.ev && w.ac + w.er + w.br ? w.ac / (w.ac + w.er + w.br) : null), (v) => Math.round(v * 100) + '%'], tent: ['Novas tentativas', (w) => (w.an ? w.ak / w.an : null), (v) => Math.round(v * 100) + '%'] };
  function evoCard() {
    const pts = weeklyPoints(), [nm, fn, fmt] = SERIES[V.series];
    const data = pts.map((w) => ({ w, v: fn(w) })).filter((d) => d.v != null);
    const seg = Object.entries(SERIES).map(([k, s]) => `<button class="nb2-seg ${V.series === k ? 'on' : ''}" data-action="nbSeries" data-s="${k}" aria-pressed="${V.series === k}">${s[0]}</button>`).join('');
    let body;
    if (!data.length) body = `<p class="nb2-muted">${V.series === 'tent' ? 'Ainda não há novas tentativas registradas.' : 'Nenhum simulado com resumo cadastrado.'}</p>`;
    else if (data.length === 1) body = `<div class="nb2-one"><span>${esc(weekName(data[0].w.ws))}</span><b>${esc(fmt(data[0].v))}</b><em>${nm}</em></div><p class="nb2-muted">${L('info', 14)} A evolução aparecerá após o próximo simulado.</p>`;
    else {
      const W = 560, H = 190, pl = 34, pr = 14, pt = 18, pb = 30, vs = data.map((d) => d.v), mn = Math.min(...vs), mx = Math.max(...vs), sp = mx - mn || 1, lo = mn >= 0 ? Math.max(0, mn - sp * 0.4) : mn - sp * 0.4, hi = mx + sp * 0.2;
      const x = (i) => pl + (i * (W - pl - pr)) / (data.length - 1), y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
      body = `<svg class="nb2-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nm + ' por semana: ' + data.map((d) => weekName(d.w.ws) + ' ' + fmt(d.v)).join('; '))}"><line x1="${pl}" x2="${W - pr}" y1="${y(lo)}" y2="${y(lo)}" class="ax"/><polyline fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" points="${data.map((d, i) => `${x(i)},${y(d.v)}`).join(' ')}"/>${data.map((d, i) => `<circle cx="${x(i)}" cy="${y(d.v)}" r="5" fill="var(--blue)" tabindex="0" data-tip="${esc(weekName(d.w.ws) + ': ' + fmt(d.v))}"/><text x="${x(i)}" y="${y(d.v) - 10}" text-anchor="middle" class="vl">${esc(fmt(d.v))}</text><text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="xl">${esc(u.fmtDM(d.w.ws))}</text>`).join('')}</svg>`;
    }
    const open = pts.some((w) => w.open);
    return `<section class="nb2-card nb2-wide"><header class="nb2-ch"><div><h3>Evolução semanal</h3><p>Resultados dos simulados cadastrados e das novas tentativas.</p></div><div class="nb2-segs">${seg}</div></header>${body}
      ${data.length ? `<details class="nb2-alt"><summary>Ver dados em tabela</summary><table class="table compact"><thead><tr><th>Semana</th><th class="num">${nm}</th></tr></thead><tbody>${data.map((d) => `<tr><td>${esc(weekName(d.w.ws))}</td><td class="num">${esc(fmt(d.v))}</td></tr>`).join('')}</tbody></table></details>` : ''}
      ${open && V.series !== 'tent' ? '<p class="nb2-muted">Há uma pendência de confirmação: os valores consideram só o que já foi confirmado.</p>' : ''}</section>`;
  }
  function resumeBanner() {
    const s = nbOf().session; if (!s) return '';
    return `<div class="nb2-note blu">${L('play', 16)}<span>Prática em andamento: questão ${s.i + 1} de ${s.queue.length}.</span><button class="btn sm primary" data-action="nbResume">Continuar</button><button class="btn sm ghost" data-action="nbDropSession">Descartar</button></div>`;
  }
  function visaoHtml() { return `${resumeBanner()}${kpiHtml()}<div class="nb2-grid2">${barsHtml()}${donutHtml()}</div>${evoCard()}`; }

  /* ---------- Disciplinas ---------- */
  const SORTS = { erros: 'Mais erros', alfa: 'Ordem alfabética', pend: 'Revisões pendentes', prog: 'Menor progresso', recor: 'Maior recorrência' };
  function disciplinasHtml() {
    if (V.subject) return subjectDetail();
    const rows = [...groupsOf(exam()).entries()].map(([g, items]) => { const t = stat(items), rec = themesOf(items).filter((x) => x.items.length >= 2).reduce((s, x) => s + x.items.length, 0); return { g, items, t, rec }; });
    const cmp = { erros: (a, b) => b.t.erro - a.t.erro || b.t.branco - a.t.branco, alfa: (a, b) => groupLabel(a.g).localeCompare(groupLabel(b.g), 'pt-BR'), pend: (a, b) => b.t.due - a.t.due || b.t.open - a.t.open, prog: (a, b) => a.t.prog - b.t.prog, recor: (a, b) => b.rec - a.rec }[V.sort];
    rows.sort((a, b) => cmp(a, b) || ordG(a.g) - ordG(b.g));
    return `<div class="nb2-bar-row"><h2>Disciplinas</h2><label class="nb2-sel">Ordenar por <select data-change="nbSort">${Object.entries(SORTS).map(([k, t]) => `<option value="${k}" ${V.sort === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <div class="nb2-cards">${rows.map(({ g, t }) => `<article class="nb2-dcard" style="--sc:${gColor(g)}"><button class="nb2-dc-main" data-action="nbGoSubject" data-g="${esc(g)}" aria-label="Abrir ${esc(groupLabel(g))}">${tile(g, 44)}<span class="nb2-dc-name">${esc(groupLabel(g))}</span></button>
        <div class="nb2-dc-nums"><span><b>${t.erro}</b> ${t.erro === 1 ? 'erro' : 'erros'}</span>${t.branco ? `<span><b>${t.branco}</b> em branco</span>` : ''}<span><b>${t.temas.size}</b> ${t.temas.size === 1 ? 'assunto' : 'assuntos'}</span><span><b>${t.dom}</b> ${t.dom === 1 ? 'dominado' : 'dominados'}</span></div>
        ${bar(t.prog, 'var(--sc)', 'Recuperação de ' + groupLabel(g))}<p class="nb2-dc-p">${Math.round(t.prog * 100)}% recuperado (${t.dom} de ${t.total})</p>
        <div class="nb2-dc-act"><button class="btn" data-action="nbGoSubject" data-g="${esc(g)}">Ver assuntos</button><button class="btn primary" data-action="nbStart" data-s="g" data-g="${esc(g)}" ${t.open ? '' : 'disabled'}>${L('play', 14)} Praticar</button></div></article>`).join('')}</div>`;
  }
  function subjectDetail() {
    const g = V.subject, items = exam().filter((it) => groupOf(it) === g), t = stat(items);
    if (!items.length) { V.subject = null; return disciplinasHtml(); }
    const crumb = `<nav class="nb2-crumb" aria-label="Caminho"><button class="nb2-link" data-action="nbBack" data-to="root">Disciplinas</button>${L('chevron-right', 14)}${V.theme ? `<button class="nb2-link" data-action="nbBack" data-to="subject">${esc(groupLabel(g))}</button>${L('chevron-right', 14)}<span>${esc((themesOf(items).find((x) => x.key === V.theme) || {}).name || '')}</span>` : `<span>${esc(groupLabel(g))}</span>`}</nav>`;
    const head = `<header class="nb2-sh" style="--sc:${gColor(g)}">${tile(g, 56)}<div class="nb2-sh-t"><h2>${esc(groupLabel(g))}</h2><p><b>${t.erro}</b> ${t.erro === 1 ? 'erro' : 'erros'} · <b>${t.branco}</b> em branco · ${Math.round(t.prog * 100)}% recuperado</p>${bar(t.prog, 'var(--sc)', 'Recuperação')}</div><button class="btn primary lg" data-action="nbStart" data-s="g" data-g="${esc(g)}" ${t.open ? '' : 'disabled'}>${L('play', 17)} Praticar todos</button></header>`;
    if (V.theme) {
      const th = themesOf(items).find((x) => x.key === V.theme);
      const list = th ? th.items.sort((a, b) => a.eventDate < b.eventDate ? -1 : a.numero - b.numero) : [];
      return `${crumb}${head}<div class="nb2-bar-row"><h3>${esc(th ? th.name : '')}</h3><button class="btn" data-action="nbStart" data-s="t" data-g="${esc(g)}" data-t="${esc(V.theme)}">${L('play', 14)} Praticar este assunto</button></div><div class="nb2-qlist">${list.map(qCard).join('')}</div>`;
    }
    const ths = themesOf(items).map((x) => ({ ...x, t: stat(x.items) })).sort((a, b) => b.t.score - a.t.score || b.t.open - a.t.open);
    return `${crumb}${head}<div class="nb2-bar-row"><h3>Assuntos</h3><span class="nb2-muted" title="${esc(TIP)}">${L('info', 14)} Como a prioridade é calculada</span></div>
      <div class="nb2-topics" style="--sc:${gColor(g)}">${ths.map((x) => { const [lv, lc] = level(x.t.score), subs = [...new Set(x.items.map((i) => i.subtopico).filter(Boolean))]; return `<article class="nb2-topic"><button class="nb2-tp-main" data-action="nbTheme" data-t="${esc(x.key)}"><span class="nb2-tp-name">${esc(x.name)}<span class="nb2-prio ${lc}" title="${esc(TIP)}">Prioridade ${lv}</span></span><span class="nb2-tp-n">${x.t.open ? plural(x.t.open, 'questão para revisar', 'questões para revisar') : 'Nada pendente'}</span><span class="nb2-tp-s">${esc(subs.slice(0, 3).join(' · '))}${subs.length > 3 ? '…' : ''}</span></button><div class="nb2-tp-r">${bar(x.t.prog, 'var(--sc)', 'Recuperação do assunto')}<span class="nb2-muted">${Math.round(x.t.prog * 100)}%</span></div><button class="btn" data-action="nbStart" data-s="t" data-g="${esc(g)}" data-t="${esc(x.key)}" ${x.t.open ? '' : 'disabled'}>Praticar</button></article>`; }).join('')}</div>`;
  }

  /* ---------- Questões ---------- */
  function qCard(it) {
    const g = groupOf(it), pv = String(it.statement || '');
    return `<article class="nb2-q" style="--sc:${gColor(g)}"><div class="nb2-q-h">${tile(g, 30)}<div class="nb2-q-t"><strong>${esc(groupLabel(g))}</strong><span>${esc(it.tema)}${it.subtopico ? ' · ' + esc(it.subtopico) : ''}</span></div><div class="nb2-q-pills">${resPill(it)}${stPill(it)}${it.flag === 'chute' ? `<span class="nb2-pill mk" title="Chute">${L('sparkles', 12)} Chute</span>` : it.flag === 'duvida' ? `<span class="nb2-pill mk" title="Dúvida">${L('circle-help', 12)} Dúvida</span>` : ''}${it.fav ? `<span class="nb2-fav" title="Favorita">${L('star', 14)}</span>` : ''}</div></div>
      ${pv ? `<p class="nb2-q-p">${esc(pv)}</p>` : ''}<div class="nb2-q-f"><span>${esc(label(it))} · ${esc(eventName(it))}${it.nextReview ? ` · revisar em ${u.fmtDM(it.nextReview)}` : ''}</span><button class="btn sm primary" data-action="nbStart" data-s="one" data-occ="${esc(it.occ)}">Revisar</button></div></article>`;
  }
  function filtered() {
    const Q = V.q;
    return allItems().filter((it) => {
      if (Q.res === 'arquivada' ? !it.archived : it.archived) return false;
      if (Q.q) { const hay = n([it.tema, it.subtopico, it.statement, it.note, it.importedNote, groupLabel(groupOf(it)), label(it), it.examName].join(' ')); if (!n(Q.q).split(' ').every((w) => hay.includes(w))) return false; }
      if (Q.g && groupOf(it) !== Q.g) return false;
      if (Q.tema && n(it.tema) !== Q.tema) return false;
      if (Q.week && weekStart(it.eventDate || '2000-01-03') !== Q.week) return false;
      if (Q.event && it.event !== Q.event) return false;
      if (Q.prova && it.prova !== Q.prova) return false;
      if (Q.res && Q.res !== 'arquivada' && effResult(it) !== Q.res) return false;
      if (Q.mark && (Q.mark === 'fav' ? !it.fav : it.flag !== Q.mark)) return false;
      if (Q.learn && it.status !== Q.learn) return false;
      if (Q.due && !overdue(it)) return false;
      return true;
    });
  }
  const activeChips = () => { const Q = V.q, c = []; const add = (k, t) => c.push(`<button class="nb2-chip" data-action="nbQClear" data-k="${k}" aria-label="Remover filtro ${esc(t)}">${esc(t)} ${L('x', 12)}</button>`); if (Q.q) add('q', '“' + Q.q + '”'); if (Q.g) add('g', groupLabel(Q.g)); if (Q.tema) add('tema', 'Assunto'); if (Q.week) add('week', weekName(Q.week)); if (Q.event) add('event', 'Simulado'); if (Q.prova) add('prova', 'Prova ' + Q.prova); if (Q.res) add('res', { erro: 'Erros', branco: 'Em branco', pendente: 'Pendentes', arquivada: 'Arquivadas', reforco: 'Reforço' }[Q.res]); if (Q.mark) add('mark', { chute: 'Chutes', duvida: 'Dúvidas', fav: 'Favoritas' }[Q.mark]); if (Q.learn) add('learn', STATUS[Q.learn]); if (Q.due) add('due', 'Revisão vencida'); return c; };
  function questoesHtml() {
    const all = allItems(), list = filtered().sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || '') || (a.numero || 0) - (b.numero || 0));
    const Q = V.q, uniq = (f) => [...new Set(all.map(f).filter(Boolean))];
    const o = (v, t, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`;
    const sel = (k, lab, opts) => `<label class="nb2-f"><span>${lab}</span><select data-change="nbQF" data-k="${k}">${opts}</select></label>`;
    const gs = [...groupsOf(all).keys()].sort((a, b) => ordG(a) - ordG(b)), temas = new Map(); all.forEach((it) => { if (!Q.g || groupOf(it) === Q.g) temas.set(n(it.tema), it.tema); });
    const weeks = [...new Set(all.filter((i) => i.eventDate).map((i) => weekStart(i.eventDate)))].sort(), evs = Object.values(nbOf().events);
    const chips = activeChips(), shown = list.slice(0, V.limit);
    return `<div class="nb2-bar-row"><div class="nb2-search">${L('search', 17)}<input type="search" placeholder="Buscar por assunto, enunciado ou anotação" value="${esc(Q.q)}" data-input="nbQSearch" aria-label="Buscar questões"></div><button class="btn ${V.fopen ? 'on' : ''}" data-action="nbFToggle" aria-expanded="${V.fopen}">${L('filter', 15)} Filtros${chips.length ? ` (${chips.length})` : ''}</button><button class="btn primary" data-action="nbStart" data-s="list" ${list.length ? '' : 'disabled'}>${L('play', 14)} Praticar estas (${Math.min(list.length, 500)})</button></div>
      ${V.fopen ? `<div class="nb2-fpanel">${sel('g', 'Disciplina', o('', 'Todas', Q.g) + gs.map((g) => o(g, groupLabel(g), Q.g)).join(''))}${sel('tema', 'Assunto', o('', 'Todos', Q.tema) + [...temas.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([k, v]) => o(k, v, Q.tema)).join(''))}${sel('week', 'Semana', o('', 'Todas', Q.week) + weeks.map((w) => o(w, weekName(w), Q.week)).join(''))}${sel('event', 'Simulado', o('', 'Todos', Q.event) + evs.map((e) => o(e.id, 'Simulado de ' + u.fmtDM(e.date), Q.event)).join(''))}${sel('prova', 'Prova', o('', 'Todas', Q.prova) + uniq((i) => i.prova).sort().map((p) => o(p, 'Prova ' + p, Q.prova)).join(''))}${sel('res', 'Resultado', o('', 'Todos', Q.res) + o('erro', 'Erro', Q.res) + o('branco', 'Em branco', Q.res) + o('pendente', 'Aguardando confirmação', Q.res) + o('reforco', 'Reforço', Q.res) + o('arquivada', 'Arquivadas', Q.res))}${sel('mark', 'Marcação', o('', 'Todas', Q.mark) + o('chute', 'Chute', Q.mark) + o('duvida', 'Dúvida', Q.mark) + o('fav', 'Favoritas', Q.mark))}${sel('learn', 'Situação', o('', 'Todas', Q.learn) + o('a_revisar', 'A revisar', Q.learn) + o('em_revisao', 'Em revisão', Q.learn) + o('dominado', 'Dominado', Q.learn))}<label class="nb2-f chk"><input type="checkbox" data-change="nbQF" data-k="due" ${Q.due ? 'checked' : ''}><span>Somente revisão vencida</span></label></div>` : ''}
      ${chips.length ? `<div class="nb2-chips">${chips.join('')}<button class="nb2-link" data-action="nbQClear" data-k="all">Limpar tudo</button></div>` : ''}
      <p class="nb2-muted">${plural(list.length, 'questão encontrada', 'questões encontradas')}</p>
      ${list.length ? `<div class="nb2-qlist">${shown.map(qCard).join('')}</div>${list.length > shown.length ? `<div class="nb2-center"><button class="btn lg" data-action="nbMore">Mostrar mais (${list.length - shown.length} restantes)</button></div>` : ''}` : empty('search', 'Nenhuma questão encontrada', all.length ? 'Ajuste ou limpe os filtros.' : 'Importe um lote ou adicione uma questão manualmente.', all.length ? '<button class="btn" data-action="nbQClear" data-k="all">Limpar filtros</button>' : '')}`;
  }

  /* ---------- Revisões ---------- */
  function revisoesHtml() {
    const items = live().filter((it) => it.status !== 'dominado' && (it.kind !== 'reforco' ? effResult(it) !== null : true)), t = today(), in7 = u.addDays(t, 7);
    const G = { atras: [], hoje: [], sete: [], fut: [], sem: [] };
    items.forEach((it) => { const d = it.nextReview; if (!d) G.sem.push(it); else if (d < t) G.atras.push(it); else if (d === t) G.hoje.push(it); else if (d <= in7) G.sete.push(it); else G.fut.push(it); });
    Object.values(G).forEach((l) => l.sort((a, b) => (a.nextReview || '9').localeCompare(b.nextReview || '9')));
    const NAMES = [['atras', 'Atrasadas', 'triangle-alert'], ['hoje', 'Hoje', 'calendar-clock'], ['sete', 'Próximos 7 dias', 'calendar'], ['fut', 'Futuras', 'clock'], ['sem', 'Sem agendamento', 'circle-dashed']];
    const dueN = G.atras.length + G.hoje.length;
    const themes = themesOf(exam().filter(study)).map((x) => { const g = groupOf(x.items[0]); return { ...x, g, t: stat(x.items) }; }).sort((a, b) => b.t.score - a.t.score).slice(0, 5);
    return `<div class="nb2-bar-row"><h2>Revisões</h2><button class="btn primary lg" data-action="nbStart" data-s="due" ${dueN ? '' : 'disabled'}>${L('play', 17)} Iniciar revisões de hoje${dueN ? ` (${dueN})` : ''}</button></div>
      ${themes.length ? `<section class="nb2-card"><header class="nb2-ch"><div><h3>Temas prioritários</h3><p title="${esc(TIP)}">${L('info', 14)} Ordenados por erros, recorrência, reincidência e revisões vencidas.</p></div></header><ol class="nb2-prio-list">${themes.map((x) => { const [lv, lc] = level(x.t.score); return `<li style="--sc:${gColor(x.g)}"><button data-action="nbPrioGo" data-g="${esc(x.g)}" data-t="${esc(x.key)}">${tile(x.g, 32)}<span class="nb2-pl-n"><b>${esc(x.name)}</b><em>${esc(groupLabel(x.g))}</em></span><span class="nb2-prio ${lc}" title="${esc(TIP)}">${lv}</span><span class="nb2-pl-q">${plural(x.t.open, 'questão', 'questões')}</span></button></li>`; }).join('')}</ol></section>` : ''}
      ${NAMES.map(([k, t2, ic]) => { const l = G[k], lim = V.more[k] ? 999 : 4; return `<section class="nb2-rv"><header><h3>${L(ic, 16)} ${t2} <span class="nb2-count">${l.length}</span></h3></header>${l.length ? `<div class="nb2-qlist">${l.slice(0, lim).map(qCard).join('')}</div>${l.length > lim ? `<button class="nb2-link" data-action="nbRvMore" data-k="${k}">Ver todas (${l.length})</button>` : ''}` : '<p class="nb2-muted">Nada aqui.</p>'}</section>`; }).join('')}`;
  }

  /* ---------- Evolução ---------- */
  function evolucaoHtml() {
    const ex = live(), t = stat(ex), att = ex.flatMap((it) => (it.attempts || []).map((a) => ({ it, a }))), ok = att.filter((x) => x.a.correct).length;
    const reinc = ex.filter((it) => wrongAtt(it) > 0).length;
    const gs = [...groupsOf(exam()).entries()].map(([g, its]) => { const s = stat(its), a = its.flatMap((i) => i.attempts || []); return { g, s, att: a.length, ok: a.filter((x) => x.correct).length }; }).sort((a, b) => b.s.prog - a.s.prog || ordG(a.g) - ordG(b.g));
    const rec = themesOf(exam()).filter((x) => x.items.length >= 2).sort((a, b) => b.items.length - a.items.length).slice(0, 6);
    const sc = NB.scenarios();
    const scHtml = sc.map((s) => { const e = s.ev, p = s.open.length; return `<section class="nb2-card"><header class="nb2-ch"><div><h3>Conferência — simulado de ${u.fmtDate(e.date)}</h3><p>Resultado original da prova. Não é alterado pelas revisões.</p></div></header>${p === 1 ? `<div class="nb2-sc"><div><b>${s.acertos} acertos · ${s.erros + 1} erros · ${s.brancos} brancos</b><span>Se você marcou E · líquidos ${s.acertos - s.erros - 1}</span></div><div><b>${s.acertos} acertos · ${s.erros} erros · ${s.brancos + 1} brancos</b><span>Se deixou em branco · líquidos ${s.acertos - s.erros}</span></div></div><div class="nb2-row-act"><button class="btn" data-action="nbResolve" data-occ="${esc(s.open[0].occ)}" data-v="E">Marquei E</button><button class="btn" data-action="nbResolve" data-occ="${esc(s.open[0].occ)}" data-v="branco">Deixei em branco</button></div><p class="nb2-muted">Enquanto não confirmar, a questão ${esc(label(s.open[0]))} não conta como erro nem branco. Nada disso é somado às horas.</p>` : `<div class="nb2-sc"><div><b>${s.acertos} acertos · ${s.erros} erros · ${s.brancos} brancos</b><span>Líquidos (acertos − erros): ${s.acertos - s.erros}</span></div></div>${s.pend.length ? `<div class="nb2-row-act">${s.pend.map((x) => `<button class="btn sm ghost" data-action="nbResolve" data-occ="${esc(x.occ)}" data-v="">Voltar ${esc(label(x))} a pendente</button>`).join('')}</div>` : ''}`}</section>`; }).join('');
    const essays = calc.validEssays ? calc.validEssays().slice().sort((a, b) => (a.date < b.date ? 1 : -1)) : [];
    const byTheme = new Map(); essays.forEach((e) => { const k = n(e.theme || 'Sem tema'); if (!byTheme.has(k)) byTheme.set(k, { name: e.theme || 'Sem tema', list: [] }); byTheme.get(k).list.push(e); });
    return `<h2>Evolução</h2>
      <div class="nb2-kpis s3"><div class="nb2-kpi grn static"><span class="nb2-kpi-i">${L('circle-check', 20)}</span><span class="nb2-kpi-n">${t.dom}</span><span class="nb2-kpi-l">Itens recuperados (declarados por você)</span></div><div class="nb2-kpi blu static"><span class="nb2-kpi-i">${L('rotate-ccw', 20)}</span><span class="nb2-kpi-n">${att.length ? Math.round((ok / att.length) * 100) + '%' : '—'}</span><span class="nb2-kpi-l">${att.length ? `Acertos nas novas tentativas (${ok} de ${att.length})` : 'Sem novas tentativas ainda'}</span></div><div class="nb2-kpi red static"><span class="nb2-kpi-i">${L('circle-x', 20)}</span><span class="nb2-kpi-n">${reinc}</span><span class="nb2-kpi-l">Questões erradas novamente</span></div></div>
      ${evoCard()}${scHtml}
      <section class="nb2-card"><header class="nb2-ch"><div><h3>Por disciplina</h3><p>Domínio declarado e desempenho nas novas tentativas. O resultado original da prova não muda.</p></div></header><ul class="nb2-evo">${gs.map((x) => `<li style="--sc:${gColor(x.g)}">${tile(x.g, 32)}<span class="nb2-evo-n">${esc(groupLabel(x.g))}</span><span class="nb2-evo-b">${bar(x.s.prog, 'var(--sc)', 'Dominados')}<small>${x.s.dom} de ${x.s.total} dominados</small></span><span class="nb2-evo-t">${x.att ? `${Math.round((x.ok / x.att) * 100)}% em ${plural(x.att, 'tentativa', 'tentativas')}` : 'sem novas tentativas'}</span></li>`).join('')}</ul></section>
      ${rec.length ? `<section class="nb2-card"><header class="nb2-ch"><div><h3>Assuntos mais recorrentes</h3><p>Mesmo assunto com 2 ou mais questões no caderno.</p></div></header><ul class="nb2-evo">${rec.map((x) => { const g = groupOf(x.items[0]); return `<li style="--sc:${gColor(g)}">${tile(g, 28)}<span class="nb2-evo-n">${esc(x.name)}<small>${esc(groupLabel(g))}</small></span><span class="nb2-evo-t">${plural(x.items.length, 'questão', 'questões')}</span></li>`; }).join('')}</ul></section>` : ''}
      <section class="nb2-card"><header class="nb2-ch"><div><h3>${L('pen-line', 16)} Reforço das discursivas</h3><p>Separado das questões objetivas: não entra nas contagens acima.</p></div></header>${essays.length ? [...byTheme.values()].map((x) => `<div class="nb2-es"><b>${esc(x.name)}</b><ul>${x.list.map((e) => `<li>${u.fmtDate(e.date)} · versão ${esc(e.version || 1)} · ${e.score != null ? 'nota ' + esc(e.score) : 'sem nota'}${e.notes ? ` — ${esc(String(e.notes).slice(0, 140))}` : ''}</li>`).join('')}</ul></div>`).join('') : '<p class="nb2-muted">Nenhuma discursiva registrada. Elas continuam na aba Desempenho.</p>'}</section>`;
  }

  /* ---------- View ---------- */
  A.views.notebook = {
    title: 'Caderno de erros',
    render(params) {
      const t = params && params[0];
      if (t && TABS.some((x) => x[0] === t) && t !== V.tab) { V.tab = t; V.subject = null; V.theme = null; } else if (!t && V.tab !== 'visao' && !V.keep) { V.tab = 'visao'; }
      const has = allItems().length > 0;
      let body;
      if (!has) body = empty('notebook-pen', 'Seu caderno está vazio', 'Importe um lote de questões (com prévia e backup antes de gravar) ou adicione uma questão manualmente.', `<div class="nb2-row-act"><button class="btn primary lg" data-action="nbImport">${L('upload', 17)} Importar TXT ou JSON</button><button class="btn lg" data-action="nbNew">${L('plus', 17)} Adicionar questão</button></div>`);
      else body = { visao: visaoHtml, disciplinas: disciplinasHtml, questoes: questoesHtml, revisoes: revisoesHtml, evolucao: evolucaoHtml }[V.tab]();
      return `<div class="nb2">${headerHtml()}<div class="nb2-body" id="nb2-body">${body}</div></div>`;
    }
  };
  const repaint = () => A.rerender();
  A.actions.nbTab = (el) => { V.subject = null; V.theme = null; go(el.dataset.t); };
  A.actions.nbKpi = (el) => { const k = el.dataset.k; Object.keys(V.q).forEach((x) => (V.q[x] = '')); if (k === 'erro' || k === 'branco' || k === 'pendente') V.q.res = k; else if (k === 'chute' || k === 'duvida') V.q.mark = k; else if (k === 'hoje') V.q.due = '1'; else if (k === 'dominado') V.q.learn = 'dominado'; V.limit = 12; go('questoes'); };
  A.actions.nbMetric = (el) => { V.metric = el.dataset.m; repaint(); };
  A.actions.nbSeries = (el) => { V.series = el.dataset.s; repaint(); };
  A.actions.nbSort = (el) => { V.sort = el.value; repaint(); };
  A.actions.nbGoSubject = (el) => { V.subject = el.dataset.g; V.theme = null; go('disciplinas'); };
  A.actions.nbTheme = (el) => { V.theme = el.dataset.t; repaint(); };
  A.actions.nbPrioGo = (el) => { V.subject = el.dataset.g; V.theme = el.dataset.t; go('disciplinas'); };
  A.actions.nbBack = (el) => { if (el.dataset.to === 'root') V.subject = null; V.theme = null; repaint(); };
  A.actions.nbFToggle = () => { V.fopen = !V.fopen; repaint(); };
  A.actions.nbQF = (el) => { V.q[el.dataset.k] = el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value; if (el.dataset.k === 'g') V.q.tema = ''; V.limit = 12; repaint(); };
  A.actions.nbQSearch = u.debounce((el) => { V.q.q = el.value; V.limit = 12; const pos = el.selectionStart; repaint(); const i = document.querySelector('.nb2-search input'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } } }, 220);
  A.actions.nbQClear = (el) => { if (el.dataset.k === 'all') Object.keys(V.q).forEach((x) => (V.q[x] = '')); else V.q[el.dataset.k] = ''; V.limit = 12; repaint(); };
  A.actions.nbMore = () => { V.limit += 12; repaint(); };
  A.actions.nbRvMore = (el) => { V.more[el.dataset.k] = true; repaint(); };
  document.addEventListener('click', (e) => { document.querySelectorAll('.nb2-more[open]').forEach((d) => { if (!d.contains(e.target) || e.target.closest('.nb2-menu button')) d.open = false; }); });

  /* ---------- Impressão da lista de reforço ---------- */
  A.actions.nbPrint = () => {
    const list = exam().filter(study), root = document.createElement('div'); root.id = 'print-root';
    const gs = [...groupsOf(list).entries()].sort((a, b) => ordG(a[0]) - ordG(b[0]));
    root.innerHTML = `<h1>Lista de reforço — Caderno de erros</h1><p>${u.fmtDate(today())} · ${list.length} questão(ões) (sem gabarito nem explicação)</p>${gs.length ? gs.map(([g, its]) => `<h2>${esc(groupLabel(g))}</h2>` + themesOf(its).map((th) => `<h3>${esc(th.name)}</h3><ul>${th.items.map((i) => `<li>${esc(label(i))}${i.subtopico ? ' — ' + esc(i.subtopico) : ''}${effResult(i) ? ' (' + (effResult(i) === 'erro' ? 'erro' : 'em branco') + ')' : ''}${i.nextReview ? ' · rev. ' + u.fmtDM(i.nextReview) : ''}</li>`).join('')}</ul>`).join('')).join('') : '<p>Nada para imprimir.</p>'}`;
    document.body.appendChild(root); document.documentElement.classList.add('printing');
    const done = () => { document.documentElement.classList.remove('printing'); root.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(() => { try { window.print(); } catch (e) { done(); } }, 50);
  };

  /* ---------- Modo prática ---------- */
  const practicable = (it) => it.kind !== 'reforco' && !it.archived && !!it.gabarito;
  function queueFor(scope, el) {
    const ex = exam().filter(practicable), prio = (a, b) => (Number(!!overdue(b)) - Number(!!overdue(a))) || stat([b]).score - stat([a]).score;
    const lim = (l, k) => l.slice(0, k);
    switch (scope) {
      case 'smart': return lim(ex.filter(study).sort((a, b) => (b.nextReview && b.nextReview <= today() ? 1 : 0) - (a.nextReview && a.nextReview <= today() ? 1 : 0) || stat([b]).score - stat([a]).score), 20);
      case 'due': return ex.filter(overdue).sort(prio);
      case 'g': return ex.filter((it) => groupOf(it) === el.dataset.g && study(it)).sort(prio);
      case 't': return ex.filter((it) => groupOf(it) === el.dataset.g && n(it.tema) === el.dataset.t && study(it)).sort(prio);
      case 'list': return lim(filtered().filter(practicable), 500);
      case 'one': { const it = getIt(el.dataset.occ); const rest = filtered().filter((x) => practicable(x) && x.occ !== it.occ); return practicable(it) ? [it, ...rest.slice(0, 19)] : []; }
      default: return [];
    }
  }
  A.actions.nbStart = (el) => {
    const q = queueFor(el.dataset.s, el);
    if (!q.length) { ui.toast('Nenhuma questão disponível para praticar neste conjunto.', { type: 'warn' }); return; }
    startPractice(q.map((x) => x.occ), 0, {});
  };
  A.actions.nbResume = () => { const s = nbOf().session; if (!s) return; const q = s.queue.filter((o) => getIt(o)); if (!q.length) return; startPractice(q, Math.min(s.i, q.length - 1), s.results || {}); };
  A.actions.nbDropSession = async () => { await A.data.mutateNotebook((nb) => { delete nb.session; return nb; }); };
  function startPractice(queue, i, results) {
    P = { queue, i, results: JSON.parse(JSON.stringify(results || {})), sel: { a: null, doubt: false, chute: false }, phase: 'ask', peek: false, meta: {}, exit: false, summary: false, prev: document.activeElement };
    const root = document.createElement('div'); root.id = 'nb-prac'; document.body.appendChild(root);
    document.documentElement.classList.add('modal-open');
    document.addEventListener('keydown', pKey, true); drawP(); loadMeta();
  }
  const closeP = () => { document.removeEventListener('keydown', pKey, true); const r = document.getElementById('nb-prac'); if (r) r.remove(); document.documentElement.classList.remove('modal-open'); const pv = P && P.prev; P = null; if (pv && pv.focus && document.contains(pv)) { try { pv.focus(); } catch (e) { /* ignore */ } } A.rerender(); };
  function pKey(e) {
    if (!P) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!P.summary) { grabForm(); P.exit = true; drawP(); } else closeP(); return; }
    if (e.key === 'Tab') { const r = document.getElementById('nb-prac'); const f = [...r.querySelectorAll('button:not([disabled]),input,select,textarea,a[href]')].filter((x) => x.offsetParent !== null); if (!f.length) return; const a = f[0], b = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
  }
  const cur = () => getIt(P.queue[P.i]);
  function loadMeta() { const it = cur(); if (!it) return; const r = P.results[it.occ]; P.meta = { note: it.note || '', cause: it.cause || '', learn: it.learn || '', next: it.nextReview || '', fav: !!it.fav }; if (r && r.done) { P.phase = 'result'; P.peek = !!r.peek; P.sel = { a: r.answer, doubt: !!r.doubt, chute: !!r.chute }; } else { P.phase = 'ask'; P.peek = false; P.sel = { a: null, doubt: false, chute: false }; } drawP(); }
  function grabForm() { const r = document.getElementById('nb-prac'); if (!r || !P) return; const no = r.querySelector('#np-note'), ca = r.querySelector('#np-cause'), nx = r.querySelector('#np-date'); if (no) P.meta.note = no.value; if (ca) P.meta.cause = ca.value; if (nx && nx.value) P.meta.next = nx.value; }
  async function saveMeta() {
    if (!P) return; grabForm(); const it = cur(), r = P.results[it.occ]; if (!r || !r.done) { if (P.meta.fav !== !!it.fav) await mutItem(it.occ, (x) => { x.fav = P.meta.fav; }); return; }
    const m = P.meta, st = m.learn ? LEARN_STATUS[m.learn] : null;
    const chg = (m.note || '') !== (it.note || '') || (m.cause || '') !== (it.cause || '') || (m.next || '') !== (it.nextReview || '') || (m.learn || '') !== (it.learn || '') || m.fav !== !!it.fav;
    if (chg) await mutItem(it.occ, (x) => { x.note = String(m.note || '').slice(0, 2000); x.cause = m.cause || null; x.nextReview = m.next && u.isValidDate(m.next) ? m.next : null; x.fav = m.fav; if (m.learn) { x.learn = m.learn; x.status = st; } }, 'Revisão registrada');
  }
  const pend = (it) => it.result === 'pendente' && !it.resolution;
  function drawP() {
    const root = document.getElementById('nb-prac'); if (!root || !P) return;
    if (P.summary) { root.innerHTML = summaryHtml(); focusFirst(root); return; }
    const it = cur(); if (!it) { closeP(); return; }
    const g = groupOf(it), N = P.queue.length, doneN = Object.values(P.results).filter((r) => r.done && !r.peek).length, ph = P.phase, r = P.results[it.occ] || {};
    const ab = (k, t, cls) => `<button class="np-ans ${cls} ${P.sel.a === k ? 'on' : ''}" data-action="nbPAns" data-a="${k}" aria-pressed="${P.sel.a === k}" ${ph === 'result' ? 'disabled' : ''}>${t}</button>`;
    const tg = (k, t, ic) => `<button class="np-tg ${P.sel[k] ? 'on' : ''}" data-action="nbPTg" data-k="${k}" aria-pressed="${!!P.sel[k]}" ${ph === 'result' ? 'disabled' : ''}>${L(ic, 15)} ${t}</button>`;
    let main;
    if (ph === 'ask') main = `<div class="np-answers">${ab('C', 'CERTO', 'c')}${ab('E', 'ERRADO', 'e')}${ab('branco', 'DEIXAR EM BRANCO', 'b')}</div><div class="np-tgs">${tg('doubt', 'Estou com dúvida', 'circle-help')}${tg('chute', 'Estou chutando', 'sparkles')}<button class="np-tg ${P.meta.fav ? 'on' : ''}" data-action="nbPFav" aria-pressed="${!!P.meta.fav}">${L('star', 15)} Favoritar</button></div><div class="np-act"><button class="btn primary lg" data-action="nbPConfirm" ${P.sel.a ? '' : 'disabled'}>Confirmar resposta</button><button class="nb2-link" data-action="nbPPeek">Só ver a resolução</button></div>`;
    else {
      const ok = r.correct, orig = it.marcacao ? ANS[it.marcacao] : it.result ? 'Em branco' : '—', hist = (it.attempts || []).slice().reverse();
      main = `<div class="np-res ${P.peek ? 'peek' : ok ? 'ok' : 'no'}">${L(P.peek ? 'eye' : ok ? 'circle-check' : 'circle-x', 24)}<div><b>${P.peek ? 'Resolução' : ok ? 'Você acertou' : P.sel.a === 'branco' ? 'Você deixou em branco' : 'Você errou'}</b><span>${P.peek ? 'Nenhuma tentativa foi registrada.' : ok && (P.sel.doubt || P.sel.chute) ? 'Acerto com ' + (P.sel.chute ? 'chute' : 'dúvida') + ' — vale revisar.' : 'A resposta original da prova continua preservada.'}</span></div></div>
        <div class="np-cmp"><div><small>Na prova</small><b>${esc(orig)}</b></div><div><small>Agora</small><b>${P.peek ? '—' : esc(ANS[P.sel.a] || '—')}</b></div><div><small>Gabarito</small><b>${esc(ANS[it.gabarito] || it.gabarito)}</b></div></div>
        ${it.explanation ? `<div class="np-exp"><h4>Explicação</h4><p>${esc(it.explanation)}</p></div>` : ''}${it.importedNote ? `<p class="nb2-muted">Anotação da prova: ${esc(it.importedNote)}</p>` : ''}
        ${pend(it) ? `<div class="nb2-note">${L('triangle-alert', 16)}<span>Esta questão ainda aguarda sua confirmação (E ou em branco).</span><button class="btn sm" data-action="nbPResolve" data-v="E">Marquei E</button><button class="btn sm" data-action="nbPResolve" data-v="branco">Deixei em branco</button></div>` : ''}
        <div class="np-form"><label class="field"><span>Anotação pessoal</span><textarea id="np-note" rows="3" maxlength="2000">${esc(P.meta.note)}</textarea></label>
        <label class="field"><span>Causa do erro</span><select id="np-cause">${CAUSES.map(([v, t]) => `<option value="${v}" ${(P.meta.cause || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <div class="field"><span>Como você está com este assunto?</span><div class="np-learn">${Object.entries(LEARN).map(([k, t]) => `<button class="nb2-seg ${P.meta.learn === k ? 'on' : ''}" data-action="nbPLearn" data-v="${k}" aria-pressed="${P.meta.learn === k}">${t}</button>`).join('')}</div></div>
        <div class="field"><span>Agendar nova revisão ${P.meta.next ? `<em>(${u.fmtDate(P.meta.next)})</em>` : ''}</span><div class="np-learn">${[['Amanhã', 1], ['Em 3 dias', 3], ['Em 7 dias', 7], ['Em 15 dias', 15], ['Em 30 dias', 30]].map(([t, d]) => `<button class="nb2-seg ${P.meta.next === u.addDays(today(), d) ? 'on' : ''}" data-action="nbPSched" data-d="${d}">${t}</button>`).join('')}<input type="date" id="np-date" value="${esc(P.meta.next || '')}" aria-label="Data personalizada"></div></div></div>
        ${hist.length ? `<details class="nb2-alt"><summary>Histórico de tentativas (${hist.length})</summary><ul class="plain">${hist.map((x) => `<li>${u.fmtDate(x.date)} · ${esc(ANS[x.answer] || x.answer)} · ${x.correct ? 'acertou' : 'não acertou'}${x.chute ? ' · chute' : x.doubt ? ' · dúvida' : ''}</li>`).join('')}</ul></details>` : ''}`;
    }
    const exit = P.exit ? `<div class="np-exit" role="alertdialog" aria-label="Encerrar prática"><div><h3>Encerrar a prática?</h3><p>${doneN} de ${N} questões respondidas.</p><div class="np-exit-b"><button class="btn primary" data-action="nbPExit" data-c="summary">Ver resumo</button><button class="btn" data-action="nbPExit" data-c="later">Salvar e continuar depois</button><button class="btn" data-action="nbPExit" data-c="back">Voltar à prática</button><button class="btn ghost" data-action="nbPExit" data-c="quit">Sair sem salvar</button></div></div></div>` : '';
    root.innerHTML = `<div class="nb2-prac" role="dialog" aria-modal="true" aria-label="Prática de questões"><header class="np-top"><div class="np-ctx" style="--sc:${gColor(g)}">${tile(g, 40)}<div><strong>${esc(groupLabel(g))}</strong><span>${esc(it.tema)}</span></div></div><div class="np-prog"><span>Questão ${P.i + 1} de ${N}</span>${bar((P.i + (ph === 'result' ? 1 : 0)) / N, 'var(--blue)', 'Progresso da sessão')}</div><div class="np-top-r">${ph === 'result' ? `<button class="icon-btn" data-action="nbPFav" aria-label="Favoritar" aria-pressed="${!!P.meta.fav}">${L('star', 18)}</button>` : ''}<button class="btn" data-action="nbPExitAsk">Encerrar</button></div></header>
      <main class="np-main"><p class="np-origin">${esc(label(it))} · ${esc(eventName(it))}</p>${it.subtopico ? `<p class="np-subt">${esc(it.subtopico)}</p>` : ''}<blockquote class="np-q">${esc(it.statement || 'Enunciado não registrado — consulte o caderno original da prova.')}</blockquote><p class="np-hint">Algumas questões dependem do texto, gráfico ou código do caderno original.</p>${main}</main>
      <footer class="np-foot"><button class="btn lg" data-action="nbPPrev" ${P.i === 0 ? 'disabled' : ''}>${L('chevron-left', 17)} Anterior</button><span class="nb2-muted">${doneN} respondida${doneN === 1 ? '' : 's'}</span><button class="btn lg ${ph === 'result' ? 'primary' : ''}" data-action="nbPNext">${P.i === N - 1 ? 'Concluir' : 'Próxima'} ${L('chevron-right', 17)}</button></footer>${exit}</div>`;
    focusFirst(root, ph === 'result' ? '#np-note' : '.np-ans');
  }
  const focusFirst = (root, sel) => { const f = (sel && root.querySelector(sel)) || root.querySelector('button:not([disabled])'); if (f && !root.contains(document.activeElement)) f.focus({ preventScroll: true }); };
  A.actions.nbPAns = (el) => { P.sel.a = el.dataset.a; drawP(); };
  A.actions.nbPTg = (el) => { P.sel[el.dataset.k] = !P.sel[el.dataset.k]; drawP(); };
  A.actions.nbPFav = () => { grabForm(); P.meta.fav = !P.meta.fav; drawP(); };
  A.actions.nbPLearn = (el) => { grabForm(); P.meta.learn = el.dataset.v; drawP(); };
  A.actions.nbPSched = (el) => { grabForm(); P.meta.next = u.addDays(today(), Number(el.dataset.d)); drawP(); };
  A.actions.nbPResolve = async (el) => { grabForm(); await mutItem(cur().occ, (x) => { x.resolution = el.dataset.v; x.resolvedAt = u.now(); }, 'Pendência resolvida'); drawP(); };
  A.actions.nbPPeek = () => { const it = cur(); P.results[it.occ] = { done: true, peek: true, answer: null }; P.phase = 'result'; P.peek = true; drawP(); };
  A.actions.nbPConfirm = async () => {
    const it = cur(), a = P.sel.a; if (!a) return; const correct = a === it.gabarito, flags = { doubt: !!P.sel.doubt, chute: !!P.sel.chute };
    await mutItem(it.occ, (x) => { x.attempts.push({ at: u.now(), date: today(), answer: a, correct, doubt: flags.doubt, chute: flags.chute }); if (!x.flag && flags.chute) x.flag = 'chute'; else if (!x.flag && flags.doubt) x.flag = 'duvida'; }, 'Nova tentativa');
    P.results[it.occ] = { done: true, answer: a, correct, ...flags }; P.phase = 'result'; P.peek = false; drawP();
  };
  A.actions.nbPNext = async () => { await saveMeta(); if (P.i >= P.queue.length - 1) { P.summary = true; drawP(); } else { P.i++; loadMeta(); } };
  A.actions.nbPPrev = async () => { await saveMeta(); if (P.i > 0) { P.i--; loadMeta(); } };
  A.actions.nbPExitAsk = () => { grabForm(); P.exit = true; drawP(); };
  A.actions.nbPExit = async (el) => {
    const c = el.dataset.c;
    if (c === 'back') { P.exit = false; drawP(); return; }
    if (c === 'quit') { closeP(); return; }
    await saveMeta();
    if (c === 'summary') { P.exit = false; P.summary = true; drawP(); return; }
    if (c === 'later') { const s = { queue: P.queue, i: P.i, results: P.results, at: u.now() }; await A.data.mutateNotebook((nb) => { nb.session = s; return nb; }); ui.toast('Prática salva. Continue pela Visão geral.', { type: 'ok' }); closeP(); }
  };
  function summaryHtml() {
    const rs = Object.entries(P.results).filter(([, r]) => r.done && !r.peek), N = rs.length;
    const ok = rs.filter(([, r]) => r.correct).length, bl = rs.filter(([, r]) => r.answer === 'branco').length, er = N - ok - bl;
    const okD = rs.filter(([, r]) => r.correct && r.doubt).length, okC = rs.filter(([, r]) => r.correct && r.chute).length;
    const weak = new Map(); rs.filter(([, r]) => !r.correct).forEach(([o]) => { const it = getIt(o); if (it) { const k = groupLabel(groupOf(it)) + ' · ' + it.tema; weak.set(k, (weak.get(k) || 0) + 1); } });
    return `<div class="nb2-prac"><main class="np-main np-sum"><span class="np-trophy">${L('badge-check', 44)}</span><h2>Resumo da prática</h2>${N ? `<div class="nb2-kpis s3 flat"><div class="nb2-kpi blu static"><span class="nb2-kpi-n">${N}</span><span class="nb2-kpi-l">Praticadas</span></div><div class="nb2-kpi grn static"><span class="nb2-kpi-n">${ok}</span><span class="nb2-kpi-l">Acertos</span></div><div class="nb2-kpi red static"><span class="nb2-kpi-n">${er}</span><span class="nb2-kpi-l">Erros</span></div><div class="nb2-kpi amb static"><span class="nb2-kpi-n">${bl}</span><span class="nb2-kpi-l">Em branco</span></div><div class="nb2-kpi static"><span class="nb2-kpi-n">${okD}</span><span class="nb2-kpi-l">Acertos com dúvida</span></div><div class="nb2-kpi static"><span class="nb2-kpi-n">${okC}</span><span class="nb2-kpi-l">Acertos por chute</span></div></div><p class="np-aprov">Aproveitamento da sessão: <b>${Math.round((ok / N) * 100)}%</b></p>
      ${weak.size ? `<div class="np-exp"><h4>Assuntos que precisam de reforço</h4><ul class="plain">${[...weak.entries()].map(([k, v]) => `<li>${esc(k)} — ${plural(v, 'questão', 'questões')}</li>`).join('')}</ul></div>` : '<p class="nb2-muted">Nenhum assunto com erro nesta sessão.</p>'}` : '<p class="nb2-muted">Nenhuma tentativa registrada nesta sessão.</p>'}
      <p class="nb2-muted">Nenhum tempo foi adicionado aos estudos e nenhuma questão foi marcada como dominada automaticamente.</p><div class="nb2-row-act"><button class="btn primary lg" data-action="nbPClose">Concluir</button></div></main></div>`;
  }
  A.actions.nbPClose = async () => { if (nbOf().session) await A.data.mutateNotebook((nb) => { delete nb.session; return nb; }); closeP(); };

  NB.ui = { V, weeklyPoints, stat, filtered };
})();
