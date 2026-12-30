/* Cronograma semanal, atividades planejadas, metas diárias/semanais e redistribuição de saldo. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, esc = u.esc;
  A.views = A.views || {};
  const fmtL = (s) => u.fmtDur(s, { space: true });
  const sign = (s) => u.fmtDurSigned(s);

  /* ---------- Operações sobre atividades ---------- */
  const nextOrder = (date) => calc.activitiesOn(date).reduce((m, a) => Math.max(m, a.order || 0), 0) + 1;

  A.openActivityForm = function (a, defaults = {}) {
    const isNew = !a;
    const d = a || { date: defaults.date || u.today(), subjectId: defaults.subjectId || (S.subjects.find((s) => !s.archived) || {}).id, topic: '', plannedSec: 3600 };
    ui.formModal({
      title: isNew ? 'Nova atividade planejada' : 'Editar atividade', size: 'md', submitLabel: isNew ? 'Adicionar' : 'Salvar',
      body: `<div class="row2"><label class="field"><span>Data</span><input type="date" name="date" value="${esc(d.date)}" required></label>
        <label class="field"><span>Duração planejada (minutos)</span><input type="number" name="min" min="1" max="1440" step="1" value="${Math.round(d.plannedSec / 60)}" required></label></div>
        <label class="field"><span>Disciplina</span><select name="subjectId" data-change="actSubject">${ui.subjectOptions(d.subjectId)}</select></label>
        <label class="field"><span>Assunto</span><input name="topic" list="act-topics" value="${esc(d.topic)}"><datalist id="act-topics">${ui.topicList(d.subjectId)}</datalist></label>`,
      onSubmit: async (fd) => {
        const date = fd.get('date'), min = Math.round(Number(fd.get('min'))), sid = fd.get('subjectId');
        if (!u.isValidDate(date)) return 'Informe uma data válida.';
        if (!(min > 0)) return 'A duração deve ser maior que zero.';
        if (!S.maps.subjects.get(sid)) return 'Selecione uma disciplina.';
        const topic = String(fd.get('topic') || '').trim();
        if (isNew) await A.data.put('activities', { id: u.uid('act_'), date, subjectId: sid, plannedSec: min * 60, topic, statusOverride: null, order: nextOrder(date), source: 'manual', deletedAt: null });
        else await A.data.put('activities', { ...a, date, subjectId: sid, plannedSec: min * 60, topic, order: date === a.date ? a.order : nextOrder(date) });
        ui.toast(isNew ? 'Atividade adicionada.' : 'Atividade atualizada.', { type: 'ok' });
      }
    });
  };
  A.actions.actSubject = (el) => { const dl = el.form.querySelector('#act-topics'); if (dl) dl.innerHTML = ui.topicList(el.value); };
  A.actions.addActivity = (el) => A.openActivityForm(null, { date: el.dataset.date });

  const getAct = (el) => S.maps.activities.get(el.dataset.id);

  A.postponeActivities = async function (ids, newDate) {
    const idx = calc.index();
    const changed = [], copies = [];
    let ord = nextOrder(newDate);
    ids.forEach((id) => {
      const a = S.maps.activities.get(id); if (!a) return;
      const i = calc.activityInfo(a, idx);
      changed.push({ ...a, statusOverride: 'postponed', postponedTo: newDate });
      copies.push({ id: u.uid('act_'), date: newDate, subjectId: a.subjectId, plannedSec: i.remaining > 0 ? i.remaining : a.plannedSec, topic: a.topic, statusOverride: null, order: ord++, source: 'postponed', postponedFrom: a.id, deletedAt: null });
    });
    await A.data.putBatch({ activities: changed.concat(copies) });
  };

  function pickDate(title, label, def, cb) {
    ui.formModal({ title, size: 'sm', submitLabel: 'Confirmar', body: `<label class="field"><span>${label}</span><input type="date" name="date" value="${esc(def)}" required></label>`,
      onSubmit: async (fd) => { const d = fd.get('date'); if (!u.isValidDate(d)) return 'Informe uma data válida.'; await cb(d); } });
  }

  A.actions.activityMenu = (el) => {
    const a = getAct(el); if (!a) return;
    const i = calc.activityInfo(a);
    ui.menu(el, [
      { label: 'Editar', icon: 'edit', fn: () => A.openActivityForm(a) },
      { label: 'Duplicar', icon: 'copy', fn: async () => { await A.data.put('activities', { ...a, id: u.uid('act_'), order: nextOrder(a.date), statusOverride: null, source: 'manual', createdAt: null }); ui.toast('Atividade duplicada.', { type: 'ok' }); } },
      { label: 'Mover para outro dia', icon: 'calendar', fn: () => pickDate('Mover atividade', 'Nova data', a.date, async (d) => { await A.data.put('activities', { ...a, date: d, order: nextOrder(d) }); ui.toast('Atividade movida.', { type: 'ok' }); }) },
      { label: 'Adiar (manter registro neste dia)', icon: 'swap', fn: () => pickDate('Adiar atividade', 'Adiar para', u.addDays(a.date, 1), async (d) => { await A.postponeActivities([a.id], d); ui.toast('Atividade adiada.', { type: 'ok' }); }) },
      { sep: true },
      i.status === 'done' && a.statusOverride === 'done' || a.statusOverride === 'cancelled' || a.statusOverride === 'postponed'
        ? { label: 'Reabrir', icon: 'restore', fn: () => A.data.put('activities', { ...a, statusOverride: null, postponedTo: null }) }
        : { label: 'Marcar como concluída (sem criar horas)', icon: 'check', fn: () => A.data.put('activities', { ...a, statusOverride: 'done' }) },
      a.statusOverride !== 'cancelled' ? { label: 'Cancelar atividade', icon: 'x', fn: () => A.data.put('activities', { ...a, statusOverride: 'cancelled' }) } : null,
      { sep: true },
      { label: 'Excluir', icon: 'trash', danger: true, fn: async () => {
        const linked = S.sessions.filter((s) => !s.deletedAt && s.activityId === a.id).length;
        const ok = await ui.confirm({ title: 'Excluir atividade planejada?', message: linked ? `Esta atividade possui ${linked} sessão(ões) vinculada(s). As sessões e as horas serão preservadas; apenas o planejamento será removido (recuperável na lixeira).` : 'A atividade será movida para a lixeira (recuperável no histórico).', confirmLabel: 'Excluir', danger: true });
        if (ok) { await A.data.softDelete('activities', a.id); ui.toast('Atividade excluída.', { type: 'info', action: { label: 'Desfazer', fn: () => A.data.restore('activities', a.id) } }); }
      } }
    ]);
  };

  A.actions.moveActivity = async (el) => {
    const a = getAct(el); if (!a) return;
    const dir = Number(el.dataset.dir);
    const list = calc.activitiesOn(a.date);
    const i = list.findIndex((x) => x.id === a.id), j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await A.data.putMany('activities', list.map((x, k) => ({ ...x, order: k + 1 })));
  };

  A.actions.activityDetails = (el) => {
    const a = getAct(el); if (!a) return;
    const sub = S.maps.subjects.get(a.subjectId), i = calc.activityInfo(a);
    const sess = S.sessions.filter((s) => !s.deletedAt && s.activityId === a.id).sort((x, y) => (x.startTs || 0) - (y.startTs || 0));
    ui.modal({
      title: 'Detalhes da atividade', size: 'md',
      body: `<div class="finish-sum"><div>${ui.subjectChip(sub)} <strong>${esc(sub ? sub.name : a.subjectId)}</strong> ${ui.statusPill(i.status)}</div><p>${esc(a.topic || 'Sem assunto definido')}</p></div>
        <div class="stats s3"><div class="stat"><span class="stat-l">Data</span><span class="stat-v">${u.fmtDate(a.date)}</span></div><div class="stat"><span class="stat-l">Planejado</span><span class="stat-v tnum">${fmtL(a.plannedSec)}</span></div><div class="stat"><span class="stat-l">Realizado</span><span class="stat-v tnum">${fmtL(i.actual)}</span></div></div>
        ${A.nbAdjFor && A.nbAdjFor(a).length ? `<div class="banner info">${u.icon('flag', 16)}<span><b>Orientação privada de revisão:</b> ${A.nbAdjFor(a).map((x) => esc(x.text)).join(' · ')}</span></div>` : ''}
        ${a.planKey ? `<p class="hint">Plano <b>${esc(a.planId)}</b> · chave fixa <code>${esc(a.planKey)}</code>${a.review ? ' · revisão provisória [R]' : ''}</p>` : ''}
        ${a.statusOverride === 'done' && i.actual < a.plannedSec ? '<p class="hint">Marcada como concluída manualmente — nenhuma hora foi criada por isso.</p>' : ''}
        <h4>Sessões vinculadas (${sess.length})</h4>${sess.length ? `<ul class="plain">${sess.map((s) => `<li>${u.fmtDate(s.date)}${s.startTs ? ' ' + u.fmtTime(s.startTs) : ''} · ${esc(calc.activityType(s.type).label)} · <b class="tnum">${u.fmtDur(s.durationSec)}</b></li>`).join('')}</ul>` : '<p class="muted">Nenhuma sessão vinculada ainda.</p>'}`,
      footer: `<span class="spacer"></span><button class="btn" data-modal-close>Fechar</button>${i.status !== 'cancelled' && i.status !== 'postponed' && !S.active ? `<button class="btn primary" data-action="startActivity" data-id="${a.id}" data-modal-close>${u.icon('play', 14)} Iniciar</button>` : ''}`
    });
  };

  /* ---------- Arrastar e soltar ---------- */
  A.placeActivity = async function (id, date, beforeId) {
    const a = S.maps.activities.get(id); if (!a) return;
    const src = a.date;
    const list = calc.activitiesOn(date).filter((x) => x.id !== id);
    const at = beforeId ? list.findIndex((x) => x.id === beforeId) : -1;
    list.splice(at < 0 ? list.length : at, 0, { ...a, date });
    const changed = list.map((x, k) => ({ ...x, order: k + 1 }));
    if (src !== date) calc.activitiesOn(src).filter((x) => x.id !== id).forEach((x, k) => changed.push({ ...x, order: k + 1 }));
    await A.data.putMany('activities', changed);
  };
  A.bindDnD = function (root) {
    root.querySelectorAll('[data-act-id]').forEach((el) => {
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', el.dataset.actId); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
    });
    root.querySelectorAll('[data-dropzone]').forEach((z) => {
      z.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; z.classList.add('drop-on'); });
      z.addEventListener('dragleave', (e) => { if (!z.contains(e.relatedTarget)) z.classList.remove('drop-on'); });
      z.addEventListener('drop', async (e) => {
        e.preventDefault(); z.classList.remove('drop-on');
        const id = e.dataTransfer.getData('text/plain'); if (!id) return;
        const items = Array.from(z.querySelectorAll('[data-act-id]')).filter((x) => x.dataset.actId !== id);
        let before = null;
        for (const it of items) { const b = it.getBoundingClientRect(); if (e.clientY < b.top + b.height / 2) { before = it.dataset.actId; break; } }
        await A.placeActivity(id, z.dataset.date, before);
      });
    });
  };

  /* ---------- Metas diárias e semanais ---------- */
  A.openDayGoal = function (date) {
    const cur = calc.dayGoal(date), ws = u.weekStart(date);
    ui.formModal({
      title: `Meta do dia — ${u.fmtDate(date)}`, size: 'sm', submitLabel: 'Salvar',
      body: `<p class="muted">${u.weekdayName(date)}. Alterar a meta de um dia não modifica o passado automaticamente.</p>${ui.hms('dg', cur)}
        <label class="check"><input type="checkbox" name="syncWeek" checked><span>Atualizar a meta da semana para a soma das metas diárias</span></label>`,
      onSubmit: async (fd) => {
        const sec = Math.floor(ui.readHms(fd, 'dg') / 60) * 60;
        if (sec < 0 || sec > 24 * 3600) return 'Informe uma meta entre 0 e 24 horas.';
        const changes = { days: [{ ...(S.maps.days.get(date) || { date }), goalSec: sec }] };
        if (fd.get('syncWeek')) {
          let sum = 0; for (let i = 0; i < 7; i++) { const d = u.addDays(ws, i); sum += d === date ? sec : calc.dayGoal(d); }
          const w = S.maps.weeks.get(ws);
          changes.weeks = [{ ...(w || { id: ws, number: null, start: ws, end: u.addDays(ws, 6) }), goalSec: sum }];
        }
        await A.data.putBatch(changes);
        ui.toast('Meta do dia atualizada.', { type: 'ok' });
      }
    });
  };
  A.actions.editDayGoal = (el) => A.openDayGoal(el.dataset.date);
  A.actions.editWeekGoal = (el) => {
    const ws = el.dataset.week, cur = calc.weekGoal(ws);
    ui.formModal({
      title: 'Meta semanal', size: 'sm', body: `<p class="muted">Semana de ${u.fmtDate(ws)} a ${u.fmtDate(u.addDays(ws, 6))}.</p>${ui.hms('wg', cur)}`,
      onSubmit: async (fd) => {
        const sec = Math.floor(ui.readHms(fd, 'wg') / 60) * 60;
        if (sec < 0) return 'Valor inválido.';
        const w = S.maps.weeks.get(ws) || { id: ws, number: null, start: ws, end: u.addDays(ws, 6) };
        await A.data.put('weeks', { ...w, goalSec: sec });
        ui.toast('Meta semanal atualizada.', { type: 'ok' });
      }
    });
  };

  /* ---------- Redistribuição proporcional ---------- */
  A.planRedistribution = function () {
    const m = calc.metrics();
    const future = S.days.filter((d) => d.date > m.today);
    if (!future.length) return { error: 'Não há dias futuros no planejamento.' };
    const needed = Math.max(0, m.goal - m.total - m.todayRemaining);
    const curSum = u.sum(future, (d) => d.goalSec);
    if (curSum <= 0) return { error: 'Os dias futuros não possuem meta para redistribuir.' };
    const factor = needed / curSum;
    const rows = future.map((d) => ({ date: d.date, old: d.goalSec, neu: Math.round((d.goalSec * factor) / 60) * 60 }));
    // ajusta a diferença de arredondamento no último dia com meta
    const targetSum = Math.round(needed / 60) * 60;
    let diff = targetSum - u.sum(rows, (r) => r.neu);
    for (let i = rows.length - 1; i >= 0 && diff !== 0; i--) { if (rows[i].old > 0) { const add = Math.max(-rows[i].neu, diff); rows[i].neu += add; diff -= add; } }
    return { rows, needed, curSum, factor, today: m.today, todayRemaining: m.todayRemaining };
  };
  A.actions.redistribute = () => {
    const plan = A.planRedistribution();
    if (plan.error) { ui.toast(plan.error, { type: 'info' }); return; }
    const changed = plan.rows.filter((r) => r.old !== r.neu).length;
    ui.formModal({
      title: 'Redistribuir saldo pelos dias futuros', size: 'lg', submitLabel: changed ? 'Aplicar redistribuição' : 'Fechar',
      body: `<p>Calcula quanto falta para a meta global (<b>${fmtL(S.settings.globalGoalSec)}</b>) e distribui proporcionalmente pelos dias <b>após hoje</b>, preservando o peso relativo de cada dia. Nada é alterado até você aplicar. Dias passados e o hoje não são modificados.</p>
        <div class="stats s4"><div class="stat"><span class="stat-l">Falta para a meta</span><span class="stat-v tnum">${fmtL(plan.needed)}</span><span class="stat-s">descontando o restante de hoje (${fmtL(plan.todayRemaining)})</span></div>
        <div class="stat"><span class="stat-l">Metas futuras atuais</span><span class="stat-v tnum">${fmtL(plan.curSum)}</span></div>
        <div class="stat"><span class="stat-l">Metas futuras novas</span><span class="stat-v tnum">${fmtL(u.sum(plan.rows, (r) => r.neu))}</span></div>
        <div class="stat"><span class="stat-l">Fator</span><span class="stat-v tnum">× ${u.fmtNum(plan.factor, 3)}</span><span class="stat-s">${changed} dia(s) alterado(s)</span></div></div>
        <div class="tscroll tall"><table class="table compact"><thead><tr><th>Data</th><th>Dia</th><th class="num">Atual</th><th class="num">Nova</th><th class="num">Diferença</th></tr></thead><tbody>${plan.rows.slice(0, 120).map((r) => `<tr><td>${u.fmtDate(r.date)}</td><td>${u.WEEKDAYS_SHORT[u.weekdayIdx(r.date)]}</td><td class="num tnum">${fmtL(r.old)}</td><td class="num tnum"><b>${fmtL(r.neu)}</b></td><td class="num tnum ${r.neu - r.old > 0 ? 'neg' : r.neu < r.old ? 'pos' : ''}">${r.neu === r.old ? '—' : sign(r.neu - r.old)}</td></tr>`).join('')}</tbody></table></div>
        <p class="hint">As metas semanais das semanas afetadas serão atualizadas para a soma das metas diárias. O planejamento pedagógico (atividades) não é alterado.</p>`,
      onSubmit: async () => {
        if (!changed) return undefined;
        await A.data.snapshot('antes-redistribuicao');
        const dayRecs = plan.rows.filter((r) => r.old !== r.neu).map((r) => ({ ...S.maps.days.get(r.date), goalSec: r.neu }));
        const weeks = new Set(dayRecs.map((d) => u.weekStart(d.date)));
        const newGoals = Object.fromEntries(plan.rows.map((r) => [r.date, r.neu]));
        const weekRecs = [];
        weeks.forEach((ws) => {
          let sum = 0; for (let i = 0; i < 7; i++) { const d = u.addDays(ws, i); sum += newGoals[d] != null ? newGoals[d] : calc.dayGoal(d); }
          const w = S.maps.weeks.get(ws); if (w) weekRecs.push({ ...w, goalSec: sum });
        });
        await A.data.putBatch({ days: dayRecs, weeks: weekRecs });
        ui.toast('Metas diárias redistribuídas.', { type: 'ok' });
      }
    });
  };

  /* ---------- Visão semanal ---------- */
  let weekParam = null;
  A.views.schedule = {
    title: 'Cronograma',
    render(params) {
      const today = u.today();
      const ws = params && params[0] && u.isValidDate(params[0]) ? u.weekStart(params[0]) : u.weekStart(today);
      weekParam = ws;
      const we = u.addDays(ws, 6), idx = calc.index();
      const num = calc.weekNumber(ws), goal = calc.weekGoal(ws);
      const done = calc.rangeSec(idx, ws, we);
      const yday = u.addDays(today, -1);
      const upto = we < yday ? we : yday;
      const bal = upto >= ws ? calc.rangeSec(idx, ws, upto) - calc.plannedRange(ws, upto) : null;
      const days = u.range(ws, we);
      const acts = S.activities.filter((a) => !a.deletedAt && a.date >= ws && a.date <= we);
      const plannedActs = u.sum(acts.filter((a) => !['cancelled', 'postponed'].includes(a.statusOverride)), (a) => a.plannedSec);
      const phase = calc.phaseOf(ws);
      return `<div class="page-head"><div><h1>Cronograma semanal</h1><p class="muted">${num ? 'Semana ' + u.pad(num) + ' · ' : ''}${u.fmtDate(ws)} a ${u.fmtDate(we)}${phase ? ' · Fase ' + phase.number : ''}</p></div>
        <div class="actions"><div class="btn-group"><a class="btn icon" href="#/cronograma/${u.addDays(ws, -7)}" aria-label="Semana anterior">${u.icon('left', 16)}</a><a class="btn" href="#/cronograma">Semana atual</a><a class="btn icon" href="#/cronograma/${u.addDays(ws, 7)}" aria-label="Próxima semana">${u.icon('right', 16)}</a></div>
        <button class="btn primary" data-action="importSchedule">${u.icon('upload', 16)} Importar cronograma</button><button class="btn" data-action="addActivity" data-date="${ws <= today && today <= we ? today : ws}">${u.icon('plus', 16)} Adicionar atividade</button><button class="btn" data-action="redistribute">${u.icon('swap', 16)} Redistribuir saldo</button></div></div>
      ${A.planBanner ? A.planBanner(ws) : ''}${A.recalBanner ? A.recalBanner(ws) : ''}
      <section class="card week-sum"><div class="stats s5">
        <div class="stat"><span class="stat-l">Meta semanal <button class="icon-btn xs" data-action="editWeekGoal" data-week="${ws}" aria-label="Editar meta semanal">${u.icon('edit', 12)}</button></span><span class="stat-v tnum">${fmtL(goal)}</span></div>
        <div class="stat"><span class="stat-l">Realizado</span><span class="stat-v tnum">${fmtL(done)}</span></div>
        <div class="stat"><span class="stat-l">Restante</span><span class="stat-v tnum">${fmtL(Math.max(0, goal - done))}</span></div>
        <div class="stat"><span class="stat-l">Percentual</span><span class="stat-v tnum">${u.fmtPct(u.pct(done, goal), 1)}</span></div>
        <div class="stat"><span class="stat-l">Saldo da semana</span><span class="stat-v tnum ${bal > 0 ? 'pos' : bal < 0 ? 'neg' : ''}">${bal == null ? '—' : sign(bal)}</span><span class="stat-s">${bal == null ? 'semana futura' : 'até ' + (upto === we ? 'o fim da semana' : 'ontem')}</span></div></div>
        ${ui.bar(u.pct(done, goal), { color: 'var(--blue)', label: 'Progresso da semana' })}
        <p class="muted xs">Atividades planejadas: <b>${fmtL(plannedActs)}</b> ${acts.length ? (plannedActs === goal ? '— igual à meta semanal' : `— ${plannedActs > goal ? fmtL(plannedActs - goal) + ' acima' : fmtL(goal - plannedActs) + ' abaixo'} da meta semanal`) : '— nenhuma atividade importada para esta semana'}</p></section>
      <div class="week-grid">${days.map((d) => dayCol(d, idx, today)).join('')}</div>`;
    },
    after(root) { A.bindDnD(root); }
  };

  function dayCol(d, idx, today) {
    const goal = calc.dayGoal(d), done = calc.daySec(idx, d);
    const allActs = calc.activitiesOn(d), isDef = (a) => a.deferral && a.deferral.recalId, acts = allActs.filter((a) => !isDef(a)), defActs = allActs.filter(isDef);
    const isToday = d === today, past = d < today;
    const planned = u.sum(acts.filter((a) => !['cancelled', 'postponed'].includes(a.statusOverride)), (a) => a.plannedSec);
    return `<section class="card day ${isToday ? 'today' : ''} ${past ? 'past' : ''}" aria-label="${u.weekdayName(d)} ${u.fmtDate(d)}">
      <header class="day-h"><div><span class="day-w">${u.WEEKDAYS_SHORT[u.weekdayIdx(d)]}${isToday ? ' <em>hoje</em>' : ''}</span><span class="day-d">${u.fmtDM(d)}</span></div>
        <div class="day-actions"><button class="icon-btn xs" data-action="addActivity" data-date="${d}" aria-label="Adicionar atividade em ${u.fmtDate(d)}">${u.icon('plus', 14)}</button><button class="icon-btn xs" data-action="editDayGoal" data-date="${d}" aria-label="Editar meta do dia">${u.icon('edit', 13)}</button></div></header>
      <div class="day-stats tnum"><span>Meta <b>${goal ? fmtL(goal) : '—'}</b></span><span>Feito <b>${fmtL(done)}</b></span><span>Resta <b>${fmtL(Math.max(0, goal - done))}</b></span></div>
      ${ui.bar(u.pct(done, goal), { size: 'sm', color: 'var(--green)', label: 'Progresso do dia' })}
      <div class="day-body" data-dropzone data-date="${d}">${acts.map((a) => miniAct(a, idx)).join('') || '<p class="drop-hint">Sem atividades</p>'}${defActs.length ? `<details class="recal-def"><summary>${defActs.length} adiada(s)</summary>${defActs.map((a) => miniAct(a, idx)).join('')}</details>` : ''}</div>
      <footer class="day-f muted xs tnum">${acts.length ? `${acts.length} ativ. · ${fmtL(planned)} planejadas` : ''}${isToday ? ` <a class="link" href="#/hoje">Abrir Hoje</a>` : ''}</footer></section>`;
  }
  function miniAct(a, idx) {
    const sub = S.maps.subjects.get(a.subjectId), i = calc.activityInfo(a, idx), color = ui.subjectColor(sub);
    const closed = i.status === 'cancelled' || i.status === 'postponed';
    return `<article class="act mini ${i.status}" draggable="true" data-act-id="${a.id}" data-date="${a.date}" style="--sc:${color}">
      <div class="am-h"><span class="sid" style="--sc:${color}">${esc(a.subjectId)}</span><span class="am-name" title="${esc(sub ? sub.name : '')}">${esc(sub ? sub.name : '')}</span>
        ${closed || i.status === 'done' ? ui.statusPill(i.status).replace('pill', 'pill xs') : `<button class="icon-btn xs ok" data-action="startActivity" data-id="${a.id}" aria-label="Iniciar ${esc(sub ? sub.name : '')}">${u.icon('play', 12)}</button>`}
        <button class="icon-btn xs" data-action="activityMenu" data-id="${a.id}" aria-label="Mais ações" aria-haspopup="menu">${u.icon('more', 14)}</button></div>
      <div class="am-t">${esc(a.topic || '—')}</div>
      ${A.nbAdjHtml ? A.nbAdjHtml(a) : ''}${A.recalNoteHtml ? A.recalNoteHtml(a) : ''}
      <div class="am-f">${ui.bar(closed ? 0 : i.pct, { size: 'xs', color })}<span class="tnum">${u.fmtDur(i.actual)}/${u.fmtDur(a.plannedSec)}</span></div></article>`;
  }
  A.currentWeekParam = () => weekParam;
})();
