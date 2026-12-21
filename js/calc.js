/* Cálculos de progresso. Fonte de verdade das horas: sessões válidas (não excluídas).
   Nada é armazenado redundantemente: tudo é derivado a cada renderização. Todas as durações em segundos inteiros. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, C = A.config;
  const calc = (A.calc = {});

  calc.subject = (id) => S.maps.subjects.get(id);
  calc.groupOf = (id) => (S.maps.subjects.get(id) || {}).group || null;
  calc.groupInfo = (gid) => C.GROUPS.find((g) => g.id === gid);
  calc.dayGoal = (d) => { const r = S.maps.days.get(d); return r ? r.goalSec : 0; };
  calc.weekGoal = (ws) => {
    const rec = S.maps.weeks.get(ws);
    if (rec) return rec.goalSec;
    let s = 0; for (let i = 0; i < 7; i++) s += calc.dayGoal(u.addDays(ws, i));
    return s;
  };
  calc.weekNumber = (ws) => { const r = S.maps.weeks.get(ws); return r ? r.number : null; };
  calc.phaseOf = (d) => S.phases.find((p) => d >= p.start && d <= p.end) || null;
  calc.activityType = (id) => (S.settings.activityTypes || C.ACTIVITY_TYPES).find((t) => t.id === id) || C.ACTIVITY_TYPES.find((t) => t.id === id) || { id, label: id, bucket: 'outros' };

  /** Divide o tempo líquido de uma sessão entre os dias (fuso de São Paulo). Retorna [[YYYY-MM-DD, segundos], ...]. */
  calc.sessionParts = function (s) {
    const segs = s.segments;
    if (Array.isArray(segs) && segs.length) {
      const ms = {};
      for (const g of segs) {
        let a = g.s; const e = g.e;
        while (a < e) {
          const d = u.dateOf(a);
          const b = Math.min(e, u.dayStart(u.addDays(d, 1)));
          ms[d] = (ms[d] || 0) + (b - a);
          a = b;
        }
      }
      const dates = Object.keys(ms).sort();
      if (dates.length) {
        const secs = dates.map((d) => Math.round(ms[d] / 1000));
        const diff = s.durationSec - secs.reduce((x, y) => x + y, 0);
        if (diff) { let k = 0; secs.forEach((v, i) => { if (v > secs[k]) k = i; }); secs[k] += diff; }
        return dates.map((d, i) => [d, secs[i]]).filter((p) => p[1] > 0);
      }
    }
    return [[s.date, s.durationSec]];
  };

  /* ---------- Índice agregado (memoizado) ---------- */
  let memo = { key: null, idx: null };
  function liveKey() {
    const a = S.active;
    if (!a) return 0;
    return a.state === 'running' ? 'r' + Math.floor(u.now() / 1000) : 'p' + (a.checkpointTs || 0) + ':' + (a.adjustMs || 0) + ':' + (a.segments || []).length;
  }
  calc.validSessions = () => S.sessions.filter((x) => !x.deletedAt);

  calc.index = function (live = true) {
    const key = S.version + '|' + (live ? liveKey() : 'x') + '|' + (live ? 1 : 0);
    if (memo.key === key) return memo.idx;
    const sessions = calc.validSessions();
    if (live && S.active && A.timer) { const v = A.timer.virtualSession(); if (v) sessions.push(v); }
    const idx = { perDay: {}, subj: {}, byActivity: {}, byType: {}, byGroup: {}, byBucket: {}, total: 0, count: sessions.length };
    const bump = (o, k, n) => { o[k] = (o[k] || 0) + n; };
    for (const s of sessions) {
      const sub = S.maps.subjects.get(s.subjectId);
      const grp = (sub && sub.group) || s.group || '?';
      const type = s.type || 'outros';
      const bucket = calc.activityType(type).bucket;
      idx.total += s.durationSec;
      bump(idx.byType, type, s.durationSec);
      bump(idx.byGroup, grp, s.durationSec);
      bump(idx.byBucket, bucket, s.durationSec);
      if (s.activityId) bump(idx.byActivity, s.activityId, s.durationSec);
      const st = (idx.subj[s.subjectId] = idx.subj[s.subjectId] || { sec: 0, last: null, byType: {}, byTopic: {}, byWeek: {}, byDate: {} });
      st.sec += s.durationSec;
      bump(st.byType, type, s.durationSec);
      const tk = u.norm(s.topic);
      if (tk) { const t = (st.byTopic[tk] = st.byTopic[tk] || { name: s.topic, sec: 0 }); t.sec += s.durationSec; }
      for (const [d, sec] of calc.sessionParts(s)) {
        const pd = (idx.perDay[d] = idx.perDay[d] || { sec: 0, subj: {}, type: {}, group: {}, bucket: {} });
        pd.sec += sec; bump(pd.subj, s.subjectId, sec); bump(pd.type, type, sec); bump(pd.group, grp, sec); bump(pd.bucket, bucket, sec);
        bump(st.byDate, d, sec); bump(st.byWeek, u.weekStart(d), sec);
        if (!st.last || d > st.last) st.last = d;
      }
    }
    memo = { key, idx };
    return idx;
  };

  calc.rangeSec = (idx, a, b) => { let s = 0; for (const d in idx.perDay) if (d >= a && d <= b) s += idx.perDay[d].sec; return s; };
  calc.daySec = (idx, d) => (idx.perDay[d] ? idx.perDay[d].sec : 0);
  calc.plannedRange = (a, b) => { let s = 0; for (const r of S.days) if (r.date >= a && r.date <= b) s += r.goalSec; return s; };

  /* ---------- Ritmo ---------- */
  calc.paceLevel = function (balanceSec) {
    const tol = S.settings.paceToleranceSec, late = S.settings.paceLateSec;
    if (balanceSec > tol) return 'ahead';
    if (balanceSec >= -tol) return 'ok';
    if (balanceSec >= -late) return 'attention';
    return 'late';
  };
  calc.PACE_LABEL = { ahead: 'Adiantada', ok: 'Dentro do planejamento', attention: 'Atenção', late: 'Atrasada', none: 'Sem dias encerrados' };

  /* ---------- Métricas gerais ---------- */
  calc.metrics = function () {
    const st = S.settings, idx = calc.index(), today = u.today();
    const start = st.startDate, end = st.endDate, goal = st.globalGoalSec;
    const total = idx.total;
    const m = { today, start, end, exam: st.examDate, goal, total, idx };
    m.remaining = Math.max(0, goal - total);
    m.pct = u.pct(total, goal);
    m.over = Math.max(0, total - goal);
    m.beforeStart = today < start;
    m.afterEnd = today > end;
    m.daysToExam = u.diffDays(today, st.examDate);
    m.phase = calc.phaseOf(today);
    m.plannedBefore = 0; m.realizedBefore = 0;
    for (const r of S.days) if (r.date < today) m.plannedBefore += r.goalSec;
    for (const d in idx.perDay) if (d < today) m.realizedBefore += idx.perDay[d].sec;
    m.closedDays = S.days.filter((r) => r.date < today).length;
    m.balance = m.realizedBefore - m.plannedBefore; // saldo acumulado dos dias encerrados
    m.plannedWithToday = m.plannedBefore + calc.dayGoal(today);
    // hoje
    m.todayGoal = calc.dayGoal(today);
    m.todayDone = calc.daySec(idx, today);
    m.todayRemaining = Math.max(0, m.todayGoal - m.todayDone);
    m.todayBalance = m.todayDone - m.todayGoal;
    m.todayPct = u.pct(m.todayDone, m.todayGoal);
    // semana
    const ws = u.weekStart(today), we = u.addDays(ws, 6);
    m.week = { start: ws, end: we, number: calc.weekNumber(ws) };
    m.weekGoal = calc.weekGoal(ws);
    m.weekDone = calc.rangeSec(idx, ws, we);
    m.weekRemaining = Math.max(0, m.weekGoal - m.weekDone);
    m.weekPct = u.pct(m.weekDone, m.weekGoal);
    const yday = u.addDays(today, -1);
    m.weekPlannedBefore = ws <= yday ? calc.plannedRange(ws, yday) : 0;
    m.weekDoneBefore = ws <= yday ? calc.rangeSec(idx, ws, yday) : 0;
    m.weekBalance = m.weekDoneBefore - m.weekPlannedBefore; // saldo semanal até o dia anterior
    // ritmo: média dos últimos 7 dias completos (inclui dias com zero)
    const winStart = u.addDays(today, -7) < start ? start : u.addDays(today, -7);
    const winEnd = yday > end ? end : yday;
    m.avgDays = winEnd >= winStart ? u.diffDays(winStart, winEnd) + 1 : 0;
    m.avg7 = m.avgDays > 0 ? Math.round(calc.rangeSec(idx, winStart, winEnd) / m.avgDays) : null;
    // tendência: 7 dias anteriores à janela
    const pEnd = u.addDays(winStart, -1), pStart = u.addDays(pEnd, -6);
    const pS = pStart < start ? start : pStart;
    m.prevAvg = m.avgDays === 7 && pEnd >= start ? Math.round(calc.rangeSec(idx, pS, pEnd) / (u.diffDays(pS, pEnd) + 1)) : null;
    m.daysAvailable = S.days.filter((r) => r.date >= today).length; // inclui hoje
    m.futureDays = S.days.filter((r) => r.date > today).length;
    m.neededPerDay = m.daysAvailable > 0 ? Math.round(m.remaining / m.daysAvailable) : null;
    // projeção (estimativa): hoje conta uma única vez
    if (m.avg7 == null) m.projection = null;
    else if (m.afterEnd) m.projection = total;
    else m.projection = m.realizedBefore + Math.max(m.todayDone, m.avg7) + m.avg7 * m.futureDays; // hoje entra uma única vez
    m.projectionPct = m.projection != null ? u.pct(m.projection, goal) : null;
    // ritmo
    if (m.closedDays > 0) {
      m.paceLevel = calc.paceLevel(m.balance);
      const b = m.balance;
      if (m.paceLevel === 'ahead') m.paceMsg = `Você está ${u.fmtDur(b)} adiantada em relação ao planejamento.`;
      else if (m.paceLevel === 'ok') m.paceMsg = `Você está dentro do planejamento (saldo de ${u.fmtDurSigned(b)}).`;
      else {
        const nd = Math.min(7, m.daysAvailable);
        m.paceMsg = `Você possui um saldo de ${u.fmtDurSigned(b)}.` + (nd > 0
          ? ` Para recuperar esse saldo nos próximos ${nd === 7 ? 'sete' : nd} dias, acrescente aproximadamente ${Math.round(-b / 60 / nd)} minutos por dia.` : '');
      }
    } else {
      m.paceLevel = 'none';
      m.paceMsg = m.beforeStart ? `O planejamento começa em ${u.fmtDate(start)}.` : 'Primeiro dia do projeto: o saldo acumulado começa a ser calculado a partir de amanhã.';
    }
    m.catchUpPerDay = m.balance < 0 && m.daysAvailable > 0 ? Math.round(-m.balance / Math.min(7, m.daysAvailable)) : 0;
    return m;
  };

  /* ---------- Fases ---------- */
  calc.phaseStats = function () {
    const idx = calc.index(), today = u.today();
    return S.phases.map((p) => {
      const done = calc.rangeSec(idx, p.start, p.end);
      return { ...p, done, pct: u.pct(done, p.goalSec), state: today > p.end ? 'done' : today >= p.start ? 'current' : 'future' };
    });
  };

  /* ---------- Disciplinas e grupos ---------- */
  calc.activitiesOn = (date) => S.activities.filter((a) => !a.deletedAt && a.date === date).sort((a, b) => (a.order || 0) - (b.order || 0));
  calc.activityInfo = function (a, idx) {
    idx = idx || calc.index();
    const actual = idx.byActivity[a.id] || 0;
    let status = a.statusOverride || null;
    if (!status) {
      if (S.active && S.active.activityId === a.id) status = 'in_progress';
      else if (a.plannedSec > 0 && actual >= a.plannedSec) status = 'done';
      else if (actual > 0) status = 'partial';
      else status = 'planned';
    }
    const closed = status === 'cancelled' || status === 'postponed';
    return { actual, status, remaining: closed ? 0 : Math.max(0, a.plannedSec - actual), pct: a.plannedSec > 0 ? (actual / a.plannedSec) * 100 : null };
  };
  calc.STATUS_LABEL = { planned: 'Planejada', in_progress: 'Em andamento', partial: 'Parcialmente realizada', done: 'Concluída', postponed: 'Adiada', cancelled: 'Cancelada' };

  calc.subjectStats = function (sub, idx, today) {
    idx = idx || calc.index(); today = today || u.today();
    const st = idx.subj[sub.id] || { sec: 0, last: null, byType: {}, byTopic: {}, byWeek: {}, byDate: {} };
    const ws = u.weekStart(today);
    let plannedDue = 0, doneOnPlanned = 0;
    const planDates = {};
    for (const a of S.activities) {
      if (a.deletedAt || a.subjectId !== sub.id || a.date >= today) continue;
      if (a.statusOverride === 'cancelled' || a.statusOverride === 'postponed') continue;
      plannedDue += a.plannedSec; planDates[a.date] = true;
    }
    for (const d in planDates) doneOnPlanned += st.byDate[d] || 0;
    let before = 0; for (const d in st.byDate) if (d < today) before += st.byDate[d];
    return {
      sub, goal: sub.goalSec, done: st.sec, remaining: Math.max(0, sub.goalSec - st.sec), over: Math.max(0, st.sec - sub.goalSec),
      pct: u.pct(st.sec, sub.goalSec), last: st.last, daysSince: st.last ? u.diffDays(st.last, today) : null,
      weekSec: st.byWeek[ws] || 0, plannedDue, doneOnPlanned, diffDue: plannedDue > 0 ? doneOnPlanned - plannedDue : null, before, detail: st
    };
  };
  calc.subjectRows = function (includeArchived = false) {
    const idx = calc.index(), today = u.today();
    return S.subjects.filter((s) => includeArchived || !s.archived).map((s) => calc.subjectStats(s, idx, today));
  };
  calc.activeSubjects = () => S.subjects.filter((s) => !s.archived);
  calc.subjectsGoalSum = () => calc.activeSubjects().reduce((a, s) => a + s.goalSec, 0);

  calc.groupStats = function () {
    const idx = calc.index();
    const rows = C.GROUPS.map((g) => {
      const goal = calc.activeSubjects().filter((s) => s.group === g.id).reduce((a, s) => a + s.goalSec, 0);
      const done = idx.byGroup[g.id] || 0;
      return { ...g, goal, done, pct: u.pct(done, goal), remaining: Math.max(0, goal - done) };
    });
    const sumGoal = rows.reduce((a, g) => a + g.goal, 0);
    rows.forEach((g) => { g.share = u.pct(g.goal, sumGoal); });
    return rows;
  };

  /** Déficit estimado proporcional: meta × (planejado acumulado ÷ meta global) − realizado até ontem. */
  calc.deficitRanking = function () {
    const m = calc.metrics();
    if (!(m.plannedBefore > 0) || !(m.goal > 0)) return [];
    const ratio = Math.min(1, m.plannedBefore / m.goal);
    return calc.subjectRows().map((r) => ({ ...r, expected: Math.round(r.goal * ratio), deficit: Math.round(r.goal * ratio) - r.before }))
      .filter((r) => r.deficit > 0).sort((a, b) => b.deficit - a.deficit);
  };
  calc.neglected = function () {
    return calc.subjectRows().filter((r) => r.remaining > 0)
      .sort((a, b) => (a.daysSince == null ? 1e9 : a.daysSince) < (b.daysSince == null ? 1e9 : b.daysSince) ? 1 : -1);
  };

  /* ---------- Séries para gráficos ---------- */
  calc.daySeries = function (a, b) {
    const idx = calc.index();
    return u.range(a, b).map((d) => ({ date: d, sec: calc.daySec(idx, d), goal: calc.dayGoal(d) }));
  };
  calc.weekSeries = function () {
    const idx = calc.index();
    return S.weeks.map((w) => ({ start: w.start, end: w.end, number: w.number, goal: w.goalSec, sec: calc.rangeSec(idx, w.start, w.end) }));
  };
  calc.cumulative = function () {
    const idx = calc.index(), today = u.today(), st = S.settings;
    let p = 0, a = 0;
    // realizado anterior ao início entra no primeiro ponto
    for (const d in idx.perDay) if (d < st.startDate) a += idx.perDay[d].sec;
    return u.range(st.startDate, st.endDate).map((d) => {
      p += calc.dayGoal(d);
      a += calc.daySec(idx, d);
      const pt = { date: d, planned: p, actual: d <= today ? a : null };
      pt.balance = d < today ? a - p : (d === today ? null : null);
      pt.pct = d <= today ? u.pct(a, st.globalGoalSec) : null;
      return pt;
    });
  };

  /* ---------- Desempenho em questões ---------- */
  calc.battery = function (b) {
    const ok = (b.safeCorrect || 0) + (b.doubtCorrect || 0), err = (b.safeWrong || 0) + (b.doubtWrong || 0), blank = b.blank || 0;
    const total = ok + err + blank;
    return {
      ok, err, blank, total, net: ok - err, doubt: (b.doubtCorrect || 0) + (b.doubtWrong || 0),
      rawPct: total ? (ok / total) * 100 : null, netPct: total ? ((ok - err) / total) * 100 : null,
      answeredPct: ok + err ? (ok / (ok + err)) * 100 : null,
      safeWrongPct: total ? ((b.safeWrong || 0) / total) * 100 : null, doubtPct: total ? (((b.doubtCorrect || 0) + (b.doubtWrong || 0)) / total) * 100 : null
    };
  };
  calc.batterySummary = function (list) {
    const sum = { safeCorrect: 0, doubtCorrect: 0, safeWrong: 0, doubtWrong: 0, blank: 0 };
    list.forEach((b) => { for (const k in sum) sum[k] += b[k] || 0; });
    return { ...calc.battery(sum), count: list.length, parts: sum };
  };
  calc.validBatteries = () => S.batteries.filter((b) => !b.deletedAt);
  calc.validEssays = () => S.essays.filter((e) => !e.deletedAt);
})();
