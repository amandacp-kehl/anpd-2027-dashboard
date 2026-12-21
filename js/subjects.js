/* Disciplinas: lista (tabela/cards), detalhes, assuntos e cadastro. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, ch = A.charts, C = A.config, esc = u.esc;
  A.views = A.views || {};
  const fmtL = (s) => u.fmtDur(s, { space: true });
  const PR_CLS = { Crítica: 'p-red', 'Muito alta': 'p-orange', Alta: 'p-blue', Média: 'p-muted', Manutenção: 'p-muted' };
  const prRank = (p) => C.PRIORITIES.length - C.PRIORITIES.indexOf(p);

  const F = (A.subjFilter = { view: localStorage.getItem('anpd.subjView') || 'table', q: '', group: '', priority: '', sort: 'order', notStarted: false, late: false, archived: false, manage: false });

  A.actions.sf = (el) => { F[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; A.rerender(); };
  A.actions.sfView = (el) => { F.view = el.dataset.v; try { localStorage.setItem('anpd.subjView', F.view); } catch (e) { /* ignore */ } A.rerender(); };
  A.actions.sfManage = () => { F.manage = !F.manage; A.rerender(); };

  function filtered() {
    const idx = calc.index(), today = u.today();
    const deficit = Object.fromEntries(calc.deficitRanking().map((r) => [r.sub.id, r.deficit]));
    let rows = S.subjects.filter((s) => (F.archived ? s.archived : !s.archived)).map((s) => calc.subjectStats(s, idx, today));
    const q = u.norm(F.q);
    rows = rows.filter((r) => (!q || u.norm(r.sub.name + ' ' + r.sub.id).includes(q)) && (!F.group || r.sub.group === F.group) && (!F.priority || r.sub.priority === F.priority)
      && (!F.notStarted || r.done === 0) && (!F.late || (r.diffDue != null ? r.diffDue < 0 : (deficit[r.sub.id] || 0) >= 1800)));
    const cmp = {
      order: (a, b) => a.sub.order - b.sub.order, progress: (a, b) => (b.pct || 0) - (a.pct || 0), progressAsc: (a, b) => (a.pct || 0) - (b.pct || 0),
      remaining: (a, b) => b.remaining - a.remaining, last: (a, b) => (a.last || '') < (b.last || '') ? -1 : 1,
      priority: (a, b) => prRank(b.sub.priority) - prRank(a.sub.priority) || a.sub.order - b.sub.order, name: (a, b) => a.sub.name.localeCompare(b.sub.name, 'pt-BR')
    }[F.sort] || ((a, b) => a.sub.order - b.sub.order);
    return rows.sort(cmp);
  }

  function rowActions(sub) {
    return `<div class="row-actions"><button class="icon-btn sm ok" data-action="startSubject" data-id="${sub.id}" aria-label="Iniciar cronômetro: ${esc(sub.name)}" title="Iniciar cronômetro">${u.icon('play', 14)}</button>
      <button class="icon-btn sm" data-action="manualTime" data-id="${sub.id}" aria-label="Adicionar tempo: ${esc(sub.name)}" title="Adicionar tempo">${u.icon('plus', 14)}</button>
      <a class="icon-btn sm" href="#/disciplinas/${sub.id}" aria-label="Detalhes: ${esc(sub.name)}" title="Detalhes">${u.icon('right', 14)}</a></div>`;
  }

  A.views.subjects = {
    title: 'Disciplinas',
    render(params) {
      if (params && params[0]) return renderDetail(params[0]);
      const rows = filtered();
      const sumGoal = calc.subjectsGoalSum(), st = S.settings;
      const warn = sumGoal !== st.globalGoalSec ? `<div class="banner warn">${u.icon('alert', 16)}<span>A soma das metas individuais (${fmtL(sumGoal)}) difere da meta global (${fmtL(st.globalGoalSec)}) em ${fmtL(Math.abs(sumGoal - st.globalGoalSec))}. As metas não são redistribuídas automaticamente.</span></div>` : '';
      const groupsHtml = C.GROUPS.map((g) => {
        const rs = rows.filter((r) => r.sub.group === g.id);
        if (!rs.length) return '';
        const goal = u.sum(rs, (r) => r.goal), done = u.sum(rs, (r) => r.done);
        const head = `<header class="grp-h"><span class="sw" style="background:${ui.groupColor(g.id)}"></span><h3>${esc(g.name)}</h3><span class="muted xs tnum">${rs.length} disciplinas · ${fmtL(done)} / ${fmtL(goal)} (${u.fmtPct(u.pct(done, goal), 1)})</span></header>`;
        if (F.view === 'cards') return `<section class="grp">${head}<div class="subj-cards">${rs.map(card).join('')}</div></section>`;
        return `<section class="card grp">${head}<div class="tscroll"><table class="table subj-table"><thead><tr><th>ID</th><th>Disciplina</th><th>Prioridade</th><th class="num">Meta</th><th class="num">Estudado</th><th class="num">Restante</th><th class="num">%</th><th class="barcol">Progresso</th><th class="num">Semana</th><th>Último</th><th class="actcol"><span class="sr">Ações</span></th></tr></thead><tbody>${rs.map(tr).join('')}</tbody></table></div></section>`;
      }).join('');
      return `<div class="page-head"><div><h1>Disciplinas</h1><p class="muted">${calc.activeSubjects().length} disciplinas ativas · meta total ${fmtL(sumGoal)}</p></div>
        <div class="actions"><div class="btn-group" role="group" aria-label="Visualização"><button class="btn ${F.view === 'table' ? 'on' : ''}" data-action="sfView" data-v="table" aria-pressed="${F.view === 'table'}">${u.icon('list', 15)} Tabela</button><button class="btn ${F.view === 'cards' ? 'on' : ''}" data-action="sfView" data-v="cards" aria-pressed="${F.view === 'cards'}">${u.icon('sidebar', 15)} Cards</button></div>
        <button class="btn ${F.manage ? 'on' : ''}" data-action="sfManage" aria-pressed="${F.manage}">${u.icon('swap', 15)} Organizar</button><button class="btn primary" data-action="newSubject">${u.icon('plus', 16)} Nova disciplina</button></div></div>
      ${warn}
      <section class="card filters"><div class="filter-row">
        <label class="field sm grow"><span>Pesquisar</span><input id="sf-q" type="search" data-input="sf" data-k="q" value="${esc(F.q)}" placeholder="Nome ou ID"></label>
        <label class="field sm"><span>Grupo</span><select data-change="sf" data-k="group"><option value="">Todos</option>${C.GROUPS.map((g) => `<option value="${g.id}" ${F.group === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label>
        <label class="field sm"><span>Prioridade</span><select data-change="sf" data-k="priority"><option value="">Todas</option>${C.PRIORITIES.map((p) => `<option ${F.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
        <label class="field sm"><span>Ordenar por</span><select data-change="sf" data-k="sort">${[['order', 'Ordem padrão'], ['priority', 'Prioridade'], ['progress', 'Maior progresso'], ['progressAsc', 'Menor progresso'], ['remaining', 'Mais horas restantes'], ['last', 'Último estudo (mais antigo)'], ['name', 'Nome']].map(([k, l]) => `<option value="${k}" ${F.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
        <div class="filter-row"><label class="check"><input type="checkbox" data-change="sf" data-k="notStarted" ${F.notStarted ? 'checked' : ''}><span>Somente não iniciadas</span></label>
        <label class="check"><input type="checkbox" data-change="sf" data-k="late" ${F.late ? 'checked' : ''}><span>Somente atrasadas</span></label>
        <label class="check"><input type="checkbox" data-change="sf" data-k="archived" ${F.archived ? 'checked' : ''}><span>Arquivadas</span></label></div></section>
      ${groupsHtml || `<section class="card">${ui.empty('book', 'Nenhuma disciplina encontrada', 'Ajuste os filtros ou cadastre uma nova disciplina.')}</section>`}`;
    }
  };

  function tr(r) {
    const s = r.sub, color = ui.subjectColor(s);
    return `<tr><td>${ui.subjectChip(s)}</td><td class="nm"><a href="#/disciplinas/${s.id}"><b>${esc(s.name)}</b></a>${s.archived ? ' <span class="pill p-muted">arquivada</span>' : ''}</td>
      <td><span class="pill ${PR_CLS[s.priority] || 'p-muted'}">${esc(s.priority)}</span></td><td class="num tnum">${u.fmtDur(r.goal)}</td><td class="num tnum">${u.fmtDur(r.done)}</td>
      <td class="num tnum">${r.over > 0 ? `<span class="pos">+${u.fmtDur(r.over)}</span>` : u.fmtDur(r.remaining)}</td><td class="num tnum"><b>${u.fmtPct(r.pct, 1)}</b></td>
      <td class="barcol">${ui.bar(r.pct, { size: 'sm', color, label: s.name })}</td><td class="num tnum">${u.fmtDur(r.weekSec)}</td>
      <td class="tnum">${r.last ? u.fmtDM(r.last) : '<span class="muted">—</span>'}</td>
      <td class="actcol">${F.manage ? `<div class="row-actions"><button class="icon-btn sm" data-action="moveSubject" data-dir="-1" data-id="${s.id}" aria-label="Mover ${esc(s.name)} para cima">${u.icon('up', 14)}</button><button class="icon-btn sm" data-action="moveSubject" data-dir="1" data-id="${s.id}" aria-label="Mover ${esc(s.name)} para baixo">${u.icon('down', 14)}</button><button class="icon-btn sm" data-action="editSubject" data-id="${s.id}" aria-label="Editar ${esc(s.name)}">${u.icon('edit', 14)}</button></div>` : rowActions(s)}</td></tr>`;
  }
  function card(r) {
    const s = r.sub, color = ui.subjectColor(s);
    return `<article class="card scard" style="--sc:${color}"><header><span class="sid" style="--sc:${color}">${esc(s.id)}</span><span class="pill ${PR_CLS[s.priority] || 'p-muted'}">${esc(s.priority)}</span></header>
      <h4><a href="#/disciplinas/${s.id}">${esc(s.name)}</a></h4>${ui.bar(r.pct, { color, label: s.name })}
      <div class="sc-n tnum"><span><b>${u.fmtDur(r.done)}</b> / ${u.fmtDur(r.goal)}</span><b>${u.fmtPct(r.pct, 1)}</b></div>
      <div class="sc-m muted xs"><span>Restam ${u.fmtDur(r.remaining)}</span><span>Semana ${u.fmtDur(r.weekSec)}</span><span>${r.last ? 'Último ' + u.fmtDM(r.last) : 'Não iniciada'}</span></div>
      ${F.manage ? `<div class="row-actions"><button class="icon-btn sm" data-action="moveSubject" data-dir="-1" data-id="${s.id}" aria-label="Mover para antes">${u.icon('left', 14)}</button><button class="icon-btn sm" data-action="moveSubject" data-dir="1" data-id="${s.id}" aria-label="Mover para depois">${u.icon('right', 14)}</button><button class="icon-btn sm" data-action="editSubject" data-id="${s.id}" aria-label="Editar">${u.icon('edit', 14)}</button></div>` : rowActions(s)}</article>`;
  }

  /* ---------- Detalhes ---------- */
  function renderDetail(id) {
    const sub = S.maps.subjects.get(id);
    if (!sub) return `<div class="page-head"><h1>Disciplina não encontrada</h1></div><a class="btn" href="#/disciplinas">Voltar</a>`;
    const idx = calc.index(), r = calc.subjectStats(sub, idx), det = r.detail, color = ui.subjectColor(sub);
    const g = C.GROUPS.find((x) => x.id === sub.group);
    const sess = S.sessions.filter((s) => !s.deletedAt && s.subjectId === id).sort((a, b) => (b.startTs || b.createdAt) - (a.startTs || a.createdAt));
    // assuntos
    const known = new Set(sub.topics.map((t) => u.norm(t.name)));
    const extra = Object.entries(det.byTopic || {}).filter(([k]) => !known.has(k)).map(([, v]) => v);
    const topicRows = sub.topics.map((t, i) => ({ t, i, sec: (det.byTopic[u.norm(t.name)] || {}).sec || 0 }));
    const studied = topicRows.filter((x) => x.sec > 0 || x.t.status !== 'nao_iniciado'), notStudied = topicRows.filter((x) => !(x.sec > 0 || x.t.status !== 'nao_iniciado'));
    const topicRow = (x) => `<tr><td>${esc(x.t.name)}</td><td><select class="sel-sm" data-change="topicStatus" data-id="${id}" data-i="${x.i}" aria-label="Status de ${esc(x.t.name)}">${C.TOPIC_STATUS.map((s) => `<option value="${s.id}" ${x.t.status === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}</select></td><td class="num tnum">${x.sec ? u.fmtDur(x.sec) : '—'}</td><td class="actcol"><button class="icon-btn sm ok" data-action="startTopic" data-id="${id}" data-i="${x.i}" aria-label="Estudar ${esc(x.t.name)}">${u.icon('play', 13)}</button></td></tr>`;
    const weekRows = Object.entries(det.byWeek).sort();
    const types = Object.entries(det.byType).sort((a, b) => b[1] - a[1]);
    const bats = calc.validBatteries().filter((b) => b.subjectId === id);
    const bs = calc.batterySummary(bats);
    return `<div class="page-head"><div><a class="link" href="#/disciplinas">${u.icon('left', 13)} Disciplinas</a><h1><span class="sid lg" style="--sc:${color}">${esc(sub.id)}</span> ${esc(sub.name)}</h1><p class="muted">${g ? esc(g.name) : ''} · Prioridade <span class="pill ${PR_CLS[sub.priority] || 'p-muted'}">${esc(sub.priority)}</span>${sub.archived ? ' · <span class="pill p-muted">arquivada</span>' : ''}</p></div>
      <div class="actions"><button class="btn primary lg" data-action="startSubject" data-id="${id}">${u.icon('play', 16)} Iniciar estudo</button><button class="btn" data-action="manualTime" data-id="${id}">${u.icon('plus', 16)} Adicionar tempo</button><button class="btn" data-action="editSubject" data-id="${id}">${u.icon('edit', 16)} Editar</button></div></div>
    <section class="card"><div class="stats s6"><div class="stat"><span class="stat-l">Meta total</span><span class="stat-v tnum">${fmtL(r.goal)}</span></div><div class="stat"><span class="stat-l">Tempo acumulado</span><span class="stat-v tnum">${fmtL(r.done)}</span></div>
      <div class="stat"><span class="stat-l">${r.over > 0 ? 'Excedente' : 'Tempo restante'}</span><span class="stat-v tnum ${r.over > 0 ? 'pos' : ''}">${fmtL(r.over > 0 ? r.over : r.remaining)}</span></div><div class="stat"><span class="stat-l">Progresso</span><span class="stat-v tnum">${u.fmtPct(r.pct, 2)}</span></div>
      <div class="stat"><span class="stat-l">Esta semana</span><span class="stat-v tnum">${fmtL(r.weekSec)}</span></div><div class="stat"><span class="stat-l">Último estudo</span><span class="stat-v">${r.last ? u.fmtDate(r.last) : '—'}</span><span class="stat-s">${r.daysSince != null ? (r.daysSince === 0 ? 'hoje' : 'há ' + r.daysSince + ' dia(s)') : 'não iniciada'}</span></div></div>
      ${ui.bar(r.pct, { size: 'lg', color, label: 'Progresso da disciplina' })}${r.over > 0 ? `<p class="note xs">A meta foi ultrapassada. Todas as horas estudadas são preservadas.</p>` : ''}</section>
    <div class="grid2">
      ${ch.card({ id: 'sdw', title: 'Evolução semanal', subtitle: 'Horas estudadas por semana', body: weekRows.length ? ch.bar({ aria: 'Horas por semana nesta disciplina', width: 520, height: 210, data: weekRows.map(([w, sec]) => ({ label: u.fmtDM(w), value: sec, color, tip: `Semana de ${u.fmtDate(w)}\n${u.fmtDur(sec)}` })) }) : ui.empty('chart', 'Sem registros', 'A evolução semanal aparece após o primeiro estudo.'), table: weekRows.length ? { head: ['Semana', 'Tempo'], rows: weekRows.map(([w, s]) => [u.fmtDate(w), u.fmtDur(s)]) } : null })}
      <section class="card"><header class="card-h"><h3>Tempo por tipo de atividade</h3></header>${types.length ? ch.hbars(types.map(([t, sec]) => ({ label: calc.activityType(t).label, value: sec, color }))) : '<p class="muted">Sem registros.</p>'}
        ${bats.length ? `<hr><h4 class="sub-h">Questões e desempenho</h4><div class="stats s3"><div class="stat"><span class="stat-l">Questões</span><span class="stat-v tnum">${bs.total}</span></div><div class="stat"><span class="stat-l">% bruto</span><span class="stat-v tnum">${bs.rawPct == null ? 'Sem dados' : u.fmtPct(bs.rawPct, 1)}</span></div><div class="stat"><span class="stat-l">% líquido</span><span class="stat-v tnum">${bs.netPct == null ? 'Sem dados' : u.fmtPct(bs.netPct, 1)}</span></div></div>` : ''}</section>
    </div>
    <section class="card"><header class="card-h"><h3>Assuntos</h3><div class="row-actions"><button class="btn sm" data-action="addTopic" data-id="${id}">${u.icon('plus', 13)} Adicionar assunto</button><button class="btn sm" data-action="editSubject" data-id="${id}">Editar lista</button></div></header>
      <p class="muted xs">O status do assunto é independente das horas: atingir a carga horária não marca o assunto como dominado.</p>
      ${studied.length ? `<h4 class="sub-h">Em estudo ou já estudados (${studied.length})</h4><div class="tscroll"><table class="table compact"><thead><tr><th>Assunto</th><th>Status</th><th class="num">Tempo</th><th class="actcol"></th></tr></thead><tbody>${studied.map(topicRow).join('')}</tbody></table></div>` : ''}
      ${extra.length ? `<h4 class="sub-h">Estudados fora da lista (${extra.length})</h4><ul class="plain">${extra.map((x) => `<li>${esc(x.name)} <span class="muted tnum">${u.fmtDur(x.sec)}</span></li>`).join('')}</ul>` : ''}
      <details class="datatable" ${studied.length ? '' : 'open'}><summary>${u.icon('list', 14)} Ainda não estudados (${notStudied.length})</summary><div class="tscroll"><table class="table compact"><tbody>${notStudied.map(topicRow).join('')}</tbody></table></div></details></section>
    <div class="grid2"><section class="card"><header class="card-h"><h3>Observações</h3></header><textarea class="notes-area" rows="5" data-change="subjNotes" data-id="${id}" placeholder="Anotações sobre esta disciplina">${esc(sub.notes || '')}</textarea></section>
      <section class="card"><header class="card-h"><h3>Histórico (${sess.length})</h3><a class="link" href="#/historico" data-action="histFor" data-id="${id}">Ver no histórico ${u.icon('right', 13)}</a></header>${sess.length ? `<ul class="mini-list">${sess.slice(0, 12).map((s) => `<li><span class="ml-t"><b>${u.fmtDate(s.date)}${s.startTs ? ' · ' + u.fmtTime(s.startTs) : ''}</b><em>${esc(calc.activityType(s.type).label)}${s.topic ? ' · ' + esc(s.topic) : ''}</em></span><span class="ml-v tnum">${u.fmtDur(s.durationSec)}</span>${ui.iconBtn('edit', 'editSession', 'Editar sessão', `data-id="${s.id}"`, 'sm')}</li>`).join('')}</ul>` : '<p class="muted">Nenhuma sessão registrada.</p>'}</section></div>`;
  }
  A.actions.histFor = (el) => { A.historyFilter.subject = el.dataset.id; A.historyFilter.preset = 'all'; };
  A.actions.topicStatus = async (el) => {
    const sub = S.maps.subjects.get(el.dataset.id); if (!sub) return;
    const topics = sub.topics.map((t, i) => (i === Number(el.dataset.i) ? { ...t, status: el.value } : t));
    await A.data.put('subjects', { ...sub, topics });
  };
  A.actions.subjNotes = async (el) => { const sub = S.maps.subjects.get(el.dataset.id); if (sub && sub.notes !== el.value) { await A.data.put('subjects', { ...sub, notes: el.value }); ui.toast('Observações salvas.', { type: 'ok', timeout: 1800 }); } };
  A.actions.startTopic = (el) => { const sub = S.maps.subjects.get(el.dataset.id); const t = sub.topics[Number(el.dataset.i)]; return A.startStudy({ subjectId: sub.id, topic: t.name, mode: 'up' }); };
  A.actions.addTopic = (el) => {
    const sub = S.maps.subjects.get(el.dataset.id);
    ui.formModal({ title: 'Adicionar assunto', size: 'sm', body: `<label class="field"><span>Nome do assunto</span><input name="name" required autofocus></label>`,
      onSubmit: async (fd) => {
        const name = String(fd.get('name') || '').trim();
        if (!name) return 'Informe o nome do assunto.';
        if (sub.topics.some((t) => u.norm(t.name) === u.norm(name))) return 'Este assunto já existe.';
        await A.data.put('subjects', { ...sub, topics: sub.topics.concat({ name, status: 'nao_iniciado' }) });
      } });
  };

  /* ---------- Cadastro / edição ---------- */
  A.openSubjectForm = function (sub) {
    const isNew = !sub;
    const d = sub || { id: '', name: '', group: 'CE', goalSec: 10 * 3600, priority: 'Média', color: null, archived: false, notes: '', topics: [] };
    const sugg = () => { const g = 'CE'; let n = S.subjects.filter((s) => s.group === g).length + 1; while (S.maps.subjects.has(g + u.pad(n))) n++; return g + u.pad(n); };
    ui.formModal({
      title: isNew ? 'Nova disciplina' : `Editar ${d.id}`, size: 'lg', submitLabel: isNew ? 'Criar disciplina' : 'Salvar',
      body: `<div class="row3"><label class="field"><span>ID permanente</span><input name="id" value="${esc(d.id || sugg())}" ${isNew ? '' : 'readonly'} pattern="[A-Za-z0-9_-]{2,12}" required></label>
        <label class="field grow2"><span>Nome</span><input name="name" value="${esc(d.name)}" required></label>
        <label class="field"><span>Grupo</span><select name="group">${C.GROUPS.map((g) => `<option value="${g.id}" ${d.group === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label></div>
        <div class="row3"><label class="field"><span>Meta (horas)</span><input type="number" name="goalH" min="0" step="0.25" value="${u.fmtNum(d.goalSec / 3600, 2).replace(',', '.')}" required></label>
        <label class="field"><span>Prioridade</span><select name="priority">${C.PRIORITIES.map((p) => `<option ${d.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
        <div class="field"><span>Cor</span><div class="color-row"><input type="color" name="color" value="${d.color || '#60a5fa'}" aria-label="Cor da disciplina"><label class="check"><input type="checkbox" name="groupColor" ${d.color ? '' : 'checked'}><span>Usar a cor padrão</span></label></div></div></div>
        <label class="field"><span>Assuntos <em>(um por linha — renomear aqui mantém o histórico apenas para nomes idênticos)</em></span><textarea name="topics" rows="8">${esc(d.topics.map((t) => t.name).join('\n'))}</textarea></label>
        <label class="field"><span>Observações</span><textarea name="notes" rows="2">${esc(d.notes || '')}</textarea></label>
        ${isNew ? '' : `<label class="check"><input type="checkbox" name="archived" ${d.archived ? 'checked' : ''}><span>Arquivada (as horas e o histórico são preservados)</span></label>`}`,
      onSubmit: async (fd) => {
        const id = String(fd.get('id') || '').trim().toUpperCase();
        const name = String(fd.get('name') || '').trim();
        if (!/^[A-Z0-9_-]{2,12}$/.test(id)) return 'ID inválido (use 2 a 12 letras, números, - ou _).';
        if (isNew && S.maps.subjects.has(id)) return 'Já existe uma disciplina com este ID.';
        if (!name) return 'Informe o nome.';
        const goalSec = Math.round(Number(fd.get('goalH')) * 3600);
        if (!(goalSec >= 0)) return 'Meta inválida.';
        const names = String(fd.get('topics') || '').split('\n').map((x) => x.trim()).filter(Boolean);
        const old = Object.fromEntries((d.topics || []).map((t) => [u.norm(t.name), t.status]));
        const topics = []; const seen = new Set();
        names.forEach((n) => { const k = u.norm(n); if (!seen.has(k)) { seen.add(k); topics.push({ name: n, status: old[k] || 'nao_iniciado' }); } });
        const rec = {
          ...d, id, name, group: fd.get('group'), goalSec, priority: fd.get('priority'), color: fd.get('groupColor') ? null : fd.get('color'),
          topics, notes: String(fd.get('notes') || ''), archived: isNew ? false : !!fd.get('archived'), order: isNew ? Math.max(0, ...S.subjects.map((s) => s.order)) + 1 : d.order
        };
        await A.data.put('subjects', rec);
        ui.toast(isNew ? 'Disciplina criada.' : 'Disciplina atualizada.', { type: 'ok' });
        if (isNew) location.hash = '#/disciplinas/' + id;
      }
    });
  };
  A.actions.newSubject = () => A.openSubjectForm(null);
  A.actions.editSubject = (el) => A.openSubjectForm(S.maps.subjects.get(el.dataset.id));
  A.actions.moveSubject = async (el) => {
    const sub = S.maps.subjects.get(el.dataset.id), dir = Number(el.dataset.dir);
    const grp = S.subjects.filter((s) => s.group === sub.group && !s.archived === !sub.archived).sort((a, b) => a.order - b.order);
    const i = grp.findIndex((s) => s.id === sub.id), j = i + dir;
    if (j < 0 || j >= grp.length) return;
    const a = grp[i], b = grp[j];
    await A.data.putMany('subjects', [{ ...a, order: b.order }, { ...b, order: a.order }]);
  };
})();
