/* Configurações: projeto, metas, fases, preferências, tipos de atividade, backup e dados. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, C = A.config, esc = u.esc;
  A.views = A.views || {};
  const fmtL = (s) => u.fmtDur(s, { space: true });
  const hrs = (sec) => String(Math.round((sec / 3600) * 100) / 100);

  function checks() {
    const st = S.settings, subs = calc.activeSubjects();
    const subSum = u.sum(subs, (s) => s.goalSec), groups = calc.groupStats();
    const phSum = u.sum(S.phases, (p) => p.goalSec);
    // metas com exceção datada de um plano (ex.: Semana 02) entram na soma pelo valor anterior; a diferença é informada
    const exDelta = (rec) => (rec && rec.goalException && typeof rec.goalException.prevGoalSec === 'number' ? rec.goalSec - rec.goalException.prevGoalSec : 0);
    const dayEx = u.sum(S.days, exDelta), weekEx = u.sum(S.weeks, exDelta);
    const exNote = (x) => (x ? ` · fora a exceção datada de ${u.fmtDurSigned(x)}` : '');
    const daySum = u.sum(S.days, (d) => d.goalSec) - dayEx;
    const projDays = u.diffDays(st.startDate, st.endDate) + 1;
    const ws = S.weeks, wsum = u.sum(ws, (w) => w.goalSec) - weekEx;
    const w1 = S.maps.weeks.get(st.startDate), last = ws[ws.length - 1];
    const week1Plan = u.sum(S.activities.filter((a) => !a.deletedAt && w1 && a.date >= w1.start && a.date <= w1.end && !['cancelled', 'postponed'].includes(a.statusOverride)), (a) => a.plannedSec);
    const row = (ok, label, detail) => ({ ok, label, detail });
    return [
      row(subs.length === 26, 'Quantidade de disciplinas ativas', `${subs.length} (esperado no plano original: 26)`),
      row(subSum === st.globalGoalSec, 'Soma das metas das disciplinas = meta global', `${fmtL(subSum)} × ${fmtL(st.globalGoalSec)}${subSum !== st.globalGoalSec ? ' · diferença ' + u.fmtDurSigned(subSum - st.globalGoalSec) : ''}`),
      row(u.sum(groups, (g) => g.goal) === st.globalGoalSec, 'Soma dos quatro grupos = meta global', groups.map((g) => `${g.id} ${fmtL(g.goal)}`).join(' · ')),
      row(phSum === st.globalGoalSec && S.phases.length === 4, 'Soma das fases = meta global', `${S.phases.length} fases · ${fmtL(phSum)}`),
      row(daySum === st.globalGoalSec, 'Soma das metas diárias = meta global', `${Math.round(daySum / 60)} min (${fmtL(daySum)})${exNote(dayEx)}`),
      row(S.days.length === projDays, 'Dias de estudo no calendário', `${S.days.length} dias (período de ${projDays} dias)`),
      row(wsum === st.globalGoalSec, 'Soma das metas semanais = meta global', `${ws.length} semanas · ${fmtL(wsum)}${exNote(weekEx)}`),
      row(!!w1 && w1.goalSec === 42 * 3600, 'Primeira semana = 42h', w1 ? fmtL(w1.goalSec) : '—'),
      row(!!last && last.goalSec === 28 * 3600, 'Última semana = 28h', last ? fmtL(last.goalSec) : '—'),
      row(week1Plan === (w1 ? w1.goalSec : -1), 'Atividades da primeira semana somam a meta semanal', fmtL(week1Plan))
    ];
  }
  A.settingsChecks = checks;

  function secForm(id, title, desc, inner, submit = 'Salvar') {
    return `<section class="card set-sec" id="${id}"><header class="card-h"><div><h3>${title}</h3>${desc ? `<p class="muted xs">${desc}</p>` : ''}</div></header><form data-submit="${id}Save" novalidate>${inner}<div class="form-error" role="alert"></div><div class="row-actions pad"><button class="btn primary" type="submit">${submit}</button></div></form></section>`;
  }

  A.views.settings = {
    title: 'Configurações',
    render() {
      const st = S.settings, rows = checks();
      const bad = rows.filter((r) => !r.ok).length;
      const subs = S.subjects.filter((s) => !s.archived);
      const theme = document.documentElement.dataset.theme;
      return `<div class="page-head"><div><h1>Configurações</h1><p class="muted">Tudo é salvo localmente neste navegador. Nada é enviado a servidores.</p></div></div>
      <div class="set-grid">
      ${secForm('setProject', 'Projeto e estudante', 'O nome da estudante fica apenas neste navegador (não está no código publicado).', `
        <div class="row2"><label class="field"><span>Nome da estudante</span><input name="studentName" value="${esc(st.studentName)}" placeholder="Opcional"></label><label class="field"><span>Nome do projeto</span><input name="projectName" value="${esc(st.projectName)}" required></label></div>
        <div class="row2"><label class="field"><span>Cargo</span><input name="role" value="${esc(st.role)}"></label><label class="field"><span>Especialidade</span><input name="specialty" value="${esc(st.specialty)}"></label></div>
        <div class="row3"><label class="field"><span>Data inicial</span><input type="date" name="startDate" value="${st.startDate}" required></label><label class="field"><span>Último dia de estudos</span><input type="date" name="endDate" value="${st.endDate}" required></label><label class="field"><span>Data da prova</span><input type="date" name="examDate" value="${st.examDate}" required></label></div>
        <div class="row3"><label class="field"><span>Meta global (horas)</span><input type="number" name="goalH" min="1" step="0.5" value="${hrs(st.globalGoalSec)}" required></label><label class="field"><span>Meta semanal padrão (horas)</span><input type="number" name="weekH" min="0" step="0.5" value="${hrs(st.weeklyGoalSec)}"></label><label class="field"><span>Meta diária padrão (horas)</span><input type="number" name="dayH" min="0" step="0.25" value="${hrs(st.dailyGoalSec)}"></label></div>
        <p class="hint">Metas padrão são usadas para novos dias/semanas. As metas de cada dia e semana são editadas no Cronograma. Alterar as datas completa os dias que faltam, sem apagar nenhum registro.</p>`)}

      <section class="card set-sec" id="setChecks"><header class="card-h"><div><h3>Validação do planejamento</h3><p class="muted xs">${bad ? `${bad} item(ns) divergente(s) — exibidos como aviso, sem redistribuição automática.` : 'Todas as verificações conferem.'}</p></div></header>
        <ul class="checks">${rows.map((r) => `<li class="${r.ok ? 'ok' : 'bad'}">${u.icon(r.ok ? 'check' : 'alert', 15)}<span><b>${esc(r.label)}</b><em>${esc(r.detail)}</em></span></li>`).join('')}</ul></section>

      ${secForm('setGoals', 'Metas individuais das disciplinas', 'Em horas. A soma é comparada à meta global; nada é redistribuído sem sua autorização.', `
        <div class="tscroll tall"><table class="table compact"><thead><tr><th>ID</th><th>Disciplina</th><th>Grupo</th><th class="num">Meta (h)</th></tr></thead><tbody>${subs.map((s) => `<tr><td>${ui.subjectChip(s)}</td><td>${esc(s.name)}</td><td>${esc(s.group)}</td><td class="num"><input class="mini-in" type="number" step="0.25" min="0" name="g_${s.id}" value="${hrs(s.goalSec)}" data-input="goalsSum" aria-label="Meta de ${esc(s.name)}"></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3"><b>Soma</b></td><td class="num"><b id="goals-sum">${hrs(u.sum(subs, (s) => s.goalSec))}</b> h <span class="muted xs" id="goals-diff"></span></td></tr></tfoot></table></div>
        <label class="check"><input type="checkbox" name="syncGlobal"><span>Definir também a meta global como a soma das disciplinas</span></label>`, 'Salvar metas')}

      ${secForm('setPhases', 'Fases da preparação', 'Datas e metas por grupo (horas). A meta da fase é a soma dos grupos.', `
        <div class="tscroll"><table class="table compact"><thead><tr><th>Fase</th><th>Início</th><th>Fim</th>${C.GROUPS.map((g) => `<th class="num">${g.id} (h)</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>${S.phases.map((p) => `<tr><td><input class="mini-in wide" name="n_${p.id}" value="${esc(p.name)}" aria-label="Nome da fase ${p.number}"></td><td><input type="date" class="mini-in" name="s_${p.id}" value="${p.start}"></td><td><input type="date" class="mini-in" name="e_${p.id}" value="${p.end}"></td>${C.GROUPS.map((g) => `<td class="num"><input class="mini-in" type="number" step="0.5" min="0" name="h_${p.id}_${g.id}" value="${hrs((p.groups || {})[g.id] || 0)}"></td>`).join('')}<td class="num tnum">${hrs(p.goalSec)}h</td></tr>`).join('')}</tbody></table></div>`, 'Salvar fases')}

      ${secForm('setPrefs', 'Preferências, cronômetro e ritmo', '', `
        <div class="row3"><div class="field"><span>Tema</span><div class="seg"><label><input type="radio" name="theme" value="dark" ${theme === 'dark' ? 'checked' : ''} data-change="setThemeRadio"><span>${u.icon('moon', 14)} Escuro</span></label><label><input type="radio" name="theme" value="light" ${theme === 'light' ? 'checked' : ''} data-change="setThemeRadio"><span>${u.icon('sun', 14)} Claro</span></label></div></div>
        <label class="field"><span>Modo padrão do cronômetro</span><select name="timerDefaultMode"><option value="up" ${st.timerDefaultMode === 'up' ? 'selected' : ''}>Crescente</option><option value="down" ${st.timerDefaultMode === 'down' ? 'selected' : ''}>Contagem regressiva</option></select></label>
        <label class="field"><span>Duração padrão da contagem (min)</span><input type="number" name="timerDefaultMinutes" min="1" max="600" value="${st.timerDefaultMinutes}"></label></div>
        <div class="row3"><label class="field"><span>Tipo de atividade padrão</span><select name="timerDefaultType">${ui.typeOptions(st.timerDefaultType)}</select></label>
        <label class="field"><span>Alerta de recuperação após (minutos sem atividade)</span><input type="number" name="recoveryMin" min="1" max="120" value="${Math.round(st.recoveryGapSec / 60)}"></label>
        <div class="field"><span>Opções</span><label class="check"><input type="checkbox" name="soundOnFinish" ${st.soundOnFinish ? 'checked' : ''}><span>Som ao concluir sessão / duração planejada</span></label><label class="check"><input type="checkbox" name="backupReminder" ${st.backupReminder ? 'checked' : ''}><span>Lembrete semanal de backup</span></label></div></div>
        <div class="row2"><label class="field"><span>Indicador de ritmo — tolerância (horas, ±)</span><input type="number" name="tolH" min="0" step="0.25" value="${hrs(st.paceToleranceSec)}"></label><label class="field"><span>Atrasada quando o déficit passa de (horas)</span><input type="number" name="lateH" min="0" step="0.25" value="${hrs(st.paceLateSec)}"></label></div>
        <p class="hint">Adiantada: saldo acima da tolerância · Dentro do planejamento: dentro de ±tolerância · Atenção: déficit até o limite · Atrasada: déficit acima do limite.</p>`)}

      ${secForm('setTypes', 'Tipos de atividade', 'Renomeie, oculte ou adicione. Tipos usados em sessões antigas continuam válidos.', `
        <ul class="type-list">${(st.activityTypes || []).map((t, i) => `<li><input name="tl_${i}" value="${esc(t.label)}" aria-label="Nome do tipo ${i + 1}"><select name="tb_${i}" aria-label="Categoria">${C.BUCKETS.map((b) => `<option value="${b.id}" ${t.bucket === b.id ? 'selected' : ''}>${b.label}</option>`).join('')}</select><label class="check"><input type="checkbox" name="th_${i}" ${t.hidden ? 'checked' : ''}><span>Oculto</span></label></li>`).join('')}</ul>
        <label class="field"><span>Novo tipo <em>(opcional)</em></span><input name="newType" placeholder="Ex.: Mapa mental"></label>`, 'Salvar tipos')}

      <section class="card set-sec" id="setPlan"><header class="card-h"><div><h3>Plano da Semana 02 (28/12 a 03/01)</h3><p class="muted xs">Opcional. Mostra a prévia e só grava depois de um backup completo validado. Nunca é aplicado sozinho.</p></div></header>
        <div class="row-actions wrap"><button class="btn" data-action="planOpen">${u.icon('calendar', 15)} Prévia e aplicar semana 02</button><button class="btn" data-action="recalOpen">${u.icon('calendar', 15)} Recalibrar 30/12–03/01</button></div></section>

      <section class="card set-sec" id="setData"><header class="card-h"><div><h3>Backup e dados</h3><p class="muted xs">Seus registros ficam apenas neste navegador, associados a esta origem (endereço). Limpar os dados do navegador apaga tudo — faça backups regulares.</p></div></header>
        <div class="stats s4"><div class="stat"><span class="stat-l">Último backup</span><span class="stat-v">${st.lastBackupAt ? u.fmtDate(u.dateOf(st.lastBackupAt)) + ' ' + u.fmtTime(st.lastBackupAt) : 'Nunca'}</span></div><div class="stat"><span class="stat-l">Sessões</span><span class="stat-v tnum">${S.sessions.filter((s) => !s.deletedAt).length}</span></div><div class="stat"><span class="stat-l">Registros</span><span class="stat-v tnum">${S.sessions.length + S.activities.length + S.batteries.length + S.essays.length + S.subjects.length}</span></div><div class="stat"><span class="stat-l">Armazenamento</span><span class="stat-v" id="storage-info">…</span></div></div>
        <div class="row-actions wrap pad"><button class="btn primary lg" data-action="backupNow">${u.icon('download', 16)} Fazer backup (JSON)</button><label class="btn lg">${u.icon('upload', 16)} Restaurar backup<input type="file" accept=".json,application/json" hidden data-change="restoreFile"></label>
          <button class="btn" data-action="exportSessionsCSV">${u.icon('download', 15)} CSV do histórico</button><button class="btn" data-action="exportSubjectsCSV">${u.icon('download', 15)} CSV das disciplinas</button><button class="btn" data-action="exportScheduleCSV">${u.icon('download', 15)} CSV do cronograma</button></div>
        <p class="note xs" id="persist-info"></p>
        <h4 class="sub-h">Cópias locais de recuperação</h4><div id="snap-list" class="muted xs">Carregando…</div>
        <details class="adv"><summary>${u.icon('alert', 14)} Configurações avançadas</summary><div class="adv-in"><p class="muted">Apaga todas as sessões, cronogramas importados, resultados e preferências deste navegador e restaura a configuração inicial. Faça um backup antes.</p><button class="btn danger" data-action="wipeAll">${u.icon('trash', 15)} Apagar todos os dados</button></div></details></section>

      <section class="card set-sec"><header class="card-h"><h3>Sobre</h3></header><p class="muted">ANPD 2027 — Study Dashboard · versão <b>${C.APP_VERSION}</b> · banco local <code>${C.DB_NAME}</code>. Sem login, sem telemetria e sem serviços externos.</p></section>
      </div>`;
    },
    after() {
      A.actions.goalsSum({ form: document.getElementById('setGoals').querySelector('form') });
      const si = document.getElementById('storage-info'), pi = document.getElementById('persist-info');
      if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((e) => { if (si) si.textContent = `${(e.usage / 1048576).toFixed(1).replace('.', ',')} MB usados`; }).catch(() => { if (si) si.textContent = 'indisponível'; });
      else if (si) si.textContent = 'indisponível';
      if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then((p) => { if (pi) pi.textContent = p ? 'Armazenamento persistente concedido pelo navegador (menos risco de limpeza automática).' : 'O navegador ainda não marcou este armazenamento como persistente; ele pode ser limpo em situações de pouco espaço. O backup JSON é a proteção real.'; });
      A.listSnapshots();
    }
  };

  A.listSnapshots = async function () {
    const box = document.getElementById('snap-list'); if (!box) return;
    const snaps = await A.data.listSnapshots();
    box.innerHTML = snaps.length ? `<ul class="plain">${snaps.map((s) => `<li>${u.fmtDate(u.dateOf(s.createdAt))} ${u.fmtTime(s.createdAt)} · ${esc(s.reason)} · ${(s.size / 1024).toFixed(0)} KB <button class="btn sm" data-action="snapDownload" data-id="${s.id}">Baixar</button> <button class="btn sm" data-action="snapRestore" data-id="${s.id}">Restaurar…</button></li>`).join('')}</ul>` : 'Nenhuma cópia ainda. Elas são criadas automaticamente uma vez por dia e antes de restaurações.';
  };
  A.actions.snapDownload = async (el) => { const s = (await A.data.listSnapshots()).find((x) => x.id === el.dataset.id); if (s) u.download(`anpd-recuperacao-${u.dateOf(s.createdAt)}.json`, s.json, 'application/json'); };
  A.actions.snapRestore = async (el) => { const s = (await A.data.listSnapshots()).find((x) => x.id === el.dataset.id); if (s) A.openRestoreObject(JSON.parse(s.json), 'cópia de ' + u.fmtDate(u.dateOf(s.createdAt))); };

  A.actions.goalsSum = (el) => {
    const f = el.form || el; if (!f || !f.elements) return;
    let sum = 0; S.subjects.filter((s) => !s.archived).forEach((s) => { sum += Math.round((Number(f.elements['g_' + s.id].value) || 0) * 3600); });
    const sumEl = document.getElementById('goals-sum'), dEl = document.getElementById('goals-diff');
    if (sumEl) sumEl.textContent = hrs(sum);
    const diff = sum - S.settings.globalGoalSec;
    if (dEl) dEl.textContent = diff ? `(${u.fmtDurSigned(diff)} em relação à meta global)` : '(igual à meta global)';
  };

  const err = (f, msg) => { const e = f.querySelector('.form-error'); e.textContent = msg; e.classList.toggle('on', !!msg); return !msg; };
  const ok = (m) => ui.toast(m, { type: 'ok' });

  A.actions.setProjectSave = async (f) => {
    const g = (k) => f.elements[k].value;
    const start = g('startDate'), end = g('endDate'), exam = g('examDate');
    if (![start, end, exam].every(u.isValidDate)) return err(f, 'Informe datas válidas.');
    if (start > end) return err(f, 'A data inicial deve ser anterior ao último dia de estudos.');
    if (exam <= end) return err(f, 'A data da prova deve ser posterior ao último dia de estudos.');
    const goal = Math.round(Number(g('goalH')) * 3600);
    if (!(goal > 0)) return err(f, 'Meta global inválida.');
    err(f, '');
    const patch = { studentName: g('studentName').trim(), projectName: g('projectName').trim() || 'ANPD 2027', role: g('role').trim(), specialty: g('specialty').trim(), startDate: start, endDate: end, examDate: exam, globalGoalSec: goal, weeklyGoalSec: Math.round(Number(g('weekH')) * 3600), dailyGoalSec: Math.round(Number(g('dayH')) * 3600) };
    const missing = u.range(start, end).filter((d) => !S.maps.days.has(d)).map((d) => ({ date: d, goalSec: patch.dailyGoalSec }));
    await A.data.saveSettings(patch);
    if (missing.length) await A.data.putMany('days', missing);
    ok('Configurações do projeto salvas' + (missing.length ? ` · ${missing.length} dia(s) adicionados com a meta diária padrão.` : '.'));
  };
  A.actions.setGoalsSave = async (f) => {
    const recs = S.subjects.filter((s) => !s.archived).map((s) => ({ ...s, goalSec: Math.round((Number(f.elements['g_' + s.id].value) || 0) * 3600) }));
    if (recs.some((r) => r.goalSec < 0)) return err(f, 'Metas não podem ser negativas.');
    err(f, '');
    await A.data.putMany('subjects', recs);
    if (f.elements.syncGlobal.checked) await A.data.saveSettings({ globalGoalSec: u.sum(recs, (r) => r.goalSec) });
    ok('Metas das disciplinas salvas.');
  };
  A.actions.setPhasesSave = async (f) => {
    const recs = [];
    for (const p of S.phases) {
      const s = f.elements['s_' + p.id].value, e = f.elements['e_' + p.id].value;
      if (!u.isValidDate(s) || !u.isValidDate(e) || s > e) return err(f, `Datas inválidas na fase ${p.number}.`);
      const groups = Object.fromEntries(C.GROUPS.map((g) => [g.id, Math.round((Number(f.elements[`h_${p.id}_${g.id}`].value) || 0) * 3600)]));
      recs.push({ ...p, name: f.elements['n_' + p.id].value.trim() || p.name, start: s, end: e, groups, goalSec: u.sum(Object.values(groups), (x) => x) });
    }
    err(f, '');
    await A.data.putMany('phases', recs);
    ok('Fases salvas.');
  };
  A.actions.setPrefsSave = async (f) => {
    const g = (k) => f.elements[k];
    const patch = {
      timerDefaultMode: g('timerDefaultMode').value, timerDefaultMinutes: Math.max(1, Math.round(Number(g('timerDefaultMinutes').value) || 50)), timerDefaultType: g('timerDefaultType').value,
      recoveryGapSec: Math.max(60, Math.round((Number(g('recoveryMin').value) || 2) * 60)), soundOnFinish: g('soundOnFinish').checked, backupReminder: g('backupReminder').checked,
      paceToleranceSec: Math.round((Number(g('tolH').value) || 0) * 3600), paceLateSec: Math.round((Number(g('lateH').value) || 0) * 3600)
    };
    if (patch.paceLateSec < patch.paceToleranceSec) return err(f, 'O limite de “atrasada” deve ser maior ou igual à tolerância.');
    err(f, '');
    await A.data.saveSettings(patch);
    ok('Preferências salvas.');
  };
  A.actions.setTypesSave = async (f) => {
    const types = (S.settings.activityTypes || []).map((t, i) => ({ ...t, label: f.elements['tl_' + i].value.trim() || t.label, bucket: f.elements['tb_' + i].value, hidden: f.elements['th_' + i].checked }));
    const nt = f.elements.newType.value.trim();
    if (nt) { let id = 'custom_' + u.norm(nt).replace(/[^a-z0-9]+/g, '_'); while (types.some((t) => t.id === id)) id += '_'; types.push({ id, label: nt, bucket: 'outros', hidden: false }); }
    if (types.every((t) => t.hidden)) return err(f, 'Mantenha ao menos um tipo visível.');
    err(f, '');
    await A.data.saveSettings({ activityTypes: types });
    ok('Tipos de atividade salvos.');
  };
  A.actions.wipeAll = async () => {
    if (S.active) { ui.toast('Finalize ou cancele o cronômetro ativo antes de apagar os dados.', { type: 'err' }); return; }
    const okc = await ui.confirmTyped({ title: 'Apagar todos os dados?', word: 'APAGAR', message: '<p>Esta ação remove <b>todas</b> as sessões, atividades, resultados e preferências deste navegador e restaura a configuração inicial. Uma cópia de recuperação será guardada antes, mas ela também fica neste navegador — faça um backup JSON se quiser preservar algo.</p>' });
    if (!okc) return;
    await A.data.snapshot('antes-apagar-tudo');
    await A.data.clearAll();
    ui.toast('Dados apagados. Configuração inicial restaurada.', { type: 'info' });
  };
})();
