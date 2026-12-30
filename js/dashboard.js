/* Visão geral (dashboard) e tela Hoje. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, ch = A.charts, C = A.config, esc = u.esc;
  A.views = A.views || {};

  const fmtL = (sec) => u.fmtDur(sec, { space: true });
  const sign = (sec) => u.fmtDurSigned(sec);
  const balCls = (sec) => (sec > 0 ? 'pos' : sec < 0 ? 'neg' : '');

  /* ---------- Atividades (linha reutilizada em Hoje e Cronograma) ---------- */
  A.activityRow = function (a, idx, o = {}) {
    const sub = S.maps.subjects.get(a.subjectId);
    const i = calc.activityInfo(a, idx);
    const color = ui.subjectColor(sub);
    const closed = i.status === 'cancelled' || i.status === 'postponed';
    const dnd = o.drag ? `draggable="true" data-act-id="${a.id}" data-date="${a.date}"` : '';
    return `<article class="act ${i.status}" ${dnd} style="--sc:${color}">
      <div class="act-head">${o.drag ? `<span class="grip" aria-hidden="true">${u.icon('drag', 14)}</span>` : ''}<span class="sid" style="--sc:${color}">${esc(a.subjectId)}</span><div class="act-title"><strong>${esc(sub ? sub.name : a.subjectId)}</strong><span class="act-topic">${esc(a.topic || 'Sem assunto definido')}</span></div>${o.compact ? '' : ui.statusPill(i.status)}</div>
      ${A.nbAdjHtml ? A.nbAdjHtml(a) : ''}${A.recalNoteHtml ? A.recalNoteHtml(a) : ''}
      <div class="act-prog">${ui.bar(closed ? 0 : i.pct, { color, size: 'sm', label: 'Progresso da atividade' })}
        <div class="act-nums"><span class="tnum">${u.fmtDur(i.actual)} de ${u.fmtDur(a.plannedSec)}</span><span>${closed ? '' : i.pct == null ? '' : u.fmtPct(Math.min(i.pct, 999), 0)}${i.remaining > 0 && !closed ? ` · faltam ${u.fmtDur(i.remaining)}` : ''}${!closed && i.actual > a.plannedSec ? ` · +${u.fmtDur(i.actual - a.plannedSec)}` : ''}</span></div></div>
      ${o.compact ? '' : `<div class="act-actions">
        ${closed || i.status === 'done' && !S.active ? '' : `<button class="btn sm primary" data-action="startActivity" data-id="${a.id}">${u.icon('play', 13)} Iniciar</button>`}
        <button class="btn sm" data-action="addTimeActivity" data-id="${a.id}">${u.icon('plus', 13)} Adicionar tempo</button>
        <button class="btn sm ghost" data-action="activityDetails" data-id="${a.id}">Detalhes</button>
        <button class="icon-btn sm" data-action="activityMenu" data-id="${a.id}" aria-label="Mais ações" aria-haspopup="menu">${u.icon('more', 16)}</button>
        ${o.reorder ? `<button class="icon-btn sm" data-action="moveActivity" data-dir="-1" data-id="${a.id}" aria-label="Mover para cima">${u.icon('up', 14)}</button><button class="icon-btn sm" data-action="moveActivity" data-dir="1" data-id="${a.id}" aria-label="Mover para baixo">${u.icon('down', 14)}</button>` : ''}
      </div>`}</article>`;
  };

  /* ---------- Visão geral ---------- */
  function statLine(label, value, cls = '', sub = '') {
    return `<div class="stat"><span class="stat-l">${label}</span><span class="stat-v tnum ${cls}">${value}</span>${sub ? `<span class="stat-s">${sub}</span>` : ''}</div>`;
  }

  A.views.overview = {
    title: 'Visão geral',
    render() {
      const m = calc.metrics(), idx = m.idx, st = S.settings;
      const sumGoal = calc.subjectsGoalSum();
      const warn = sumGoal !== st.globalGoalSec ? `<div class="banner warn">${u.icon('alert', 16)}<span>A soma das metas das disciplinas (${fmtL(sumGoal)}) difere da meta global (${fmtL(st.globalGoalSec)}) em ${fmtL(Math.abs(sumGoal - st.globalGoalSec))}. <a href="#/configuracoes">Revisar metas</a></span></div>` : '';
      const pctPlanned = u.pct(m.plannedBefore, m.goal);
      const trend = m.avg7 == null ? null : m.prevAvg != null ? (m.avg7 > m.prevAvg * 1.05 ? 'up' : m.avg7 < m.prevAvg * 0.95 ? 'down' : 'flat') : (m.neededPerDay != null ? (m.avg7 >= m.neededPerDay ? 'up' : 'down') : 'flat');
      const trendTxt = { up: ['Em alta', 'trend', 'pos'], down: ['Em queda', 'down', 'neg'], flat: ['Estável', 'minus', ''] }[trend || 'flat'];
      const daysLeft = m.daysToExam;
      const acts = calc.activitiesOn(m.today).map((a) => ({ a, i: calc.activityInfo(a, idx) }));
      const next = findNext();
      const last5 = S.sessions.filter((s) => !s.deletedAt).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
      const deficits = calc.deficitRanking().slice(0, 5);
      const neglected = calc.neglected().slice(0, 5);
      const groups = calc.groupStats();
      const days7 = calc.daySeries(u.addDays(m.today, -6), m.today);
      const phases = calc.phaseStats();
      const buckets = C.BUCKETS.filter((b) => b.id !== 'outros' || idx.byBucket.outros).map((b) => ({ ...b, sec: idx.byBucket[b.id] || 0 }));
      const hasAny = idx.total > 0;

      return `<div class="page-head"><div><h1>${esc(st.projectName)}</h1><p class="muted">${esc(st.specialty)} · ${u.weekdayName(m.today)}, ${u.fmtDate(m.today)}${m.phase ? ` · Fase ${m.phase.number}: ${esc(m.phase.name)}` : m.beforeStart ? ' · Antes do início' : ' · Período encerrado'}</p></div>
        <div class="actions"><button class="btn primary lg" data-action="openStart">${u.icon('play', 16)} Iniciar estudo</button><button class="btn" data-action="manualTime">${u.icon('plus', 16)} Adicionar tempo manualmente</button><button class="btn" data-action="openReport">${u.icon('copy', 16)} Relatório para o ChatGPT</button></div></div>
      ${warn}${backupBanner()}${A.planBanner ? A.planBanner() : ''}${A.recalBanner ? A.recalBanner() : ''}
      <section class="card hero" aria-label="Progresso global">
        <div class="hero-main">
          <div><span class="eyebrow">PROGRESSO GLOBAL</span>
            <div class="hero-num"><span class="tnum" id="hero-total">${fmtL(m.total)}</span><span class="hero-of">/ ${u.fmtDur(m.goal)}</span></div>
            <div class="hero-pct"><b class="tnum">${u.fmtPct(m.pct, 2)}</b> concluído ${m.over > 0 ? `<span class="pill p-green">+${fmtL(m.over)} acima da meta</span>` : ''}</div></div>
          <div class="hero-pace">${ui.paceBadge(m.paceLevel)}<p>${esc(m.paceMsg)}</p></div>
        </div>
        <div class="hero-bar">${ui.bar(m.pct, { size: 'xl', color: 'var(--accent)', marker: m.plannedBefore > 0 ? pctPlanned : null, label: 'Progresso global' })}
          <div class="bar-legend"><span><i class="sw" style="background:var(--accent)"></i>Realizado</span>${m.plannedBefore > 0 ? `<span><i class="sw mk"></i>Planejado até ontem (${u.fmtPct(pctPlanned, 1)})</span>` : ''}</div></div>
        <div class="stats">
          ${statLine('Horas realizadas', fmtL(m.total))}
          ${statLine('Horas restantes', fmtL(m.remaining))}
          ${statLine('Planejado acumulado', m.closedDays ? fmtL(m.plannedBefore) : '—', '', m.closedDays ? 'até ontem' : 'sem dias encerrados')}
          ${statLine('Saldo de horas', m.closedDays ? sign(m.balance) : '—', balCls(m.balance), 'dias encerrados')}
          ${statLine('Média diária real', m.avg7 != null ? u.fmtDur(m.avg7) : '—', '', m.avg7 != null ? `últimos ${m.avgDays} dias completos` : 'sem dias completos')}
          ${statLine('Ritmo necessário', m.neededPerDay != null ? u.fmtDur(m.neededPerDay) + '/dia' : '—', '', m.daysAvailable + ' dias disponíveis')}
          ${statLine('Projeção até a prova', m.projection != null ? fmtL(m.projection) : '—', m.projection != null && m.projection >= m.goal ? 'pos' : '', m.projection != null ? `estimativa · ${u.fmtPct(m.projectionPct, 0)} da meta` : 'estimativa indisponível')}
        </div>
      </section>

      <section class="card phases" aria-label="Fases da preparação"><header class="card-h"><h3>Fases da preparação</h3><span class="muted xs">Horas planejadas × realizadas por fase</span></header>
        <div class="phase-track">${phases.map((p) => `<div class="phase ${p.state}" style="flex:${p.goalSec}" tabindex="0" data-tip="${esc(`Fase ${p.number}: ${p.name}\n${u.fmtDate(p.start)} a ${u.fmtDate(p.end)}\nPlanejado: ${u.fmtDur(p.goalSec)}\nRealizado: ${u.fmtDur(p.done)} (${u.fmtPct(p.pct, 1)})`)}">
          <div class="phase-h"><span class="phase-n">${p.state === 'done' ? u.icon('check', 12) : ''}Fase ${p.number}</span><span class="phase-st">${p.state === 'done' ? 'Concluída' : p.state === 'current' ? 'Atual' : 'Futura'}</span></div>
          <div class="phase-name">${esc(p.name)}</div>${ui.bar(p.pct, { size: 'sm', color: 'var(--accent)' })}
          <div class="phase-f tnum"><span>${u.fmtDur(p.done)} / ${u.fmtDur(p.goalSec)}</span><b>${u.fmtPct(p.pct, 0)}</b></div></div>`).join('')}</div></section>

      <div class="grid4">
        <section class="card kpi" aria-label="Hoje"><header class="kpi-h"><span class="eyebrow">HOJE</span>${m.todayGoal ? '' : '<span class="pill p-muted">Sem meta</span>'}</header>
          <div class="kpi-v tnum" id="k-today">${fmtL(m.todayDone)}</div><div class="kpi-s">meta ${m.todayGoal ? fmtL(m.todayGoal) : '—'} · faltam <b>${fmtL(m.todayRemaining)}</b></div>
          ${ui.bar(m.todayPct, { color: 'var(--green)', label: 'Progresso de hoje' })}<div class="kpi-f"><span>${u.fmtPct(m.todayPct, 0)}</span><span class="${balCls(m.todayBalance)}">saldo do dia ${sign(m.todayBalance)}</span></div></section>
        <section class="card kpi" aria-label="Esta semana"><header class="kpi-h"><span class="eyebrow">ESTA SEMANA</span><span class="muted xs">${m.week.number ? 'Semana ' + u.pad(m.week.number) + ' · ' : ''}${u.fmtDM(m.week.start)}–${u.fmtDM(m.week.end)}</span></header>
          <div class="kpi-v tnum">${fmtL(m.weekDone)}</div><div class="kpi-s">meta ${m.weekGoal ? fmtL(m.weekGoal) : '—'} · faltam <b>${fmtL(m.weekRemaining)}</b></div>
          ${ui.bar(m.weekPct, { color: 'var(--blue)', label: 'Progresso da semana' })}<div class="kpi-f"><span>${u.fmtPct(m.weekPct, 0)}</span><span class="${balCls(m.weekBalance)}" data-tip="Saldo até o dia anterior">saldo ${sign(m.weekBalance)}</span></div></section>
        <section class="card kpi" aria-label="Ritmo"><header class="kpi-h"><span class="eyebrow">RITMO</span><span class="pill ${trendTxt[2] === 'pos' ? 'p-green' : trendTxt[2] === 'neg' ? 'p-orange' : 'p-muted'}">${u.icon(trendTxt[1], 12)}${trendTxt[0]}</span></header>
          <div class="kpi-v tnum">${m.avg7 != null ? fmtL(m.avg7) : '—'}<small>/dia</small></div><div class="kpi-s">média dos últimos ${m.avgDays || 0} dias completos</div>
          <div class="kv"><span>Necessário</span><b class="tnum">${m.neededPerDay != null ? fmtL(m.neededPerDay) + '/dia' : '—'}</b></div>
          <div class="kv"><span>Meta diária padrão</span><b class="tnum">${fmtL(st.dailyGoalSec)}</b></div></section>
        <section class="card kpi" aria-label="Prova"><header class="kpi-h"><span class="eyebrow">PROVA</span><span class="muted xs">${u.fmtDate(st.examDate)}</span></header>
          <div class="kpi-v tnum">${daysLeft > 0 ? daysLeft : daysLeft === 0 ? 'Hoje' : '—'}<small>${daysLeft > 0 ? ' dias' : ''}</small></div><div class="kpi-s">${daysLeft < 0 ? 'Prova já realizada' : daysLeft === 0 ? 'Dia da prova' : 'restantes até a prova'}</div>
          <div class="kv"><span>Dias de estudo disponíveis</span><b class="tnum">${m.daysAvailable}</b></div>
          <div class="kv"><span>Fase atual</span><b>${m.phase ? 'Fase ' + m.phase.number : m.beforeStart ? 'Pré-início' : 'Concluído'}</b></div></section>
      </div>

      <div class="grid3">
        ${ch.card({ id: 'c7', title: 'Últimos sete dias', subtitle: 'Horas líquidas por dia · marca = meta do dia', body: ch.bar({ aria: 'Horas estudadas nos últimos sete dias', width: 480, height: 220, twoLine: true, data: days7.map((d) => ({ label: u.WEEKDAYS_SHORT[u.weekdayIdx(d.date)], sub: u.fmtDM(d.date), value: d.sec, goal: d.goal, color: d.date === m.today ? 'var(--accent)' : 'var(--blue)', tip: `${u.weekdayName(d.date)}, ${u.fmtDate(d.date)}\nEstudado: ${u.fmtDur(d.sec)}\nMeta: ${u.fmtDur(d.goal)}\nSaldo: ${sign(d.sec - d.goal)}` })) }),
          note: hasAny ? '' : 'Nenhum estudo registrado ainda. Inicie um cronômetro para começar.', legend: ch.legend([{ label: 'Estudado', color: 'var(--blue)' }, { label: 'Hoje', color: 'var(--accent)' }, { label: 'Meta do dia', color: 'var(--text2)', kind: 'line' }]) })}
        ${accChart(m)}
        <section class="card chart-card" aria-labelledby="cg-h"><header class="card-h"><h3 id="cg-h">Grupos de estudo</h3><span class="muted xs">Meta cadastrada de cada grupo</span></header>
          <div class="group-wrap"><div class="donut-box">${ch.donut({ aria: 'Distribuição de horas estudadas por grupo', slices: groups.map((g) => ({ label: g.name, value: g.done, color: ui.groupColor(g.id), tip: `${g.name}\nRealizado: ${u.fmtDur(g.done)}\nMeta: ${u.fmtDur(g.goal)} (${u.fmtPct(g.share, 2)} do total)` })), center: { big: u.fmtPct(m.pct, 1), small: 'concluído' } })}</div>
          <div class="group-list">${groups.map((g) => `<div class="g-row"><div class="g-h"><span class="sw" style="background:${ui.groupColor(g.id)}"></span><b>${esc(g.short)}</b><span class="muted xs">${u.fmtPct(g.share, 2)} da meta</span></div>
            ${ui.bar(g.pct, { color: ui.groupColor(g.id), size: 'sm', label: g.name })}<div class="g-f tnum"><span>${u.fmtDur(g.done)} / ${u.fmtDur(g.goal)}</span><b>${u.fmtPct(g.pct, 1)}</b></div></div>`).join('')}</div></div></section>
      </div>

      <div class="grid3">
        <section class="card"><header class="card-h"><h3>Atividades de hoje</h3><a class="link" href="#/hoje">Abrir tela Hoje ${u.icon('right', 13)}</a></header>
          ${acts.length ? `<ul class="mini-list">${acts.slice(0, 6).map(({ a, i }) => { const sub = S.maps.subjects.get(a.subjectId); return `<li>${ui.subjectChip(sub)}<span class="ml-t"><b>${esc(sub ? sub.name : '')}</b><em>${esc(a.topic)}</em></span><span class="ml-v tnum">${u.fmtDur(i.actual)}/${u.fmtDur(a.plannedSec)}</span>${i.status === 'done' ? `<span class="pill p-green">${u.icon('check', 12)}</span>` : i.status === 'cancelled' || i.status === 'postponed' ? ui.statusPill(i.status) : `<button class="icon-btn sm ok" data-action="startActivity" data-id="${a.id}" aria-label="Iniciar ${esc(sub ? sub.name : '')}">${u.icon('play', 14)}</button>`}</li>`; }).join('')}</ul>${acts.length > 6 ? `<p class="muted xs">+ ${acts.length - 6} atividades</p>` : ''}`
            : ui.empty('calendar', 'Nenhuma atividade planejada para hoje', 'Importe o cronograma da semana ou estude livremente.', '<a class="btn sm" href="#/cronograma">Ir ao cronograma</a>')}
          <hr><h4 class="sub-h">Próxima atividade planejada</h4>${next ? nextHtml(next) : '<p class="muted">Nenhuma atividade pendente no cronograma.</p>'}</section>
        <section class="card"><header class="card-h"><h3>Últimas sessões</h3><a class="link" href="#/historico">Histórico ${u.icon('right', 13)}</a></header>
          ${last5.length ? `<ul class="mini-list">${last5.map((s) => { const sub = S.maps.subjects.get(s.subjectId); return `<li>${ui.subjectChip(sub)}<span class="ml-t"><b>${esc(sub ? sub.name : s.subjectId)}</b><em>${u.fmtDM(s.date)}${s.startTs ? ' · ' + u.fmtTime(s.startTs) : ''} · ${esc(calc.activityType(s.type).label)}${s.topic ? ' · ' + esc(s.topic) : ''}</em></span><span class="ml-v tnum">${u.fmtDur(s.durationSec)}</span></li>`; }).join('')}</ul>`
            : ui.empty('history', 'Nenhuma sessão registrada', 'Suas sessões aparecerão aqui assim que você finalizar um cronômetro ou adicionar tempo.', '<button class="btn sm primary" data-action="openStart">Iniciar estudo</button>')}
          <hr><h4 class="sub-h">Tempo por tipo de atividade</h4>${hasAny ? ch.hbars(buckets.map((b) => ({ label: b.label, value: b.sec, color: 'var(--violet)', right: u.fmtDur(b.sec) }))) : '<p class="muted">Sem dados ainda.</p>'}</section>
        <section class="card"><header class="card-h"><h3>Disciplinas com maior déficit</h3><span class="pill p-muted" data-tip="Estimativa: meta da disciplina × planejado acumulado ÷ meta global − realizado até ontem">estimativa</span></header>
          ${deficits.length ? ch.hbars(deficits.map((r) => ({ sid: ui.subjectChip(r.sub), label: r.sub.name, value: r.deficit, max: deficits[0].deficit, color: 'var(--orange)', right: '-' + u.fmtDur(r.deficit), tip: `${r.sub.name}\nEsperado (proporcional): ${u.fmtDur(r.expected)}\nRealizado até ontem: ${u.fmtDur(r.before)}` }))) : `<p class="muted">${m.plannedBefore > 0 ? 'Nenhuma disciplina com déficit estimado.' : 'Disponível após o primeiro dia encerrado.'}</p>`}
          <hr><h4 class="sub-h">Há mais tempo sem estudo</h4>
          ${neglected.length ? `<ul class="mini-list">${neglected.map((r) => `<li>${ui.subjectChip(r.sub)}<span class="ml-t"><b>${esc(r.sub.name)}</b><em>${r.last ? 'Último estudo: ' + u.fmtDate(r.last) : 'Ainda não estudada'}</em></span><span class="ml-v">${r.daysSince == null ? 'nunca' : r.daysSince === 0 ? 'hoje' : r.daysSince + ' d'}</span></li>`).join('')}</ul>` : '<p class="muted">Sem dados.</p>'}</section>
      </div>`;
    }
  };

  function accChart(m) {
    const cum = calc.cumulative();
    const stepL = Math.max(1, Math.floor(cum.length / 6));
    const xl = cum.map((p, i) => (i % stepL === 0 ? u.fmtDM(p.date) : ''));
    const tips = cum.map((p) => `${u.fmtDate(p.date)}\nPlanejado: ${u.fmtDur(p.planned)}${p.actual != null ? `\nRealizado: ${u.fmtDur(p.actual)}\nDiferença: ${sign(p.actual - p.planned)}` : ''}`);
    return ch.card({
      id: 'cacc', title: 'Planejado × realizado (acumulado)', subtitle: 'Horas acumuladas desde o início',
      body: ch.line({ aria: 'Gráfico acumulado de horas planejadas versus realizadas', width: 520, height: 240, xLabels: xl, tips, series: [{ name: 'Planejado', color: 'var(--text2)', dash: '5 4', values: cum.map((p) => p.planned) }, { name: 'Realizado', color: 'var(--accent)', area: true, values: cum.map((p) => p.actual) }] }),
      legend: ch.legend([{ label: 'Planejado', color: 'var(--text2)', kind: 'dash' }, { label: 'Realizado', color: 'var(--accent)', kind: 'line' }])
    });
  }

  function findNext() {
    const today = u.today();
    const cand = S.activities.filter((a) => !a.deletedAt && a.date >= today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.order || 0) - (b.order || 0)));
    const idx = calc.index();
    for (const a of cand) { const i = calc.activityInfo(a, idx); if (['planned', 'partial', 'in_progress'].includes(i.status)) return { a, i }; }
    return null;
  }
  function nextHtml({ a, i }) {
    const sub = S.maps.subjects.get(a.subjectId);
    return `<div class="next"><div class="next-t">${ui.subjectChip(sub)}<div><b>${esc(sub ? sub.name : a.subjectId)}</b><em>${esc(a.topic)}</em></div></div><div class="next-m"><span>${u.fmtDate(a.date)} · ${fmtL(i.remaining || a.plannedSec)}</span>${S.active ? '' : `<button class="btn sm primary" data-action="startActivity" data-id="${a.id}">${u.icon('play', 13)} Iniciar</button>`}</div></div>`;
  }

  function backupBanner() {
    const st = S.settings;
    if (!st.backupReminder) return '';
    const hasData = calc.validSessions().length > 0;
    const last = st.lastBackupAt || null;
    const ref = last || st.firstUseAt;
    const overdue = ref && u.now() - ref > 7 * 86400000;
    if (!hasData || !overdue) return '';
    return `<div class="banner info">${u.icon('shield', 16)}<span>${last ? `Último backup em ${u.fmtDate(u.dateOf(last))}.` : 'Você ainda não fez backup.'} Seus dados ficam apenas neste navegador — exporte um backup semanal.</span><button class="btn sm primary" data-action="backupNow">Fazer backup</button></div>`;
  }
  A.backupBanner = backupBanner;

  /* ---------- Tela Hoje ---------- */
  A.views.today = {
    title: 'Hoje',
    render() {
      const m = calc.metrics(), idx = m.idx;
      const allActs = calc.activitiesOn(m.today), isDef = (a) => a.deferral && a.deferral.recalId, acts = allActs.filter((a) => !isDef(a)), defActs = allActs.filter(isDef);
      const rows = acts.map((a) => ({ a, i: calc.activityInfo(a, idx) }));
      const plannedSum = u.sum(rows.filter((r) => !['cancelled', 'postponed'].includes(r.i.status)), (r) => r.a.plannedSec);
      const stray = S.sessions.filter((s) => !s.deletedAt && !s.activityId && calc.sessionParts(s).some((p) => p[0] === m.today));
      const rec = S.active;
      const sub = rec ? S.maps.subjects.get(rec.subjectId) : null;
      return `<div class="page-head"><div><h1>Hoje</h1><p class="muted">${u.weekdayName(m.today)}, ${u.fmtDate(m.today)}${m.phase ? ` · Fase ${m.phase.number}` : ''}</p></div>
        <div class="actions"><button class="btn primary lg" data-action="openStart">${u.icon('play', 16)} Iniciar estudo</button><button class="btn" data-action="manualTime">${u.icon('plus', 16)} Adicionar tempo</button><button class="btn" data-action="closeDay">${u.icon('flag', 16)} Concluir planejamento do dia</button></div></div>
      ${backupBanner()}${A.planBanner ? A.planBanner() : ''}${A.recalBanner ? A.recalBanner() : ''}
      <section class="card today-hero"><div class="th-main">
        <div><span class="eyebrow">META LÍQUIDA DE HOJE</span><div class="hero-num"><span class="tnum">${fmtL(m.todayDone)}</span><span class="hero-of">/ ${m.todayGoal ? u.fmtDur(m.todayGoal) : 'sem meta'}</span></div>
          <div class="hero-pct"><b>${u.fmtPct(m.todayPct, 0)}</b> da meta · ${m.todayRemaining > 0 ? `faltam <b>${fmtL(m.todayRemaining)}</b>` : '<span class="pos">meta do dia atingida</span>'} · saldo do dia <b class="${balCls(m.todayBalance)}">${sign(m.todayBalance)}</b></div></div>
        ${rec ? `<div class="th-timer"><span class="pill ${rec.state === 'running' ? 'p-green' : 'p-orange'}">${u.icon(rec.state === 'running' ? 'play' : 'pause', 12)}${rec.state === 'running' ? 'Estudando' : 'Pausado'}</span><b>${esc(sub ? sub.name : '')}</b><span class="clock sm" data-clock="main">${u.fmtHMS(A.timer.elapsedSec())}</span><div class="row-actions"><button class="btn sm" data-action="toggleTimer">${u.icon(rec.state === 'running' ? 'pause' : 'play', 14)}${rec.state === 'running' ? 'Pausar' : 'Continuar'}</button><button class="btn sm success" data-action="finish">${u.icon('check', 14)} Finalizar</button><a class="btn sm ghost" href="#/cronometro">Abrir</a></div></div>` : ''}
      </div>${ui.bar(m.todayPct, { size: 'xl', color: 'var(--green)', label: 'Progresso de hoje' })}
      <div class="stats s4">${statLine('Planejado em atividades', fmtL(plannedSum))}${statLine('Semana', `${fmtL(m.weekDone)} / ${fmtL(m.weekGoal)}`, '', 'saldo até ontem ' + sign(m.weekBalance))}${statLine('Saldo acumulado', m.closedDays ? sign(m.balance) : '—', balCls(m.balance), 'dias encerrados')}${statLine('Ritmo', m.paceLevel === 'none' ? '—' : calc.PACE_LABEL[m.paceLevel])}</div></section>

      <section class="card"><header class="card-h"><h3>Atividades previstas</h3><span class="muted xs">${rows.length} ${rows.length === 1 ? 'atividade' : 'atividades'} · arraste ou use as setas para reordenar</span></header>
        ${rows.length ? `<div class="acts" data-dropzone data-date="${m.today}">${rows.map((r) => A.activityRow(r.a, idx, { drag: true, reorder: true })).join('')}</div>`
          : ui.empty('calendar', 'Nenhuma atividade planejada para hoje', 'O cronograma desta data ainda não foi importado. Você pode estudar livremente — o tempo conta normalmente para as metas.', `<div class="row-actions"><button class="btn primary" data-action="importSchedule">Importar cronograma</button><button class="btn" data-action="addActivity" data-date="${m.today}">Adicionar atividade</button></div>`)}
        ${rows.length ? `<div class="row-actions pad"><button class="btn sm" data-action="addActivity" data-date="${m.today}">${u.icon('plus', 14)} Adicionar atividade</button></div>` : ''}${defActs.length ? `<details class="recal-def"><summary>${defActs.length} adiada(s) na recalibração — conteúdo preservado para o planejamento futuro</summary><div class="acts">${defActs.map((a) => A.activityRow(a, idx, {})).join('')}</div></details>` : ''}</section>

      <section class="card"><header class="card-h"><h3>Atividades avulsas</h3><span class="muted xs">Estudos de hoje fora do cronograma</span></header>
        ${stray.length ? `<ul class="mini-list">${stray.map((s) => { const sb = S.maps.subjects.get(s.subjectId); const part = calc.sessionParts(s).find((p) => p[0] === m.today)[1]; return `<li>${ui.subjectChip(sb)}<span class="ml-t"><b>${esc(sb ? sb.name : s.subjectId)}</b><em>${s.startTs ? u.fmtTime(s.startTs) + ' · ' : ''}${esc(calc.activityType(s.type).label)}${s.topic ? ' · ' + esc(s.topic) : ''}</em></span><span class="ml-v tnum">${u.fmtDur(part)}</span></li>`; }).join('')}</ul>`
          : '<p class="muted">Nenhum estudo avulso hoje. Para estudar fora do cronograma, use “Iniciar estudo” e escolha qualquer disciplina.</p>'}</section>`;
    },
    after(root) { A.bindDnD(root); }
  };

  /* ---------- Concluir planejamento do dia ---------- */
  A.actions.closeDay = () => {
    const m = calc.metrics(), idx = m.idx;
    const rows = calc.activitiesOn(m.today).map((a) => ({ a, i: calc.activityInfo(a, idx) }));
    const done = rows.filter((r) => r.i.status === 'done'), pend = rows.filter((r) => ['planned', 'partial', 'in_progress'].includes(r.i.status));
    const planned = u.sum(rows.filter((r) => !['cancelled', 'postponed'].includes(r.i.status)), (r) => r.a.plannedSec);
    const doneInActs = u.sum(rows, (r) => r.i.actual);
    const body = `<div class="stats s3">${statLine('Meta do dia', fmtL(m.todayGoal))}${statLine('Estudado hoje', fmtL(m.todayDone), m.todayDone >= m.todayGoal ? 'pos' : '')}${statLine('Saldo do dia', sign(m.todayBalance), balCls(m.todayBalance))}</div>
      <p class="muted">Planejado nas atividades: <b>${fmtL(planned)}</b> · registrado nas atividades: <b>${fmtL(doneInActs)}</b> · avulso: <b>${fmtL(Math.max(0, m.todayDone - doneInActs))}</b></p>
      <h4>Concluídas (${done.length})</h4>${done.length ? `<ul class="plain">${done.map((r) => `<li>${esc(r.a.subjectId)} — ${esc(r.a.topic)} <span class="muted">(${u.fmtDur(r.i.actual)})</span></li>`).join('')}</ul>` : '<p class="muted">Nenhuma.</p>'}
      <h4>Pendentes (${pend.length})</h4>${pend.length ? `<ul class="plain">${pend.map((r) => `<li>${esc(r.a.subjectId)} — ${esc(r.a.topic)} <span class="muted">(faltam ${u.fmtDur(r.i.remaining)})</span></li>`).join('')}</ul>` : '<p class="muted">Nenhuma.</p>'}
      <p class="hint">Este resumo não cria horas de estudo e não impede novos registros hoje.</p>`;
    ui.formModal({
      title: 'Resumo do dia', size: 'md', submitLabel: pend.length ? 'Adiar pendentes para amanhã' : 'Fechar', cancelLabel: pend.length ? 'Manter como está' : 'Cancelar', body,
      onSubmit: async () => {
        if (!pend.length) return undefined;
        const tomorrow = u.addDays(m.today, 1);
        await A.postponeActivities(pend.map((r) => r.a.id), tomorrow);
        ui.toast(`${pend.length} atividade(s) adiada(s) para ${u.fmtDate(tomorrow)}.`, { type: 'ok' });
      }
    });
  };
})();
