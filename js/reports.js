/* Relatórios e gráficos (analytics). Somente dados reais; estimativas são sempre identificadas. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, ch = A.charts, C = A.config, esc = u.esc;
  A.views = A.views || {};
  const fmtL = (s) => u.fmtDur(s, { space: true });
  const R = (A.reportFilter = { preset: 'project', from: '', to: '' });

  A.actions.rf = (el) => { R[el.dataset.k] = el.value; A.rerender(); };
  A.actions.rfPreset = (el) => { R.preset = el.dataset.v; A.rerender(); };

  function range(today) {
    const st = S.settings, ws = u.weekStart(today);
    const endClip = today < st.endDate ? today : st.endDate;
    switch (R.preset) {
      case 'today': return [today, today];
      case 'week': return [ws, u.addDays(ws, 6)];
      case 'month': { const [y, m] = today.split('-').map(Number); return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-${u.pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`]; }
      case '7d': return [u.addDays(today, -6), today];
      case '30d': return [u.addDays(today, -29), today];
      case 'custom': return [R.from && u.isValidDate(R.from) ? R.from : st.startDate, R.to && u.isValidDate(R.to) ? R.to : today];
      default: return [st.startDate, endClip < st.startDate ? st.startDate : endClip];
    }
  }

  A.views.reports = {
    title: 'Relatórios',
    render() {
      const today = u.today(), idx = calc.index(), st = S.settings;
      const [a, b] = range(today);
      const presets = [['today', 'Hoje'], ['week', 'Semana'], ['month', 'Mês'], ['7d', 'Últimos 7 dias'], ['30d', 'Últimos 30 dias'], ['project', 'Projeto completo'], ['custom', 'Personalizado']];
      const days = u.range(a, b);
      const bigRange = days.length > 40;
      const perDay = days.map((d) => ({ date: d, sec: calc.daySec(idx, d), goal: calc.dayGoal(d) }));
      const periodTotal = u.sum(perDay, (x) => x.sec);

      // 1. Horas por dia
      const c1 = ch.card({ id: 'r1', title: 'Horas estudadas por dia', subtitle: `${u.fmtDate(a)} a ${u.fmtDate(b)} · total ${fmtL(periodTotal)}`, cls: 'span2',
        body: ch.bar({ aria: 'Horas estudadas por dia', width: 900, height: 250, twoLine: !bigRange, data: perDay.map((d, i) => ({ label: bigRange ? (i % Math.ceil(days.length / 12) === 0 ? u.fmtDM(d.date) : '') : u.WEEKDAYS_SHORT[u.weekdayIdx(d.date)], sub: bigRange ? '' : u.fmtDM(d.date), value: d.sec, goal: d.goal, color: 'var(--blue)', tip: `${u.weekdayName(d.date)}, ${u.fmtDate(d.date)}\nEstudado: ${u.fmtDur(d.sec)}\nMeta: ${u.fmtDur(d.goal)}\nSaldo: ${u.fmtDurSigned(d.sec - d.goal)}` })) }),
        legend: ch.legend([{ label: 'Horas estudadas', color: 'var(--blue)' }, { label: 'Meta do dia (traço)', color: 'var(--text2)', kind: 'line' }]),
        table: { head: ['Data', 'Estudado', 'Meta'], rows: perDay.filter((d) => d.sec || d.goal).map((d) => [u.fmtDate(d.date), u.fmtDur(d.sec), u.fmtDur(d.goal)]) } });

      // 2. Horas por semana
      const weeks = calc.weekSeries().filter((w) => w.end >= a && w.start <= b);
      const c2 = ch.card({ id: 'r2', title: 'Horas estudadas por semana', subtitle: 'Realizado × meta semanal',
        body: weeks.length ? ch.bar({ aria: 'Horas estudadas por semana', width: 560, height: 230, twoLine: true, data: weeks.map((w) => ({ label: w.number ? 'S' + u.pad(w.number) : u.fmtDM(w.start), sub: u.fmtDM(w.start), value: w.sec, goal: w.goal, color: 'var(--violet)', tip: `Semana ${w.number ? u.pad(w.number) : ''} (${u.fmtDate(w.start)} a ${u.fmtDate(w.end)})\nEstudado: ${u.fmtDur(w.sec)}\nMeta: ${u.fmtDur(w.goal)}\n${u.fmtPct(u.pct(w.sec, w.goal), 0)} da meta` })) }) : ui.empty('calendar', 'Sem semanas no período', ''),
        legend: ch.legend([{ label: 'Horas na semana', color: 'var(--violet)' }, { label: 'Meta semanal (traço)', color: 'var(--text2)', kind: 'line' }]),
        table: { head: ['Semana', 'Período', 'Estudado', 'Meta'], rows: weeks.map((w) => [w.number ? u.pad(w.number) : '—', `${u.fmtDM(w.start)}–${u.fmtDM(w.end)}`, u.fmtDur(w.sec), u.fmtDur(w.goal)]) } });

      // 3. acumulado (projeto completo)
      const cum = calc.cumulative(), step = Math.max(1, Math.floor(cum.length / 7));
      const xl = cum.map((p, i) => (i % step === 0 ? u.fmtDM(p.date) : ''));
      const c3 = ch.card({ id: 'r3', title: 'Planejado × realizado (acumulado)', subtitle: 'Projeto completo', cls: '',
        body: ch.line({ aria: 'Horas acumuladas planejadas e realizadas', width: 900, height: 250, xLabels: xl, tips: cum.map((p) => `${u.fmtDate(p.date)}\nPlanejado: ${u.fmtDur(p.planned)}${p.actual != null ? `\nRealizado: ${u.fmtDur(p.actual)}\nDiferença: ${u.fmtDurSigned(p.actual - p.planned)}` : ''}`), series: [{ color: 'var(--text2)', dash: '5 4', values: cum.map((p) => p.planned) }, { color: 'var(--accent)', area: true, values: cum.map((p) => p.actual) }] }),
        legend: ch.legend([{ label: 'Planejado acumulado', color: 'var(--text2)', kind: 'dash' }, { label: 'Realizado acumulado', color: 'var(--accent)', kind: 'line' }]),
        table: { head: ['Data', 'Planejado', 'Realizado'], rows: cum.filter((p, i) => p.actual != null && (i % 7 === 0 || p.date === today)).map((p) => [u.fmtDate(p.date), u.fmtDur(p.planned), u.fmtDur(p.actual)]) } });

      // 4. grupos no período
      const gPer = C.GROUPS.map((g) => { let s = 0; for (const d of days) s += (idx.perDay[d] ? idx.perDay[d].group[g.id] || 0 : 0); return { ...g, sec: s }; });
      const c4 = ch.card({ id: 'r4', title: 'Distribuição entre os grupos', subtitle: 'Tempo no período selecionado',
        body: `<div class="group-wrap"><div class="donut-box">${ch.donut({ aria: 'Distribuição de tempo entre grupos', slices: gPer.map((g) => ({ label: g.name, value: g.sec, color: ui.groupColor(g.id), tip: `${g.name}\n${u.fmtDur(g.sec)} (${u.fmtPct(u.pct(g.sec, periodTotal), 1)})` })), center: { big: fmtL(periodTotal), small: 'no período' } })}</div>
          ${ch.legend(gPer.map((g) => ({ label: g.name, color: ui.groupColor(g.id), value: `${u.fmtDur(g.sec)} · ${u.fmtPct(u.pct(g.sec, periodTotal), 1)}` }))).replace('class="legend"', 'class="legend vert"')}</div>`,
        table: { head: ['Grupo', 'Tempo', '%'], rows: gPer.map((g) => [g.name, u.fmtDur(g.sec), u.fmtPct(u.pct(g.sec, periodTotal), 1)]) } });

      // por disciplina (período)
      const subPer = {};
      for (const d of days) if (idx.perDay[d]) for (const sid in idx.perDay[d].subj) subPer[sid] = (subPer[sid] || 0) + idx.perDay[d].subj[sid];
      const rows = calc.subjectRows(true);
      const act = rows.filter((r) => !r.sub.archived || r.done > 0);

      // 5. planejado (meta) × realizado por disciplina
      const c5 = ch.card({ id: 'r5', title: 'Meta × realizado por disciplina', subtitle: 'Trilho claro = meta da disciplina · barra = realizado acumulado', cls: 'span2',
        body: ch.hbars(act.map((r) => ({ sid: ui.subjectChip(r.sub), label: r.sub.name, planned: r.goal, value: r.done, max: Math.max(...act.map((x) => Math.max(x.goal, x.done)), 1), color: ui.subjectColor(r.sub), right: `${u.fmtDur(r.done)} / ${u.fmtDur(r.goal)} · ${u.fmtPct(r.pct, 0)}`, tip: `${r.sub.name}\nRealizado: ${u.fmtDur(r.done)}\nMeta: ${u.fmtDur(r.goal)}` }))),
        table: { head: ['ID', 'Disciplina', 'Meta', 'Realizado'], rows: act.map((r) => [r.sub.id, r.sub.name, u.fmtDur(r.goal), u.fmtDur(r.done)]) } });

      // 6. tipos de atividade no período
      const typeSec = {};
      for (const d of days) if (idx.perDay[d]) for (const t in idx.perDay[d].type) typeSec[t] = (typeSec[t] || 0) + idx.perDay[d].type[t];
      const types = Object.entries(typeSec).sort((x, y) => y[1] - x[1]);
      const c6 = ch.card({ id: 'r6', title: 'Distribuição por tipo de atividade', subtitle: 'Tempo no período',
        body: types.length ? ch.hbars(types.map(([t, sec]) => ({ label: calc.activityType(t).label, value: sec, color: 'var(--green)', right: `${u.fmtDur(sec)} · ${u.fmtPct(u.pct(sec, periodTotal), 0)}` }))) : ui.empty('chart', 'Sem registros no período', 'Os tipos de atividade aparecem após registrar estudos.'),
        table: { head: ['Tipo', 'Tempo'], rows: types.map(([t, s]) => [calc.activityType(t).label, u.fmtDur(s)]) } });

      // 7. heatmap
      const heatRows = u.range(st.startDate, st.endDate < today ? st.endDate : today).filter((d) => calc.daySec(idx, d) > 0);
      const studiedDays = heatRows.length;
      const c7 = ch.card({ id: 'r7', title: 'Consistência', subtitle: `${studiedDays} dia(s) com estudo · intensidade relativa à meta do dia`, cls: 'span2',
        body: `<div class="heat-scroll">${ch.heatmap({ start: st.startDate, end: st.endDate, idx })}</div>`,
        legend: `<ul class="legend heat-legend"><li>Menos</li>${[0, 1, 2, 3, 4].map((l) => `<li><span class="cell-sw l${l}"></span></li>`).join('')}<li>Mais</li><li class="muted">· ✓ = meta do dia atingida ou superada · contorno = hoje</li></ul>`,
        table: { head: ['Data', 'Estudado', 'Meta'], rows: heatRows.map((d) => [u.fmtDate(d), u.fmtDur(calc.daySec(idx, d)), u.fmtDur(calc.dayGoal(d))]) } });

      // 8 e 9. saldo e percentual
      const closed = cum.filter((p) => p.date < today);
      const balPts = closed.map((p) => p.actual - p.planned);
      const stepB = Math.max(1, Math.floor(Math.max(closed.length, 1) / 6));
      const c8 = ch.card({ id: 'r8', title: 'Evolução do saldo de horas', subtitle: 'Realizado − planejado acumulado, em dias encerrados',
        body: closed.length ? ch.line({ aria: 'Evolução do saldo de horas', width: 560, height: 230, allowNegative: true, xLabels: closed.map((p, i) => (i % stepB === 0 ? u.fmtDM(p.date) : '')), tips: closed.map((p, i) => `${u.fmtDate(p.date)}\nSaldo: ${u.fmtDurSigned(balPts[i])}`), series: [{ color: 'var(--orange)', area: true, values: balPts }] }) : ui.empty('trend', 'Sem dias encerrados', 'O saldo é calculado a partir do primeiro dia completo.'),
        legend: ch.legend([{ label: 'Saldo acumulado (acima de 0 = adiantada)', color: 'var(--orange)', kind: 'line' }]),
        table: closed.length ? { head: ['Data', 'Saldo'], rows: closed.filter((p, i) => i % 7 === 0 || i === closed.length - 1).map((p, i, arr) => [u.fmtDate(p.date), u.fmtDurSigned(p.actual - p.planned)]) } : null });
      const upto = cum.filter((p) => p.date <= today);
      const c9 = ch.card({ id: 'r9', title: 'Evolução do percentual global', subtitle: 'Realizado acumulado ÷ meta global',
        body: ch.line({ aria: 'Evolução do percentual de conclusão global', width: 560, height: 230, percent: true, xLabels: upto.map((p, i) => (i % Math.max(1, Math.floor(upto.length / 6)) === 0 ? u.fmtDM(p.date) : '')), tips: upto.map((p) => `${u.fmtDate(p.date)}\nConcluído: ${u.fmtPct(p.pct, 2)}`), series: [{ color: 'var(--green)', area: true, values: upto.map((p) => p.pct) }] }),
        legend: ch.legend([{ label: '% da meta global concluído', color: 'var(--green)', kind: 'line' }]),
        table: { head: ['Data', '% global'], rows: upto.filter((p, i) => i % 7 === 0 || p.date === today).map((p) => [u.fmtDate(p.date), u.fmtPct(p.pct, 2)]) } });

      // 10. ranking
      const rank = Object.entries(subPer).sort((x, y) => y[1] - x[1]).slice(0, 15);
      const c10 = ch.card({ id: 'r10', title: 'Ranking de disciplinas por tempo estudado', subtitle: 'No período selecionado', cls: 'span2',
        body: rank.length ? ch.hbars(rank.map(([sid, sec], i) => { const s = S.maps.subjects.get(sid); return { sid: ui.subjectChip(s), label: `${i + 1}. ${s ? s.name : sid}`, value: sec, color: ui.subjectColor(s), right: u.fmtDur(sec) }; })) : ui.empty('chart', 'Sem registros no período', ''),
        table: { head: ['#', 'Disciplina', 'Tempo'], rows: rank.map(([sid, sec], i) => [i + 1, (S.maps.subjects.get(sid) || {}).name || sid, u.fmtDur(sec)]) } });

      const tableRows = rows.map((r) => `<tr><td>${ui.subjectChip(r.sub)}</td><td>${esc(r.sub.name)}</td><td class="num tnum">${u.fmtDur(r.goal)}</td><td class="num tnum">${u.fmtDur(r.done)}</td><td class="num tnum">${u.fmtDur(subPer[r.sub.id] || 0)}</td><td class="num tnum">${r.over > 0 ? '<span class="pos">+' + u.fmtDur(r.over) + '</span>' : u.fmtDur(r.remaining)}</td><td class="num tnum">${u.fmtPct(r.pct, 1)}</td><td class="num tnum">${r.plannedDue ? u.fmtDur(r.plannedDue) : '—'}</td><td class="num tnum ${r.diffDue > 0 ? 'pos' : r.diffDue < 0 ? 'neg' : ''}">${r.diffDue == null ? '—' : u.fmtDurSigned(r.diffDue)}</td><td class="tnum">${r.last ? u.fmtDM(r.last) : '—'}</td><td class="num tnum">${r.daysSince == null ? '—' : r.daysSince}</td></tr>`).join('');

      return `<div class="page-head"><div><h1>Relatórios</h1><p class="muted">Gráficos calculados a partir das sessões registradas. Nenhum valor fictício.</p></div>
        <div class="actions"><button class="btn primary lg" data-action="openReport">${u.icon('copy', 16)} Copiar relatório para o ChatGPT</button><button class="btn" data-action="exportSubjectsCSV">${u.icon('download', 16)} CSV das disciplinas</button></div></div>
      <section class="card filters"><div class="chips scroll" role="tablist" aria-label="Período">${presets.map(([k, l]) => `<button class="chip ${R.preset === k ? 'on' : ''}" data-action="rfPreset" data-v="${k}" aria-pressed="${R.preset === k}">${l}</button>`).join('')}</div>
        ${R.preset === 'custom' ? `<div class="filter-row"><label class="field sm"><span>De</span><input type="date" data-change="rf" data-k="from" value="${R.from}"></label><label class="field sm"><span>Até</span><input type="date" data-change="rf" data-k="to" value="${R.to}"></label></div>` : ''}
        <p class="muted xs">Período: ${u.fmtDate(a)} a ${u.fmtDate(b)} · ${fmtL(periodTotal)} estudadas${idx.total === 0 ? ' · ainda não há sessões registradas' : ''}</p></section>
      <div class="charts-grid">${c1}${c3}${c2}${c4}${c6}${c5}${c7}${c8}${c9}${c10}</div>
      <section class="card"><header class="card-h"><h3>Disciplinas — meta, realizado e execução do planejado</h3></header>
        <div class="tscroll"><table class="table"><thead><tr><th>ID</th><th>Disciplina</th><th class="num">Meta</th><th class="num">Realizado</th><th class="num">No período</th><th class="num">Restante</th><th class="num">%</th><th class="num" data-tip="Soma das atividades planejadas em datas já encerradas (cronograma importado)">Planejado vencido</th><th class="num" data-tip="Tempo estudado nos dias em que a disciplina estava planejada − planejado vencido">Diferença</th><th>Último estudo</th><th class="num">Dias sem estudar</th></tr></thead><tbody>${tableRows}</tbody></table></div>
        <p class="note xs">“Planejado vencido” usa somente as atividades do cronograma importado, em datas anteriores a hoje. Não há metas diárias individuais inventadas: sem cronograma detalhado, a diferença aparece como “—”. As estimativas proporcionais (ex.: déficit na visão geral) são identificadas como estimativa.</p></section>`;
    }
  };
})();
