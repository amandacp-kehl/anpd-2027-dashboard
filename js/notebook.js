/* Caderno de erros — dados 100% locais (IndexedDB, chave meta "notebook"). Nada é gravado ao abrir a página:
 * só ações do usuário gravam, sempre de forma atômica (lê o registro atual dentro da transação). Importações em lote
 * exigem prévia + backup completo validado + confirmação (mesmo fluxo da Semana 02). Todo texto é escapado; nada é executado. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, esc = u.esc;
  const n = u.norm;

  const CAUSES = [['', 'Não identificada'], ['conteudo', 'Falta de conteúdo'], ['atencao', 'Desatenção'], ['interpretacao', 'Interpretação do enunciado'], ['calculo', 'Cálculo'], ['memoria', 'Memorização'], ['tecnica', 'Técnica de prova'], ['outro', 'Outro']];
  const STATUS = { a_revisar: 'A revisar', em_revisao: 'Em revisão', dominado: 'Dominado' };
  const RES = { erro: 'Erro', branco: 'Em branco', pendente: 'Pendente de confirmação' };
  const MAX_FILE = 5 * 1024 * 1024;

  /* ---------- Modelo ---------- */
  const emptyNb = () => ({ key: 'notebook', version: 1, items: {}, events: {}, adjustments: {}, adjSource: null });
  const nbOf = () => S.notebook || emptyNb();
  const allItems = () => Object.values(nbOf().items);
  const occOf = (event, prova, numero) => `${event}|${prova}|${numero}`;
  const effResult = (it) => (it.kind === 'reforco' ? null : it.result === 'pendente' ? (it.resolution === 'E' ? 'erro' : it.resolution === 'branco' ? 'branco' : 'pendente') : it.result);
  const groupOf = (it) => (it.subjectId === 'CE09' ? (n(it.tema).startsWith('sql') ? 'CE09:SQL' : 'CE09:BD') : it.subjectId);
  const subj = (id) => S.maps.subjects.get(id);
  const subjName = (id) => (subj(id) ? subj(id).name : id);
  function groupLabel(g) {
    if (g === 'CE09:SQL') return `${subjName('CE09')} · SQL`;
    if (g === 'CE09:BD') return `${subjName('CE09')} · Banco de Dados`;
    return subjName(g);
  }
  const groupSubject = (g) => g.split(':')[0];
  const label = (it) => (it.kind === 'prova' ? `Prova ${it.prova} · questão ${it.numero}${it.bloco ? ' · ' + it.bloco : ''}` : it.kind === 'outra' ? `${it.examName || 'Outra prova'}${it.numero ? ' · questão ' + it.numero : ''}` : 'Reforço');
  const today = () => u.today();
  const overdue = (it) => it.status !== 'dominado' && !it.archived && it.nextReview && it.nextReview <= today();
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function newItem(src) {
    const now = u.now();
    return {
      occ: src.occ, id: src.id, event: src.event, eventDate: src.eventDate, kind: src.kind || 'prova', source: src.source || 'import',
      prova: src.prova || null, numero: src.numero == null ? null : src.numero, bloco: src.bloco || null, examName: src.examName || null,
      subjectId: src.subjectId, tema: src.tema || '', subtopico: src.subtopico || '', result: src.result || null, marcacao: src.marcacao || null, gabarito: src.gabarito || null,
      importedNote: src.importedNote || null, statement: src.statement || '', explanation: src.explanation || '',
      resolution: null, resolvedAt: null, cause: null, note: '', flag: src.flag || null, nextReview: null, status: 'a_revisar',
      frequency: src.frequency == null ? null : src.frequency, printRef: '', archived: false, attempts: [], log: [], createdAt: now, updatedAt: now
    };
  }

  /* ---------- Leitura/validação do arquivo (somente texto → JSON.parse; nunca executa nada) ---------- */
  function lineBlock(text, ini, fim, last) {
    const reI = new RegExp('^' + ini + '[ \\t]*$', 'gm'), reF = new RegExp('^' + fim + '[ \\t]*$', 'gm');
    const is = [...text.matchAll(reI)], fs = [...text.matchAll(reF)];
    if (!is.length || !fs.length) return null;
    const i = last ? is[is.length - 1] : is[0];
    const f = fs.filter((x) => x.index > i.index)[last ? 'pop' : 'shift']();
    if (!f) return null;
    return text.slice(i.index + i[0].length, f.index).trim();
  }
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const str = (x, max) => typeof x === 'string' && x.length <= max;

  function parseImportText(raw) {
    const out = { errors: [], warnings: [], items: [], event: null, ajustesText: null, entries: [] };
    let text = String(raw == null ? '' : raw).replace(/^\uFEFF/, '');
    if (text.length > MAX_FILE) { out.errors.push('Arquivo grande demais (limite 5 MB).'); return out; }
    let json;
    if (/^\s*\{/.test(text)) json = text.trim();
    else { json = lineBlock(text, '---INICIO_DADOS---', '---FIM_DADOS---', true); if (json == null) { out.errors.push('Não encontrei o bloco de dados entre as linhas ---INICIO_DADOS--- e ---FIM_DADOS---, nem um JSON puro.'); return out; } }
    let d;
    try { d = JSON.parse(json); } catch (e) { out.errors.push('O JSON do arquivo é inválido: ' + e.message); return out; }
    if (!isObj(d)) { out.errors.push('O JSON deve ser um objeto.'); return out; }
    if (d.versao !== 1) out.errors.push('Versão do esquema não suportada (esperado versao = 1).');
    if (typeof d.evento !== 'string' || !/^[A-Za-z0-9._-]{1,80}$/.test(d.evento)) out.errors.push('Identificador de evento inválido (use letras, números, ponto, hífen ou sublinhado, até 80).');
    if (!u.isValidDate(d.data)) out.errors.push('Data do evento inválida (use AAAA-MM-DD).');
    if (!Array.isArray(d.itens) || !d.itens.length) out.errors.push('Lista de itens ausente ou vazia.');
    else if (d.itens.length > 3000) out.errors.push('Itens demais (limite 3000).');
    if (out.errors.length) return out;
    out.event = { id: d.evento, date: d.data, summary: isObj(d.resumo) ? sanitizeSummary(d.resumo) : null };
    const seenOcc = new Set(), seenId = new Map();
    d.itens.forEach((r, i) => {
      const w = `Item ${i + 1}${isObj(r) && typeof r.id === 'string' ? ' (' + r.id.slice(0, 20) + ')' : ''}`;
      if (!isObj(r)) { out.errors.push(w + ': não é um objeto.'); return; }
      const er = [];
      if (typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{1,24}$/.test(r.id)) er.push('id inválido');
      if (typeof r.prova !== 'string' || !/^[A-Za-z0-9]{1,6}$/.test(r.prova)) er.push('prova inválida');
      if (!Number.isInteger(r.numero) || r.numero < 1 || r.numero > 999) er.push('número fora do intervalo 1–999');
      if (r.bloco != null && !(typeof r.bloco === 'string' && /^[A-Za-z0-9]{1,6}$/.test(r.bloco))) er.push('bloco inválido');
      if (typeof r.disciplina !== 'string' || !subj(r.disciplina)) er.push('disciplina “' + String(r.disciplina).slice(0, 12) + '” não existe no dashboard');
      if (!['erro', 'branco', 'pendente'].includes(r.resultado)) er.push('resultado inválido');
      if (r.marcacao != null && !['C', 'E'].includes(r.marcacao)) er.push('marcação inválida');
      if (!['C', 'E'].includes(r.gabarito)) er.push('gabarito inválido');
      if (!str(r.tema, 200) || !str(r.subtopico, 300)) er.push('tema/subtópico inválidos');
      if (!str(r.enunciado, 6000) || !str(r.explicacao, 6000)) er.push('enunciado/explicação inválidos');
      if (r.anotacao != null && !str(r.anotacao, 1000)) er.push('anotação inválida');
      if (er.length) { out.errors.push(`${w}: ${er.join('; ')}.`); return; }
      const occ = occOf(d.evento, r.prova, r.numero);
      if (seenOcc.has(occ)) { out.errors.push(`${w}: ocorrência duplicada (${r.prova} nº ${r.numero}).`); return; }
      if (seenId.has(r.id)) { out.errors.push(`${w}: ID repetido no arquivo.`); return; }
      seenOcc.add(occ); seenId.set(r.id, occ);
      if (r.resultado === 'erro' && (r.marcacao == null || r.marcacao === r.gabarito)) out.warnings.push(`${w}: resultado “erro” incoerente com marcação/gabarito.`);
      if (r.resultado !== 'erro' && r.marcacao != null) out.warnings.push(`${w}: ${r.resultado} com marcação preenchida.`);
      const note = r.anotacao == null ? null : String(r.anotacao);
      out.items.push({ occ, id: r.id, event: d.evento, eventDate: d.data, kind: 'prova', source: 'import', prova: r.prova, numero: r.numero, bloco: r.bloco || null, subjectId: r.disciplina, tema: r.tema, subtopico: r.subtopico, result: r.resultado, marcacao: r.marcacao || null, gabarito: r.gabarito, importedNote: note, statement: r.enunciado, explanation: r.explicacao, flag: note && /chute/.test(n(note)) ? 'chute' : null });
    });
    if (out.errors.length) { out.items = []; return out; }
    // conferência com o resumo (apenas aviso)
    if (out.event.summary) {
      for (const [p, s] of Object.entries(out.event.summary.provas)) {
        const its = out.items.filter((x) => x.prova === p);
        const c = (k) => its.filter((x) => x.result === k).length;
        if (s.erros != null && c('erro') !== s.erros) out.warnings.push(`Prova ${p}: ${c('erro')} erro(s) nos itens × ${s.erros} no resumo.`);
        if (s.brancos != null && c('branco') !== s.brancos) out.warnings.push(`Prova ${p}: ${c('branco')} em branco nos itens × ${s.brancos} no resumo.`);
      }
    }
    const adj = lineBlock(text, '---INICIO_AJUSTES---', '---FIM_AJUSTES---', false);
    out.ajustesText = adj != null ? adj : (typeof d.ajustes === 'string' && d.ajustes.length < 20000 ? d.ajustes : null);
    if (out.ajustesText) out.entries = parseAjustes(out.ajustesText, d.evento);
    return out;
  }
  function sanitizeSummary(r) {
    const o = { provas: {} };
    for (const [p, s] of Object.entries(r)) {
      if (!/^[A-Za-z0-9]{1,6}$/.test(p) || !isObj(s)) continue;
      const g = (k) => (Number.isFinite(s[k]) ? s[k] : null);
      o.provas[p] = { acertos: g('acertos'), erros: g('erros') != null ? g('erros') : g('errosConfirmados'), brancos: g('brancos') != null ? g('brancos') : g('brancosConfirmados'), p1: g('p1'), p2: g('p2'), p2SeE: g('p2SeE'), p2SeBranco: g('p2SeBranco'), pendente: typeof s.pendente === 'string' ? s.pendente.slice(0, 30) : null, confirmed: s.errosConfirmados != null };
    }
    return o;
  }

  /* ---------- Orientações de revisão (cronograma) ---------- */
  function yearFor(dd, mm) {
    const P = A.plan && A.plan.PLAN;
    for (const y of [2026, 2027, 2028]) { const ds = `${y}-${mm}-${dd}`; if (u.isValidDate(ds) && P && ds >= P.start && ds <= P.end) return ds; }
    return null;
  }
  function parseAjustes(text, eventId) {
    const entries = [];
    String(text).split(/\r?\n/).forEach((line, li) => {
      const m = line.trim().match(/^(\d{2})\/(\d{2})\s*[—–-]\s*(.+)$/);
      if (!m) return;
      const date = yearFor(m[1], m[2]);
      const segs = m[3].split(/(?<=\.)\s+(?=[A-Z]{2}\d{2}\b|Nas revisões\b)/);
      let prev = null;
      segs.forEach((seg) => {
        seg = seg.trim();
        const mk = (p) => entries.push({ id: `${eventId}|${m[1]}/${m[2]}|${p.subjectId || 'geral'}|${p.role || ''}|${entries.length}`, date, dd: `${m[1]}/${m[2]}`, subjectId: p.subjectId || null, role: p.role || null, review: !!p.review, text: p.text, suggest: p.suggest || null, ambiguous: !!p.ambiguous, line: li + 1 });
        const h = seg.match(/^([A-Z]{2}\d{2})(?:\s+(SQL|BD))?(\s+\[R\])?\s*,\s*([\s\S]+)$/);
        const g = seg.match(/^Nas revisões\s+(.+?)\s*,\s+([\s\S]+)$/);
        if (h) { mk({ subjectId: h[1], role: h[2] || null, review: !!h[3], text: h[4].trim() }); prev = entries.length - 1; }
        else if (g) {
          g[1].split(/\s+e\s+|\s*,\s*/).forEach((t) => { const mm = t.trim().match(/^([A-Z]{2}\d{2})(?:\s+(SQL|BD))?$/); if (mm) mk({ subjectId: mm[1], role: mm[2] || null, review: true, text: g[2].trim() }); });
          prev = entries.length - 1;
        } else if (/\bsimulado\b/i.test(seg) || prev == null) mk({ text: seg, suggest: 'SI02', ambiguous: true });
        else entries[prev].text += ' ' + seg;
      });
      // frases sobre o simulado coladas ao fim de uma orientação de outra matéria viram orientação própria (ambígua: a pessoa escolhe o bloco)
      entries.filter((e) => e.line === li + 1 && e.subjectId && !/^SI0/.test(e.subjectId)).forEach((e) => {
        const parts = e.text.split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/);
        if (parts.length > 1 && parts.slice(1).some((x) => /\bsimulado\b/i.test(x))) {
          const keep = parts.filter((x, i) => i === 0 || !/\bsimulado\b/i.test(x)), mov = parts.filter((x, i) => i > 0 && /\bsimulado\b/i.test(x));
          e.text = keep.join(' ');
          entries.push({ id: `${eventId}|${m[1]}/${m[2]}|geral||${entries.length}`, date, dd: `${m[1]}/${m[2]}`, subjectId: null, role: null, review: false, text: mov.join(' '), suggest: 'SI02', ambiguous: true, line: li + 1 });
        }
      });
    });
    return entries;
  }
  const planActs = () => S.activities.filter((a) => !a.deletedAt && A.plan && A.plan.isPlanAct(a));
  const isOpenBlock = (a) => { const i = calc.activityInfo(a); return i.actual === 0 && !a.statusOverride && a.date >= today() && !(S.active && S.active.activityId === a.id); };
  const roleMatch = (a, e) => (e.role ? a.role === e.role : true);
  function analyzeAdj(entries) {
    const acts = planActs();
    return entries.map((e) => {
      if (!acts.length) return { e, state: 'aguardando', cands: [], sug: null, pre: false };
      const open = acts.filter((a) => isOpenBlock(a) && (e.subjectId ? a.subjectId === e.subjectId && roleMatch(a, e) : true)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order));
      let sug = null, state;
      if (e.ambiguous) { sug = open.find((a) => a.subjectId === e.suggest && a.date === e.date) || open.find((a) => a.subjectId === e.suggest) || null; state = 'ambíguo'; }
      else {
        const direct = open.filter((a) => a.date === e.date);
        if (direct.length === 1) { sug = direct[0]; state = 'direto'; }
        else if (direct.length > 1) { sug = direct[0]; state = 'ambíguo'; }
        else {
          const later = open.filter((a) => a.date > e.date);
          sug = later.find((a) => a.review) || later[0] || null;
          state = sug ? 'redirecionado' : 'sem bloco aberto';
        }
        if (!acts.some((a) => a.date === e.date && a.subjectId === e.subjectId)) state = sug ? 'redirecionado' : 'sem correspondência';
      }
      return { e, state, cands: open, sug, pre: !!sug && (state === 'direto' || state === 'redirecionado') };
    });
  }
  A.nbAdjFor = (a) => (a && a.planKey && S.notebook && S.notebook.adjustments && S.notebook.adjustments[a.planKey]) || [];
  A.nbAdjHtml = (a) => { const l = A.nbAdjFor(a); return l.length ? `<div class="nb-adj" title="Orientação privada de revisão">${u.icon('flag', 12)} ${l.map((x) => esc(x.text)).join(' · ')}</div>` : ''; };

  /* ---------- Estatísticas ---------- */
  const examItems = (list) => list.filter((it) => it.kind !== 'reforco' && !it.archived);
  const cnt = (list) => { const c = { erro: 0, branco: 0, pendente: 0, chute: 0, total: list.length }; list.forEach((it) => { const r = effResult(it); if (c[r] != null) c[r]++; if (it.flag === 'chute') c.chute++; }); return c; };
  function scenarios() {
    const out = [];
    const nb = nbOf();
    for (const ev of Object.values(nb.events)) {
      const sm = ev.summary; if (!sm) continue;
      const P = Object.values(sm.provas);
      const acertos = u.sum(P, (p) => p.acertos || 0), erros = u.sum(P, (p) => p.erros || 0), brancos = u.sum(P, (p) => p.brancos || 0);
      const pend = allItems().filter((it) => it.event === ev.id && it.result === 'pendente');
      const open = pend.filter((it) => !it.resolution), resolved = pend.filter((it) => it.resolution);
      const eR = resolved.filter((it) => it.resolution === 'E').length, bR = resolved.length - eR;
      out.push({ ev, acertos, erros: erros + eR, brancos: brancos + bR, open, resolved, pend, liq: (e) => acertos - e });
    }
    return out;
  }

  /* ---------- Filtros ---------- */
  const F = { q: '', from: '', to: '', event: '', prova: '', bloco: '', subject: '', tema: '', res: '', flag: '', rev: '', arch: '', sort: 'disc' };
  const OPEN = new Set();
  function passes(it) {
    if (it.archived && F.arch !== '1') return false;
    if (!it.archived && F.arch === 'only') return false;
    if (F.q) { const hay = n([it.id, it.prova, it.numero, it.tema, it.subtopico, it.statement, it.note, it.importedNote, it.examName, subjName(it.subjectId), it.subjectId, it.explanation].join(' ')); if (!n(F.q).split(' ').every((w) => hay.includes(w))) return false; }
    if (F.from && it.eventDate < F.from) return false;
    if (F.to && it.eventDate > F.to) return false;
    if (F.event && it.event !== F.event) return false;
    if (F.prova && it.prova !== F.prova) return false;
    if (F.bloco && it.bloco !== F.bloco) return false;
    if (F.subject && groupOf(it) !== F.subject && it.subjectId !== F.subject) return false;
    if (F.tema && n(it.tema) !== F.tema) return false;
    if (F.res) { const r = effResult(it); if (F.res === 'reforco' ? it.kind !== 'reforco' : r !== F.res) return false; }
    if (F.flag && (F.flag === 'none' ? !!it.flag : it.flag !== F.flag)) return false;
    if (F.rev) { if (F.rev === 'hoje' ? !overdue(it) : F.rev === 'sem_data' ? !(it.status !== 'dominado' && !it.nextReview) : it.status !== F.rev) return false; }
    return true;
  }
  const filtersActive = () => ['q', 'from', 'to', 'event', 'prova', 'bloco', 'subject', 'tema', 'res', 'flag', 'rev', 'arch'].some((k) => F[k]);

  function buildTree(list) {
    const gs = new Map();
    list.forEach((it) => {
      const g = groupOf(it); if (!gs.has(g)) gs.set(g, { key: g, themes: new Map(), items: [] });
      const G = gs.get(g); G.items.push(it);
      const tk = n(it.tema) || '—'; if (!G.themes.has(tk)) G.themes.set(tk, { key: tk, name: it.tema || 'Sem tema', subs: new Map(), items: [] });
      const T = G.themes.get(tk); T.items.push(it);
      const sk = n(it.subtopico) || '—'; if (!T.subs.has(sk)) T.subs.set(sk, { key: sk, name: it.subtopico || 'Sem subtópico', items: [] });
      T.subs.get(sk).items.push(it);
    });
    const order = new Map(S.subjects.map((s, i) => [s.id, i]));
    const score = (items) => (F.sort === 'erros' ? -items.filter((x) => effResult(x) === 'erro').length : F.sort === 'freq' ? -items.length : F.sort === 'venc' ? -items.filter(overdue).length : 0);
    const sortBy = (arr, fnName, tie) => arr.sort((a, b) => score(a.items) - score(b.items) || tie(a, b));
    const groups = sortBy([...gs.values()], 'g', (a, b) => (order.get(groupSubject(a.key)) ?? 999) - (order.get(groupSubject(b.key)) ?? 999) || (a.key < b.key ? -1 : 1));
    groups.forEach((G) => { G.themes = sortBy([...G.themes.values()], 't', (a, b) => a.name.localeCompare(b.name, 'pt-BR')); G.themes.forEach((T) => { T.subs = [...T.subs.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')); }); });
    return groups;
  }
  const chips = (list) => { const c = cnt(list); return `<span class="nb-c e" title="Erros">${c.erro} erro${c.erro === 1 ? '' : 's'}</span><span class="nb-c b" title="Em branco">${c.branco} branco${c.branco === 1 ? '' : 's'}</span>${c.pendente ? `<span class="nb-c p" title="Pendentes de confirmação">${c.pendente} pend.</span>` : ''}${c.chute ? `<span class="nb-c k" title="Marcados como chute (marca transversal)">${c.chute} chute${c.chute === 1 ? '' : 's'}</span>` : ''}`; };
  const resBadge = (it) => { const r = effResult(it); return r ? `<span class="nb-r ${r}">${esc(RES[r])}</span>` : '<span class="nb-r ref">Reforço</span>'; };
  function itemRow(it) {
    return `<button class="nb-item ${it.archived ? 'arch' : ''}" data-action="nbOpen" data-occ="${esc(it.occ)}"><b>${esc(it.id)}</b><span class="nb-l">${esc(label(it))}</span>${resBadge(it)}${it.flag === 'chute' ? '<span class="nb-r k">chute</span>' : it.flag === 'duvida' ? '<span class="nb-r k">dúvida</span>' : ''}<span class="nb-s ${it.status}">${esc(STATUS[it.status])}</span>${it.nextReview ? `<span class="nb-nr ${overdue(it) ? 'due' : ''}">rev. ${u.fmtDM(it.nextReview)}</span>` : ''}${it.frequency != null ? `<span class="nb-nr">freq. ${esc(it.frequency)}</span>` : ''}${it.archived ? '<span class="nb-nr">arquivado</span>' : ''}</button>`;
  }
  function treeHtml(list) {
    const groups = buildTree(list), forced = filtersActive();
    if (!groups.length) return '<p class="muted">Nenhum item para os filtros atuais.</p>';
    const det = (key, head, body, lvl) => `<details class="nb-d l${lvl}" data-key="${esc(key)}" ${forced || OPEN.has(key) ? 'open' : ''}><summary>${head}</summary>${body}</details>`;
    return groups.map((G) => det('g:' + G.key, `<span class="sid" style="--sc:${ui.subjectColor(subj(groupSubject(G.key)))}">${esc(groupSubject(G.key))}</span><strong>${esc(groupLabel(G.key))}</strong>${chips(G.items)}`,
      G.themes.map((T) => det(`t:${G.key}:${T.key}`, `<strong>${esc(T.name)}</strong>${chips(T.items)}`,
        T.subs.map((s) => det(`s:${G.key}:${T.key}:${s.key}`, `<span>${esc(s.name)}</span>${chips(s.items)}`, `<div class="nb-items">${s.items.sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || '') || String(a.id).localeCompare(String(b.id))).map(itemRow).join('')}</div>`, 3)).join(''), 2)).join(''), 1)).join('');
  }
  function recurrent(list) {
    const m = new Map();
    list.filter((it) => it.kind !== 'reforco').forEach((it) => { const k = groupOf(it) + '|' + n(it.tema); if (!m.has(k)) m.set(k, { g: groupOf(it), name: it.tema, items: [] }); m.get(k).items.push(it); });
    const r = [...m.values()].filter((x) => x.items.length >= 2).sort((a, b) => b.items.filter((i) => effResult(i) === 'erro').length - a.items.filter((i) => effResult(i) === 'erro').length || b.items.length - a.items.length).slice(0, 8);
    if (!r.length) return '';
    return `<section class="card"><header class="card-h"><div><h3>Temas recorrentes</h3><p class="muted xs">Mesmo tema com 2+ ocorrências (contagem de itens, não é taxa de erro).</p></div></header><div class="nb-rec">${r.map((x) => `<button class="chip" data-action="nbTema" data-g="${esc(x.g)}" data-t="${esc(n(x.name))}">${esc(groupSubject(x.g))} · ${esc(x.name)} <b>${x.items.length}</b>${chipsMini(x.items)}</button>`).join('')}</div></section>`;
  }
  const chipsMini = (l) => { const c = cnt(l); return ` <em>${c.erro}E ${c.branco}B${c.pendente ? ' ' + c.pendente + 'P' : ''}</em>`; };

  function statsHtml() {
    const ex = examItems(allItems()), c = cnt(ex);
    const refs = allItems().filter((it) => it.kind === 'reforco' && !it.archived).length;
    const due = ex.filter(overdue).length + allItems().filter((it) => it.kind === 'reforco' && overdue(it)).length;
    const dom = allItems().filter((it) => !it.archived && it.status === 'dominado').length;
    const st = (k, v, t, q) => `<button class="nb-stat ${F.res === q || '' ? '' : ''}" data-action="nbQuick" data-q="${q}"><span class="stat-l">${t}</span><span class="stat-v tnum">${v}</span></button>`;
    return `<div class="nb-stats">${st('e', c.erro, 'Erros', 'erro')}${st('b', c.branco, 'Em branco', 'branco')}${st('p', c.pendente, 'Pendentes de confirmação', 'pendente')}${st('k', c.chute, 'Chutes', 'chute')}${st('h', due, 'Para revisar hoje', 'hoje')}${st('d', dom, 'Dominados', 'dominado')}</div><p class="muted xs">Contagens de itens registrados no caderno (recorte de revisão) — não são taxa de erro. “Chute” é uma marca transversal: não soma outra questão.${refs ? ` Há ${refs} tópico(s) de reforço fora das estatísticas de prova.` : ''}</p>`;
  }
  function scenarioHtml() {
    const sc = scenarios(); if (!sc.length) return '';
    return sc.map((s) => {
      const P = s.ev.summary.provas;
      const fin = (e, b) => `<div class="stat"><span class="stat-l">${esc(e.l)}</span><span class="stat-v tnum">${e.a} acertos · ${e.e} erros · ${b} brancos</span><span class="stat-s">líquidos (acertos − erros): <b>${s.acertos - e.e}</b></span></div>`;
      let body;
      if (s.open.length === 1) body = `<div class="stats s2">${fin({ l: 'Se você marcou E', a: s.acertos, e: s.erros + 1 }, s.brancos)}${fin({ l: 'Se deixou em branco', a: s.acertos, e: s.erros }, s.brancos + 1)}</div>
        <div class="row-actions wrap"><button class="btn" data-action="nbResolve" data-occ="${esc(s.open[0].occ)}" data-v="E">Marquei E</button><button class="btn" data-action="nbResolve" data-occ="${esc(s.open[0].occ)}" data-v="branco">Deixei em branco</button></div><p class="hint">Enquanto não confirmar, ${esc(s.open[0].id)} não conta como erro nem como branco e a nota fica em aberto. Estes totais não são somados às horas.</p>`;
      else if (s.open.length > 1) body = `<p class="hint">${s.open.length} itens pendentes: resolva cada um abrindo o item.</p>`;
      else body = `<div class="stats s1">${fin({ l: s.pend.length ? 'Nota fechada' : 'Totais do evento', a: s.acertos, e: s.erros }, s.brancos)}</div>${s.pend.length ? `<div class="row-actions wrap">${s.pend.map((p) => `<button class="btn sm ghost" data-action="nbResolve" data-occ="${esc(p.occ)}" data-v="">Voltar ${esc(p.id)} a pendente</button>`).join('')}</div>` : ''}`;
      const lines = Object.entries(P).map(([k, p]) => `Prova ${esc(k)}: ${p.acertos != null ? p.acertos + ' acertos' : ''}${p.p1 != null ? ' · P1 ' + p.p1 : ''}${p.p2 != null ? ' · P2 ' + p.p2 : ''}${p.p2SeE != null && s.open.length ? ` (P2 ${p.p2SeE} se E · ${p.p2SeBranco} se branco)` : ''}`).join(' &nbsp;|&nbsp; ');
      const bats = S.batteries.filter((b) => !b.deletedAt && b.date === s.ev.date).length;
      return `<section class="card"><header class="card-h"><div><h3>Conferência — ${esc(s.ev.id)} (${u.fmtDate(s.ev.date)})</h3><p class="muted xs">${lines}. ${bats ? `Desempenho já tem ${bats} bateria(s) nesta data: vinculado por referência, sem somar de novo.` : 'Nada é lançado em Desempenho nem em horas.'}</p></div></header>${body}</section>`;
    }).join('');
  }
  function filtersHtml() {
    const items = allItems();
    const uniq = (f) => [...new Set(items.map(f).filter(Boolean))].sort();
    const opt = (v, t, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`;
    const evs = Object.values(nbOf().events).sort((a, b) => (a.date < b.date ? -1 : 1));
    const groups = [...new Set(items.map(groupOf))];
    const temas = new Map(); items.forEach((it) => { if (!F.subject || groupOf(it) === F.subject) temas.set(n(it.tema), it.tema); });
    const sel = (name, lab, opts) => `<label class="field"><span>${lab}</span><select name="${name}" data-change="nbFilter">${opts}</select></label>`;
    return `<section class="card nb-filters"><div class="row2"><label class="field"><span>Buscar (sem acentos)</span><input name="q" type="search" value="${esc(F.q)}" data-input="nbSearch" placeholder="ID, tema, enunciado, anotação…"></label>
      <div class="row2"><label class="field"><span>De</span><input type="date" name="from" value="${esc(F.from)}" data-change="nbFilter"></label><label class="field"><span>Até</span><input type="date" name="to" value="${esc(F.to)}" data-change="nbFilter"></label></div></div>
      <div class="nb-fgrid">${sel('event', 'Simulado/evento', opt('', 'Todos', F.event) + evs.map((e) => opt(e.id, e.id, F.event)).join(''))}
      ${sel('prova', 'Prova (A/B)', opt('', 'Todas', F.prova) + uniq((i) => i.prova).map((p) => opt(p, p, F.prova)).join(''))}
      ${sel('bloco', 'Bloco (P1/P2)', opt('', 'Todos', F.bloco) + uniq((i) => i.bloco).map((p) => opt(p, p, F.bloco)).join(''))}
      ${sel('subject', 'Disciplina', opt('', 'Todas', F.subject) + groups.sort().map((g) => opt(g, `${groupSubject(g)} — ${groupLabel(g)}`, F.subject)).join(''))}
      ${sel('tema', 'Tópico (tema)', opt('', 'Todos', F.tema) + [...temas.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([k, v]) => opt(k, v, F.tema)).join(''))}
      ${sel('res', 'Resultado', opt('', 'Todos', F.res) + opt('erro', 'Erro', F.res) + opt('branco', 'Em branco', F.res) + opt('pendente', 'Pendente', F.res) + opt('reforco', 'Reforço (sem erro)', F.res))}
      ${sel('flag', 'Dúvida/chute', opt('', 'Todos', F.flag) + opt('chute', 'Chute', F.flag) + opt('duvida', 'Dúvida', F.flag) + opt('none', 'Sem marca', F.flag))}
      ${sel('rev', 'Revisão', opt('', 'Todas', F.rev) + opt('a_revisar', 'A revisar', F.rev) + opt('em_revisao', 'Em revisão', F.rev) + opt('dominado', 'Dominado', F.rev) + opt('hoje', 'Vencida / para hoje', F.rev) + opt('sem_data', 'Sem data de revisão', F.rev))}
      ${sel('arch', 'Arquivados', opt('', 'Ocultar', F.arch) + opt('1', 'Incluir', F.arch) + opt('only', 'Somente arquivados', F.arch))}
      ${sel('sort', 'Ordenar por', opt('disc', 'Ordem das disciplinas', F.sort) + opt('erros', 'Erros confirmados', F.sort) + opt('freq', 'Frequência (nº de itens)', F.sort) + opt('venc', 'Revisão vencida', F.sort))}</div>
      <div class="row-actions"><button class="btn sm ghost" data-action="nbReset">Limpar filtros</button></div></section>`;
  }
  function bodyHtml() {
    const all = allItems(), list = all.filter(passes);
    return `${statsHtml()}${recurrent(list)}<p class="muted xs">Exibindo ${list.length} de ${all.length} item(ns).</p>${treeHtml(list)}`;
  }
  function adjCardHtml() {
    const nb = nbOf(), src = nb.adjSource;
    if (!src || !src.entries || !src.entries.length) return '';
    const applied = Object.values(nb.adjustments || {}).reduce((s, l) => s + l.length, 0);
    return `<section class="card"><header class="card-h"><div><h3>Ajustes de revisão do plano semanal</h3><p class="muted xs">${src.entries.length} orientação(ões) guardada(s) neste navegador · ${applied} aplicada(s) como nota privada em blocos (o assunto original nunca é alterado; não muda tempo nem metas).</p></div></header>
      <div class="row-actions wrap"><button class="btn" data-action="nbAdjOpen">${u.icon('calendar', 15)} Revisar e aplicar orientações</button>${applied ? `<button class="btn ghost" data-action="nbAdjUndo">Desfazer só os ajustes</button>` : ''}</div></section>`;
  }

  A.views.notebook = {
    title: 'Caderno de erros',
    render() {
      const has = allItems().length > 0;
      return `<div class="page-head"><div><h1>Caderno de erros</h1><p class="muted">Seus erros, brancos e pendências organizados por disciplina → tema → subtópico. Dados só neste navegador.</p></div>
        <div class="actions"><button class="btn primary" data-action="nbImport">${u.icon('upload', 16)} Importar TXT ou JSON</button><button class="btn" data-action="nbNew">${u.icon('plus', 16)} Novo item</button><button class="btn" data-action="nbPrint">Lista de reforço</button><button class="btn" data-action="nbExport">${u.icon('download', 16)} Exportar</button></div></div>
        ${has ? '' : '<div class="banner info">' + u.icon('info', 16) + '<span>O caderno está vazio. Use “Importar TXT ou JSON” para carregar um lote (com prévia e backup antes de gravar) ou “Novo item” para registrar manualmente.</span></div>'}
        ${scenarioHtml()}${adjCardHtml()}${has ? filtersHtml() : ''}<div id="nb-body">${has ? bodyHtml() : ''}</div>`;
    },
    after(root) {
      const body = root.querySelector('#nb-body'); if (!body) return;
      body.addEventListener('toggle', (e) => { const d = e.target; if (d && d.dataset && d.dataset.key) { if (d.open) OPEN.add(d.dataset.key); else OPEN.delete(d.dataset.key); } }, true);
    }
  };
  const paint = () => { const b = document.getElementById('nb-body'); if (b) b.innerHTML = bodyHtml(); };
  const repaintAll = () => A.rerender && A.rerender();
  A.actions.nbFilter = (el) => { F[el.name] = el.value; if (el.name === 'subject') F.tema = ''; el.name === 'subject' ? repaintAll() : paint(); };
  A.actions.nbSearch = u.debounce((el) => { F.q = el.value; paint(); }, 180);
  A.actions.nbReset = () => { Object.keys(F).forEach((k) => (F[k] = k === 'sort' ? 'disc' : '')); repaintAll(); };
  A.actions.nbQuick = (el) => { const q = el.dataset.q; Object.keys(F).forEach((k) => { if (k !== 'sort') F[k] = ''; }); if (q === 'chute') F.flag = 'chute'; else if (q === 'hoje') F.rev = 'hoje'; else if (q === 'dominado') F.rev = 'dominado'; else F.res = q; repaintAll(); };
  A.actions.nbTema = (el) => { Object.keys(F).forEach((k) => { if (k !== 'sort') F[k] = ''; }); F.subject = el.dataset.g; F.tema = el.dataset.t; repaintAll(); };

  /* ---------- Item: detalhe, edição, treino ---------- */
  const getIt = (occ) => nbOf().items[occ];
  const mutItem = (occ, fn, what) => A.data.mutateNotebook((nb) => { if (!nb || !nb.items[occ]) throw new Error('Item não encontrado.'); const it = nb.items[occ]; fn(it); it.updatedAt = u.now(); if (what) it.log.push({ at: u.now(), what }); return nb; });
  const reopen = (occ) => { const m = ui.topModal(); if (m) m.close(); openItem(occ); };

  function openItem(occ) {
    const it = getIt(occ); if (!it) return;
    const r = effResult(it);
    const att = (it.attempts || []).slice().reverse();
    const m = ui.modal({
      title: `${it.id} — ${label(it)}`, size: 'lg',
      body: `<div class="nb-head">${ui.subjectChip(subj(it.subjectId))}<strong>${esc(groupLabel(groupOf(it)))}</strong> · ${esc(it.tema)} → ${esc(it.subtopico)} ${resBadge(it)} ${it.flag ? `<span class="nb-r k">${it.flag === 'chute' ? 'chute' : 'dúvida'}</span>` : ''}</div>
        <p class="muted xs">${it.eventDate ? 'Data ' + u.fmtDate(it.eventDate) + ' · ' : ''}${it.event && it.source === 'import' ? 'Evento ' + esc(it.event) + ' · ' : ''}${it.source === 'manual' ? 'Registro manual · ' : ''}Resultado original: ${esc(it.result ? RES[it.result] : 'reforço')}</p>
        ${it.statement ? `<blockquote class="nb-q">${esc(it.statement)}</blockquote>` : ''}
        <p class="hint">Este item pode depender do texto, gráfico ou código do caderno original da prova — o enunciado acima é só o recorte registrado.</p>
        ${it.kind !== 'reforco' && it.gabarito ? `<button class="btn sm" data-action="nbReveal">Revelar resposta, gabarito e explicação</button><div class="nb-reveal" hidden><p><b>Sua marcação:</b> ${esc(it.marcacao || 'em branco')} · <b>Gabarito:</b> ${esc(it.gabarito)}</p><p>${esc(it.explanation)}</p>${it.importedNote ? `<p class="muted">Anotação importada: ${esc(it.importedNote)}</p>` : ''}</div>` : (it.explanation ? `<p>${esc(it.explanation)}</p>` : '')}
        ${it.result === 'pendente' ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>Pendente de confirmação.</b> ${it.resolution ? `Resolvido como <b>${it.resolution === 'E' ? 'marquei E (erro)' : 'deixei em branco'}</b>.` : 'Não conta como erro nem branco até você confirmar.'}<span class="row-actions wrap"><button class="btn sm" data-action="nbResolve" data-occ="${esc(occ)}" data-v="E">Marquei E</button><button class="btn sm" data-action="nbResolve" data-occ="${esc(occ)}" data-v="branco">Deixei em branco</button>${it.resolution ? `<button class="btn sm ghost" data-action="nbResolve" data-occ="${esc(occ)}" data-v="">Voltar a pendente</button>` : ''}</span></span></div>` : ''}
        <form id="nb-form" novalidate autocomplete="off"><div class="row2"><label class="field"><span>Causa do erro</span><select name="cause">${CAUSES.map(([v, t]) => `<option value="${v}" ${(it.cause || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>Marca</span><select name="flag"><option value="">Sem marca</option><option value="duvida" ${it.flag === 'duvida' ? 'selected' : ''}>Dúvida</option><option value="chute" ${it.flag === 'chute' ? 'selected' : ''}>Chute</option></select></label></div>
        <div class="row2"><label class="field"><span>Próxima revisão</span><input type="date" name="nextReview" value="${esc(it.nextReview || '')}"></label><div class="field"><span>Sugestões (não criam tempo)</span><div class="row-actions"><button type="button" class="btn sm" data-action="nbSuggest" data-d="1">+1 dia</button><button type="button" class="btn sm" data-action="nbSuggest" data-d="7">+7 dias</button><button type="button" class="btn sm" data-action="nbSuggest" data-d="30">+30 dias</button></div></div></div>
        <label class="field"><span>Referência ao caderno impresso</span><input name="printRef" maxlength="200" value="${esc(it.printRef || '')}" placeholder="${esc(label(it))} — ex.: página, coluna…"></label>
        <label class="field"><span>Minha anotação</span><textarea name="note" rows="3" maxlength="2000">${esc(it.note || '')}</textarea></label>
        <div class="row-actions wrap"><button type="submit" class="btn primary">Salvar campos</button><span class="form-error" role="alert"></span></div></form>
        <h4>Status de revisão: <span class="nb-s ${it.status}">${esc(STATUS[it.status])}</span></h4>
        <div class="row-actions wrap"><button class="btn sm" data-action="nbStatus" data-occ="${esc(occ)}" data-v="a_revisar">A revisar</button><button class="btn sm" data-action="nbStatus" data-occ="${esc(occ)}" data-v="em_revisao">Em revisão</button><button class="btn sm" data-action="nbStatus" data-occ="${esc(occ)}" data-v="dominado">Dominado</button>${it.status === 'dominado' ? `<button class="btn sm ghost" data-action="nbStatus" data-occ="${esc(occ)}" data-v="a_revisar" data-reopen="1">Reabrir</button>` : ''}</div>
        ${it.kind !== 'reforco' && it.gabarito ? `<h4>Treinar novamente</h4><button class="btn sm" data-action="nbTrain" data-occ="${esc(occ)}">Treinar com a solução oculta</button>` : ''}
        <h4>Histórico de treinos (${att.length})</h4>${att.length ? `<ul class="plain">${att.map((x) => `<li>${u.fmtDate(x.date)} · respondeu <b>${esc(x.answer === 'branco' ? 'em branco' : x.answer)}</b> · ${x.correct ? 'acertou' : 'não acertou'}</li>`).join('')}</ul>` : '<p class="muted xs">Nenhum treino registrado. Treinos não alteram o resultado original da prova.</p>'}
        ${(it.log || []).length ? `<details><summary class="muted xs">Alterações (${it.log.length})</summary><ul class="plain xs">${it.log.slice().reverse().map((x) => `<li>${u.fmtDate(u.dateOf(x.at))} ${u.fmtTime(x.at)} — ${esc(x.what)}</li>`).join('')}</ul></details>` : ''}`,
      footer: `${it.source === 'manual' ? `<button class="btn" data-action="nbEdit" data-occ="${esc(occ)}">Editar item</button>` : ''}<button class="btn ghost" data-action="nbArchive" data-occ="${esc(occ)}">${it.archived ? 'Desarquivar' : 'Arquivar'}</button><span class="spacer"></span><button class="btn" data-modal-close>Fechar</button>`
    });
    const form = m.el.querySelector('#nb-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const fd = new FormData(form), err = form.querySelector('.form-error');
      const nr = String(fd.get('nextReview') || '');
      if (nr && !u.isValidDate(nr)) { err.textContent = 'Data de revisão inválida.'; return; }
      try { await mutItem(occ, (x) => { x.cause = String(fd.get('cause') || '') || null; x.flag = String(fd.get('flag') || '') || null; x.nextReview = nr || null; x.printRef = String(fd.get('printRef') || '').slice(0, 200); x.note = String(fd.get('note') || '').slice(0, 2000); }, 'Campos editados'); ui.toast('Salvo.', { type: 'ok' }); }
      catch (ex) { err.textContent = ex.message; }
    });
  }
  A.actions.nbOpen = (el) => openItem(el.dataset.occ);
  A.actions.nbReveal = (el) => { const d = el.parentElement.querySelector('.nb-reveal'); d.hidden = !d.hidden; el.textContent = d.hidden ? 'Revelar resposta, gabarito e explicação' : 'Ocultar solução'; };
  A.actions.nbSuggest = (el) => { const inp = el.closest('form').querySelector('[name=nextReview]'); inp.value = u.addDays(today(), Number(el.dataset.d)); };
  A.actions.nbStatus = async (el) => { const occ = el.dataset.occ; await mutItem(occ, (x) => { x.status = el.dataset.v; }, el.dataset.reopen ? 'Reaberto' : 'Status: ' + STATUS[el.dataset.v]); reopen(occ); };
  A.actions.nbResolve = async (el) => {
    const occ = el.dataset.occ, v = el.dataset.v;
    await mutItem(occ, (x) => { x.resolution = v || null; x.resolvedAt = v ? u.now() : null; }, v ? 'Pendência resolvida: ' + (v === 'E' ? 'marquei E' : 'deixei em branco') : 'Voltou a pendente');
    ui.toast(v ? 'Pendência confirmada. Totais atualizados (sem lançar horas).' : 'Item voltou a pendente.', { type: 'ok' });
    if (ui.hasModal()) reopen(occ);
  };
  A.actions.nbArchive = async (el) => { const occ = el.dataset.occ, it = getIt(occ); await mutItem(occ, (x) => { x.archived = !x.archived; }, it.archived ? 'Desarquivado' : 'Arquivado'); ui.topModal() && ui.topModal().close(); ui.toast(it.archived ? 'Item desarquivado.' : 'Item arquivado (nada é apagado).', { type: 'ok' }); };
  A.actions.nbTrain = (el) => {
    const occ = el.dataset.occ, it = getIt(occ);
    const m = ui.modal({ title: `Treinar — ${it.id}`, size: 'md', body: `<blockquote class="nb-q">${esc(it.statement)}</blockquote><p class="hint">Solução oculta. Responda como na prova.</p><div id="nb-tr" class="row-actions wrap"><button class="btn" data-a="C">Certo</button><button class="btn" data-a="E">Errado</button><button class="btn" data-a="branco">Em branco</button></div>`, footer: '<span class="spacer"></span><button class="btn" data-modal-close>Fechar</button>' });
    m.el.querySelector('#nb-tr').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; const ans = b.dataset.a, ok = ans === it.gabarito;
      await mutItem(occ, (x) => { x.attempts.push({ at: u.now(), date: today(), answer: ans, correct: ok }); }, 'Treino registrado');
      m.el.querySelector('#nb-tr').outerHTML = `<p class="banner ${ok ? 'info' : 'warn'}"><span>${ok ? 'Acertou.' : 'Não acertou.'} Gabarito: <b>${esc(it.gabarito)}</b>.</span></p><p>${esc(it.explanation)}</p>`;
    });
  };

  /* ---------- Itens manuais ---------- */
  function openManual(it) {
    const isNew = !it;
    const d = it || { kind: 'outra', subjectId: (S.subjects.find((s) => !s.archived) || {}).id, eventDate: today(), result: 'erro', tema: '', subtopico: '', statement: '', frequency: null, examName: '', numero: null };
    ui.formModal({
      title: isNew ? 'Novo item no caderno' : 'Editar item', size: 'md', submitLabel: 'Salvar',
      body: `<label class="field"><span>Tipo</span><select name="kind"><option value="outra" ${d.kind === 'outra' ? 'selected' : ''}>Erro ou branco de outra prova</option><option value="reforco" ${d.kind === 'reforco' ? 'selected' : ''}>Tópico de reforço (sem erro — não entra nas estatísticas de prova)</option></select></label>
        <div class="row2"><label class="field"><span>Prova/simulado (nome)</span><input name="examName" maxlength="80" value="${esc(d.examName || '')}"></label><label class="field"><span>Data</span><input type="date" name="date" value="${esc(d.eventDate || '')}"></label></div>
        <div class="row2"><label class="field"><span>Nº da questão (opcional)</span><input type="number" name="numero" min="1" max="999" value="${esc(d.numero == null ? '' : d.numero)}"></label><label class="field"><span>Resultado (só para erro/branco)</span><select name="result"><option value="erro" ${d.result === 'erro' ? 'selected' : ''}>Erro</option><option value="branco" ${d.result === 'branco' ? 'selected' : ''}>Em branco</option></select></label></div>
        <label class="field"><span>Disciplina</span><select name="subjectId">${ui.subjectOptions(d.subjectId)}</select></label>
        <div class="row2"><label class="field"><span>Tema</span><input name="tema" maxlength="200" value="${esc(d.tema)}" required></label><label class="field"><span>Subtópico</span><input name="subtopico" maxlength="300" value="${esc(d.subtopico)}"></label></div>
        <label class="field"><span>Enunciado/descrição (opcional)</span><textarea name="statement" rows="3" maxlength="6000">${esc(d.statement)}</textarea></label>
        <label class="field"><span>Frequência (opcional — quantas vezes aparece; 0 ou mais)</span><input type="number" name="frequency" min="0" step="1" value="${esc(d.frequency == null ? '' : d.frequency)}"></label>`,
      onSubmit: async (fd) => {
        const kind = fd.get('kind'), date = String(fd.get('date') || ''), sid = fd.get('subjectId'), tema = String(fd.get('tema') || '').trim();
        if (date && !u.isValidDate(date)) return 'Data inválida.';
        if (!subj(sid)) return 'Selecione a disciplina.';
        if (!tema) return 'Informe o tema.';
        const nm = String(fd.get('numero') || ''), freq = String(fd.get('frequency') || '');
        if (nm && !(Number.isInteger(Number(nm)) && Number(nm) >= 1 && Number(nm) <= 999)) return 'Número da questão inválido.';
        if (freq && !(Number.isInteger(Number(freq)) && Number(freq) >= 0)) return 'Frequência deve ser um inteiro ≥ 0.';
        const vals = { kind, examName: String(fd.get('examName') || '').trim() || null, eventDate: date || null, numero: nm ? Number(nm) : null, result: kind === 'reforco' ? null : fd.get('result'), subjectId: sid, tema, subtopico: String(fd.get('subtopico') || '').trim(), statement: String(fd.get('statement') || ''), frequency: freq ? Number(freq) : null };
        await A.data.mutateNotebook((nb) => {
          nb = nb || emptyNb();
          if (isNew) { const k = Object.values(nb.items).filter((x) => x.source === 'manual').length + 1; let id = 'M' + String(k).padStart(3, '0'); while (nb.items['manual|' + id]) id = 'M' + String(++k).padStart(3, '0'); nb.items['manual|' + id] = newItem({ ...vals, occ: 'manual|' + id, id, event: 'manual', source: 'manual', prova: null }); }
          else { const x = nb.items[it.occ]; Object.assign(x, vals, { updatedAt: u.now() }); x.log.push({ at: u.now(), what: 'Item editado' }); }
          return nb;
        });
        ui.toast('Item salvo.', { type: 'ok' });
      }
    });
  }
  A.actions.nbNew = () => openManual(null);
  A.actions.nbEdit = (el) => { const it = getIt(el.dataset.occ); if (ui.topModal()) ui.topModal().close(); if (it) openManual(it); };

  /* ---------- Exportar e imprimir ---------- */
  const csvSafe = (v) => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
  A.actions.nbExport = () => {
    const nb = nbOf();
    ui.modal({ title: 'Exportar caderno (privado)', size: 'sm', body: '<p>Os arquivos contêm seus dados pessoais de estudo. Guarde-os apenas em local privado — nunca em repositório público.</p>', footer: '<button class="btn" data-x="csv">CSV</button><button class="btn primary" data-x="json">JSON</button><span class="spacer"></span><button class="btn" data-modal-close>Fechar</button>' }).el.addEventListener('click', (e) => {
      const x = e.target.dataset && e.target.dataset.x; if (!x) return;
      const st = `${u.dateOf(u.now()).replace(/-/g, '')}-${u.fmtTime(u.now()).replace(':', '')}`;
      if (x === 'json') u.download(`anpd-caderno-de-erros-${st}.json`, JSON.stringify({ format: 'anpd-error-notebook', formatVersion: 1, exportedAt: new Date().toISOString(), notebook: nb }, null, 2), 'application/json');
      else {
        const rows = [['ID', 'Evento', 'Data', 'Prova', 'Nº', 'Bloco', 'Disciplina', 'Tema', 'Subtópico', 'Resultado', 'Chute/dúvida', 'Status', 'Próxima revisão', 'Causa', 'Anotação', 'Treinos', 'Arquivado']];
        allItems().forEach((it) => rows.push([it.id, it.event, it.eventDate, it.prova, it.numero, it.bloco, groupLabel(groupOf(it)), it.tema, it.subtopico, effResult(it) || 'reforço', it.flag, STATUS[it.status], it.nextReview, (CAUSES.find((c) => c[0] === (it.cause || '')) || [])[1], it.note, (it.attempts || []).length, it.archived ? 'sim' : 'não'].map(csvSafe)));
        u.download(`anpd-caderno-de-erros-${st}.csv`, u.toCSV(rows), 'text/csv');
      }
    });
  };
  A.actions.nbPrint = () => {
    const list = allItems().filter((it) => passes(it) && !it.archived && it.status !== 'dominado');
    const tree = buildTree(list);
    const root = document.createElement('div'); root.id = 'print-root';
    root.innerHTML = `<h1>Lista de reforço — Caderno de erros</h1><p>${u.fmtDate(today())} · ${list.length} item(ns) (sem resposta, gabarito ou explicação)</p>` + (tree.length ? tree.map((G) => `<h2>${esc(groupLabel(G.key))}</h2>` + G.themes.map((T) => `<h3>${esc(T.name)}</h3><ul>${T.subs.map((s) => `<li><b>${esc(s.name)}</b>: ${s.items.map((i) => `${esc(i.id)}${effResult(i) ? ' (' + (effResult(i) === 'erro' ? 'erro' : effResult(i) === 'branco' ? 'branco' : 'pendente') + ')' : ' (reforço)'}${i.nextReview ? ' rev. ' + u.fmtDM(i.nextReview) : ''}`).join(', ')}</li>`).join('')}</ul>`).join('')).join('') : '<p>Nada a imprimir para os filtros atuais.</p>');
    document.body.appendChild(root); document.documentElement.classList.add('printing');
    const done = () => { document.documentElement.classList.remove('printing'); root.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(() => { try { window.print(); } catch (e) { done(); } }, 50);
  };

  /* ---------- Importação: prévia → backup → aplicação atômica ---------- */
  const FPK = () => A.plan.FP_STORES;
  const blockers = () => {
    const b = [];
    if (S.active) b.push('Há um cronômetro ativo. Finalize ou cancele antes de gravar.');
    if (calc.validSessions().length === 0) b.push('Nenhum registro de estudo neste navegador (histórico vazio). Se você já estudou, este não é o navegador com seus dados — restaure o backup antes. Nada será gravado.');
    return b;
  };
  function buildNext(cur, parsed, sel) {
    const nb = cur || emptyNb(); nb.items = nb.items || {}; nb.events = nb.events || {}; nb.adjustments = nb.adjustments || {};
    const st = { created: 0, kept: 0, differ: 0 };
    if (sel.cad) {
      parsed.items.forEach((p) => {
        const ex = nb.items[p.occ];
        if (!ex) { nb.items[p.occ] = newItem(p); st.created++; }
        else { st.kept++; if (ex.statement !== p.statement || ex.tema !== p.tema || ex.subtopico !== p.subtopico || ex.result !== p.result) st.differ++; }
      });
      nb.events[parsed.event.id] = { id: parsed.event.id, date: parsed.event.date, summary: parsed.event.summary, importedAt: u.now() };
    }
    if (sel.keepAdj && parsed.entries.length) nb.adjSource = { event: parsed.event ? parsed.event.id : null, entries: parsed.entries.map((e) => ({ id: e.id, date: e.date, dd: e.dd, subjectId: e.subjectId, role: e.role, review: e.review, text: e.text, suggest: e.suggest, ambiguous: e.ambiguous })), savedAt: u.now() };
    sel.apply.forEach(({ e, key }) => {
      Object.keys(nb.adjustments).forEach((k) => { nb.adjustments[k] = nb.adjustments[k].filter((x) => x.id !== e.id); if (!nb.adjustments[k].length) delete nb.adjustments[k]; });
      (nb.adjustments[key] = nb.adjustments[key] || []).push({ id: e.id, text: e.text, from: e.dd + (e.subjectId ? ' ' + e.subjectId : ''), review: e.review, at: u.now() });
    });
    nb.__st = st; // removido por commit() antes de gravar
    return nb;
  }
  async function commit(bk, parsed, sel) {
    let stats = null;
    const expect = Object.keys(nbOf().items).length;
    const saved = await A.data.mutateNotebook((cur) => { const nb = buildNext(cur, parsed, sel); stats = nb.__st; delete nb.__st; return nb; }, {
      stores: FPK(),
      async guard(t) {
        const cur = await A.plan.fpFromTx(t);
        if (cur.active) throw new Error('Um cronômetro foi iniciado depois do backup. Nada foi gravado.');
        for (const k of Object.keys(bk.fp)) if (cur[k] !== bk.fp[k]) throw new Error(`Os dados mudaram depois do backup (“${k}”). Nada foi gravado — refaça o backup e tente de novo.`);
      },
      async verify(t, next) {
        const cur = await A.plan.fpFromTx(t);
        for (const k of FPK()) if (cur[k] !== bk.fp[k]) throw new Error(`Verificação falhou: “${k}” foi alterado indevidamente. Gravação revertida.`);
        if (Object.keys(next.items).length !== expect + (stats ? stats.created : 0)) throw new Error('Verificação falhou: contagem de itens inesperada. Gravação revertida.');
      }
    });
    return { saved, stats };
  }

  function importPreviewHtml(p, an) {
    const nb = nbOf();
    const byP = {}; p.items.forEach((i) => { (byP[i.prova] = byP[i.prova] || { erro: 0, branco: 0, pendente: 0 })[i.result]++; });
    const exist = p.items.filter((i) => nb.items[i.occ]).length, fresh = p.items.length - exist;
    const sm = p.event.summary;
    const bats = S.batteries.filter((b) => !b.deletedAt && b.date === p.event.date).length;
    const pend = p.items.filter((i) => i.result === 'pendente');
    const sc = (() => { if (!sm) return ''; const P = Object.values(sm.provas), a = u.sum(P, (x) => x.acertos || 0), e = u.sum(P, (x) => x.erros || 0), b = u.sum(P, (x) => x.brancos || 0); return pend.length === 1 ? `<p class="hint">Cenários (do resumo do arquivo): marcou E → ${a} acertos, ${e + 1} erros, ${b} brancos, líquidos ${a - e - 1} · em branco → ${a} acertos, ${e} erros, ${b + 1} brancos, líquidos ${a - e}. Não são somados às horas.</p>` : ''; })();
    const adjRows = an.map((r, i) => `<tr><td><input type="checkbox" class="imp-e" data-i="${i}" ${r.pre ? 'checked' : ''} ${!r.cands.length ? 'disabled' : ''} aria-label="Aplicar orientação ${i + 1}"></td><td>${esc(r.e.dd)} ${esc(r.e.subjectId || '—')}${r.e.role ? ' ' + esc(r.e.role) : ''}${r.e.review ? ' [R]' : ''}</td><td class="nb-adjtext">${esc(r.e.text)}</td><td><select class="imp-t" data-i="${i}" ${!r.cands.length ? 'disabled' : ''}><option value="">(não aplicar)</option>${r.cands.map((a) => `<option value="${esc(a.planKey)}" ${r.sug && r.sug.id === a.id ? 'selected' : ''}>${u.fmtDM(a.date)} · ${esc(a.subjectId)} · ${esc((a.topic || '').slice(0, 40))}</option>`).join('')}</select></td><td>${esc(r.state)}</td></tr>`).join('');
    return `${p.warnings.length ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>Avisos (não bloqueiam):</b><ul class="plain">${p.warnings.slice(0, 8).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></span></div>` : ''}
      ${p.adjOnly ? '' : `<section><h4>Caderno — evento ${esc(p.event.id)} (${u.fmtDate(p.event.date)})</h4>
      <label class="check"><input type="checkbox" id="imp-cad" checked><span>Importar o caderno de erros (${p.items.length} ocorrências únicas)</span></label>
      <table class="table compact"><thead><tr><th>Prova</th><th class="num">Erros</th><th class="num">Brancos</th><th class="num">Pendentes</th></tr></thead><tbody>${Object.entries(byP).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v.erro}</td><td class="num">${v.branco}</td><td class="num">${v.pendente}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${u.sum(Object.values(byP), (v) => v.erro)}</b></td><td class="num"><b>${u.sum(Object.values(byP), (v) => v.branco)}</b></td><td class="num"><b>${u.sum(Object.values(byP), (v) => v.pendente)}</b></td></tr></tbody></table>
      <p class="muted xs">${fresh} nova(s) · ${exist} já existente(s) (preservadas: revisões, notas, resolução e ajustes não são sobrescritos). Pendência: ${pend.length ? esc(pend.map((i) => i.id).join(', ')) + ' — não conta como erro nem branco até você confirmar' : 'nenhuma'}. ${bats ? `Desempenho já tem ${bats} bateria(s) em ${u.fmtDate(p.event.date)}: vínculo por referência, sem somar.` : ''}</p>${sc}</section>`}
      ${p.entries.length ? `<section><h4>Orientações de revisão do plano semanal (${p.entries.length})</h4>
        ${an.length && an[0].state === 'aguardando' ? `<div class="banner info">${u.icon('info', 16)}<span>A Semana 02 ainda não foi ativada neste navegador. As orientações podem ser guardadas e oferecidas depois, quando o plano estiver ativo.</span></div>` : ''}
        <label class="check"><input type="checkbox" id="imp-keep" checked><span>Guardar as orientações neste navegador (privadas; oferecer depois)</span></label>
        ${an.length && an[0].state !== 'aguardando' ? `<label class="check"><input type="checkbox" id="imp-adj" checked><span>Aplicar agora as orientações marcadas abaixo como nota privada nos blocos (não altera assunto, tempo, metas nem blocos concluídos/iniciados)</span></label>
        <div class="tscroll"><table class="table compact"><thead><tr><th></th><th>Orientação</th><th>Texto</th><th>Bloco-alvo</th><th>Situação</th></tr></thead><tbody>${adjRows}</tbody></table></div>` : ''}</section>` : ''}`;
  }

  function openImport(prefill) {
    const m = ui.modal({
      title: 'Importar TXT ou JSON — caderno de erros', size: 'xl',
      body: `<p class="hint">O arquivo é lido apenas neste navegador (UTF-8), nunca enviado pela rede. Primeiro você vê uma prévia; nada é gravado até o backup ser feito e confirmado.</p><label class="field"><span>Arquivo (.txt ou .json)</span><input type="file" id="imp-file" accept=".txt,.json,text/plain,application/json"></label><div id="imp-body"></div><div id="imp-status" class="note" aria-live="polite" hidden></div>`,
      footer: '<span class="spacer"></span><button class="btn" data-modal-close id="imp-cancel">Cancelar</button><button class="btn primary" id="imp-go" disabled>Fazer backup e importar</button>'
    });
    const $ = (id) => m.el.querySelector('#' + id), st = $('imp-status'), go = $('imp-go');
    const say = (msg, cls) => { st.hidden = false; st.className = 'note ' + (cls || ''); st.innerHTML = msg; };
    let parsed = null, an = [], bk = null, busy = false;
    const show = (p) => {
      parsed = p; const body = $('imp-body');
      if (p.errors.length) { body.innerHTML = `<div class="banner warn">${u.icon('alert', 16)}<span><b>Arquivo não aceito — nada foi alterado.</b><ul class="plain">${p.errors.slice(0, 12).map((e) => `<li>${esc(e)}</li>`).join('')}${p.errors.length > 12 ? `<li>… e mais ${p.errors.length - 12}.</li>` : ''}</ul></span></div>`; go.disabled = true; return; }
      an = analyzeAdj(p.entries);
      const bl = blockers();
      body.innerHTML = (bl.length ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>Não é possível gravar agora:</b><ul class="plain">${bl.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></span></div>` : '') + importPreviewHtml(p, an);
      go.disabled = bl.length > 0; go.dataset.phase = ''; bk = null;
    };
    $('imp-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      if (f.size > MAX_FILE) { show({ errors: ['Arquivo grande demais (limite 5 MB).'] }); return; }
      let text; try { text = await f.text(); } catch (ex) { show({ errors: ['Não foi possível ler o arquivo.'] }); return; }
      show(parseImportText(text));
    });
    const selection = () => {
      const cad = !!($('imp-cad') && $('imp-cad').checked), adj = !!($('imp-adj') && $('imp-adj').checked), keepAdj = !!($('imp-keep') && $('imp-keep').checked) || adj;
      const apply = [];
      if (adj) m.el.querySelectorAll('.imp-e:checked').forEach((c) => { const i = Number(c.dataset.i), key = m.el.querySelector(`.imp-t[data-i="${i}"]`).value; if (key && an[i]) apply.push({ e: an[i].e, key }); });
      return { cad, keepAdj, apply };
    };
    go.addEventListener('click', async () => {
      if (busy || !parsed || parsed.errors.length) return; busy = true; go.disabled = true;
      try {
        const sel = selection();
        if (!sel.cad && !sel.keepAdj && !sel.apply.length) throw new Error('Nada selecionado para importar.');
        if (!bk) {
          const bl = blockers(); if (bl.length) throw new Error(bl[0]);
          bk = await A.plan.makeBackup((msg) => say(msg));
          say(`<b>Backup concluído e validado.</b> Arquivo <code>${esc(bk.name)}</code> · ${(bk.bytes / 1024).toFixed(0)} KB · SHA-256 <code>${bk.hash.slice(0, 16)}…</code> · conferência: ${esc(bk.how)}. Cópia local independente criada.` + (bk.verified ? '' : '<br><label class="check"><input type="checkbox" id="imp-saved"><span>Confirmo que o arquivo foi salvo no meu computador e abre normalmente.</span></label>'), 'ok');
          go.dataset.phase = 'apply'; go.textContent = 'Aplicar agora'; const sv = $('imp-saved'); go.disabled = !!sv; if (sv) sv.addEventListener('change', () => { go.disabled = !sv.checked; });
          busy = false; return;
        }
        say('Gravando com verificação (tudo ou nada)…');
        const { stats } = await commit(bk, parsed, sel);
        say(`<b>Importação concluída.</b> ${stats.created} item(ns) novo(s), ${stats.kept} já existente(s) preservado(s)${stats.differ ? ` (${stats.differ} com conteúdo diferente do arquivo — mantido o que já estava salvo)` : ''}${sel.apply.length ? `, ${sel.apply.length} orientação(ões) aplicada(s) como nota privada` : ''}. Sessões, horas, metas e Desempenho não foram alterados.`, 'ok');
        go.remove(); $('imp-cancel').textContent = 'Fechar';
      } catch (ex) { say(`<b>Nada foi gravado.</b> ${esc(ex.message || String(ex))}`, 'err'); bk = null; go.dataset.phase = ''; go.textContent = 'Fazer backup e importar'; go.disabled = blockers().length > 0; }
      busy = false;
    });
    if (prefill) show(prefill);
  }
  A.actions.nbImport = () => openImport(null);
  A.actions.nbAdjOpen = () => {
    const src = nbOf().adjSource; if (!src) return;
    openImport({ adjOnly: true, errors: [], warnings: [], items: [], event: { id: src.event, date: today(), summary: null }, entries: src.entries.map((e) => ({ ...e })) });
    // modo só-ajustes: oculta a seção do caderno
    const m = ui.topModal(); const f = m.el.querySelector('#imp-file'); if (f) f.closest('label').hidden = true;
  };
  A.actions.nbAdjUndo = async () => {
    if (!(await ui.confirm({ title: 'Desfazer ajustes', message: 'Remover somente as notas de ajuste de revisão dos blocos? O caderno, os blocos, as horas e as metas não mudam. (Uma cópia local de recuperação é criada antes.)', okLabel: 'Desfazer ajustes' }))) return;
    await A.data.snapshot('antes-desfazer-ajustes');
    await A.data.mutateNotebook((nb) => { nb.adjustments = {}; return nb; });
    ui.toast('Ajustes desfeitos. As orientações continuam guardadas para reaplicar.', { type: 'ok' });
  };

  /* ---------- Mesclagem de backups ---------- */
  function merge(cur, inc) {
    const out = clone(cur || emptyNb()); out.items = out.items || {}; out.events = out.events || {}; out.adjustments = out.adjustments || {};
    Object.entries(inc.items || {}).forEach(([k, it]) => {
      const c = out.items[k];
      if (!c) { out.items[k] = it; return; }
      const keep = (it.updatedAt || 0) > (c.updatedAt || 0) ? clone(it) : c;
      const seen = new Set();
      keep.attempts = [...(c.attempts || []), ...(it.attempts || [])].filter((a) => { const s = a.at + a.answer; if (seen.has(s)) return false; seen.add(s); return true; }).sort((a, b) => a.at - b.at);
      keep.log = [...(c.log || []), ...(it.log || [])].filter((a, i, arr) => arr.findIndex((b) => b.at === a.at && b.what === a.what) === i).sort((a, b) => a.at - b.at);
      out.items[k] = keep;
    });
    Object.entries(inc.events || {}).forEach(([k, e]) => { if (!out.events[k]) out.events[k] = e; });
    Object.entries(inc.adjustments || {}).forEach(([k, l]) => { out.adjustments[k] = out.adjustments[k] || l; });
    out.adjSource = out.adjSource || inc.adjSource || null;
    out.updatedAt = Math.max(out.updatedAt || 0, inc.updatedAt || 0);
    return out;
  }

  A.notebook = { parseImportText, parseAjustes, analyzeAdj, effResult, groupOf, cnt, merge, scenarios, F, blockers };
})();
