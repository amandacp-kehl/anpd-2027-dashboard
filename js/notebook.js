/* Caderno de erros — dados 100% locais (IndexedDB, chave meta "notebook"). Nada é gravado ao abrir a página:
 * só ações do usuário gravam, sempre de forma atômica (lê o registro atual dentro da transação). Importações em lote
 * exigem prévia + backup completo validado + confirmação (mesmo fluxo da Semana 02). Todo texto é escapado; nada é executado. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, esc = u.esc;
  const n = u.norm;

  const CAUSES = [['', 'Não identificada'], ['nao_conhecia', 'Não conhecia o conteúdo'], ['confusao', 'Confusão entre conceitos'], ['atencao', 'Falta de atenção'], ['interpretacao', 'Interpretação do enunciado'], ['calculo', 'Erro de cálculo'], ['formula', 'Esquecimento de fórmula'], ['excecao', 'Confusão com exceção legal'], ['tempo', 'Falta de tempo'], ['chute', 'Chute'], ['outro', 'Outro'], ['conteudo', 'Falta de conteúdo'], ['memoria', 'Memorização'], ['tecnica', 'Técnica de prova']];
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
    if (g === 'CE09:SQL') return 'SQL';
    if (g === 'CE09:BD') return 'Banco de Dados';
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

  /* ---------- Acesso e gravação de itens (a interface fica em notebook-ui.js) ---------- */
  const getIt = (occ) => nbOf().items[occ];
  const mutItem = (occ, fn, what) => A.data.mutateNotebook((nb) => { if (!nb || !nb.items[occ]) throw new Error('Item não encontrado.'); const it = nb.items[occ]; fn(it); it.updatedAt = u.now(); if (what) it.log.push({ at: u.now(), what }); return nb; });
  A.actions.nbResolve = async (el) => {
    const occ = el.dataset.occ, v = el.dataset.v;
    await mutItem(occ, (x) => { x.resolution = v || null; x.resolvedAt = v ? u.now() : null; }, v ? 'Pendência resolvida: ' + (v === 'E' ? 'marquei E' : 'deixei em branco') : 'Voltou a pendente');
    ui.toast(v ? 'Pendência confirmada. Totais atualizados (sem lançar horas).' : 'Item voltou a pendente.', { type: 'ok' });
  };
  A.actions.nbArchive = async (el) => { const occ = el.dataset.occ, it = getIt(occ); await mutItem(occ, (x) => { x.archived = !x.archived; }, it.archived ? 'Desarquivado' : 'Arquivado'); ui.toast(it.archived ? 'Questão desarquivada.' : 'Questão arquivada (nada é apagado).', { type: 'ok' }); };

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
    const adjRows = an.map((r, i) => `<tr><td><input type="checkbox" class="imp-e" data-i="${i}" ${r.pre ? 'checked' : ''} ${!r.cands.length ? 'disabled' : ''} aria-label="Aplicar orientação ${i + 1}"></td><td>${esc(r.e.dd)} · ${esc(r.e.subjectId ? (r.e.role === 'SQL' ? 'SQL' : r.e.role === 'BD' ? 'Banco de Dados' : subjName(r.e.subjectId)) : 'Geral')}${r.e.review ? ' (revisão)' : ''}</td><td class="nb-adjtext">${esc(r.e.text)}</td><td><select class="imp-t" data-i="${i}" ${!r.cands.length ? 'disabled' : ''}><option value="">(não aplicar)</option>${r.cands.map((a) => `<option value="${esc(a.planKey)}" ${r.sug && r.sug.id === a.id ? 'selected' : ''}>${u.fmtDM(a.date)} · ${esc(subjName(a.subjectId))} · ${esc((a.topic || '').slice(0, 40))}</option>`).join('')}</select></td><td>${esc(r.state)}</td></tr>`).join('');
    return `${p.warnings.length ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>Avisos (não bloqueiam):</b><ul class="plain">${p.warnings.slice(0, 8).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></span></div>` : ''}
      ${p.adjOnly ? '' : `<section><h4>Caderno — evento ${esc(p.event.id)} (${u.fmtDate(p.event.date)})</h4>
      <label class="check"><input type="checkbox" id="imp-cad" checked><span>Importar o caderno de erros (${p.items.length} ocorrências únicas)</span></label>
      <table class="table compact"><thead><tr><th>Prova</th><th class="num">Erros</th><th class="num">Brancos</th><th class="num">Pendentes</th></tr></thead><tbody>${Object.entries(byP).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v.erro}</td><td class="num">${v.branco}</td><td class="num">${v.pendente}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${u.sum(Object.values(byP), (v) => v.erro)}</b></td><td class="num"><b>${u.sum(Object.values(byP), (v) => v.branco)}</b></td><td class="num"><b>${u.sum(Object.values(byP), (v) => v.pendente)}</b></td></tr></tbody></table>
      <p class="muted xs">${fresh} nova(s) · ${exist} já existente(s) (preservadas: revisões, notas, resolução e ajustes não são sobrescritos). Pendência: ${pend.length ? esc(pend.map((i) => label(i)).join(', ')) + ' — não conta como erro nem branco até você confirmar' : 'nenhuma'}. ${bats ? `Desempenho já tem ${bats} bateria(s) em ${u.fmtDate(p.event.date)}: vínculo por referência, sem somar.` : ''}</p>${sc}</section>`}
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

  A.notebook = { CAUSES, STATUS, RES, subj, subjName, groupSubject, groupLabel, label, overdue, getIt, mutItem, nbOf, allItems, examItems, emptyNb, today, n, parseImportText, parseAjustes, analyzeAdj, effResult, groupOf, cnt, merge, scenarios, blockers, planActs, isOpenBlock };
})();
