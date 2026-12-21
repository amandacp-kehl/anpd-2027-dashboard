/* Relatório de estudos em texto para colar no ChatGPT (professor/orientador), com exportação TXT e CSV. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, C = A.config, esc = u.esc;
  const D = (s) => u.fmtDur(s, { space: false }) || '0min';
  const dec = (sec) => u.fmtNum(sec / 3600, 2);

  A.reportPeriod = function (o) {
    const today = u.today(), st = S.settings;
    switch (o.type) {
      case 'daily': return { a: o.date || today, b: o.date || today, label: 'Diário' };
      case 'weekly': { const ws = o.week || u.weekStart(today); return { a: ws, b: u.addDays(ws, 6), label: 'Semanal' }; }
      case 'cumulative': return { a: st.startDate < today ? st.startDate : today, b: today, label: 'Acumulado' };
      default: return { a: o.from || st.startDate, b: o.to || today, label: 'Período personalizado' };
    }
  };

  A.buildReport = function (o) {
    const { a, b, label } = A.reportPeriod(o);
    const m = calc.metrics(), idx = m.idx, st = S.settings, today = u.today();
    const inR = (d) => d >= a && d <= b;
    const L = [];
    const hr = () => L.push('--------------------------------------------------------');
    const rowsSub = S.subjects.map((s) => {
      const det = idx.subj[s.id] || { sec: 0, byTopic: {}, byDate: {} };
      let per = 0; for (const d in det.byDate) if (inR(d)) per += det.byDate[d];
      const topics = {};
      S.sessions.filter((x) => !x.deletedAt && x.subjectId === s.id).forEach((x) => { calc.sessionParts(x).forEach(([d, sec]) => { if (inR(d) && x.topic) topics[x.topic] = (topics[x.topic] || 0) + sec; }); });
      return { s, per, acc: det.sec, topics };
    });
    const weeklyExact = o.type === 'weekly';
    const planned = weeklyExact ? calc.weekGoal(a) : calc.plannedRange(a, b);
    const done = calc.rangeSec(idx, a, b);
    const yday = u.addDays(today, -1);
    const upto = b < yday ? b : yday;
    const closedBal = upto >= a ? calc.rangeSec(idx, a, upto) - calc.plannedRange(a, upto) : null;

    L.push('ANPD 2027 — RELATÓRIO DE ESTUDOS');
    L.push(`Tipo: ${label} · Gerado em ${u.fmtDate(today)} ${u.fmtTime(u.now())}`);
    L.push('');
    const wn = calc.weekNumber(u.weekStart(a));
    if (o.type === 'weekly') L.push(`Semana: ${wn ? u.pad(wn) : '—'}`);
    L.push(`Período: ${u.fmtDate(a)} a ${u.fmtDate(b)}`);
    L.push(`Fase atual: ${m.phase ? `Fase ${m.phase.number} — ${m.phase.name}` : m.beforeStart ? 'Antes do início do projeto' : 'Período de estudos encerrado'}`);
    L.push(`Dias restantes até a prova: ${m.daysToExam >= 0 ? m.daysToExam : 'prova já realizada'} (prova em ${u.fmtDate(st.examDate)})`);
    if (S.active) L.push('Observação: há um cronômetro ativo; o tempo decorrido até agora está incluído nos totais.');
    L.push(''); hr();

    L.push('1. RESUMO GERAL');
    L.push(`Meta global: ${D(m.goal)}`);
    L.push(`Total realizado: ${D(m.total)}`);
    L.push(`Total restante: ${D(m.remaining)}`);
    L.push(`Percentual global: ${u.fmtPct(m.pct, 2)}`);
    L.push(`Saldo acumulado (dias encerrados): ${m.closedDays ? u.fmtDurSigned(m.balance) : 'sem dias encerrados'} — ${calc.PACE_LABEL[m.paceLevel]}`);
    L.push(`Média diária (últimos ${m.avgDays || 0} dias completos): ${m.avg7 != null ? D(m.avg7) : 'sem dados'}`);
    L.push(`Ritmo necessário: ${m.neededPerDay != null ? D(m.neededPerDay) + ' por dia (' + m.daysAvailable + ' dias disponíveis)' : '—'}`);
    L.push(`Projeção até a prova (estimativa): ${m.projection != null ? D(m.projection) + ' (' + u.fmtPct(m.projectionPct, 0) + ' da meta)' : 'indisponível'}`);
    L.push(''); hr();

    L.push(`2. RESULTADO ${o.type === 'weekly' ? 'DA SEMANA' : o.type === 'daily' ? 'DO DIA' : 'DO PERÍODO'}`);
    L.push(`Meta ${o.type === 'weekly' ? 'semanal' : 'do período'}: ${planned ? D(planned) : 'sem meta cadastrada'}`);
    L.push(`Horas realizadas: ${D(done)}`);
    L.push(`Horas restantes: ${planned ? D(Math.max(0, planned - done)) : '—'}`);
    L.push(`Percentual: ${planned ? u.fmtPct(u.pct(done, planned), 1) : '—'}`);
    L.push(`Saldo (dias encerrados do período): ${closedBal == null ? 'sem dias encerrados' : u.fmtDurSigned(closedBal)}`);
    L.push(''); hr();

    L.push('3. RESULTADO POR DIA');
    const days = u.range(a, b);
    if (days.length <= 31) {
      days.forEach((d) => { const g = calc.dayGoal(d), s = calc.daySec(idx, d); L.push(`${u.weekdayName(d).replace('-feira', '')} ${u.fmtDM(d)}: ${D(s)}${g ? ` (meta ${D(g)}; saldo ${u.fmtDurSigned(s - g)})` : ' (sem meta)'}${d > today ? ' — dia futuro' : ''}`); });
    } else {
      const ws0 = u.weekStart(a);
      for (let w = ws0; w <= b; w = u.addDays(w, 7)) { const we = u.addDays(w, 6); L.push(`Semana ${u.fmtDM(w)}–${u.fmtDM(we)}: ${D(calc.rangeSec(idx, w < a ? a : w, we > b ? b : we))} (meta ${D(calc.weekGoal(w))})`); }
    }
    L.push(''); hr();

    L.push('4. RESULTADO POR GRUPO');
    calc.groupStats().forEach((g) => {
      let per = 0; for (const d in idx.perDay) if (inR(d)) per += idx.perDay[d].group[g.id] || 0;
      L.push(`${g.name}: ${D(per)} no período | acumulado ${D(g.done)} de ${D(g.goal)} (${u.fmtPct(g.pct, 1)})`);
    });
    L.push(''); hr();

    L.push('5. RESULTADO POR DISCIPLINA');
    rowsSub.filter((r) => !r.s.archived || r.acc > 0).forEach((r) => {
      const goal = r.s.goalSec;
      const tp = Object.entries(r.topics).sort((x, y) => y[1] - x[1]).map(([n, sec]) => `${n} (${D(sec)})`).join('; ');
      L.push(`- ${r.s.id} — ${r.s.name} | meta global ${D(goal)} | período ${D(r.per)} | acumulado ${D(r.acc)} | restante ${D(Math.max(0, goal - r.acc))} | ${u.fmtPct(u.pct(r.acc, goal), 1)}${r.acc > goal ? ' (meta ultrapassada)' : ''} | assuntos estudados: ${tp || 'nenhum assunto informado'}`);
    });
    L.push(''); hr();

    L.push('6. TIPOS DE ATIVIDADE');
    const typeSec = {};
    for (const d in idx.perDay) if (inR(d)) for (const t in idx.perDay[d].type) typeSec[t] = (typeSec[t] || 0) + idx.perDay[d].type[t];
    (S.settings.activityTypes || C.ACTIVITY_TYPES).forEach((t) => L.push(`${t.label}: ${D(typeSec[t.id] || 0)}`));
    Object.keys(typeSec).filter((t) => !(S.settings.activityTypes || []).some((x) => x.id === t)).forEach((t) => L.push(`${t}: ${D(typeSec[t])}`));
    L.push(''); hr();

    const acts = S.activities.filter((x) => !x.deletedAt && inR(x.date)).sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : (p.order || 0) - (q.order || 0)));
    const info = acts.map((x) => ({ x, i: calc.activityInfo(x, idx) }));
    L.push('7. ATIVIDADES CONCLUÍDAS');
    const doneA = info.filter((e) => e.i.status === 'done');
    if (doneA.length) doneA.forEach(({ x, i }) => L.push(`- ${x.date} | ${x.subjectId} | ${D(x.plannedSec)} planejados | ${D(i.actual)} registrados | ${x.topic || 'sem assunto'}${x.statusOverride === 'done' && i.actual < x.plannedSec ? ' (marcada manualmente)' : ''}`));
    else L.push('Nenhuma atividade concluída no período.');
    L.push(''); hr();

    L.push('8. ATIVIDADES PENDENTES');
    const pend = info.filter((e) => ['planned', 'partial', 'in_progress'].includes(e.i.status));
    if (pend.length) pend.forEach(({ x, i }) => L.push(`- ${x.date} | ${x.subjectId} | ${x.topic || 'sem assunto'} | faltam ${D(i.remaining)}`));
    else L.push(acts.length ? 'Nenhuma atividade pendente.' : 'Nenhuma atividade planejada importada para o período.');
    const closed = info.filter((e) => ['postponed', 'cancelled'].includes(e.i.status));
    if (closed.length) { L.push('Adiadas/canceladas:'); closed.forEach(({ x, i }) => L.push(`- ${x.date} | ${x.subjectId} | ${calc.STATUS_LABEL[i.status]} | ${x.topic || ''}`)); }
    L.push(''); hr();

    L.push('9. DISCIPLINAS NÃO ESTUDADAS');
    const plannedIds = Array.from(new Set(acts.filter((x) => !['cancelled', 'postponed'].includes(x.statusOverride)).map((x) => x.subjectId)));
    const nots = plannedIds.filter((id) => { const r = rowsSub.find((q) => q.s.id === id); return r && r.per === 0; });
    L.push(nots.length ? 'Planejadas no período, sem tempo registrado: ' + nots.map((id) => `${id} — ${S.maps.subjects.get(id).name}`).join('; ') : (plannedIds.length ? 'Todas as disciplinas planejadas receberam tempo.' : 'Sem atividades planejadas para comparar.'));
    const never = rowsSub.filter((r) => !r.s.archived && r.acc === 0).map((r) => r.s.id);
    L.push(`Sem nenhum estudo registrado desde o início: ${never.length ? never.join(', ') : 'nenhuma'}`);
    L.push(''); hr();

    L.push('10. DESEMPENHO EM QUESTÕES');
    const bats = calc.validBatteries().filter((x) => inR(x.date));
    if (bats.length) {
      const bs = calc.batterySummary(bats);
      L.push(`Baterias registradas: ${bats.length}`);
      L.push(`Quantidade: ${bs.total}`); L.push(`Acertos: ${bs.ok}`); L.push(`Erros: ${bs.err}`); L.push(`Brancos: ${bs.blank}`);
      L.push(`Acertos com dúvida: ${bs.parts.doubtCorrect}`); L.push(`Erros com dúvida: ${bs.parts.doubtWrong}`);
      L.push(`Percentual bruto: ${bs.rawPct == null ? 'Sem dados' : u.fmtPct(bs.rawPct, 1)}`);
      L.push(`Percentual líquido (acertos − erros): ${bs.netPct == null ? 'Sem dados' : u.fmtPct(bs.netPct, 1)} (pontuação líquida ${bs.net})`);
      bats.forEach((x) => { const c = calc.battery(x); L.push(`- ${x.date} | ${x.subjectId} | ${x.topic || ''} | ${c.total} questões: ${c.ok} certas, ${c.err} erradas, ${c.blank} em branco${x.source ? ' | fonte: ' + x.source : ''}`); });
    } else L.push('Sem dados de questões registrados no período.');
    L.push(''); hr();

    L.push('11. DISCURSIVAS');
    const ess = calc.validEssays().filter((x) => inR(x.date));
    if (ess.length) {
      L.push(`Quantidade produzida: ${ess.length}`);
      ess.forEach((x) => L.push(`- ${x.date} | ${x.type === 'redacao' ? 'Redação de conhecimentos básicos' : 'Discursiva técnica'} | tema: ${x.theme || '—'} | nota: ${x.score == null ? '—' : u.fmtNum(x.score, 1) + '/20'} | consulta: ${x.consulted ? 'sim' : 'não'} | tempo: ${x.timeSec ? D(x.timeSec) : '—'} | versão ${x.version || 1}${x.notes ? ' | dificuldades/obs.: ' + x.notes : ''}`));
    } else L.push('Sem discursivas registradas no período.');
    L.push(''); hr();

    L.push('12. OBSERVAÇÕES');
    const obs = [];
    S.sessions.filter((x) => !x.deletedAt && x.notes && calc.sessionParts(x).some((p) => inR(p[0]))).sort((p, q) => (p.date < q.date ? -1 : 1)).forEach((x) => obs.push(`- ${u.fmtDM(x.date)} | ${x.subjectId}: ${x.notes.replace(/\s+/g, ' ')}`));
    bats.filter((x) => x.notes).forEach((x) => obs.push(`- ${u.fmtDM(x.date)} | questões ${x.subjectId}: ${x.notes.replace(/\s+/g, ' ')}`));
    L.push(obs.length ? obs.join('\n') : 'Nenhuma observação registrada no período.');
    L.push(''); hr();

    L.push('13. SOLICITAÇÃO AO PROFESSOR');
    if (o.type === 'weekly' || o.type === 'daily') {
      const ns = u.addDays(u.weekStart(b), 7);
      L.push(`Semana a planejar: ${u.fmtDate(ns)} a ${u.fmtDate(u.addDays(ns, 6))} — meta semanal ${calc.weekGoal(ns) ? D(calc.weekGoal(ns)) : '(sem meta cadastrada)'}`);
      L.push('Metas diárias: ' + u.range(ns, u.addDays(ns, 6)).map((d) => `${u.WEEKDAYS_SHORT[u.weekdayIdx(d)]} ${u.fmtDM(d)} = ${calc.dayGoal(d) ? D(calc.dayGoal(d)) : 'sem meta'}`).join('; '));
    }
    L.push('Analise meu desempenho, identifique lacunas, considere minhas metas restantes e prepare o cronograma da próxima semana no formato:');
    L.push('');
    L.push('YYYY-MM-DD | ID | MINUTOS | ASSUNTO');
    L.push('');
    L.push('Utilize os IDs cadastrados no meu projeto.');
    L.push(''); hr();

    const csv = [['ID', 'Disciplina', 'Grupo', 'Meta (h)', 'Realizado no período (h)', 'Realizado acumulado (h)', 'Restante (h)', 'Percentual (%)']]
      .concat(rowsSub.map((r) => [r.s.id, r.s.name, r.s.group, dec(r.s.goalSec), dec(r.per), dec(r.acc), dec(Math.max(0, r.s.goalSec - r.acc)), u.fmtNum(u.pct(r.acc, r.s.goalSec) || 0, 2)]));
    return { text: L.join('\n'), csv, period: { a, b }, label };
  };

  /* ---------- Modal de relatório ---------- */
  A.openReport = function (preset = {}) {
    const today = u.today(), ws = u.weekStart(today);
    const weeks = S.weeks.map((w) => w.start);
    if (!weeks.includes(ws)) weeks.push(ws);
    weeks.sort();
    const state = { type: preset.type || 'weekly', date: today, week: ws, from: S.settings.startDate, to: today };
    const m = ui.modal({
      title: 'Relatório para o ChatGPT', size: 'xl',
      body: `<div class="report-ctl"><label class="field sm"><span>Tipo de relatório</span><select id="rp-type"><option value="daily">Diário</option><option value="weekly" selected>Semanal</option><option value="cumulative">Acumulado</option><option value="custom">Período personalizado</option></select></label>
        <label class="field sm rp-daily"><span>Dia</span><input type="date" id="rp-date" value="${today}"></label>
        <label class="field sm rp-weekly"><span>Semana</span><select id="rp-week">${weeks.map((w) => `<option value="${w}" ${w === ws ? 'selected' : ''}>${calc.weekNumber(w) ? 'Semana ' + u.pad(calc.weekNumber(w)) + ' · ' : ''}${u.fmtDM(w)} a ${u.fmtDM(u.addDays(w, 6))}</option>`).join('')}</select></label>
        <label class="field sm rp-custom"><span>De</span><input type="date" id="rp-from" value="${state.from}"></label><label class="field sm rp-custom"><span>Até</span><input type="date" id="rp-to" value="${today}"></label></div>
        <label class="field"><span>Prévia (somente leitura — revise antes de copiar)</span><textarea id="rp-text" class="report-text" readonly rows="18"></textarea></label>`,
      footer: `<span class="muted xs" id="rp-info"></span><span class="spacer"></span><button class="btn" data-modal-close>Fechar</button><button class="btn" id="rp-csv">${u.icon('download', 14)} CSV</button><button class="btn" id="rp-txt">${u.icon('download', 14)} TXT</button><button class="btn primary" id="rp-copy">${u.icon('copy', 14)} Copiar para o ChatGPT</button>`
    });
    const el = m.el, $ = (id) => el.querySelector('#' + id);
    $('rp-type').value = state.type;
    let cur = null;
    const refresh = () => {
      state.type = $('rp-type').value; state.date = $('rp-date').value || today; state.week = $('rp-week').value; state.from = $('rp-from').value; state.to = $('rp-to').value;
      el.querySelectorAll('.rp-daily').forEach((x) => (x.hidden = state.type !== 'daily'));
      el.querySelectorAll('.rp-weekly').forEach((x) => (x.hidden = state.type !== 'weekly'));
      el.querySelectorAll('.rp-custom').forEach((x) => (x.hidden = state.type !== 'custom'));
      if (state.type === 'custom' && (!u.isValidDate(state.from) || !u.isValidDate(state.to) || state.from > state.to)) { $('rp-text').value = 'Informe um período válido.'; cur = null; return; }
      cur = A.buildReport(state);
      $('rp-text').value = cur.text;
      $('rp-info').textContent = `${cur.text.split('\n').length} linhas · ${cur.text.length.toLocaleString('pt-BR')} caracteres`;
    };
    el.addEventListener('change', refresh);
    $('rp-copy').addEventListener('click', async () => { if (!cur) return; const ok = await u.copyText(cur.text); ui.toast(ok ? 'Relatório copiado. Cole na conversa com o seu professor.' : 'Não foi possível copiar automaticamente — selecione o texto da prévia e copie manualmente.', { type: ok ? 'ok' : 'err' }); });
    $('rp-txt').addEventListener('click', () => { if (cur) u.download(`anpd-relatorio-${cur.period.a}_${cur.period.b}.txt`, cur.text, 'text/plain'); });
    $('rp-csv').addEventListener('click', () => { if (cur) u.download(`anpd-relatorio-${cur.period.a}_${cur.period.b}.csv`, u.toCSV(cur.csv), 'text/csv'); });
    refresh();
    return m;
  };
  A.actions.openReport = () => A.openReport();
})();
