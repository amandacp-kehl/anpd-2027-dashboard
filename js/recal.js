/* Recalibração do planejamento — Semana 02 (30/12/2026 a 03/01/2027). Aplicação OPCIONAL, com prévia, backup e gravação atômica.
 * Este arquivo NÃO grava nada ao carregar. Nunca cria sessões nem horas; nunca apaga atividades: o que sai do cronograma
 * fica como atividade "Adiada" com o registro do motivo (deferral), para ser recuperado no planejamento das próximas semanas. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, esc = u.esc;

  const REC = { id: 'S02R', name: 'Recalibração do planejamento — Semana 02', start: '2026-12-30', end: '2027-01-03', newYear: '2026-12-31', newYearMin: 300 };
  const FAM = { PY: ['CE04'], ST: ['CE01', 'CE02', 'CE03'], DI: ['DI01', 'DI02', 'DI03'] };
  const famOf = (id) => Object.keys(FAM).find((k) => FAM[k].includes(id)) || null;
  const REASON = { nivel: 'Recalibração de nível', consolidacao: 'Consolidação necessária', calendario: 'Exceção de calendário', iniciada: 'Atividade já iniciada ou concluída — conteúdo recalibrado oferecido na próxima sessão disponível' };

  const PY_ROT = ' Roteiro sugerido (um único cronômetro): 10 min recuperar o conteúdo anterior · 20 min teoria · 20 min exercícios e testes de mesa · 10 min correção e registro de dificuldades.';
  const ST_ROT = ' Roteiro sugerido (um único cronômetro): 15 min matemática básica aplicada · 50 min resolução de exercícios · 20 min correção detalhada · 5 min registro de dificuldades. Sem conteúdo novo; exercícios fornecidos externamente; priorizar o raciocínio e o cálculo à mão.';
  const DI_TXT = 'Discursiva — Produção, correção, análise de espelho, aprimoramento argumentativo e reescrita de textos discursivos.';
  const NEW = [
    ['2026-12-30', 'CE04', 60, 'Python — Tipos, conversões e módulo. Revisão de int, float, str e bool; None e NoneType; diferença entre valor e tipo; função type(); conversão entre tipos; operador módulo (%); diferença entre /, // e %. Exercícios de previsão de resultados e testes de mesa.' + PY_ROT],
    ['2026-12-30', 'CE01', 90, 'Estatística — Exercícios de quartis e dispersão. ROL, frequência acumulada, posição dos quartis (Q1, Q2, Q3), mediana, quartis em dados agrupados, boxplot, amplitude interquartil, valores atípicos e medidas de dispersão já estudadas.' + ST_ROT],
    ['2026-12-30', 'DI02', 120, DI_TXT],
    ['2026-12-31', 'CE04', 30, 'Python — Consolidação dos fundamentos. Exercícios de atribuição (simultâneas e compostas), precedência de operadores, potenciação com números negativos, divisão e divisão inteira, operador módulo (se já estudado), identificação de tipos, testes de mesa. Não introduzir conteúdo novo.'],
    ['2026-12-31', 'CE01', 90, 'Estatística — Exercícios de frequências e tabelas. Frequências absolutas, relativas e acumuladas, identificação de denominadores, percentuais, interpretação de tabelas, intervalos de classe (limites de inclusão e exclusão), histogramas, ponto médio, amplitude. Cálculo manual.' + ST_ROT],
    ['2026-12-31', 'DI02', 120, DI_TXT + ' Produção, correção e reescrita.'],
    ['2026-12-31', 'CB05', 30, 'LGPD — Leitura da lei seca e revisão dos artigos 7º, 11, 12 e 14 da Lei nº 13.709/2018.'],
    ['2026-12-31', 'CB01', 30, 'Português — Regência, crase, pronomes relativos, partícula SE, sujeito paciente e concordância verbal.'],
    ['2027-01-01', 'CE04', 60, 'Python — Operadores relacionais. == e !=; > e <; >= e <=; comparações numéricas; comparação de valores de tipos diferentes; comparações encadeadas; identificar o resultado booleano. Exercícios de interpretação de código.' + PY_ROT],
    ['2027-01-01', 'CE01', 90, 'Estatística — Exercícios de posição e dispersão. Média simples e ponderada, mediana, moda, classe modal, variância populacional e amostral, desvio padrão, efeito de somar ou multiplicar constantes, dados agrupados, operações básicas. Priorizar cálculos à mão.' + ST_ROT],
    ['2027-01-01', 'DI02', 120, DI_TXT],
    ['2027-01-02', 'CE04', 60, 'Python — Operadores lógicos. and, or, not; tabelas-verdade; precedência entre operadores; expressões relacionais e lógicas combinadas; testes de mesa; revisão dos fundamentos anteriores.' + PY_ROT],
    ['2027-01-02', 'CE02', 90, 'Estatística — Probabilidade e revisão semanal. Espaço amostral, probabilidade simples, união, interseção e complemento, pelo menos um, exatamente um, nenhum, ambos, diagramas de conjuntos, conversão de frações e porcentagens. Incluir as dificuldades das questões 65 a 70 da Prova A do primeiro simulado, com valores diferentes para evitar memorização.' + ST_ROT],
    ['2027-01-02', 'DI02', 120, DI_TXT],
    ['2027-01-03', 'CE04', 30, 'Python — Revisão cumulativa. Variáveis e atribuições, tipos, operadores aritméticos, conversões, comparações e operadores lógicos efetivamente estudados. Prever resultados sem executar o código. Sem conteúdo novo.'],
    ['2027-01-03', 'CE01', 90, 'Estatística — [R] Revisão cumulativa e recuperação (integrada à revisão dominical, sem duplicar tempo). Exercícios mistos, fórmulas sem consulta, interpretação de gráficos, cálculos manuais, revisão dos principais erros e dos assuntos ainda frágeis. Sem conteúdo novo.' + ST_ROT],
    ['2027-01-03', 'DI02', 120, DI_TXT + ' Inclui a produção discursiva do simulado do domingo (sem dupla contagem).']
  ];

  const keyOf = (d, id, role) => `${REC.id}|${d}|${id}|${role}`, idOf = (d, id, role) => `act_${REC.id}_${d}_${id}_${role}`;
  const live = (a) => !a.deletedAt && !['cancelled', 'postponed'].includes(a.statusOverride);

  /** Alvo do período: blocos mantidos (da Semana 02), blocos removidos (com motivo) e blocos novos. */
  function target() {
    const s02 = A.plan.blocks().filter((b) => b.date >= REC.start && b.date <= REC.end);
    const kept = [], removed = [];
    for (const b of s02) {
      const f = famOf(b.subjectId);
      if (f) removed.push({ b, fam: f, reason: f === 'PY' ? 'nivel' : f === 'DI' && b.date !== REC.newYear ? 'consolidacao' : f === 'ST' ? 'consolidacao' : 'calendario' });
      else if (b.date === REC.newYear) removed.push({ b, fam: null, reason: 'calendario' });
      else kept.push(b);
    }
    const news = NEW.map(([date, subjectId, min, topic]) => ({ date, subjectId, plannedSec: min * 60, topic, role: 'main', fam: famOf(subjectId), key: keyOf(date, subjectId, 'main'), id: idOf(date, subjectId, 'main'), review: /\[R\]/.test(topic), type: famOf(subjectId) === 'DI' ? 'discursiva' : /\[R\]/.test(topic) ? 'revisao' : null }));
    return { kept, removed, news };
  }

  /** Validação do próprio alvo (somas por dia/disciplina; 31/12 = 300 min; mínimos). */
  function totals() {
    const t = target(), out = {};
    for (const d of u.range(REC.start, REC.end)) {
      const rows = t.kept.filter((b) => b.date === d).map((b) => ({ id: b.subjectId, role: b.role, min: b.plannedSec / 60 })).concat(t.news.filter((b) => b.date === d).map((b) => ({ id: b.subjectId, role: b.role, min: b.plannedSec / 60 })));
      out[d] = { total: u.sum(rows, (r) => r.min), py: u.sum(rows.filter((r) => r.id === 'CE04'), (r) => r.min), st: u.sum(rows.filter((r) => FAM.ST.includes(r.id)), (r) => r.min), di: u.sum(rows.filter((r) => FAM.DI.includes(r.id)), (r) => r.min), pt: u.sum(rows.filter((r) => r.id === 'CB01'), (r) => r.min), rows };
    }
    return out;
  }
  function validate() {
    const err = [], T = totals(), exp = { '2026-12-30': [60, 90], '2026-12-31': [30, 90], '2027-01-01': [60, 90], '2027-01-02': [60, 90], '2027-01-03': [30, 90] };
    for (const [d, [py, st]] of Object.entries(exp)) {
      if (T[d].py !== py) err.push(`${d}: Python ${T[d].py} ≠ ${py}`); if (T[d].st !== st) err.push(`${d}: Estatística ${T[d].st} ≠ ${st}`); if (T[d].di !== 120) err.push(`${d}: Discursiva ${T[d].di} ≠ 120`); if (T[d].pt < 30) err.push(`${d}: Português < 30`);
    }
    if (T[REC.newYear].total !== REC.newYearMin) err.push(`31/12: total ${T[REC.newYear].total} ≠ 300`);
    if (T[REC.newYear].rows.length !== 5) err.push('31/12 deve ter exatamente 5 atividades');
    return err;
  }

  /* ---------- Análise (SOMENTE LEITURA) ---------- */
  const infoOf = (a, idx) => calc.activityInfo(a, idx);
  const startedInfo = (i) => ['in_progress', 'partial', 'done'].includes(i.status);

  function analyze() {
    const t = target(), idx = calc.index(), planErrors = validate(), blockers = [];
    if (planErrors.length) blockers.push('O plano embutido não passou na validação interna: ' + planErrors.join('; '));
    if (S.active) blockers.push('Há um cronômetro ativo. Finalize ou cancele o cronômetro antes de aplicar a recalibração.');
    if (calc.validSessions().length === 0) blockers.push('Nenhum registro de estudo foi encontrado neste navegador. Se você já estudou, este não é o navegador com o seu histórico — restaure o backup primeiro. Nada será gravado.');
    const missing = [...new Set(t.kept.map((b) => b.subjectId).concat(t.news.map((b) => b.subjectId)))].filter((id) => !S.maps.subjects.get(id));
    if (missing.length) blockers.push('Disciplinas ausentes: ' + missing.join(', ') + '. A recalibração não cria disciplinas.');
    const s02Applied = S.activities.some((a) => a.planId === 'S02' && !a.deletedAt);
    const actsIn = S.activities.filter((a) => !a.deletedAt && a.date >= REC.start && a.date <= REC.end);
    const s02 = new Map(actsIn.filter((a) => a.planId === 'S02').map((a) => [a.planKey, a]));
    const mine = new Map(actsIn.filter((a) => a.planId === REC.id).map((a) => [a.id, a]));
    const manual = actsIn.filter((a) => a.planId !== 'S02' && a.planId !== REC.id && live(a));

    // 1) blocos removidos → adiar (ou registrar) ; iniciados/concluídos são preservados
    const rem = t.removed.map(({ b, fam, reason }) => {
      const ex = s02.get(b.key) || S.maps.activities.get(b.id);
      if (!ex) return { b, fam, reason, status: mine.has(idOfP(b)) ? 'done' : 'virtual' };
      if (ex.deferral && ex.deferral.recalId === REC.id) return { b, fam, reason, status: 'done', ex };
      if (['cancelled', 'postponed'].includes(ex.statusOverride)) return { b, fam, reason, status: 'skip', ex };
      const i = infoOf(ex, idx);
      if (startedInfo(i)) return { b, fam, reason, status: 'preserved', ex, info: i };
      return { b, fam, reason, status: 'postpone', ex };
    });
    // 2) blocos mantidos → existem (S02 ou S02R) ou serão criados
    const kept = t.kept.map((b) => {
      const ex = s02.get(b.key) || S.maps.activities.get(b.id) || mine.get(idOf2(b));
      return ex ? { b, status: 'exists', ex } : { b, status: 'create' };
    });
    // 3) blocos novos (considera tempo já iniciado da mesma família no dia)
    const news = t.news.map((n) => {
      const ex = mine.get(n.id) || mine.get(offerId(n));
      if (ex) return { n, status: 'exists', ex };
      const occ = n.fam ? rem.filter((r) => r.status === 'preserved' && r.b.date === n.date && r.fam === n.fam) : [];
      const occSec = u.sum(occ, (r) => r.ex.plannedSec);
      if (!occ.length) return { n, status: 'create' };
      const left = n.plannedSec - occSec;
      if (left >= 15 * 60) return { n, status: 'create', partial: true, plannedSec: left, occ };
      return { n, status: 'offer', occ };
    });
    // metas por dia (depois de aplicada, nunca sobrescreve edições manuais)
    const isApplied = S.activities.some((a) => a.planId === REC.id && !a.deletedAt);
    const days = u.range(REC.start, REC.end).map((d) => {
      const keep = actsIn.filter((a) => a.date === d && live(a) && !rem.some((r) => r.ex && r.ex.id === a.id && r.status === 'postpone'));
      const addK = kept.filter((k) => k.b.date === d && k.status === 'create').map((k) => k.b.plannedSec);
      const addN = news.filter((x) => x.n.date === d && x.status === 'create').map((x) => x.plannedSec || x.n.plannedSec);
      const manualSec = u.sum(manual.filter((a) => a.date === d), (a) => a.plannedSec);
      const total = u.sum(keep, (a) => a.plannedSec) + u.sum(addK, (x) => x) + u.sum(addN, (x) => x);
      const rec = S.maps.days.get(d), goalNow = rec ? rec.goalSec : null;
      const state = isApplied || (rec && rec.goalException && rec.goalException.planId === REC.id) ? 'already' : rec && rec.goalSec === total ? 'same' : 'apply';
      return { date: d, rec, goalNow, goalNew: total, diff: goalNow == null ? null : total - goalNow, manualSec, state };
    });
    const week = S.maps.weeks.get('2026-12-28');
    if (!week) blockers.push('Registro da Semana 02 não encontrado (id 2026-12-28).');
    const otherDays = ['2026-12-28', '2026-12-29'].map((d) => (S.maps.days.get(d) || {}).goalSec || 0);
    const wNew = u.sum(otherDays, (x) => x) + u.sum(days, (d) => d.goalNew);
    const wState = isApplied || (week && week.goalException && week.goalException.planId === REC.id) ? 'already' : week && week.goalSec === wNew ? 'same' : 'apply';
    const wk = { rec: week, goalNow: week ? week.goalSec : null, goalNew: wNew, state: wState };
    const nyTotal = (days.find((d) => d.date === REC.newYear) || {}).goalNew;
    const warns = [];
    if (nyTotal !== REC.newYearMin * 60) warns.push(`31/12 ficará com ${u.fmtDur(nyTotal)} planejados (≠ 5h) porque há atividade iniciada/concluída ou manual preservada nesse dia.`);
    if (!s02Applied) warns.push('A Semana 02 original ainda não foi aplicada neste navegador: a recalibração cria apenas os dias 30/12 a 03/01. Os dias 28 e 29 continuam disponíveis no plano opcional da Semana 02 (que passa a ignorar 30/12 em diante).');
    const nothing = rem.every((r) => ['done', 'skip', 'preserved'].includes(r.status)) && kept.every((k) => k.status === 'exists') && news.every((x) => x.status === 'exists') && days.every((d) => d.state !== 'apply') && wk.state !== 'apply';
    return { t, rem, kept, news, days, week: wk, manual, blockers, warns, s02Applied, needsAck: manual.length > 0, nothing };
  }
  const idOfP = (b) => `act_${REC.id}_P_${b.date}_${b.subjectId}_${b.role}`;
  const idOf2 = (b) => `act_${REC.id}_${b.date}_${b.subjectId}_${b.role}`;
  const offerId = (n) => `act_${REC.id}_O_${n.date}_${n.subjectId}_${n.role}`;

  /* ---------- Gravação atômica ---------- */
  async function applyRecal(bk) {
    const an = analyze();
    if (an.blockers.length) throw new Error(an.blockers[0]);
    const now = u.now(), maxOrder = {};
    S.activities.filter((a) => !a.deletedAt).forEach((a) => { maxOrder[a.date] = Math.max(maxOrder[a.date] || 0, a.order || 0); });
    const ord = (d) => (maxOrder[d] = (maxOrder[d] || 0) + 1);
    const acts = [], created = [], changedIds = [];
    const dfl = (r) => ({ recalId: REC.id, kind: r.kind || 'removed', reason: r.reason, reasonLabel: REASON[r.reason], originalDate: r.b ? r.b.date : r.n.date, subjectId: r.b ? r.b.subjectId : r.n.subjectId, plannedSec: r.b ? r.b.plannedSec : r.n.plannedSec, topic: r.b ? r.b.topic : r.n.topic, role: r.b ? r.b.role : r.n.role, planKey: r.b ? r.b.key : r.n.key, at: now });
    for (const r of an.rem) {
      if (r.status === 'postpone') { acts.push({ ...r.ex, statusOverride: 'postponed', postponedTo: null, deferral: dfl(r) }); changedIds.push(r.ex.id); }
      else if (r.status === 'virtual') { const b = r.b; const rec = { id: idOfP(b), date: b.date, subjectId: b.subjectId, plannedSec: b.plannedSec, topic: b.topic, statusOverride: 'postponed', postponedTo: null, order: ord(b.date), source: 'plan', planId: REC.id, planKey: `${REC.id}|P|${b.date}|${b.subjectId}|${b.role}`, role: b.role, review: b.review, deletedAt: null, deferral: dfl(r) }; if (b.type) rec.type = b.type; acts.push(rec); created.push(rec.id); }
    }
    for (const k of an.kept) if (k.status === 'create') { const b = k.b, rec = { id: idOf2(b), date: b.date, subjectId: b.subjectId, plannedSec: b.plannedSec, topic: b.topic, statusOverride: null, order: ord(b.date), source: 'plan', planId: REC.id, planKey: keyOf(b.date, b.subjectId, b.role), role: b.role, review: b.review, deletedAt: null }; if (b.type) rec.type = b.type; acts.push(rec); created.push(rec.id); }
    for (const x of an.news) {
      const n = x.n;
      if (x.status === 'create') { const rec = { id: n.id, date: n.date, subjectId: n.subjectId, plannedSec: x.plannedSec || n.plannedSec, topic: (x.partial ? '[complemento do tempo restante] ' : '') + n.topic, statusOverride: null, order: ord(n.date), source: 'plan', planId: REC.id, planKey: n.key, role: n.role, review: n.review, deletedAt: null }; if (n.type) rec.type = n.type; acts.push(rec); created.push(rec.id); }
      else if (x.status === 'offer') { const rec = { id: offerId(n), date: n.date, subjectId: n.subjectId, plannedSec: n.plannedSec, topic: n.topic, statusOverride: 'postponed', postponedTo: null, order: ord(n.date), source: 'plan', planId: REC.id, planKey: n.key + '|offer', role: n.role, review: n.review, deletedAt: null, deferral: dfl({ n, reason: 'iniciada', kind: 'offer' }) }; acts.push(rec); created.push(rec.id); }
    }
    const goalEx = (rec, now0, goalNew) => ({ ...rec, goalSec: goalNew, goalException: { planId: REC.id, prevGoalSec: rec.goalException && typeof rec.goalException.prevGoalSec === 'number' ? rec.goalException.prevGoalSec : rec.goalSec, recalPrevGoalSec: rec.goalSec, prevException: rec.goalException || null, appliedAt: now0 } });
    const days = an.days.filter((d) => d.state === 'apply').map((d) => goalEx(d.rec || { date: d.date, goalSec: 0 }, now, d.goalNew));
    const weeks = an.week.state === 'apply' ? [goalEx(an.week.rec, now, an.week.goalNew)] : [];
    const changes = {}; if (acts.length) changes.activities = acts; if (days.length) changes.days = days; if (weeks.length) changes.weeks = weeks;
    if (!Object.keys(changes).length) return { created: 0, postponed: 0, days: 0, weeks: 0 };
    const before = bk.fp;
    await A.data.putBatch(changes, {}, {
      stores: ['meta', ...A.plan.FP_STORES],
      async guard(t) {
        const cur = await A.plan.fpFromTx(t);
        if (cur.active) throw new Error('Um cronômetro foi iniciado depois do backup. Nada foi gravado.');
        for (const k of Object.keys(before)) if (cur[k] !== before[k]) throw new Error(`Os dados mudaram depois do backup (“${k}”). Nada foi gravado — refaça o backup e tente de novo.`);
        for (const id of created) if (await A.idbReq(t.objectStore('activities').get(id))) throw new Error('Uma atividade da recalibração já existe (gravação concorrente). Nada foi gravado.');
      },
      async verify(t) {
        for (const [store, recs] of Object.entries(changes)) { const kp = store === 'days' ? 'date' : 'id'; for (const rec of recs) if (JSON.stringify(await A.idbReq(t.objectStore(store).get(rec[kp]))) !== JSON.stringify(rec)) throw new Error('Verificação pós-gravação falhou em “' + store + '”. Gravação revertida.'); }
        const cur = await A.plan.fpFromTx(t);
        for (const k of ['subjects', 'sessions', 'batteries', 'essays']) if (cur[k] !== before[k]) throw new Error('Verificação falhou: “' + k + '” foi alterado indevidamente. Gravação revertida.');
        const nAct = (await A.idbReq(t.objectStore('activities').getAll())).length;
        if (nAct !== bk.counts.activities + created.length) throw new Error('Verificação falhou: contagem de atividades inesperada. Gravação revertida.');
      }
    });
    return { created: created.length, postponed: acts.filter((a) => a.statusOverride === 'postponed').length, days: days.length, weeks: weeks.length };
  }

  /* ---------- Desfazer (restaura o estado anterior à recalibração) ---------- */
  function undoPlan() {
    const idx = calc.index(), mineAll = S.activities.filter((a) => a.planId === REC.id && !a.deletedAt), restore = [], remove = [], keep = [];
    for (const a of mineAll) { if ((idx.byActivity[a.id] || 0) > 0) keep.push(a); else remove.push(a.id); }
    for (const a of S.activities) if (!a.deletedAt && a.planId !== REC.id && a.deferral && a.deferral.recalId === REC.id) { const { deferral, ...rest } = a; restore.push({ ...rest, statusOverride: null, postponedTo: null }); }
    const days = S.days.filter((d) => d.goalException && d.goalException.planId === REC.id).map((d) => { const { goalException, ...r } = d; const out = { ...r, goalSec: goalException.recalPrevGoalSec }; if (goalException.prevException) out.goalException = goalException.prevException; return out; });
    const weeks = S.weeks.filter((w) => w.goalException && w.goalException.planId === REC.id).map((w) => { const { goalException, ...r } = w; const out = { ...r, goalSec: goalException.recalPrevGoalSec }; if (goalException.prevException) out.goalException = goalException.prevException; return out; });
    return { restore, remove, keep, days, weeks, blockers: S.active ? ['Há um cronômetro ativo. Finalize antes de desfazer.'] : [] };
  }
  async function applyUndo(bk) {
    const up = undoPlan(); if (up.blockers.length) throw new Error(up.blockers[0]);
    const changes = {}; if (up.restore.length) changes.activities = up.restore; if (up.days.length) changes.days = up.days; if (up.weeks.length) changes.weeks = up.weeks;
    const rem = up.remove.length ? { activities: up.remove } : {}, before = bk.fp;
    await A.data.putBatch(changes, rem, {
      stores: ['meta', ...A.plan.FP_STORES],
      async guard(t) { const cur = await A.plan.fpFromTx(t); if (cur.active) throw new Error('Um cronômetro foi iniciado depois do backup. Nada foi gravado.'); for (const k of Object.keys(before)) if (cur[k] !== before[k]) throw new Error(`Os dados mudaram depois do backup (“${k}”). Nada foi gravado.`); },
      async verify(t) { const cur = await A.plan.fpFromTx(t); for (const k of ['subjects', 'sessions', 'batteries', 'essays']) if (cur[k] !== before[k]) throw new Error('Verificação falhou: “' + k + '” foi alterado. Revertido.'); }
    });
    return { restored: up.restore.length, removed: up.remove.length, kept: up.keep.length };
  }

  /* ---------- Interface ---------- */
  const dur = (sec) => u.fmtDur(sec) || '0min';
  const applied = () => S.activities.some((a) => a.planId === REC.id && !a.deletedAt);
  A.recalBanner = function (weekStart) {
    if (u.today() > REC.end || applied()) return '';
    if (weekStart && weekStart !== '2026-12-28') return '';
    return `<div class="banner info">${u.icon('calendar', 16)}<span><b>${REC.name} disponível</b> (${u.fmtDM(REC.start)} a ${u.fmtDM(REC.end)}): Python recalibrado, Estatística em exercícios, Discursiva em 2h e Réveillon com 5h. Nada foi alterado ainda: você vê a prévia e só depois faz o backup e aplica.</span><button class="btn sm primary" data-action="recalOpen">Ver prévia</button></div>`;
  };
  A.recalNoteHtml = (a) => (a && a.deferral && a.deferral.recalId === REC.id ? `<div class="nb-adj" title="Recalibração do planejamento">${u.icon('flag', 12)} ${a.deferral.kind === 'offer' ? 'Conteúdo recalibrado a oferecer na próxima sessão' : 'Adiada na recalibração'} · ${esc(a.deferral.reasonLabel)}</div>` : '');

  const FP_LABEL = { subjects: 'disciplinas', sessions: 'sessões', activities: 'atividades', days: 'dias', weeks: 'semanas', batteries: 'baterias', essays: 'redações' };
  const dayLabel = (d) => `${u.WEEKDAYS_SHORT[u.weekdayIdx(d)]} ${u.fmtDM(d)}`;
  const subName = (id) => { const s = S.maps.subjects.get(id); return s ? s.name : id; };

  function flow({ title, body, goLabel, doneMsg, blockers, ack, run, label }) {
    const m = ui.modal({ title, size: 'xl', dismissible: true, body: `<div id="rc-body">${blockers.length ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>Não é possível aplicar agora:</b><ul class="plain">${blockers.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></span></div>` : ''}${body}<div id="rc-status" class="note" aria-live="polite" hidden></div></div>`, footer: `<span class="spacer"></span><button class="btn" data-modal-close id="rc-cancel">Cancelar</button>${goLabel ? `<button class="btn primary" id="rc-go" ${blockers.length ? 'disabled' : ''}>${u.icon('shield', 15)} ${goLabel}</button>` : ''}` });
    const el = m.el, $ = (id) => el.querySelector('#' + id), st = $('rc-status'), go = $('rc-go');
    const say = (msg, cls) => { st.hidden = false; st.className = 'note ' + (cls || ''); st.innerHTML = msg; };
    if (!go) return;
    const sync = () => { if (!go.dataset.phase) go.disabled = blockers.length > 0 || (ack && !($('rc-ack') && $('rc-ack').checked)); };
    if (ack) { $('rc-ack').addEventListener('change', sync); sync(); }
    let bk = null, busy = false;
    go.addEventListener('click', async () => {
      if (busy) return; busy = true; go.disabled = true;
      try {
        if (!bk) {
          bk = await A.plan.makeBackup((msg) => say(msg), label);
          say(`<b>Backup concluído e validado.</b> Arquivo <code>${esc(bk.name)}</code> · ${(bk.bytes / 1024).toFixed(0)} KB · SHA-256 <code>${bk.hash.slice(0, 16)}…</code> · conferência: ${esc(bk.how)}. Cópia local independente criada. Contagens: ${Object.entries(bk.counts).map(([k, n]) => `${n} ${FP_LABEL[k]}`).join(' · ')}.` + (bk.verified ? '' : `<br><label class="check"><input type="checkbox" id="rc-saved"><span>Confirmo que o arquivo foi salvo no meu computador e abre normalmente.</span></label>`), 'ok');
          go.dataset.phase = 'apply'; go.innerHTML = `${u.icon('check', 15)} Aplicar agora`;
          const sv = $('rc-saved'); go.disabled = !!sv; if (sv) sv.addEventListener('change', () => { go.disabled = !sv.checked; });
          busy = false; return;
        }
        say('Gravando com verificação (tudo ou nada)…');
        const res = await run(bk);
        try { await A.data.saveSettings({ lastBackupAt: u.now() }); } catch (e) { /* ignore */ }
        say(doneMsg(res), 'ok'); go.remove(); $('rc-cancel').textContent = 'Fechar';
      } catch (e) {
        say(`<b>Nada foi gravado.</b> ${esc(e.message || String(e))}`, 'err');
        go.dataset.phase = ''; bk = null; go.innerHTML = `${u.icon('shield', 15)} ${goLabel}`; go.disabled = blockers.length > 0;
      }
      busy = false;
    });
  }

  A.actions.recalOpen = () => {
    const an = analyze(), cur = { sessões: calc.validSessions().length, atividades: S.activities.filter((a) => !a.deletedAt).length, dias: S.days.length, semanas: S.weeks.length };
    const cnt = (f) => an.rem.filter(f).length;
    const dayRows = an.days.map((d) => `<tr><td>${dayLabel(d.date)}</td><td class="num tnum">${d.goalNow == null ? '—' : dur(d.goalNow)}</td><td class="num tnum"><b>${dur(d.goalNew)}</b></td><td class="num tnum">${d.diff == null ? '—' : (d.diff > 0 ? '+' : '') + dur(Math.abs(d.diff)).replace(/^/, d.diff < 0 ? '−' : '')}</td><td>${d.state === 'already' ? 'já aplicada' : d.state === 'same' ? 'igual' : 'será ajustada'}</td></tr>`).join('');
    const sec = (title, rows, cols) => `<h4>${title}</h4><div class="tscroll"><table class="table compact"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
    const newRows = an.news.map((x) => `<tr><td>${dayLabel(x.n.date)}</td><td>${esc(subName(x.n.subjectId))}</td><td class="num tnum">${dur(x.plannedSec || x.n.plannedSec)}</td><td>${x.status === 'exists' ? 'já existe' : x.status === 'offer' ? 'a oferecer (atividade já iniciada)' : x.partial ? 'complemento' : 'nova'}</td><td>${esc(x.n.topic.split('.')[0])}</td></tr>`).join('');
    const remRows = an.rem.map((r) => `<tr><td>${dayLabel(r.b.date)}</td><td>${esc(subName(r.b.subjectId))}${r.b.role === 'SQL' ? ' · SQL' : r.b.role === 'BD' ? ' · BD' : ''}</td><td class="num tnum">${dur(r.b.plannedSec)}</td><td>${esc(REASON[r.reason].split(' — ')[0])}</td><td>${r.status === 'preserved' ? '<b>preservada</b> (iniciada/concluída)' : r.status === 'done' ? 'já adiada' : r.status === 'skip' ? 'já fechada por você' : r.status === 'virtual' ? 'registrada como adiada' : 'adiada'}</td><td>${esc(r.b.topic)}</td></tr>`).join('');
    const manual = an.manual.length ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>${an.manual.length} atividade(s) sua(s) no período</b> serão preservadas e somadas às metas:<ul class="plain">${an.manual.map((a) => `<li>${u.fmtDM(a.date)} · ${esc(subName(a.subjectId))} · ${dur(a.plannedSec)} · ${esc(a.topic || '')}</li>`).join('')}</ul><label class="check"><input type="checkbox" id="rc-ack"><span>Entendi que essas atividades continuam e somam ao dia.</span></label></span></div>` : '';
    const body = `
      ${an.warns.map((w) => `<div class="banner warn">${u.icon('alert', 16)}<span>${esc(w)}</span></div>`).join('')}
      <div class="stats s5"><div class="stat"><span class="stat-l">Meta da semana</span><span class="stat-v tnum">${dur(an.week.goalNew)}</span><span class="stat-s">hoje: ${an.week.goalNow == null ? '—' : dur(an.week.goalNow)}</span></div><div class="stat"><span class="stat-l">A criar</span><span class="stat-v tnum">${an.news.filter((x) => x.status === 'create').length + an.kept.filter((k) => k.status === 'create').length}</span></div><div class="stat"><span class="stat-l">Preservadas</span><span class="stat-v tnum">${an.kept.filter((k) => k.status === 'exists').length + cnt((r) => r.status === 'preserved')}</span></div><div class="stat"><span class="stat-l">Adiadas (registradas)</span><span class="stat-v tnum">${cnt((r) => ['postpone', 'virtual'].includes(r.status))}</span></div><div class="stat"><span class="stat-l">Sessões, horas, caderno, dias 28 e 29</span><span class="stat-v">intocados</span></div></div>
      ${sec('Metas por dia', dayRows, ['Dia', 'Meta anterior', 'Nova meta', 'Diferença', 'Situação'])}
      <p class="hint">As metas são a soma real das atividades de cada dia. A meta semanal é a soma dos sete dias (dias 28 e 29 inalterados). A meta anterior fica guardada na exceção datada para restauração. A meta global de 700 horas não é alterada.</p>
      ${sec('Atividades novas (Python, Estatística, Discursiva, Réveillon)', newRows, ['Dia', 'Disciplina', 'Duração', 'Situação', 'Título'])}
      ${sec('Conteúdos adiados (recuperáveis no planejamento futuro)', remRows, ['Data original', 'Disciplina', 'Duração', 'Motivo', 'Situação', 'Descrição'])}
      ${manual}
      <p class="hint">Atividades já iniciadas ou concluídas nunca são alteradas. Nada é excluído: o que sai do cronograma fica como “Adiada” com o motivo registrado. Nenhuma sessão ou hora é criada. Dados neste navegador: ${Object.entries(cur).map(([k, n]) => `${n} ${k}`).join(' · ')}.</p>
      ${applied() ? `<p><button class="btn" data-action="recalUndoOpen">Desfazer a recalibração…</button></p>` : ''}`;
    flow({ title: `${REC.name} — prévia (nada foi gravado)`, body: an.nothing ? body + '<div class="note ok">A recalibração já está aplicada. Nada a fazer.</div>' : body, goLabel: an.nothing ? '' : 'Fazer backup e aplicar recalibração', blockers: an.blockers, ack: an.needsAck, label: { file: 'antes-recalibracao', snap: 'antes-recalibracao' }, run: applyRecal, doneMsg: (r) => `<b>Recalibração aplicada.</b> ${r.created} atividade(s) criada(s), ${r.postponed} registrada(s)/marcada(s) como adiadas, ${r.days} meta(s) diária(s) e ${r.weeks} meta semanal. Sessões, horas e demais registros não foram alterados.` });
  };
  A.actions.recalUndoOpen = () => {
    const up = undoPlan();
    flow({ title: 'Desfazer a recalibração', body: `<p>Restaura ${up.restore.length} atividade(s) adiada(s) pela recalibração, remove ${up.remove.length} atividade(s) criada(s) por ela (sem sessões) e devolve as metas anteriores. ${up.keep.length ? `<b>${up.keep.length} atividade(s) com horas registradas serão mantidas.</b>` : ''} Sessões e histórico não são alterados.</p>`, goLabel: 'Fazer backup e desfazer', blockers: up.blockers, ack: false, label: { file: 'antes-desfazer-recalibracao', snap: 'antes-desfazer-recalibracao' }, run: applyUndo, doneMsg: (r) => `<b>Recalibração desfeita.</b> ${r.restored} restaurada(s), ${r.removed} removida(s), ${r.kept} mantida(s) por terem horas.` });
  };

  A.recal = { REC, NEW, target, totals, validate, analyze, applyRecal, undoPlan, applyUndo };
})();
