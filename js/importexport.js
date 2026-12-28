/* Importação de cronogramas (texto/CSV/JSON), exportações CSV e backup/restauração JSON. Nunca executa conteúdo importado. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, C = A.config, esc = u.esc;
  const imp = (A.importer = {});
  const fmtL = (s) => u.fmtDur(s, { space: true });

  const TEMPLATE = '2026-12-28 | CE04 | 90 | Funções e tratamento de exceções\n2026-12-28 | CB01 | 60 | Concordância verbal\n2026-12-28 | CE06 | 90 | Validação cruzada';

  /* ---------- Parser ---------- */
  const keyOf = (date, id, min, topic) => `${date}|${id}|${min}|${u.norm(topic)}`;
  function parseMinutes(s) {
    s = String(s == null ? '' : s).trim().toLowerCase();
    let m;
    if (/^\d+$/.test(s)) return Number(s);
    if ((m = s.match(/^(\d+)\s*(?:min|mins|m|minutos?)$/))) return Number(m[1]);
    if ((m = s.match(/^(\d+)\s*h\s*(?:(\d+)\s*(?:min|m)?)?$/))) return Number(m[1]) * 60 + Number(m[2] || 0);
    return NaN;
  }
  function cleanLine(l) {
    return l.replace(/^[\s>]*(?:[-*•]|\d+[.)])\s+/, '').replace(/[`*]/g, '').replace(/^\s*\|/, '').replace(/\|\s*$/, '').trim();
  }
  function splitCells(l) {
    if (l.includes('|')) return l.split('|').map((x) => x.trim());
    if (l.includes('\t')) return l.split('\t').map((x) => x.trim());
    if (l.includes(';')) return u.parseCSV(l, ';')[0].map((x) => x.trim());
    return (u.parseCSV(l, ',')[0] || []).map((x) => x.trim());
  }
  function toRow(n, raw, cells) {
    const row = { line: n, raw, date: null, subjectId: null, minutes: null, topic: '', errors: [], warnings: [] };
    if (cells.length < 3) { row.errors.push('Formato inválido: esperado DATA | ID | MINUTOS | ASSUNTO'); return row; }
    const d = u.parseDateBR(cells[0]);
    if (!d) row.errors.push(`Data inválida: “${cells[0]}”`); else row.date = d;
    const id = String(cells[1] || '').trim().toUpperCase();
    const sub = S.maps.subjects.get(id);
    if (!sub) row.errors.push(`ID desconhecido: “${cells[1]}”`); else { row.subjectId = id; if (sub.archived) row.warnings.push('Disciplina arquivada'); }
    const min = parseMinutes(cells[2]);
    if (!Number.isFinite(min) || min <= 0 || min > 1440) row.errors.push(`Minutos inválidos: “${cells[2]}”`); else row.minutes = min;
    row.topic = cells.slice(3).join(' | ').trim();
    if (!row.topic) row.warnings.push('Sem assunto');
    if (row.date && (row.date < S.settings.startDate || row.date > S.settings.endDate)) row.warnings.push('Data fora do período do projeto');
    return row;
  }
  imp.parse = function (text) {
    const rows = [];
    const t = String(text || '').trim();
    if (!t) return { rows, format: 'vazio' };
    if (t[0] === '[' || t[0] === '{') {
      let j;
      try { j = JSON.parse(t); } catch (e) { return { rows: [{ line: 1, raw: t.slice(0, 80), errors: ['JSON inválido: ' + e.message], warnings: [] }], format: 'json' }; }
      const arr = Array.isArray(j) ? j : Array.isArray(j.activities) ? j.activities : Array.isArray(j.atividades) ? j.atividades : [];
      arr.forEach((o, i) => {
        const g = (...ks) => { for (const k of ks) if (o && o[k] != null) return o[k]; return ''; };
        rows.push(toRow(i + 1, JSON.stringify(o).slice(0, 100), [String(g('date', 'data')), String(g('id', 'subjectId', 'disciplina', 'subject')), String(g('minutes', 'minutos', 'min', 'duration')), String(g('topic', 'assunto', 'topico', 'tópico'))]));
      });
      return { rows, format: 'json' };
    }
    t.split(/\r?\n/).forEach((raw, i) => {
      let l = raw.trim();
      if (!l || /^```/.test(l) || /^[\s|:\-–—=_]+$/.test(l)) return;
      l = cleanLine(l);
      if (!l) return;
      const cells = splitCells(l);
      const first = u.norm(cells[0] || '');
      if (/^(data|date|dia)$/.test(first) && cells.length >= 3 && !u.parseDateBR(cells[0])) return; // cabeçalho
      rows.push(toRow(i + 1, raw.trim(), cells));
    });
    return { rows, format: 'texto' };
  };

  imp.analyze = function (text, mode, ignoreDup) {
    const { rows, format } = imp.parse(text);
    const valid = rows.filter((r) => !r.errors.length);
    const weeks = new Set(valid.map((r) => u.weekStart(r.date)));
    const hasSess = new Set(S.sessions.filter((s) => !s.deletedAt && s.activityId).map((s) => s.activityId));
    const inWeeks = (a) => weeks.has(u.weekStart(a.date));
    const existing = S.activities.filter((a) => !a.deletedAt);
    // Em "substituir", somem as atividades sem sessões das semanas afetadas.
    const toRemove = mode === 'replace' ? existing.filter((a) => inWeeks(a) && !hasSess.has(a.id)) : [];
    const removeIds = new Set(toRemove.map((a) => a.id));
    const kept = existing.filter((a) => !removeIds.has(a.id));
    const existKeys = new Set(kept.map((a) => keyOf(a.date, a.subjectId, Math.round(a.plannedSec / 60), a.topic)));
    const seen = new Set();
    rows.forEach((r) => {
      r.dup = null;
      if (r.errors.length) return;
      const k = keyOf(r.date, r.subjectId, r.minutes, r.topic);
      if (seen.has(k)) r.dup = 'text'; else if (existKeys.has(k)) r.dup = 'existing';
      seen.add(k);
    });
    const dups = valid.filter((r) => r.dup);
    const toAdd = valid.filter((r) => !(ignoreDup && r.dup));
    // totais
    const byDay = {}, bySub = {}, byGroup = {}, byWeek = {};
    toAdd.forEach((r) => {
      byDay[r.date] = (byDay[r.date] || 0) + r.minutes * 60;
      bySub[r.subjectId] = (bySub[r.subjectId] || 0) + r.minutes * 60;
      const g = calc.groupOf(r.subjectId); byGroup[g] = (byGroup[g] || 0) + r.minutes * 60;
    });
    weeks.forEach((w) => {
      const exist = kept.filter((a) => u.weekStart(a.date) === w && !['cancelled', 'postponed'].includes(a.statusOverride)).reduce((s, a) => s + a.plannedSec, 0);
      const add = toAdd.filter((r) => u.weekStart(r.date) === w).reduce((s, r) => s + r.minutes * 60, 0);
      byWeek[w] = { exist, add, goal: calc.weekGoal(w) };
    });
    return { rows, format, valid, errors: rows.filter((r) => r.errors.length), dups, toAdd, toRemove, preservedCount: mode === 'replace' ? existing.filter((a) => inWeeks(a) && hasSess.has(a.id)).length : 0, byDay, bySub, byGroup, byWeek, total: u.sum(toAdd, (r) => r.minutes * 60) };
  };

  imp.apply = async function (an) {
    const maxOrder = {};
    S.activities.forEach((a) => { if (!a.deletedAt) maxOrder[a.date] = Math.max(maxOrder[a.date] || 0, a.order || 0); });
    const batch = u.uid('imp_');
    const recs = an.toAdd.map((r) => ({ id: u.uid('act_'), date: r.date, subjectId: r.subjectId, plannedSec: r.minutes * 60, topic: r.topic, statusOverride: null, order: (maxOrder[r.date] = (maxOrder[r.date] || 0) + 1), source: 'import', importBatch: batch, deletedAt: null }));
    const removed = an.toRemove.map((a) => ({ ...a, deletedAt: u.now() }));
    await A.data.putBatch({ activities: recs.concat(removed) });
    return { added: recs.length, removed: removed.length };
  };

  /* ---------- Modal de importação ---------- */
  A.actions.importSchedule = () => {
    const m = ui.modal({
      title: 'Importar cronograma', size: 'xl', dismissible: true,
      body: `<div class="imp-grid"><div class="imp-in">
        <label class="field"><span>Cole aqui o cronograma recebido <em>(DATA | ID | MINUTOS | ASSUNTO, uma atividade por linha — também aceita CSV e JSON)</em></span>
        <textarea id="imp-text" rows="12" spellcheck="false" placeholder="${esc(TEMPLATE)}"></textarea></label>
        <div class="row-actions wrap"><button type="button" class="btn sm" id="imp-tpl">${u.icon('copy', 13)} Copiar modelo</button><button type="button" class="btn sm" id="imp-ids">${u.icon('list', 13)} IDs das disciplinas</button><label class="btn sm"><input type="file" id="imp-file" accept=".txt,.csv,.json,text/plain,text/csv,application/json" hidden>${u.icon('upload', 13)} Abrir arquivo</label></div>
        <fieldset class="field"><legend>Como importar</legend>
          <label class="opt"><input type="radio" name="imp-mode" value="append" checked><span><b>Acrescentar ao cronograma</b><br><span class="muted xs">Mantém tudo o que já existe e adiciona as novas atividades.</span></span></label>
          <label class="opt"><input type="radio" name="imp-mode" value="replace"><span><b>Substituir atividades planejadas das semanas</b><br><span class="muted xs">Remove (para a lixeira) atividades das semanas importadas que não têm sessões. As com sessões são preservadas.</span></span></label>
          <label class="check"><input type="checkbox" id="imp-dup" checked><span>Ignorar duplicatas (mesma data, disciplina, minutos e assunto)</span></label></fieldset></div>
        <div class="imp-out" id="imp-out" aria-live="polite"></div></div>`,
      footer: `<span class="muted xs" id="imp-msg"></span><span class="spacer"></span><button class="btn" data-modal-close>Cancelar</button><button class="btn primary" id="imp-go" disabled>Importar</button>`
    });
    const el = m.el, $ = (id) => el.querySelector('#' + id);
    let an = null;
    const run = () => {
      const mode = el.querySelector('input[name=imp-mode]:checked').value, ig = $('imp-dup').checked;
      an = imp.analyze($('imp-text').value, mode, ig);
      $('imp-out').innerHTML = previewHtml(an, mode);
      const go = $('imp-go');
      go.disabled = an.toAdd.length === 0 && an.toRemove.length === 0;
      go.textContent = an.toAdd.length ? `Importar ${an.toAdd.length} atividade(s)${an.errors.length ? ' válidas' : ''}` : mode === 'replace' && an.toRemove.length ? 'Aplicar substituição' : 'Importar';
    };
    const deb = u.debounce(run, 200);
    $('imp-text').addEventListener('input', deb);
    el.addEventListener('change', (e) => { if (e.target.id !== 'imp-file') run(); });
    $('imp-tpl').addEventListener('click', async () => { const ok = await u.copyText(TEMPLATE); ui.toast(ok ? 'Modelo copiado.' : 'Não foi possível copiar.', { type: ok ? 'ok' : 'err' }); });
    $('imp-ids').addEventListener('click', () => A.openIdReference());
    $('imp-file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; $('imp-text').value = await f.text(); run(); });
    $('imp-go').addEventListener('click', async () => {
      if (!an) return;
      const mode = el.querySelector('input[name=imp-mode]:checked').value;
      if (mode === 'replace' && an.toRemove.length) {
        const ok = await ui.confirm({ title: 'Substituir atividades?', message: `${an.toRemove.length} atividade(s) planejada(s) sem sessões serão movidas para a lixeira e ${an.toAdd.length} serão adicionadas. Sessões de estudo já registradas nunca são apagadas.`, confirmLabel: 'Substituir' });
        if (!ok) return;
      }
      $('imp-go').disabled = true;
      try {
        const r = await imp.apply(an);
        ui.toast(`Importação concluída: ${r.added} atividade(s) adicionada(s)${r.removed ? `, ${r.removed} substituída(s)` : ''}.`, { type: 'ok' });
        m.close();
        const first = an.toAdd.map((x) => x.date).sort()[0];
        if (first) location.hash = '#/cronograma/' + u.weekStart(first);
      } catch (e) { console.error(e); $('imp-msg').textContent = 'Erro ao importar: ' + e.message + ' — o texto foi mantido.'; $('imp-go').disabled = false; }
    });
    run();
  };

  function previewHtml(an, mode) {
    if (!an.rows.length) return `<div class="empty small"><strong>Prévia</strong><p>Cole o cronograma para ver o resumo, os totais por dia/disciplina/grupo e os erros por linha antes de importar.</p></div>`;
    const wk = Object.entries(an.byWeek).sort();
    const errs = an.errors;
    return `<div class="stats s4"><div class="stat"><span class="stat-l">Atividades a importar</span><span class="stat-v tnum">${an.toAdd.length}</span><span class="stat-s">de ${an.rows.length} linha(s)</span></div><div class="stat"><span class="stat-l">Total</span><span class="stat-v tnum">${fmtL(an.total)}</span></div>
      <div class="stat"><span class="stat-l">Duplicadas</span><span class="stat-v tnum ${an.dups.length ? 'warn-t' : ''}">${an.dups.length}</span><span class="stat-s">${an.dups.filter((d) => d.dup === 'existing').length} já existem</span></div><div class="stat"><span class="stat-l">Erros</span><span class="stat-v tnum ${errs.length ? 'neg' : ''}">${errs.length}</span></div></div>
      ${an.toRemove.length ? `<p class="banner warn">${u.icon('alert', 15)}<span>${an.toRemove.length} atividade(s) das semanas importadas serão substituídas${an.preservedCount ? `; ${an.preservedCount} com sessões serão preservadas` : ''}.</span></p>` : mode === 'replace' && an.preservedCount ? `<p class="hint">${an.preservedCount} atividade(s) com sessões vinculadas serão preservadas.</p>` : ''}
      ${errs.length ? `<h4>Erros por linha</h4><ul class="err-list">${errs.map((r) => `<li><b>Linha ${r.line}:</b> ${r.errors.map(esc).join('; ')}<code>${esc(r.raw.slice(0, 120))}</code></li>`).join('')}</ul>` : ''}
      ${an.dups.length ? `<h4>Duplicatas ${an.toAdd.length === an.valid.length ? '(serão importadas)' : '(ignoradas)'}</h4><ul class="err-list warn">${an.dups.slice(0, 12).map((r) => `<li><b>Linha ${r.line}:</b> ${r.dup === 'existing' ? 'já existe no cronograma' : 'repetida no texto'} — ${u.fmtDM(r.date)} ${esc(r.subjectId)} ${r.minutes}min</li>`).join('')}${an.dups.length > 12 ? `<li>… e mais ${an.dups.length - 12}</li>` : ''}</ul>` : ''}
      ${wk.length ? `<h4>Comparação com a meta semanal</h4><div class="tscroll"><table class="table compact"><thead><tr><th>Semana</th><th class="num">Já planejado</th><th class="num">A importar</th><th class="num">Total</th><th class="num">Meta</th><th class="num">Diferença</th></tr></thead><tbody>${wk.map(([w, x]) => { const keep = mode === 'replace' ? x.exist : x.exist; const tot = keep + x.add; return `<tr><td>${u.fmtDM(w)}–${u.fmtDM(u.addDays(w, 6))}</td><td class="num tnum">${fmtL(keep)}</td><td class="num tnum">${fmtL(x.add)}</td><td class="num tnum"><b>${fmtL(tot)}</b></td><td class="num tnum">${fmtL(x.goal)}</td><td class="num tnum ${tot === x.goal ? 'pos' : 'warn-t'}">${tot === x.goal ? 'igual' : u.fmtDurSigned(tot - x.goal)}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
      <h4>Total por dia</h4><div class="tscroll short"><table class="table compact"><tbody>${Object.entries(an.byDay).sort().map(([d, s]) => { const g = calc.dayGoal(d); return `<tr><td>${u.WEEKDAYS_SHORT[u.weekdayIdx(d)]} ${u.fmtDate(d)}</td><td class="num tnum">${fmtL(s)}</td><td class="num tnum muted">meta ${g ? fmtL(g) : '—'}</td></tr>`; }).join('') || '<tr><td class="muted">—</td></tr>'}</tbody></table></div>
      <div class="grid2 tight"><div><h4>Por disciplina</h4><ul class="plain tnum">${Object.entries(an.bySub).sort().map(([id, s]) => `<li>${esc(id)} · ${esc((S.maps.subjects.get(id) || {}).name || '')} — <b>${fmtL(s)}</b></li>`).join('') || '<li class="muted">—</li>'}</ul></div>
      <div><h4>Por grupo</h4><ul class="plain tnum">${Object.entries(an.byGroup).map(([g, s]) => `<li>${esc((C.GROUPS.find((x) => x.id === g) || {}).name || g)} — <b>${fmtL(s)}</b></li>`).join('') || '<li class="muted">—</li>'}</ul></div></div>
      ${an.rows.some((r) => r.warnings.length && !r.errors.length) ? `<p class="hint">Avisos: ${Array.from(new Set(an.rows.flatMap((r) => r.warnings))).map(esc).join(' · ')}.</p>` : ''}`;
  }

  /* ---------- Referência de IDs ---------- */
  A.openIdReference = function () {
    const lines = S.subjects.filter((s) => !s.archived).map((s) => `${s.id} — ${s.name} (${C.GROUPS.find((g) => g.id === s.group).short}; meta ${u.fmtDur(s.goalSec)}; prioridade ${s.priority})`);
    const text = 'IDs das disciplinas do projeto ANPD 2027 (use no formato YYYY-MM-DD | ID | MINUTOS | ASSUNTO):\n' + lines.join('\n');
    const m = ui.modal({
      title: 'IDs das disciplinas', size: 'lg',
      body: `<p class="muted">Use estes IDs ao pedir o cronograma ao professor. Copie a lista completa com o botão abaixo.</p><div class="tscroll tall"><table class="table compact"><thead><tr><th>ID</th><th>Disciplina</th><th>Grupo</th><th class="num">Meta</th><th>Prioridade</th></tr></thead><tbody>${S.subjects.filter((s) => !s.archived).map((s) => `<tr><td>${ui.subjectChip(s)}</td><td>${esc(s.name)}</td><td>${esc(C.GROUPS.find((g) => g.id === s.group).short)}</td><td class="num tnum">${u.fmtDur(s.goalSec)}</td><td>${esc(s.priority)}</td></tr>`).join('')}</tbody></table></div>`,
      footer: `<span class="spacer"></span><button class="btn" data-modal-close>Fechar</button><button class="btn primary" id="ids-copy">${u.icon('copy', 14)} Copiar lista</button>`
    });
    m.el.querySelector('#ids-copy').addEventListener('click', async () => { ui.toast((await u.copyText(text)) ? 'Lista de IDs copiada.' : 'Não foi possível copiar.', { type: 'ok' }); });
  };
  A.actions.idReference = () => A.openIdReference();

  /* ---------- Exportações CSV ---------- */
  const stamp = () => u.today();
  A.actions.exportSessionsCSV = () => {
    const rows = [['ID', 'Data', 'Início', 'Fim', 'Duração (s)', 'Duração (HH:MM:SS)', 'Disciplina ID', 'Disciplina', 'Grupo', 'Tipo', 'Assunto', 'Origem', 'Atividade ID', 'Pausas', 'Observações', 'Excluída']];
    S.sessions.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startTs || 0) - (b.startTs || 0))).forEach((s) => {
      const sub = S.maps.subjects.get(s.subjectId);
      rows.push([s.id, s.date, s.startTs ? u.fmtTime(s.startTs) : '', s.endTs ? u.fmtTime(s.endTs) : '', s.durationSec, u.fmtHMS(s.durationSec), s.subjectId, sub ? sub.name : '', sub ? sub.group : s.group || '', calc.activityType(s.type).label, s.topic || '', s.origin === 'manual' ? 'manual' : 'cronômetro', s.activityId || '', (s.pauses || []).length, s.notes || '', s.deletedAt ? 'sim' : '']);
    });
    u.download(`anpd-historico-${stamp()}.csv`, u.toCSV(rows), 'text/csv');
  };
  A.actions.exportSubjectsCSV = () => {
    const rows = [['ID', 'Disciplina', 'Grupo', 'Prioridade', 'Meta (h)', 'Realizado (h)', 'Restante (h)', 'Percentual (%)', 'Último estudo', 'Arquivada']];
    calc.subjectRows(true).forEach((r) => rows.push([r.sub.id, r.sub.name, r.sub.group, r.sub.priority, u.fmtNum(r.goal / 3600, 2), u.fmtNum(r.done / 3600, 2), u.fmtNum(r.remaining / 3600, 2), u.fmtNum(r.pct || 0, 2), r.last || '', r.sub.archived ? 'sim' : '']));
    u.download(`anpd-disciplinas-${stamp()}.csv`, u.toCSV(rows), 'text/csv');
  };
  A.actions.exportScheduleCSV = () => {
    const idx = calc.index(false);
    const rows = [['Data', 'ID', 'Minutos', 'Assunto', 'Status', 'Realizado (min)']];
    S.activities.filter((a) => !a.deletedAt).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.order || 0) - (b.order || 0))).forEach((a) => { const i = calc.activityInfo(a, idx); rows.push([a.date, a.subjectId, Math.round(a.plannedSec / 60), a.topic, calc.STATUS_LABEL[i.status], Math.round(i.actual / 60)]); });
    u.download(`anpd-cronograma-${stamp()}.csv`, u.toCSV(rows), 'text/csv');
  };

  /* ---------- Backup ---------- */
  A.doBackup = async function () {
    const obj = await A.data.buildBackup();
    u.download(`anpd-study-backup-${stamp()}.json`, JSON.stringify(obj, null, 2), 'application/json');
    await A.data.saveSettings({ lastBackupAt: u.now() });
    return obj;
  };
  A.actions.backupNow = async () => { await A.doBackup(); ui.toast('Backup exportado. Guarde o arquivo em um local seguro (nuvem pessoal ou pen drive).', { type: 'ok', timeout: 6000 }); };

  const STORES_BK = ['settings', 'subjects', 'phases', 'weeks', 'days', 'activities', 'sessions', 'batteries', 'essays'];
  const KEYP = { settings: 'key', days: 'date' };
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const num = (x) => typeof x === 'number' && Number.isFinite(x);
  const RULES = {
    subjects: (r) => typeof r.id === 'string' && typeof r.name === 'string' && C.GROUPS.some((g) => g.id === r.group) && num(r.goalSec) && Array.isArray(r.topics || []),
    sessions: (r) => typeof r.id === 'string' && typeof r.subjectId === 'string' && u.isValidDate(r.date) && num(r.durationSec) && r.durationSec >= 0 && (r.segments == null || Array.isArray(r.segments)),
    activities: (r) => typeof r.id === 'string' && u.isValidDate(r.date) && typeof r.subjectId === 'string' && num(r.plannedSec),
    days: (r) => u.isValidDate(r.date) && num(r.goalSec),
    weeks: (r) => typeof r.id === 'string' && u.isValidDate(r.start) && num(r.goalSec),
    phases: (r) => typeof r.id === 'string' && u.isValidDate(r.start) && u.isValidDate(r.end) && num(r.goalSec),
    batteries: (r) => typeof r.id === 'string' && u.isValidDate(r.date) && typeof r.subjectId === 'string',
    essays: (r) => typeof r.id === 'string' && u.isValidDate(r.date),
    settings: (r) => r.key === 'main' && u.isValidDate(r.startDate) && u.isValidDate(r.endDate) && num(r.globalGoalSec)
  };
  A.validateBackup = function (obj) {
    const errors = [];
    if (!isObj(obj)) return { ok: false, errors: ['O arquivo não contém um objeto JSON válido.'] };
    if (obj.format !== C.BACKUP_FORMAT) errors.push('Formato não reconhecido (esperado “' + C.BACKUP_FORMAT + '”).');
    if (!num(obj.formatVersion)) errors.push('Versão do formato ausente.');
    else if (obj.formatVersion > C.BACKUP_FORMAT_VERSION) errors.push(`Backup de uma versão mais nova (${obj.formatVersion}). Atualize o aplicativo antes de restaurar.`);
    if (!isObj(obj.data)) errors.push('Seção “data” ausente.');
    const counts = {};
    if (isObj(obj.data)) {
      for (const st of STORES_BK) {
        const arr = obj.data[st];
        if (!Array.isArray(arr)) { errors.push(`“${st}” ausente ou inválido.`); continue; }
        counts[st] = arr.length;
        let bad = 0;
        arr.forEach((r, i) => { if (!isObj(r) || !RULES[st](r)) { if (bad++ < 3) errors.push(`${st}[${i}] inválido${isObj(r) && r.id ? ' (' + String(r.id).slice(0, 30) + ')' : ''}.`); } });
        if (bad > 3) errors.push(`… ${bad - 3} outro(s) registro(s) inválido(s) em “${st}”.`);
      }
      const a = obj.data.activeSession;
      if (a != null && !(isObj(a) && typeof a.id === 'string' && typeof a.subjectId === 'string' && Array.isArray(a.segments) && num(a.startTs))) errors.push('Sessão ativa inválida.');
      if (!(obj.data.settings || []).some((x) => x.key === 'main')) errors.push('Configurações principais ausentes.');
      const nb = obj.data.notebook;
      if (nb != null && !(isObj(nb) && nb.key === 'notebook' && isObj(nb.items))) errors.push('Caderno de erros inválido no backup.');
      else if (nb) counts.cadernoDeErros = Object.keys(nb.items).length;
    }
    if (errors.length) return { ok: false, errors };
    const sess = obj.data.sessions.filter((s) => !s.deletedAt);
    const dates = sess.map((s) => s.date).sort();
    const dupIds = {}; STORES_BK.forEach((st) => { if (st === 'settings') return; const kp = KEYP[st] || 'id'; dupIds[st] = obj.data[st].filter((r) => S.maps[st].has(r[kp])).length; });
    const looksDup = sess.filter((s) => S.sessions.some((l) => !l.deletedAt && l.id !== s.id && l.subjectId === s.subjectId && l.durationSec === s.durationSec && (l.startTs || l.date) === (s.startTs || s.date))).length;
    return { ok: true, errors, counts, summary: { exportedAt: obj.exportedAt, sessions: sess.length, totalSec: u.sum(sess, (s) => s.durationSec), from: dates[0], to: dates[dates.length - 1], hasActive: !!obj.data.activeSession, dupIds, looksDup } };
  };

  function adaptActive(a) {
    if (!a) return null;
    const rec = JSON.parse(JSON.stringify(a));
    if (rec.state === 'running' && rec.lastResumeTs != null) { // não retomar contando tempo "fantasma"
      const end = Math.max(rec.lastResumeTs, rec.checkpointTs || rec.lastResumeTs);
      rec.segments = (rec.segments || []).concat({ s: rec.lastResumeTs, e: end });
      rec.state = 'paused'; rec.lastResumeTs = null; rec.pauseStartTs = u.now();
    }
    rec.key = 'activeSession';
    return rec;
  }

  A.restoreBackup = async function (obj, mode) {
    const data = JSON.parse(JSON.stringify(obj.data));
    await A.data.snapshot(mode === 'replace' ? 'antes-restauracao-substituir' : 'antes-restauracao-mesclar');
    const names = STORES_BK.concat('meta');
    const stats = { added: 0, updated: 0, kept: 0 };
    await A.data.tx(names, 'readwrite', async (t) => {
      const R = A.idbReq, meta = t.objectStore('meta');
      for (const st of STORES_BK) {
        const store = t.objectStore(st), kp = KEYP[st] || 'id';
        if (mode === 'replace') { await R(store.clear()); for (const rec of data[st]) { await R(store.put(rec)); stats.added++; } }
        else {
          const local = new Map((await R(store.getAll())).map((x) => [x[kp], x]));
          for (const rec of data[st]) {
            const cur = local.get(rec[kp]);
            if (!cur) { await R(store.put(rec)); stats.added++; }
            else if ((rec.updatedAt || 0) > (cur.updatedAt || 0)) {
              await R(store.put(st === 'settings' ? { ...rec, lastBackupAt: cur.lastBackupAt || rec.lastBackupAt } : rec)); stats.updated++;
            } else stats.kept++;
          }
        }
      }
      const curActive = await R(meta.get('activeSession'));
      if (mode === 'replace') { await R(meta.delete('activeSession')); const a = adaptActive(data.activeSession); if (a) await R(meta.put(a)); }
      else if (!curActive && data.activeSession) { const a = adaptActive(data.activeSession); if (a) await R(meta.put(a)); }
      // Caderno de erros: backup antigo (sem caderno) NUNCA apaga o caderno atual; mesclar une por ocorrência.
      if (data.notebook && A.notebook) {
        const curNb = await R(meta.get('notebook'));
        await R(meta.put(mode === 'replace' || !curNb ? data.notebook : A.notebook.merge(curNb, data.notebook)));
      }
      await R(meta.put({ key: 'seeded', at: u.now(), schema: C.DB_VERSION, note: 'restaurado' }));
    });
    if (mode === 'replace' && data.preferences && typeof data.preferences === 'object') {
      Object.entries(data.preferences).forEach(([k, v]) => { if (/^anpd\.(theme|sidebar|subjView)$/.test(k) && typeof v === 'string') { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } });
    }
    await A.data.load();
    A.emit('change', {}); A.broadcast();
    A.emit('themeReload');
    return stats;
  };

  A.openRestore = async function (file) {
    let text;
    try { text = await file.text(); } catch (e) { ui.toast('Não foi possível ler o arquivo.', { type: 'err' }); return; }
    let obj;
    try { obj = JSON.parse(text); } catch (e) { ui.toast('O arquivo não é um JSON válido. Nada foi alterado.', { type: 'err' }); return; }
    A.openRestoreObject(obj, file.name);
  };
  A.openRestoreObject = function (obj, name) {
    const v = A.validateBackup(obj);
    if (!v.ok) {
      ui.modal({ title: 'Backup inválido — nada foi alterado', size: 'md', body: `<p>O arquivo${name ? ' <b>' + esc(name) + '</b>' : ''} não passou na validação:</p><ul class="err-list">${v.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`, footer: '<span class="spacer"></span><button class="btn" data-modal-close>Fechar</button>' });
      return;
    }
    const s = v.summary, dupTotal = Object.values(s.dupIds).reduce((a, b) => a + b, 0);
    ui.formModal({
      title: 'Restaurar backup', size: 'lg', submitLabel: 'Restaurar', danger: false,
      body: `<div class="stats s4"><div class="stat"><span class="stat-l">Exportado em</span><span class="stat-v">${s.exportedAt ? u.fmtDate(u.dateOf(Date.parse(s.exportedAt))) : '—'}</span></div><div class="stat"><span class="stat-l">Sessões</span><span class="stat-v tnum">${s.sessions}</span><span class="stat-s">${s.from ? u.fmtDate(s.from) + ' a ' + u.fmtDate(s.to) : 'sem sessões'}</span></div><div class="stat"><span class="stat-l">Total estudado</span><span class="stat-v tnum">${fmtL(s.totalSec)}</span></div><div class="stat"><span class="stat-l">Cronômetro ativo</span><span class="stat-v">${s.hasActive ? 'Sim' : 'Não'}</span></div></div>
        <p class="muted xs">Registros: ${Object.entries(v.counts).map(([k, n]) => `${k} ${n}`).join(' · ')}</p>
        <p class="${dupTotal || s.looksDup ? 'banner warn' : 'hint'}">${dupTotal ? `${dupTotal} registro(s) do backup já existem neste navegador (mesmo ID). ` : 'Nenhum ID repetido neste navegador. '}${s.looksDup ? `${s.looksDup} sessão(ões) parecem duplicadas (mesma disciplina, horário e duração, com IDs diferentes).` : ''}</p>
        <fieldset class="field"><legend>Como restaurar</legend>
          <label class="opt"><input type="radio" name="mode" value="merge" checked><span><b>Mesclar por ID</b><br><span class="muted xs">Adiciona o que não existe e atualiza apenas registros mais recentes que os locais. Nada é apagado.</span></span></label>
          <label class="opt"><input type="radio" name="mode" value="replace"><span><b>Substituir todos os registros</b><br><span class="muted xs">Apaga os dados atuais deste navegador e usa somente o backup. Uma cópia de segurança local é criada antes.</span></span></label></fieldset>`,
      onSubmit: async (fd) => {
        const mode = fd.get('mode');
        if (mode === 'replace') {
          const ok = await ui.confirm({ title: 'Substituir todos os dados?', message: 'Os dados atuais deste navegador serão substituídos pelo conteúdo do backup. Uma cópia de segurança local será criada antes (Configurações → cópias de recuperação).', confirmLabel: 'Substituir tudo', danger: true });
          if (!ok) return ' ';
        }
        const st = await A.restoreBackup(obj, mode);
        ui.toast(`Backup restaurado: ${st.added} novo(s), ${st.updated} atualizado(s), ${st.kept} mantido(s).`, { type: 'ok', timeout: 7000 });
        return undefined;
      }
    });
  };
  A.actions.restoreFile = (el) => { const f = el.files[0]; el.value = ''; if (f) A.openRestore(f); };
})();
