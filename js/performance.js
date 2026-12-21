/* Desempenho em questões (CEBRASPE: certo anula errado) e discursivas. Módulo secundário: nunca gera horas de estudo. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, ch = A.charts, esc = u.esc;
  A.views = A.views || {};
  const P = (x, d = 1) => (x == null ? 'Sem dados' : u.fmtPct(x, d));
  const fSubject = { id: '' };
  A.actions.perfSubject = (el) => { fSubject.id = el.value; A.rerender(); };

  /* ---------- Formulário de questões ---------- */
  A.openBatteryForm = function (b) {
    const isNew = !b;
    const d = b || { date: u.today(), subjectId: (S.subjects.find((s) => !s.archived) || {}).id, topic: '', source: '', safeCorrect: 0, doubtCorrect: 0, safeWrong: 0, doubtWrong: 0, blank: 0, total: 0, notes: '' };
    const num = (n, label, v, hint) => `<label class="field sm"><span>${label}</span><input type="number" min="0" step="1" name="${n}" value="${v}" data-input="batSum" inputmode="numeric" ${hint ? `title="${hint}"` : ''}></label>`;
    ui.formModal({
      title: isNew ? 'Registrar bateria de questões' : 'Editar bateria', size: 'lg', submitLabel: 'Salvar',
      body: `<div class="row3"><label class="field"><span>Data</span><input type="date" name="date" value="${d.date}" max="${u.today()}" required></label>
        <label class="field"><span>Disciplina</span><select name="subjectId" data-change="batSubject">${ui.subjectOptions(d.subjectId)}</select></label>
        <label class="field"><span>Fonte <em>(opcional)</em></span><input name="source" value="${esc(d.source || '')}" placeholder="Ex.: caderno, banco, simulado"></label></div>
        <label class="field"><span>Assunto <em>(opcional)</em></span><input name="topic" list="bat-topics" value="${esc(d.topic || '')}"><datalist id="bat-topics">${ui.topicList(d.subjectId)}</datalist></label>
        <div class="row6">${num('total', 'Total de questões', d.total || calc.battery(d).total)}${num('safeCorrect', 'Acertos seguros', d.safeCorrect || 0)}${num('doubtCorrect', 'Acertos com dúvida', d.doubtCorrect || 0)}${num('safeWrong', 'Erros seguros', d.safeWrong || 0)}${num('doubtWrong', 'Erros com dúvida', d.doubtWrong || 0)}${num('blank', 'Em branco', d.blank || 0)}</div>
        <p class="bat-sum" id="bat-sum" aria-live="polite"></p>
        <label class="field"><span>Observações <em>(opcional)</em></span><textarea name="notes" rows="2">${esc(d.notes || '')}</textarea></label>
        <p class="hint">Registrar questões não adiciona horas ao histórico. Para registrar o tempo, use o cronômetro ou “Adicionar tempo”.</p>`,
      onOpen: (m, form) => A.actions.batSum({ form }),
      onSubmit: async (fd) => {
        const date = fd.get('date');
        if (!u.isValidDate(date) || date > u.today()) return 'Informe uma data válida (não futura).';
        const v = (k) => Math.round(Number(fd.get(k)) || 0);
        const rec = { safeCorrect: v('safeCorrect'), doubtCorrect: v('doubtCorrect'), safeWrong: v('safeWrong'), doubtWrong: v('doubtWrong'), blank: v('blank') };
        if (Object.values(rec).some((x) => x < 0)) return 'Os valores não podem ser negativos.';
        const total = v('total'), sum = Object.values(rec).reduce((x, y) => x + y, 0);
        if (total <= 0) return 'Informe o total de questões.';
        if (sum !== total) return `A soma das categorias (${sum}) deve ser igual ao total de questões (${total}).`;
        await A.data.put('batteries', { ...(b || {}), id: b ? b.id : u.uid('bat_'), date, subjectId: fd.get('subjectId'), topic: String(fd.get('topic') || '').trim(), source: String(fd.get('source') || '').trim(), total, ...rec, notes: String(fd.get('notes') || '').trim(), deletedAt: null });
        ui.toast('Bateria registrada.', { type: 'ok' });
      }
    });
  };
  A.actions.batSubject = (el) => { const dl = el.form.querySelector('#bat-topics'); if (dl) dl.innerHTML = ui.topicList(el.value); };
  A.actions.batSum = (el) => {
    const f = el.form, v = (k) => Math.round(Number(f.elements[k].value) || 0);
    const parts = ['safeCorrect', 'doubtCorrect', 'safeWrong', 'doubtWrong', 'blank'].reduce((a, k) => a + v(k), 0), total = v('total');
    const ok = v('safeCorrect') + v('doubtCorrect'), err = v('safeWrong') + v('doubtWrong');
    const out = f.querySelector('#bat-sum');
    out.className = 'bat-sum ' + (parts === total && total > 0 ? 'ok' : 'warn');
    out.textContent = `Acertos ${ok} · Erros ${err} · Brancos ${v('blank')} · Soma ${parts} ${parts === total ? '= total ✓' : `≠ total (${total})`} · Pontuação líquida ${ok - err}`;
  };
  A.actions.newBattery = () => A.openBatteryForm(null);
  A.actions.editBattery = (el) => A.openBatteryForm(S.maps.batteries.get(el.dataset.id));
  A.actions.deleteBattery = async (el) => {
    if (await ui.confirm({ title: 'Excluir bateria?', message: 'Ela irá para a lixeira e poderá ser restaurada pelo histórico.', confirmLabel: 'Excluir', danger: true })) { await A.data.softDelete('batteries', el.dataset.id); ui.toast('Bateria excluída.', { type: 'info' }); }
  };

  /* ---------- Discursivas ---------- */
  A.openEssayForm = function (e) {
    const isNew = !e;
    const d = e || { date: u.today(), type: 'redacao', theme: '', score: '', notes: '', consulted: false, timeSec: 0, version: 1 };
    ui.formModal({
      title: isNew ? 'Registrar discursiva' : 'Editar discursiva', size: 'lg', submitLabel: 'Salvar',
      body: `<div class="row3"><label class="field"><span>Data</span><input type="date" name="date" value="${d.date}" max="${u.today()}" required></label>
        <label class="field"><span>Tipo</span><select name="type"><option value="redacao" ${d.type === 'redacao' ? 'selected' : ''}>Redação de conhecimentos básicos</option><option value="tecnica" ${d.type === 'tecnica' ? 'selected' : ''}>Discursiva técnica</option></select></label>
        <label class="field"><span>Versão da resposta</span><input type="number" name="version" min="1" step="1" value="${d.version || 1}"></label></div>
        <label class="field"><span>Tema</span><input name="theme" value="${esc(d.theme || '')}"></label>
        <div class="row3"><label class="field"><span>Nota (0 a 20)</span><input type="number" name="score" min="0" max="20" step="0.25" value="${d.score === null || d.score === '' || d.score === undefined ? '' : d.score}" placeholder="Opcional"></label>
        <div class="field"><span>Houve consulta?</span><div class="seg"><label><input type="radio" name="consulted" value="no" ${d.consulted ? '' : 'checked'}><span>Não</span></label><label><input type="radio" name="consulted" value="yes" ${d.consulted ? 'checked' : ''}><span>Sim</span></label></div></div><span></span></div>
        <fieldset class="field"><legend>Tempo utilizado <em>(opcional)</em></legend>${ui.hms('et', d.timeSec || 0)}</fieldset>
        <label class="field"><span>Observações e dificuldades</span><textarea name="notes" rows="3">${esc(d.notes || '')}</textarea></label>
        <p class="hint">O registro de notas não adiciona horas ao histórico.</p>`,
      onSubmit: async (fd) => {
        const date = fd.get('date');
        if (!u.isValidDate(date) || date > u.today()) return 'Informe uma data válida (não futura).';
        const scoreRaw = String(fd.get('score') || '').trim();
        const score = scoreRaw === '' ? null : Number(scoreRaw);
        if (score != null && (!(score >= 0) || score > 20)) return 'A nota deve estar entre 0 e 20.';
        await A.data.put('essays', { ...(e || {}), id: e ? e.id : u.uid('ess_'), date, type: fd.get('type'), theme: String(fd.get('theme') || '').trim(), score, consulted: fd.get('consulted') === 'yes', timeSec: ui.readHms(fd, 'et'), version: Math.max(1, Math.round(Number(fd.get('version')) || 1)), notes: String(fd.get('notes') || '').trim(), deletedAt: null });
        ui.toast('Discursiva registrada.', { type: 'ok' });
      }
    });
  };
  A.actions.newEssay = () => A.openEssayForm(null);
  A.actions.editEssay = (el) => A.openEssayForm(S.maps.essays.get(el.dataset.id));
  A.actions.deleteEssay = async (el) => {
    if (await ui.confirm({ title: 'Excluir discursiva?', message: 'Ela irá para a lixeira e poderá ser restaurada pelo histórico.', confirmLabel: 'Excluir', danger: true })) { await A.data.softDelete('essays', el.dataset.id); ui.toast('Registro excluído.', { type: 'info' }); }
  };

  /* ---------- Tela ---------- */
  A.views.performance = {
    title: 'Desempenho',
    render() {
      const all = calc.validBatteries().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt));
      const list = fSubject.id ? all.filter((b) => b.subjectId === fSubject.id) : all;
      const sum = calc.batterySummary(list);
      const essays = calc.validEssays().sort((a, b) => (a.date < b.date ? -1 : 1));
      const bySub = {};
      all.forEach((b) => (bySub[b.subjectId] = bySub[b.subjectId] || []).push(b));
      const subRows = Object.entries(bySub).map(([id, bs]) => ({ id, sum: calc.batterySummary(bs) })).sort((x, y) => (x.sum.netPct == null ? 1 : x.sum.netPct) - (y.sum.netPct == null ? 1 : y.sum.netPct));
      const topics = {};
      list.forEach((b) => { if (b.topic) { const k = u.norm(b.topic); (topics[k] = topics[k] || { name: b.topic, bs: [] }).bs.push(b); } });
      const topicRows = Object.values(topics).map((t) => ({ name: t.name, n: t.bs.length, sum: calc.batterySummary(t.bs), first: calc.battery(t.bs[0]).netPct, last: calc.battery(t.bs[t.bs.length - 1]).netPct }));
      let cumNet = 0;
      const cumPts = list.map((b) => (cumNet += calc.battery(b).net));
      const stat = (l, v, s = '') => `<div class="stat"><span class="stat-l">${l}</span><span class="stat-v tnum">${v}</span>${s ? `<span class="stat-s">${s}</span>` : ''}</div>`;
      return `<div class="page-head"><div><h1>Desempenho</h1><p class="muted">Questões no padrão CEBRASPE (cada erro anula um acerto) e discursivas. Módulo opcional — não é necessário para salvar sessões.</p></div>
        <div class="actions"><button class="btn primary" data-action="newBattery">${u.icon('plus', 16)} Registrar questões</button><button class="btn" data-action="newEssay">${u.icon('plus', 16)} Registrar discursiva</button></div></div>
      <section class="card filters"><div class="filter-row"><label class="field sm"><span>Disciplina</span><select data-change="perfSubject"><option value="">Todas</option>${ui.subjectOptions(fSubject.id)}</select></label></div></section>
      <section class="card"><div class="stats s6">${stat('Questões', sum.total || 'Sem dados', `${sum.count} bateria(s)`)}${stat('Acertos', sum.total ? sum.ok : '—')}${stat('Erros', sum.total ? sum.err : '—')}${stat('Em branco', sum.total ? sum.blank : '—')}${stat('Pontuação líquida', sum.total ? sum.net : '—', 'acertos − erros')}${stat('Taxa de acertos', P(sum.rawPct), 'percentual bruto')}</div>
        <div class="stats s5">${stat('Percentual líquido', P(sum.netPct), '(acertos − erros) ÷ total')}${stat('Aproveitamento das respondidas', P(sum.answeredPct), 'acertos ÷ (acertos + erros)')}${stat('Erros seguros', P(sum.safeWrongPct), 'do total de questões')}${stat('Taxa de dúvidas', P(sum.doubtPct), 'acertos + erros com dúvida')}${stat('Acertos com dúvida', sum.total ? sum.parts.doubtCorrect : '—')}</div></section>
      <div class="grid2">
        ${ch.card({ id: 'pf1', title: 'Evolução do percentual líquido', subtitle: 'Por bateria, em ordem cronológica', body: list.length ? ch.line({ aria: 'Evolução do percentual líquido por bateria', width: 520, height: 230, unit: 'pct', yMin: Math.min(0, ...list.map((b) => calc.battery(b).netPct || 0)), yMax: 100, xLabels: list.map((b, i) => (list.length <= 8 || i % Math.ceil(list.length / 6) === 0 ? u.fmtDM(b.date) : '')), tips: list.map((b) => { const c = calc.battery(b); return `${u.fmtDate(b.date)} · ${b.subjectId}\n${c.total} questões · líquido ${P(c.netPct)}\nPontuação ${c.net}`; }), series: [{ color: 'var(--green)', values: list.map((b) => calc.battery(b).netPct) }] }) : ui.empty('target', 'Sem baterias registradas', 'Registre questões para acompanhar sua evolução.', '<button class="btn sm primary" data-action="newBattery">Registrar questões</button>'),
          table: list.length ? { head: ['Data', 'Disciplina', 'Questões', '% líquido', 'Pontuação líquida'], rows: list.map((b) => { const c = calc.battery(b); return [u.fmtDate(b.date), b.subjectId, c.total, P(c.netPct), c.net]; }) } : null })}
        <section class="card"><header class="card-h"><h3>Matérias com mais dificuldades</h3><span class="muted xs">menor percentual líquido</span></header>${subRows.length ? ch.hbars(subRows.slice(0, 8).map((r) => { const s = S.maps.subjects.get(r.id); return { sid: ui.subjectChip(s), label: s ? s.name : r.id, value: Math.max(0, r.sum.netPct || 0), max: 100, color: 'var(--orange)', right: `${P(r.sum.netPct, 0)} · ${r.sum.total} q.`, tip: `${s ? s.name : r.id}\nAcertos ${r.sum.ok} · Erros ${r.sum.err} · Brancos ${r.sum.blank}\nLíquido ${P(r.sum.netPct)}` }; })) : '<p class="muted">Sem dados.</p>'}
          <hr><h4 class="sub-h">Pontuação líquida acumulada</h4><p class="big-n tnum ${cumPts.length && cumPts[cumPts.length - 1] < 0 ? 'neg' : ''}">${cumPts.length ? cumPts[cumPts.length - 1] : 'Sem dados'}</p></section>
      </div>
      ${topicRows.length ? `<section class="card"><header class="card-h"><h3>Evolução por assunto</h3></header><div class="tscroll"><table class="table compact"><thead><tr><th>Assunto</th><th class="num">Baterias</th><th class="num">Questões</th><th class="num">% bruto</th><th class="num">% líquido</th><th class="num">Primeira → última</th></tr></thead><tbody>${topicRows.map((t) => `<tr><td>${esc(t.name)}</td><td class="num">${t.n}</td><td class="num">${t.sum.total}</td><td class="num">${P(t.sum.rawPct, 0)}</td><td class="num"><b>${P(t.sum.netPct, 0)}</b></td><td class="num">${t.n > 1 ? `${P(t.first, 0)} → ${P(t.last, 0)}` : '—'}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
      <section class="card"><header class="card-h"><h3>Baterias registradas</h3></header>${list.length ? `<div class="tscroll"><table class="table compact"><thead><tr><th>Data</th><th>Disciplina</th><th>Assunto / fonte</th><th class="num">Total</th><th class="num">Acertos</th><th class="num">Erros</th><th class="num">Brancos</th><th class="num">% bruto</th><th class="num">% líquido</th><th class="actcol"></th></tr></thead><tbody>${list.slice().reverse().map((b) => { const c = calc.battery(b); return `<tr><td>${u.fmtDate(b.date)}</td><td>${esc(b.subjectId)}</td><td>${esc(b.topic || '')}${b.source ? ` <span class="muted">· ${esc(b.source)}</span>` : ''}</td><td class="num">${c.total}</td><td class="num">${c.ok}${b.doubtCorrect ? ` <span class="muted">(${b.doubtCorrect}?)</span>` : ''}</td><td class="num">${c.err}${b.doubtWrong ? ` <span class="muted">(${b.doubtWrong}?)</span>` : ''}</td><td class="num">${c.blank}</td><td class="num">${P(c.rawPct, 0)}</td><td class="num"><b>${P(c.netPct, 0)}</b></td><td class="actcol"><div class="row-actions">${ui.iconBtn('edit', 'editBattery', 'Editar', `data-id="${b.id}"`, 'sm')}${ui.iconBtn('trash', 'deleteBattery', 'Excluir', `data-id="${b.id}"`, 'sm')}</div></td></tr>`; }).join('')}</tbody></table></div>` : ui.empty('target', 'Nenhuma bateria registrada', 'Use “Registrar questões” para começar. Nenhum dado é inventado.')}</section>
      <section class="card"><header class="card-h"><h3>Discursivas</h3></header>${essays.length ? `${essays.filter((e) => e.score != null).length > 1 ? `<div class="chart-body">${ch.line({ aria: 'Evolução das notas das discursivas', width: 520, height: 180, xLabels: essays.filter((e) => e.score != null).map((e) => u.fmtDM(e.date)), tips: essays.filter((e) => e.score != null).map((e) => `${u.fmtDate(e.date)}\nNota ${u.fmtNum(e.score, 2)}/20`), series: [{ color: 'var(--orange)', values: essays.filter((e) => e.score != null).map((e) => e.score) }], unit: 'num', yMin: 0, yMax: 20 })}</div>` : ''}<div class="tscroll"><table class="table compact"><thead><tr><th>Data</th><th>Tipo</th><th>Tema</th><th class="num">Nota</th><th>Consulta</th><th class="num">Tempo</th><th class="num">Versão</th><th>Observações</th><th class="actcol"></th></tr></thead><tbody>${essays.slice().reverse().map((e) => `<tr><td>${u.fmtDate(e.date)}</td><td>${e.type === 'redacao' ? 'Redação' : 'Técnica'}</td><td>${esc(e.theme)}</td><td class="num"><b>${e.score == null ? '—' : u.fmtNum(e.score, 2)}</b></td><td>${e.consulted ? 'Sim' : 'Não'}</td><td class="num">${e.timeSec ? u.fmtDur(e.timeSec) : '—'}</td><td class="num">${e.version || 1}</td><td>${esc(e.notes || '')}</td><td class="actcol"><div class="row-actions">${ui.iconBtn('edit', 'editEssay', 'Editar', `data-id="${e.id}"`, 'sm')}${ui.iconBtn('trash', 'deleteEssay', 'Excluir', `data-id="${e.id}"`, 'sm')}</div></td></tr>`).join('')}</tbody></table></div>` : ui.empty('edit', 'Nenhuma discursiva registrada', 'Registre redações e discursivas técnicas com nota de 0 a 20.')}</section>`;
    }
  };
})();
