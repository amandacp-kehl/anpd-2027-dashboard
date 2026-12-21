/* Registro manual, edição de sessões, histórico e lixeira. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, C = A.config, esc = u.esc;
  A.views = A.views || {};
  const fmtL = (s) => u.fmtDur(s, { space: true });

  /* ---------- Formulário de sessão (novo registro manual / edição) ---------- */
  function actOptions(date, subjectId, selected) {
    const acts = calc.activitiesOn(date).filter((a) => !a.statusOverride || a.statusOverride === 'done' || a.id === selected);
    const sorted = acts.sort((a, b) => (a.subjectId === subjectId ? -1 : 0) - (b.subjectId === subjectId ? -1 : 0));
    return '<option value="">— Estudo avulso (sem atividade) —</option>' + sorted.map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.subjectId)} · ${esc(a.topic || 'sem assunto')} (${u.fmtDur(a.plannedSec)})</option>`).join('');
  }

  A.openSessionForm = function (ses, defaults = {}) {
    const isNew = !ses;
    const today = u.today();
    const d = ses || { date: defaults.date || today, subjectId: defaults.subjectId || (S.subjects.find((s) => !s.archived) || {}).id, type: defaults.type || '', topic: defaults.topic || '', durationSec: defaults.durationSec || 0, notes: '', activityId: defaults.activityId || null };
    if (!d.type) d.type = A.guessType(d.subjectId);
    const startVal = ses && ses.startTs ? u.fmtTime(ses.startTs) : '';
    const endVal = ses && ses.endTs ? u.fmtTime(ses.endTs) : '';
    ui.formModal({
      title: isNew ? 'Adicionar tempo manualmente' : 'Editar sessão', size: 'lg', submitLabel: isNew ? 'Salvar registro' : 'Salvar alterações',
      body: `<div class="row3"><label class="field"><span>Data</span><input type="date" name="date" id="ss-date" data-change="ssRefresh" value="${esc(d.date)}" max="${today}" required></label>
        <label class="field"><span>Disciplina</span><select name="subjectId" id="ss-subject" data-change="ssRefresh">${ui.subjectOptions(d.subjectId)}</select></label>
        <label class="field"><span>Tipo de atividade</span><select name="type">${ui.typeOptions(d.type)}</select></label></div>
        <div class="row2"><label class="field"><span>Assunto <em>(opcional)</em></span><input name="topic" id="ss-topic" list="ss-topics" value="${esc(d.topic)}"><datalist id="ss-topics">${ui.topicList(d.subjectId)}</datalist></label>
        <label class="field"><span>Atividade planejada <em>(opcional)</em></span><select name="activityId" id="ss-act">${actOptions(d.date, d.subjectId, d.activityId)}</select></label></div>
        <fieldset class="field"><legend>Duração líquida</legend>${ui.hms('dur', d.durationSec)}</fieldset>
        <div class="row3"><label class="field"><span>Horário inicial <em>(opcional)</em></span><input type="time" name="start" id="ss-start" data-change="ssTimes" value="${startVal}"></label>
        <label class="field"><span>Horário final <em>(opcional)</em></span><input type="time" name="end" id="ss-end" data-change="ssTimes" value="${endVal}"></label>
        <div class="field"><span>&nbsp;</span><button type="button" class="btn" data-action="ssCalc">${u.icon('clock', 14)} Calcular pela diferença</button></div></div>
        <label class="field"><span>Observações <em>(opcional)</em></span><textarea name="notes" rows="2">${esc(d.notes || '')}</textarea></label>`,
      onSubmit: async (fd) => {
        const date = fd.get('date'), sid = fd.get('subjectId');
        if (!u.isValidDate(date)) return 'Informe uma data válida.';
        if (date > u.today()) return 'Não é possível registrar horas realizadas em datas futuras.';
        if (!S.maps.subjects.get(sid)) return 'Selecione uma disciplina.';
        const dur = ui.readHms(fd, 'dur');
        if (!(dur > 0)) return 'A duração deve ser maior que zero.';
        if (dur > 24 * 3600) return 'A duração não pode passar de 24 horas.';
        const stStr = String(fd.get('start') || ''), enStr = String(fd.get('end') || '');
        let startTs = null, endTs = null, segs = null;
        if (stStr || enStr) {
          if (stStr && enStr) {
            startTs = u.tsAt(date, stStr); endTs = u.tsAt(date, enStr);
            if (endTs <= startTs) endTs += 86400000; // atravessa a meia-noite
          } else if (stStr) { startTs = u.tsAt(date, stStr); endTs = startTs + dur * 1000; }
          else { endTs = u.tsAt(date, enStr); startTs = endTs - dur * 1000; }
          if (endTs > u.now() + 1000) return 'O horário final está no futuro. Ajuste os horários ou a duração.';
          const interval = Math.round((endTs - startTs) / 1000);
          const same = ses && ses.startTs === startTs && ses.endTs === endTs && Array.isArray(ses.segments) && ses.segments.length;
          if (same) {
            if (dur > interval + 1) return 'A duração não pode ser maior que o intervalo entre os horários.';
            segs = A.timer.fitSegments(ses.segments.map((x) => ({ s: x.s, e: x.e })), dur * 1000, startTs);
          } else {
            if (stStr && enStr && Math.abs(dur - interval) > 60) return `A duração (${u.fmtDur(dur)}) não coincide com o intervalo entre os horários (${u.fmtDur(interval)}). Use “Calcular pela diferença” ou deixe os horários em branco.`;
            segs = [{ s: startTs, e: startTs + dur * 1000 }];
          }
          startTs = segs[0].s; endTs = segs[segs.length - 1].e;
        }
        // sobreposição com horários conhecidos de outras sessões
        if (startTs != null) {
          const other = S.sessions.find((x) => !x.deletedAt && (!ses || x.id !== ses.id) && x.startTs && x.endTs && x.startTs < endTs && x.endTs > startTs);
          if (other) {
            const sb = S.maps.subjects.get(other.subjectId);
            const ok = await ui.confirm({ title: 'Sobreposição de horários', message: `Este intervalo (${u.fmtTime(startTs)}–${u.fmtTime(endTs)}) se sobrepõe a outra sessão: ${sb ? sb.name : other.subjectId}, ${u.fmtTime(other.startTs)}–${u.fmtTime(other.endTs)}. Deseja salvar mesmo assim?`, confirmLabel: 'Salvar mesmo assim' });
            if (!ok) return ' ';
          }
        }
        const sub = S.maps.subjects.get(sid);
        const rec = {
          ...(ses || {}), id: ses ? ses.id : u.uid('ses_'), date: segs ? u.dateOf(startTs) : date, subjectId: sid, group: sub.group, type: fd.get('type'), topic: String(fd.get('topic') || '').trim(),
          startTs, endTs, durationSec: dur, segments: segs, pauses: segs && ses && ses.pauses ? ses.pauses : [], notes: String(fd.get('notes') || '').trim(), origin: ses ? ses.origin : 'manual', activityId: fd.get('activityId') || null, deletedAt: null
        };
        await A.data.put('sessions', rec);
        ui.toast(isNew ? `Tempo registrado — ${sub.name}: ${u.fmtDur(dur)}` : 'Sessão atualizada.', { type: 'ok' });
        return undefined;
      }
    });
  };
  A.actions.manualTime = (el) => A.openSessionForm(null, el && el.dataset && el.dataset.id ? { subjectId: el.dataset.id } : {});
  A.actions.addTimeActivity = (el) => {
    const a = S.maps.activities.get(el.dataset.id); if (!a) return;
    const date = a.date > u.today() ? u.today() : a.date;
    A.openSessionForm(null, { date, subjectId: a.subjectId, topic: a.topic, activityId: a.id, durationSec: Math.max(60, calc.activityInfo(a).remaining) });
  };
  A.actions.ssRefresh = (el) => {
    const f = el.form, date = f.querySelector('#ss-date').value, sid = f.querySelector('#ss-subject').value;
    f.querySelector('#ss-topics').innerHTML = ui.topicList(sid);
    const act = f.querySelector('#ss-act'), cur = act.value;
    act.innerHTML = actOptions(date, sid, cur);
  };
  function calcTimes(f, quiet) {
    const s = f.querySelector('#ss-start').value, e = f.querySelector('#ss-end').value;
    if (!s || !e) { if (!quiet) ui.toast('Informe os horários inicial e final.', { type: 'info' }); return; }
    const [sh, sm] = s.split(':').map(Number), [eh, em] = e.split(':').map(Number);
    let min = eh * 60 + em - (sh * 60 + sm); if (min <= 0) min += 1440;
    f.elements.dur_h.value = Math.floor(min / 60); f.elements.dur_m.value = min % 60; f.elements.dur_s.value = 0;
  }
  A.actions.ssCalc = (el) => calcTimes(el.form, false);
  A.actions.ssTimes = (el) => { if (el.form.querySelector('#ss-start').value && el.form.querySelector('#ss-end').value) calcTimes(el.form, true); };

  A.actions.editSession = (el) => { const s = S.maps.sessions.get(el.dataset.id); if (s) A.openSessionForm(s); };
  A.actions.deleteSession = async (el) => {
    const s = S.maps.sessions.get(el.dataset.id); if (!s) return;
    const sub = S.maps.subjects.get(s.subjectId);
    const ok = await ui.confirm({ title: 'Excluir sessão?', message: `${sub ? sub.name : s.subjectId} — ${u.fmtDate(s.date)} — ${u.fmtDur(s.durationSec)}. Os indicadores serão recalculados. A sessão ficará na lixeira e poderá ser restaurada.`, confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    await A.data.softDelete('sessions', s.id);
    ui.toast('Sessão excluída.', { type: 'info', action: { label: 'Desfazer', fn: () => A.data.restore('sessions', s.id) } });
  };

  /* ---------- Filtros do histórico ---------- */
  const F = (A.historyFilter = { preset: '7d', from: '', to: '', month: '', subject: '', group: '', type: '', topic: '', trash: false });
  function rangeOf(f, today) {
    const ws = u.weekStart(today);
    switch (f.preset) {
      case 'today': return [today, today];
      case 'yesterday': return [u.addDays(today, -1), u.addDays(today, -1)];
      case 'week': return [ws, u.addDays(ws, 6)];
      case 'lastweek': return [u.addDays(ws, -7), u.addDays(ws, -1)];
      case '7d': return [u.addDays(today, -6), today];
      case '30d': return [u.addDays(today, -29), today];
      case 'month': { const mo = f.month || today.slice(0, 7); const [y, m] = mo.split('-').map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return [`${mo}-01`, `${mo}-${u.pad(last)}`]; }
      case 'custom': return [f.from || '2000-01-01', f.to || '2100-01-01'];
      default: return ['2000-01-01', '2100-01-01'];
    }
  }
  A.historyRange = () => rangeOf(F, u.today());
  A.actions.hf = (el) => { F[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; A.rerender(); };
  A.actions.toggleTrash = () => { F.trash = !F.trash; A.rerender(); };
  A.actions.hfPreset = (el) => { F.preset = el.dataset.v; A.rerender(); };

  function entries(f) {
    const today = u.today(), [a, b] = rangeOf(f, today);
    const out = [];
    for (const s of S.sessions) {
      if (!!s.deletedAt !== !!f.trash) continue;
      if (f.subject && s.subjectId !== f.subject) continue;
      if (f.group && calc.groupOf(s.subjectId) !== f.group) continue;
      if (f.type && s.type !== f.type) continue;
      if (f.topic && !u.norm(s.topic).includes(u.norm(f.topic))) continue;
      const parts = s.deletedAt ? [[s.date, s.durationSec]] : calc.sessionParts(s);
      for (const [d, sec] of parts) if (d >= a && d <= b) out.push({ s, date: d, sec, split: parts.length > 1 });
    }
    return out;
  }

  A.views.history = {
    title: 'Histórico',
    render() {
      const today = u.today(), idx = calc.index();
      const [a, b] = rangeOf(F, today);
      const list = entries(F);
      const byDate = {};
      list.forEach((e) => (byDate[e.date] = byDate[e.date] || []).push(e));
      const dates = Object.keys(byDate).sort().reverse();
      const total = u.sum(list, (e) => e.sec);
      const presets = [['today', 'Hoje'], ['yesterday', 'Ontem'], ['week', 'Semana atual'], ['lastweek', 'Semana passada'], ['7d', 'Últimos 7 dias'], ['30d', 'Últimos 30 dias'], ['month', 'Mês'], ['custom', 'Personalizado'], ['all', 'Tudo']];
      const trashCount = S.sessions.filter((s) => s.deletedAt).length + S.activities.filter((s) => s.deletedAt).length + S.batteries.filter((s) => s.deletedAt).length + S.essays.filter((s) => s.deletedAt).length;
      return `<div class="page-head"><div><h1>Histórico</h1><p class="muted">Todas as sessões registradas. A fonte de verdade das horas são as sessões válidas.</p></div>
        <div class="actions"><button class="btn primary" data-action="manualTime">${u.icon('plus', 16)} Adicionar tempo</button><button class="btn" data-action="exportSessionsCSV">${u.icon('download', 16)} Exportar CSV</button><button class="btn ${F.trash ? 'primary' : ''}" data-action="toggleTrash" aria-pressed="${F.trash}">${u.icon('trash', 16)} Lixeira${trashCount ? ` (${trashCount})` : ''}</button></div></div>
      <section class="card filters"><div class="chips scroll" role="tablist" aria-label="Período">${presets.map(([k, l]) => `<button class="chip ${F.preset === k ? 'on' : ''}" data-action="hfPreset" data-v="${k}" aria-pressed="${F.preset === k}">${l}</button>`).join('')}</div>
        <div class="filter-row">
          ${F.preset === 'month' ? `<label class="field sm"><span>Mês</span><input type="month" data-change="hf" data-k="month" value="${F.month || today.slice(0, 7)}"></label>` : ''}
          ${F.preset === 'custom' ? `<label class="field sm"><span>De</span><input type="date" data-change="hf" data-k="from" value="${F.from}"></label><label class="field sm"><span>Até</span><input type="date" data-change="hf" data-k="to" value="${F.to}"></label>` : ''}
          <label class="field sm"><span>Disciplina</span><select data-change="hf" data-k="subject"><option value="">Todas</option>${ui.subjectOptions(F.subject, { archived: true })}</select></label>
          <label class="field sm"><span>Grupo</span><select data-change="hf" data-k="group"><option value="">Todos</option>${C.GROUPS.map((g) => `<option value="${g.id}" ${F.group === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
          <label class="field sm"><span>Tipo</span><select data-change="hf" data-k="type"><option value="">Todos</option>${(S.settings.activityTypes || C.ACTIVITY_TYPES).map((t) => `<option value="${t.id}" ${F.type === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
          <label class="field sm grow"><span>Assunto contém</span><input id="hf-topic" type="search" data-input="hf" data-k="topic" value="${esc(F.topic)}" placeholder="Buscar assunto"></label></div>
        <p class="muted xs">${F.trash ? 'Exibindo itens da lixeira.' : `${list.length} registro(s) · ${fmtL(total)} no período ${F.preset === 'all' ? 'completo' : u.fmtDate(a) + ' a ' + u.fmtDate(b)}`}</p></section>
      ${F.trash ? trashView() : dates.length ? dates.map((d) => dayGroup(d, byDate[d], idx)).join('') : `<section class="card">${ui.empty('history', 'Nenhuma sessão neste filtro', 'Ajuste o período ou registre seu primeiro estudo.', '<button class="btn primary" data-action="openStart">Iniciar estudo</button>')}</section>`}`;
    }
  };

  function dayGroup(d, es, idx) {
    es.sort((x, y) => (y.s.startTs || y.s.createdAt || 0) - (x.s.startTs || x.s.createdAt || 0));
    const goal = calc.dayGoal(d), daySec = calc.daySec(idx, d);
    return `<section class="card day-group"><header class="dg-h"><div><h3>${u.weekdayName(d)}, ${u.fmtDate(d)}</h3><span class="muted xs">${es.length} sessão(ões)${goal ? ' · meta ' + fmtL(goal) : ''}</span></div>
      <div class="dg-sum tnum"><b>${fmtL(daySec)}</b>${goal ? `<span class="${daySec >= goal ? 'pos' : 'muted'}">${u.fmtPct(u.pct(daySec, goal), 0)}</span>` : ''}</div></header>
      <ul class="sess-list">${es.map(({ s, sec, split }) => {
        const sub = S.maps.subjects.get(s.subjectId);
        return `<li class="sess"><span class="sess-time tnum">${s.startTs ? u.fmtTime(s.startTs) + '–' + u.fmtTime(s.endTs) : s.origin === 'manual' ? 'manual' : ''}</span>${ui.subjectChip(sub)}
          <div class="sess-t"><b>${esc(sub ? sub.name : s.subjectId)}</b><span class="muted xs">${esc(calc.activityType(s.type).label)}${s.topic ? ' · ' + esc(s.topic) : ''}${s.origin === 'manual' ? ' · registro manual' : ''}${split ? ` · atravessa a meia-noite (${u.fmtDur(sec)} neste dia de ${u.fmtDur(s.durationSec)})` : ''}${s.pauses && s.pauses.length ? ` · ${s.pauses.length} pausa(s)` : ''}</span>${s.notes ? `<span class="sess-n">${esc(s.notes)}</span>` : ''}</div>
          <b class="tnum sess-d">${u.fmtDur(sec)}</b><div class="row-actions">${ui.iconBtn('edit', 'editSession', 'Editar sessão', `data-id="${s.id}"`, 'sm')}${ui.iconBtn('trash', 'deleteSession', 'Excluir sessão', `data-id="${s.id}"`, 'sm')}</div></li>`;
      }).join('')}</ul></section>`;
  }

  /* ---------- Lixeira ---------- */
  function trashView() {
    const items = [];
    S.sessions.filter((s) => s.deletedAt).forEach((s) => { const sb = S.maps.subjects.get(s.subjectId); items.push({ store: 'sessions', id: s.id, at: s.deletedAt, label: `Sessão — ${sb ? sb.name : s.subjectId}`, sub: `${u.fmtDate(s.date)} · ${u.fmtDur(s.durationSec)}${s.cancelled ? ' · cronômetro cancelado' : ''}` }); });
    S.activities.filter((s) => s.deletedAt).forEach((a) => items.push({ store: 'activities', id: a.id, at: a.deletedAt, label: `Atividade — ${a.subjectId}`, sub: `${u.fmtDate(a.date)} · ${a.topic || ''} · ${u.fmtDur(a.plannedSec)}` }));
    S.batteries.filter((s) => s.deletedAt).forEach((b) => items.push({ store: 'batteries', id: b.id, at: b.deletedAt, label: `Questões — ${b.subjectId}`, sub: `${u.fmtDate(b.date)} · ${calc.battery(b).total} questões` }));
    S.essays.filter((s) => s.deletedAt).forEach((e) => items.push({ store: 'essays', id: e.id, at: e.deletedAt, label: 'Discursiva', sub: `${u.fmtDate(e.date)} · ${e.theme || ''}` }));
    items.sort((a, b) => b.at - a.at);
    if (!items.length) return `<section class="card">${ui.empty('trash', 'Lixeira vazia', 'Itens excluídos aparecem aqui e podem ser restaurados.')}</section>`;
    return `<section class="card"><header class="card-h"><h3>Lixeira</h3><button class="btn sm danger" data-action="emptyTrash">Esvaziar lixeira</button></header><ul class="sess-list">${items.map((it) => `<li class="sess"><div class="sess-t"><b>${esc(it.label)}</b><span class="muted xs">${esc(it.sub)} · excluído em ${u.fmtDate(u.dateOf(it.at))} ${u.fmtTime(it.at)}</span></div><div class="row-actions"><button class="btn sm" data-action="restoreItem" data-store="${it.store}" data-id="${it.id}">${u.icon('restore', 14)} Restaurar</button><button class="btn sm ghost danger-t" data-action="purgeItem" data-store="${it.store}" data-id="${it.id}">Excluir definitivamente</button></div></li>`).join('')}</ul></section>`;
  }
  A.actions.restoreItem = async (el) => { await A.data.restore(el.dataset.store, el.dataset.id); ui.toast('Item restaurado.', { type: 'ok' }); };
  A.actions.purgeItem = async (el) => {
    const ok = await ui.confirm({ title: 'Excluir definitivamente?', message: 'Esta ação não pode ser desfeita.', confirmLabel: 'Excluir definitivamente', danger: true });
    if (ok) await A.data.remove(el.dataset.store, el.dataset.id);
  };
  A.actions.emptyTrash = async () => {
    const ok = await ui.confirm({ title: 'Esvaziar lixeira?', message: 'Todos os itens da lixeira serão excluídos definitivamente.', confirmLabel: 'Esvaziar', danger: true });
    if (!ok) return;
    const rem = {};
    ['sessions', 'activities', 'batteries', 'essays'].forEach((st) => { const ids = S[st].filter((x) => x.deletedAt).map((x) => x.id); if (ids.length) rem[st] = ids; });
    await A.data.putBatch({}, rem);
    ui.toast('Lixeira esvaziada.', { type: 'ok' });
  };
})();
