/* Interface do cronômetro: início de estudo, tela do cronômetro, mini-cronômetro, modo foco, finalização e recuperação. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, T = A.timer, ui = A.ui, C = A.config, esc = u.esc;
  const TU = (A.timerUI = {});
  A.views = A.views || {};

  const QUICK = [15, 25, 30, 45, 50, 60, 90, 120];

  /* ---------- Heurísticas de preenchimento ---------- */
  A.guessType = function (subjectId) {
    const last = S.sessions.filter((s) => !s.deletedAt && s.subjectId === subjectId).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (last && last.type) return last.type;
    const sub = S.maps.subjects.get(subjectId);
    if (sub && sub.group === 'DI') return 'discursiva';
    if (subjectId === 'SI01') return 'simulado';
    if (subjectId === 'SI02') return 'correcao';
    return S.settings.timerDefaultType || 'teoria';
  };

  /* ---------- Formulário de início ---------- */
  function startFields(p = {}) {
    const mode = p.mode || S.settings.timerDefaultMode || 'up';
    const mins = p.plannedSec ? Math.round(p.plannedSec / 60) : S.settings.timerDefaultMinutes || 50;
    const quick = QUICK.includes(mins) ? mins : 'custom';
    return `<div class="startform" data-mode="${mode}">
      <label class="field"><span>Disciplina</span><select name="subjectId" id="sf-subject" data-change="sfSubject" required>${ui.subjectOptions(p.subjectId)}</select></label>
      <div class="row2">
        <label class="field"><span>Tipo de atividade</span><select name="type" id="sf-type">${ui.typeOptions(p.type || A.guessType(p.subjectId || (S.subjects[0] || {}).id))}</select></label>
        <label class="field"><span>Assunto <em>(opcional)</em></span><input name="topic" id="sf-topic" list="sf-topics" value="${esc(p.topic || '')}" placeholder="Escolha ou digite"><datalist id="sf-topics">${ui.topicList(p.subjectId)}</datalist></label>
      </div>
      <fieldset class="field"><legend>Modo</legend>
        <div class="seg" role="radiogroup">
          <label><input type="radio" name="mode" value="up" ${mode === 'up' ? 'checked' : ''} data-change="sfMode"><span>${u.icon('timer', 15)} Cronômetro crescente</span></label>
          <label><input type="radio" name="mode" value="down" ${mode === 'down' ? 'checked' : ''} data-change="sfMode"><span>${u.icon('clock', 15)} Contagem regressiva</span></label>
        </div></fieldset>
      <fieldset class="field dur-group"><legend>Duração</legend>
        <div class="chips">${QUICK.map((m) => `<label class="chip-r"><input type="radio" name="dur" value="${m}" ${quick === m ? 'checked' : ''}><span>${m} min</span></label>`).join('')}
        <label class="chip-r"><input type="radio" name="dur" value="custom" ${quick === 'custom' ? 'checked' : ''}><span>Personalizado</span></label>
        <input class="mini" type="number" name="durCustom" min="1" max="1440" placeholder="min" value="${quick === 'custom' ? mins : ''}" aria-label="Minutos personalizados" onfocus="this.form.elements.dur.value='custom'"></div></fieldset>
      ${p.activityId ? `<input type="hidden" name="activityId" value="${esc(p.activityId)}"><p class="hint">${u.icon('calendar', 14)} Vinculado à atividade do cronograma${p.plannedSec ? ' · previsto ' + u.fmtDur(p.plannedSec) : ''}.</p>` : ''}
      <label class="field"><span>Observações <em>(opcional)</em></span><textarea name="notes" rows="2">${esc(p.notes || '')}</textarea></label>
    </div>`;
  }
  A.actions.sfSubject = (el) => {
    const f = el.form, dl = f.querySelector('#sf-topics');
    if (dl) dl.innerHTML = ui.topicList(el.value);
    const ty = f.querySelector('#sf-type'); if (ty && !f.elements.activityId) ty.value = A.guessType(el.value);
  };
  A.actions.sfMode = (el) => { const sf = el.closest('.startform'); if (sf) sf.dataset.mode = el.value; };

  function readStart(fd) {
    const mode = fd.get('mode') === 'down' ? 'down' : 'up';
    let plannedSec = 0;
    if (mode === 'down') {
      const d = fd.get('dur');
      const mins = d === 'custom' ? Number(fd.get('durCustom')) : Number(d);
      plannedSec = Math.round((mins > 0 ? mins : S.settings.timerDefaultMinutes) * 60);
    }
    return { subjectId: fd.get('subjectId'), type: fd.get('type'), topic: String(fd.get('topic') || '').trim(), mode, plannedSec, notes: String(fd.get('notes') || '').trim(), activityId: fd.get('activityId') || null };
  }
  TU.readStart = readStart; TU.startFields = startFields;

  /* ---------- Iniciar ---------- */
  A.startStudy = async function (o) {
    if (!o.subjectId || !S.maps.subjects.get(o.subjectId)) { ui.toast('Selecione uma disciplina.', { type: 'err' }); return false; }
    let res = await T.start({ ...o, type: o.type || A.guessType(o.subjectId) });
    if (res.conflict) {
      const cur = res.rec, sub = S.maps.subjects.get(cur.subjectId);
      const ok = await ui.confirm({
        title: 'Já existe um cronômetro ativo', confirmLabel: 'Finalizar e salvar o atual', cancelLabel: 'Cancelar troca', html: true,
        message: `<p>Há uma sessão em andamento: <strong>${esc(sub ? sub.name : cur.subjectId)}</strong> — <span class="tnum">${u.fmtHMS(T.elapsedSec(cur))}</span>.</p><p class="muted">Dois cronômetros nunca contam ao mesmo tempo. Deseja finalizar e salvar a sessão atual e iniciar a nova?</p>`
      });
      if (!ok) return false;
      const fin = await T.finish();
      if (!fin.ok) { ui.toast(fin.error.message, { type: 'err' }); return false; }
      announceSaved(fin);
      res = await T.start({ ...o, type: o.type || A.guessType(o.subjectId) });
      if (res.conflict) { ui.toast('Não foi possível iniciar: outra sessão está ativa.', { type: 'err' }); return false; }
    }
    const sub = S.maps.subjects.get(o.subjectId);
    ui.toast(`Cronômetro iniciado — ${sub.name}`, { type: 'ok', action: { label: 'Abrir', fn: () => (location.hash = '#/cronometro') }, timeout: 3500 });
    return true;
  };
  A.startFromActivity = (actId) => {
    const a = S.maps.activities.get(actId);
    if (!a) return;
    const info = A.calc.activityInfo(a);
    return A.startStudy({ subjectId: a.subjectId, topic: a.topic, activityId: a.id, plannedSec: info.remaining > 0 ? info.remaining : a.plannedSec, mode: 'up', type: a.type || A.guessType(a.subjectId) });
  };
  A.actions.startSubject = (el) => A.startStudy({ subjectId: el.dataset.id, mode: S.settings.timerDefaultMode === 'down' ? 'down' : 'up', plannedSec: S.settings.timerDefaultMode === 'down' ? S.settings.timerDefaultMinutes * 60 : 0 });
  A.actions.startActivity = (el) => A.startFromActivity(el.dataset.id);

  TU.openStartModal = function (prefill = {}) {
    ui.formModal({
      title: 'Iniciar estudo', submitLabel: 'Iniciar cronômetro', body: startFields(prefill), size: 'md',
      onSubmit: async (fd) => { const ok = await A.startStudy(readStart(fd)); if (!ok) return ' '; return undefined; }
    });
  };
  A.actions.openStart = (el) => TU.openStartModal(el && el.dataset && el.dataset.id ? { subjectId: el.dataset.id } : {});

  /* ---------- Finalização ---------- */
  function announceSaved(fin) {
    if (!fin || !fin.ok || !fin.session) return;
    const s = fin.session, sub = S.maps.subjects.get(s.subjectId);
    ui.toast(`Sessão salva — ${sub ? sub.name : s.subjectId}: ${u.fmtDur(s.durationSec)}`, { type: 'ok' });
    if (S.settings.soundOnFinish) ui.playSound();
  }
  TU.openFinish = function () {
    const rec = S.active;
    if (!rec) { ui.toast('Não há cronômetro ativo.'); return; }
    const sub = S.maps.subjects.get(rec.subjectId);
    const dur = T.elapsedSec(rec);
    const acts = A.calc.activitiesOn(u.today()).filter((a) => a.subjectId === rec.subjectId || a.id === rec.activityId);
    ui.formModal({
      title: 'Finalizar e salvar', submitLabel: 'Salvar sessão', size: 'md',
      body: `<div class="finish-sum"><div>${ui.subjectChip(sub)} <strong>${esc(sub ? sub.name : '')}</strong></div><div class="big tnum">${u.fmtHMS(dur)}</div><p class="muted xs">Tempo líquido (pausas não contam)${dur < 60 ? ' — menos de 1 minuto' : ''}.</p></div>
      <div class="row2"><label class="field"><span>Tipo de atividade</span><select name="type">${ui.typeOptions(rec.type)}</select></label>
      <label class="field"><span>Assunto <em>(opcional)</em></span><input name="topic" list="fin-topics" value="${esc(rec.topic)}"><datalist id="fin-topics">${ui.topicList(rec.subjectId)}</datalist></label></div>
      ${acts.length ? `<label class="field"><span>Atividade do cronograma</span><select name="activityId"><option value="">— Estudo avulso —</option>${acts.map((a) => `<option value="${a.id}" ${a.id === rec.activityId ? 'selected' : ''}>${esc(a.topic || sub.name)} (${u.fmtDur(a.plannedSec)})</option>`).join('')}</select></label>` : ''}
      <label class="field"><span>Observações <em>(opcional)</em></span><textarea name="notes" rows="2">${esc(rec.notes)}</textarea></label>`,
      onSubmit: async (fd) => {
        const patch = { type: fd.get('type'), topic: String(fd.get('topic') || '').trim(), notes: String(fd.get('notes') || '').trim() };
        if (fd.has('activityId')) patch.activityId = fd.get('activityId') || null;
        const fin = await T.finish(patch);
        if (!fin.ok) return fin.error.message + ' O cronômetro continua ativo.';
        announceSaved(fin);
        TU.focus(false);
        return undefined;
      }
    });
  };
  A.actions.finish = () => TU.openFinish();
  A.actions.toggleTimer = () => T.toggle();
  A.actions.cancelTimer = async () => {
    if (!S.active) return;
    const ok = await ui.confirm({ title: 'Cancelar cronômetro?', message: 'O tempo desta sessão não será contabilizado. Ele ficará disponível na lixeira do histórico caso você queira recuperá-lo.', confirmLabel: 'Cancelar sessão', cancelLabel: 'Continuar estudando', danger: true });
    if (!ok) return;
    const res = await T.cancel();
    if (res.ok) { TU.focus(false); ui.toast('Cronômetro cancelado.', { type: 'info' }); } else ui.toast('Falha ao cancelar.', { type: 'err' });
  };
  TU.openAdjust = function () {
    const rec = S.active; if (!rec) return;
    ui.formModal({
      title: 'Corrigir duração', submitLabel: 'Aplicar correção', size: 'sm',
      body: `<p class="muted">Defina o tempo líquido total desta sessão. Use para corrigir esquecimentos (ex.: esqueceu de pausar).</p>${ui.hms('adj', T.elapsedSec(rec))}`,
      onSubmit: async (fd) => { const sec = ui.readHms(fd, 'adj'); if (sec < 0) return 'Duração inválida.'; await T.setElapsed(sec); ui.toast('Duração corrigida.', { type: 'ok' }); }
    });
  };
  A.actions.adjustTimer = () => TU.openAdjust();
  TU.openSwitch = function () {
    const rec = S.active; if (!rec) return;
    ui.formModal({
      title: 'Trocar de disciplina', submitLabel: 'Confirmar', size: 'md',
      body: `<label class="field"><span>Nova disciplina</span><select name="subjectId">${ui.subjectOptions(rec.subjectId)}</select></label>
      <fieldset class="field"><legend>O que fazer com a sessão atual?</legend>
      <label class="opt"><input type="radio" name="how" value="new" checked><span><strong>Finalizar e salvar a atual, iniciar uma nova</strong><br><span class="muted xs">Cada sessão pertence a uma única disciplina.</span></span></label>
      <label class="opt"><input type="radio" name="how" value="fix"><span><strong>Apenas corrigir a disciplina desta sessão</strong><br><span class="muted xs">O tempo já decorrido passa para a nova disciplina.</span></span></label></fieldset>`,
      onSubmit: async (fd) => {
        const sid = fd.get('subjectId');
        if (sid === rec.subjectId) return undefined;
        if (fd.get('how') === 'fix') { await T.setMeta({ subjectId: sid, activityId: null, topic: '' }); ui.toast('Disciplina corrigida.', { type: 'ok' }); return undefined; }
        const fin = await T.finish();
        if (!fin.ok) return fin.error.message;
        announceSaved(fin);
        await T.start({ subjectId: sid, type: A.guessType(sid), mode: rec.mode });
        return undefined;
      }
    });
  };
  A.actions.switchSubject = () => TU.openSwitch();

  /* ---------- Recuperação (aplicativo reaberto / computador suspenso) ---------- */
  TU.recovery = function (info) {
    const rec = S.active;
    if (!rec || rec.state !== 'running') { T._prompting = false; return; }
    const sub = S.maps.subjects.get(rec.subjectId);
    const gap = u.fmtDur(info.gapSec), at = u.fmtTime(info.lastTs);
    const m = ui.modal({
      title: 'Cronômetro ativo encontrado', size: 'md', dismissible: false, hideClose: true,
      body: `<p>O cronômetro de <strong>${esc(sub ? sub.name : '')}</strong> estava em andamento, mas o aplicativo ficou sem registrar atividade por <strong>${gap}</strong> (última atividade conhecida às <strong>${at}</strong>).</p>
      <p class="muted">Tempo contado até agora: <strong class="tnum">${u.fmtHMS(T.elapsedSec(rec))}</strong>. O que fazer com o período ausente?</p>
      <div class="opts">
        <button type="button" class="opt-btn" data-r="keep"><strong>Continuar considerando o tempo transcorrido</strong><span>Mantém tudo como está (estudou durante a ausência).</span></button>
        <button type="button" class="opt-btn" data-r="discard"><strong>Desconsiderar o período ausente</strong><span>Descarta ${gap} e segue contando a partir de agora.</span></button>
        <button type="button" class="opt-btn" data-r="adjust"><strong>Corrigir o tempo manualmente</strong><span>Informe a duração total correta da sessão.</span></button>
        <button type="button" class="opt-btn" data-r="finish"><strong>Finalizar no último momento conhecido (${at})</strong><span>Salva a sessão encerrando em ${at}.</span></button>
      </div>`
    });
    m.el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      const r = b.dataset.r;
      m.close(); T._prompting = false;
      if (r === 'discard') { await T.discardAbsence(); ui.toast('Período ausente desconsiderado.', { type: 'ok' }); }
      else if (r === 'adjust') TU.openAdjust();
      else if (r === 'finish') { const fin = await T.finish({}, { endTs: info.lastTs }); if (fin.ok) announceSaved(fin); else ui.toast(fin.error.message, { type: 'err' }); }
      else { await T.checkpoint(); }
    });
  };
  A.on('recovery', (info) => TU.recovery(info));

  /* ---------- Relógio (atualizado a cada tick) ---------- */
  function clockInfo(rec, now) {
    const el = T.elapsedSec(rec, now);
    if (rec.mode === 'down' && rec.plannedSec > 0) {
      const rem = rec.plannedSec - el;
      return rem >= 0 ? { text: u.fmtHMS(rem), over: false, el, rem } : { text: '+' + u.fmtHMS(-rem), over: true, el, rem };
    }
    return { text: u.fmtHMS(el), over: false, el, rem: rec.plannedSec > 0 ? rec.plannedSec - el : null };
  }
  TU.tick = function () {
    const rec = S.active, now = u.now();
    if (!rec) return;
    const ci = clockInfo(rec, now);
    document.querySelectorAll('[data-clock]').forEach((n) => {
      const k = n.dataset.clock;
      const t = k === 'elapsed' ? u.fmtHMS(ci.el) : ci.text;
      if (n.textContent !== t) n.textContent = t;
      if (k === 'main' || k === 'focus') n.classList.toggle('over', ci.over);
    });
    document.querySelectorAll('[data-clock-sub]').forEach((n) => {
      let t = '';
      if (rec.plannedSec > 0) t = ci.over ? `Excedente em relação aos ${u.fmtDur(rec.plannedSec)} planejados` : `Restam ${u.fmtDur(Math.max(0, rec.plannedSec - ci.el))} dos ${u.fmtDur(rec.plannedSec)} planejados`;
      else t = 'Sem duração planejada';
      if (n.textContent !== t) n.textContent = t;
    });
    document.querySelectorAll('[data-session-bar]').forEach((n) => {
      const f = n.querySelector('.fill'); if (f && rec.plannedSec > 0) f.style.width = u.clamp((ci.el / rec.plannedSec) * 100, 0, 100) + '%';
    });
    document.querySelectorAll('[data-live-subject]').forEach((n) => {
      const st = A.calc.subjectStats(S.maps.subjects.get(rec.subjectId));
      const k = n.dataset.liveSubject;
      if (k === 'done') n.textContent = u.fmtDur(st.done);
      else if (k === 'remaining') n.textContent = u.fmtDur(st.remaining);
      else if (k === 'pct') n.textContent = u.fmtPct(st.pct, 1);
      else if (k === 'bar') { const f = n.querySelector('.fill'); if (f) f.style.width = u.clamp(st.pct || 0, 0, 100) + '%'; }
    });
    const sub = S.maps.subjects.get(rec.subjectId);
    document.title = `${rec.state === 'paused' ? '⏸ ' : ''}${u.fmtHMS(ci.el)} — ${sub ? sub.name : 'Estudo'} | ANPD 2027`;
  };
  A.on('tick', () => TU.tick());
  A.on('plannedReached', (rec) => {
    ui.toast(`Duração planejada atingida (${u.fmtDur(rec.plannedSec)}). Você pode continuar estudando — o tempo excedente é mantido.`, { type: 'ok', timeout: 9000 });
    if (S.settings.soundOnFinish) ui.playSound();
  });

  /* ---------- Controles reutilizáveis ---------- */
  TU.controls = function (big) {
    const rec = S.active;
    const running = rec.state === 'running';
    return `<div class="timer-controls ${big ? 'big' : ''}">
      <button class="btn ${big ? 'xl' : ''} ${running ? '' : 'primary'}" data-action="toggleTimer">${u.icon(running ? 'pause' : 'play', big ? 22 : 18)}<span>${running ? 'Pausar' : 'Continuar'}</span></button>
      <button class="btn ${big ? 'xl' : ''} success" data-action="finish">${u.icon('check', big ? 22 : 18)}<span>Finalizar e salvar</span></button>
    </div>`;
  };

  /* ---------- Tela do cronômetro ---------- */
  A.views.timer = {
    title: 'Cronômetro',
    render() {
      const rec = S.active;
      if (!rec) return renderIdle();
      const sub = S.maps.subjects.get(rec.subjectId) || { id: rec.subjectId, name: rec.subjectId, goalSec: 0, group: '' };
      const g = C.GROUPS.find((x) => x.id === sub.group);
      const st = A.calc.subjectStats(sub);
      const ci = clockInfo(rec, u.now());
      const act = rec.activityId ? S.maps.activities.get(rec.activityId) : null;
      return `<div class="page-head"><div><h1>Cronômetro</h1><p class="muted">Um único cronômetro por vez · o tempo é calculado por horários reais e sobrevive a recarregar a página.</p></div>
        <div class="actions"><button class="btn" data-action="focusOn">${u.icon('focus', 16)} Modo foco</button></div></div>
      <div class="timer-layout">
        <section class="card timer-main">
          <div class="timer-top"><span class="sid" style="--sc:${ui.subjectColor(sub)}">${esc(sub.id)}</span><strong>${esc(sub.name)}</strong>${g ? `<span class="pill" style="--pc:${ui.groupColor(g.id)}">${esc(g.name)}</span>` : ''}
            <span class="pill ${rec.state === 'running' ? 'p-green' : 'p-orange'}">${u.icon(rec.state === 'running' ? 'play' : 'pause', 12)}${rec.state === 'running' ? 'Em andamento' : 'Pausado'}</span></div>
          <div class="clock ${ci.over ? 'over' : ''} ${rec.state}" data-clock="main" aria-live="off">${ci.text}</div>
          <p class="clock-sub muted" data-clock-sub>${''}</p>
          ${rec.plannedSec > 0 ? `<div data-session-bar>${ui.bar((ci.el / rec.plannedSec) * 100, { size: 'lg', color: 'var(--green)', label: 'Progresso da sessão' })}</div>` : ''}
          <div class="timer-meta"><span>${rec.mode === 'down' ? 'Contagem regressiva' : 'Cronômetro crescente'}</span><span>·</span><span>Decorrido <b class="tnum" data-clock="elapsed">${u.fmtHMS(ci.el)}</b></span>${act ? `<span>·</span><span>Atividade do cronograma: ${esc(act.topic || '')}</span>` : ''}</div>
          ${TU.controls(true)}
          <div class="timer-tools">
            <button class="btn ghost" data-action="adjustTimer">${u.icon('edit', 15)} Corrigir duração</button>
            <button class="btn ghost" data-action="switchSubject">${u.icon('swap', 15)} Trocar de disciplina</button>
            <button class="btn ghost danger-t" data-action="cancelTimer">${u.icon('x', 15)} Cancelar</button>
          </div>
          <div class="row2 session-fields">
            <label class="field"><span>Tipo de atividade</span><select id="tm-type" data-change="tmField" data-k="type">${ui.typeOptions(rec.type)}</select></label>
            <label class="field"><span>Assunto atual</span><input id="tm-topic" list="tm-topics" data-input="tmField" data-k="topic" value="${esc(rec.topic)}" placeholder="Opcional"><datalist id="tm-topics">${ui.topicList(rec.subjectId)}</datalist></label>
          </div>
          <label class="field"><span>Observações da sessão</span><textarea id="tm-notes" rows="2" data-input="tmField" data-k="notes" placeholder="Opcional">${esc(rec.notes)}</textarea></label>
          <p class="hint">Atalhos: <kbd>Espaço</kbd> pausa/continua · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> finaliza e salva.</p>
        </section>
        <aside class="card timer-side">
          <h3>Meta da disciplina</h3>
          <div class="kv"><span>Meta total</span><b>${u.fmtDur(sub.goalSec)}</b></div>
          <div class="kv"><span>Realizado (inclui esta sessão)</span><b data-live-subject="done">${u.fmtDur(st.done)}</b></div>
          <div class="kv"><span>Restante</span><b data-live-subject="remaining">${u.fmtDur(st.remaining)}</b></div>
          <div class="kv"><span>Progresso</span><b data-live-subject="pct">${u.fmtPct(st.pct, 1)}</b></div>
          <div data-live-subject="bar">${ui.bar(st.pct, { color: ui.subjectColor(sub) })}</div>
          ${st.over > 0 ? `<p class="note xs">Meta ultrapassada em ${u.fmtDur(st.over)} — todas as horas são preservadas.</p>` : ''}
          <hr>
          <div class="kv"><span>Hoje (todas as disciplinas)</span><b>${u.fmtDur(A.calc.metrics().todayDone)}</b></div>
          <div class="kv"><span>Início da sessão</span><b>${u.fmtTime(rec.startTs)}</b></div>
        </aside>
      </div>`;
    },
    after() { TU.tick(); }
  };
  const saveField = u.debounce(async (k, v) => { if (S.active) await T.setMeta({ [k]: v }); }, 500);
  A.actions.tmField = (el) => { if (!S.active) return; saveField(el.dataset.k, el.value); };

  function renderIdle() {
    const recent = [];
    S.sessions.filter((s) => !s.deletedAt).sort((a, b) => b.createdAt - a.createdAt).forEach((s) => { if (!recent.includes(s.subjectId) && recent.length < 6) recent.push(s.subjectId); });
    const todayActs = A.calc.activitiesOn(u.today()).map((a) => ({ a, i: A.calc.activityInfo(a) })).filter((x) => x.i.status === 'planned' || x.i.status === 'partial');
    return `<div class="page-head"><div><h1>Cronômetro</h1><p class="muted">Escolha a disciplina e comece. Nenhum cronômetro ativo no momento.</p></div></div>
      <div class="timer-layout">
        <form class="card timer-main" data-submit="startFormSubmit">
          <h3>Novo estudo</h3>${startFields({})}
          <div class="form-error" role="alert"></div>
          <div class="timer-controls big"><button class="btn xl primary" type="submit">${u.icon('play', 22)}<span>Iniciar cronômetro</span></button></div>
        </form>
        <aside class="card timer-side">
          ${todayActs.length ? `<h3>Planejado para hoje</h3><ul class="quick-list">${todayActs.slice(0, 6).map(({ a, i }) => { const sub = S.maps.subjects.get(a.subjectId); return `<li><button class="quick" data-action="startActivity" data-id="${a.id}">${u.icon('play', 14)}<span><b>${esc(sub ? sub.name : a.subjectId)}</b><em>${esc(a.topic)}</em></span><small>${u.fmtDur(i.remaining)}</small></button></li>`; }).join('')}</ul>` : ''}
          ${recent.length ? `<h3>Recentes</h3><ul class="quick-list">${recent.map((id) => { const sub = S.maps.subjects.get(id); return sub ? `<li><button class="quick" data-action="startSubject" data-id="${id}">${u.icon('play', 14)}<span><b>${esc(sub.name)}</b><em>${esc(sub.id)}</em></span></button></li>` : ''; }).join('')}</ul>` : '<p class="muted">Suas disciplinas mais recentes aparecerão aqui.</p>'}
          <p class="hint">Atalhos: <kbd>Espaço</kbd> pausa/continua · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> finaliza.</p>
        </aside>
      </div>`;
  }
  A.actions.startFormSubmit = async (form) => {
    const o = readStart(new FormData(form));
    await A.startStudy(o);
  };

  /* ---------- Mini-cronômetro ---------- */
  TU.renderCompact = function () {
    const el = document.getElementById('compact');
    const rec = S.active;
    const onTimerPage = (location.hash || '').startsWith('#/cronometro');
    if (!rec || onTimerPage) { el.hidden = true; el.innerHTML = ''; return; }
    const sub = S.maps.subjects.get(rec.subjectId), ci = clockInfo(rec, u.now()), running = rec.state === 'running';
    el.hidden = false;
    el.className = 'compact ' + rec.state;
    el.innerHTML = `<a class="c-info" href="#/cronometro" aria-label="Abrir cronômetro"><span class="c-dot"></span><span class="c-name">${esc(sub ? sub.name : '')}</span></a>
      <span class="c-time tnum ${ci.over ? 'over' : ''}" data-clock="main">${ci.text}</span>
      <button class="icon-btn" data-action="toggleTimer" aria-label="${running ? 'Pausar' : 'Continuar'}" title="${running ? 'Pausar (Espaço)' : 'Continuar (Espaço)'}">${u.icon(running ? 'pause' : 'play', 16)}</button>
      <button class="icon-btn ok" data-action="finish" aria-label="Finalizar e salvar" title="Finalizar e salvar (Ctrl+Enter)">${u.icon('check', 16)}</button>`;
  };

  /* ---------- Modo foco ---------- */
  TU.focus = function (on) {
    const f = document.getElementById('focus');
    if (on && !S.active) { ui.toast('Inicie um cronômetro para usar o modo foco.'); return; }
    document.documentElement.classList.toggle('focus-mode', !!on);
    f.hidden = !on;
    if (on) TU.renderFocus(); else f.innerHTML = '';
  };
  TU.renderFocus = function () {
    const f = document.getElementById('focus');
    if (f.hidden) return;
    const rec = S.active;
    if (!rec) { TU.focus(false); return; }
    const sub = S.maps.subjects.get(rec.subjectId), ci = clockInfo(rec, u.now());
    f.innerHTML = `<button class="icon-btn focus-x" data-action="focusOff" aria-label="Sair do modo foco (Esc)" title="Sair do modo foco (Esc)">${u.icon('x', 20)}</button>
      <div class="focus-in"><p class="focus-sub">${esc(sub ? sub.id + ' — ' + sub.name : '')}</p><p class="focus-topic">${esc(rec.topic || A.calc.activityType(rec.type).label)}</p>
      <div class="clock xl ${ci.over ? 'over' : ''} ${rec.state}" data-clock="focus">${ci.text}</div>
      <p class="muted" data-clock-sub></p>
      ${rec.plannedSec > 0 ? `<div data-session-bar class="focus-bar">${ui.bar((ci.el / rec.plannedSec) * 100, { size: 'lg', color: 'var(--green)' })}</div>` : ''}
      ${TU.controls(true)}</div>`;
    TU.tick();
  };
  A.actions.focusOn = () => TU.focus(true);
  A.actions.focusOff = () => TU.focus(false);

  A.on('change', () => { TU.renderCompact(); TU.renderFocus(); TU.tick(); });
  window.addEventListener('hashchange', () => TU.renderCompact());

  /* ---------- Atalhos de teclado ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.documentElement.classList.contains('focus-mode') && !ui.hasModal()) { TU.focus(false); return; }
    if (ui.hasModal() || e.defaultPrevented) return;
    const t = e.target, tag = t && t.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(tag) || (t && t.isContentEditable)) return;
    if (!S.active) return;
    if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); T.toggle(); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); TU.openFinish(); }
  });
})();
