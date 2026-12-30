/* Plano da Semana 02 (28/12/2026 a 03/01/2027) — aplicação OPCIONAL, com backup prévio e mesclagem segura.
 * Este arquivo NÃO grava nada ao carregar: a única gravação ocorre quando o usuário confirma, no modal, depois do backup.
 * Chave fixa de cada bloco: S02|data|ID|papel  (independe do texto e da posição; reaplicar não duplica nem sobrescreve edições). */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, ui = A.ui, calc = A.calc, esc = u.esc;

  const PLAN = {
    id: 'S02', name: 'Semana 02', start: '2026-12-28', end: '2027-01-03', dayMin: [570, 540, 570, 540, 540, 540, 600],
    rows: [
      "2026-12-28 | CE01 | 90 | Frequências simples e acumuladas, tamanho da amostra e leitura de histogramas. Reconstruir duas tabelas",
      "2026-12-28 | CB01 | 30 | Regência e distinção entre objeto indireto e complemento nominal",
      "2026-12-28 | DI01 | 40 | Duas redações · Transparência ativa e proteção dos dados no poder público",
      "2026-12-28 | DI02 | 50 | Dois casos · Triagem de denúncias por classificação e validação de modelo",
      "2026-12-28 | CE04 | 30 | Funções, escopo e retorno. Escrever três funções e testar casos-limite",
      "2026-12-28 | CE09 | 60 | SQL · SELECT, filtros, COUNT, SUM, AVG, GROUP BY e HAVING. Executar seis consultas",
      "2026-12-28 | CE09 | 30 | BD · Chaves primárias e estrangeiras, cardinalidade e integridade referencial",
      "2026-12-28 | CE06 | 30 | Treino, validação, teste e sobreajuste. Diagnosticar três cenários",
      "2026-12-28 | CE10 | 60 | Retomada. Dados estruturados, semiestruturados e não estruturados. Aplicar as fases do CRISP-DM a um projeto",
      "2026-12-28 | CB08 | 60 | Retomada. Decreto 7.724/2012, pedido, prazos e recursos. Lei seca e questões",
      "2026-12-28 | CE12 | 30 | Retomada. Captura e agente-principal em dois casos",
      "2026-12-28 | DI03 | 30 | Corrigir e reescrever a conclusão e as conexões de um texto anterior",
      "2026-12-28 | SI02 | 30 | [R] Consolidar resultados disponíveis das provas de 27/12 e separar erros, dúvidas e chutes",
      "2026-12-29 | CE02 | 90 | União, interseção, complemento e diagrama de Venn. Resolver tabelas de dupla entrada",
      "2026-12-29 | CB01 | 30 | Crase com a qual, as quais e cujo. Justificar cada preposição",
      "2026-12-29 | DI01 | 40 | Duas redações · Autonomia e controle das agências reguladoras",
      "2026-12-29 | DI02 | 50 | Dois casos · Classificação de risco e custo de falsos positivos",
      "2026-12-29 | CE04 | 30 | Compreensões de listas e dicionários. Reescrever laços",
      "2026-12-29 | CE09 | 30 | SQL · INNER JOIN com duas tabelas e filtros. Executar quatro consultas",
      "2026-12-29 | CE09 | 30 | BD · Modelagem entidade-relacionamento. Desenhar associações 1:N e N:N",
      "2026-12-29 | CE06 | 30 | Matriz de confusão. Identificar VP, VN, FP e FN",
      "2026-12-29 | CB04 | 60 | Lei 13.848/2019. Autonomia, decisões colegiadas, consulta e audiência",
      "2026-12-29 | CB03 | 60 | Lei 9.784/1999. Competência, delegação, avocação e impedimento",
      "2026-12-29 | CE05 | 60 | Ausentes, inconsistências e duplicatas. Limpar uma tabela e documentar escolhas",
      "2026-12-29 | CB02 | 30 | Lei seca. Decreto 1.171 e Lei 12.813. Resolver cinco casos de conflito de interesses",
      "2026-12-30 | CE01 | 90 | [R] Revisão 1. Médias, mediana agrupada, moda, quartis, boxplot e dispersão. Refazer questões sem consulta",
      "2026-12-30 | CB01 | 30 | Partícula se, sujeito paciente e concordância",
      "2026-12-30 | DI01 | 40 | Duas redações · Proteção integral e melhor interesse no ambiente digital",
      "2026-12-30 | DI02 | 50 | Dois casos · Viés de seleção em dados de fiscalização",
      "2026-12-30 | CE04 | 60 | Arquivos CSV, leitura e exceções. Contar registros válidos",
      "2026-12-30 | CE09 | 30 | SQL · LEFT JOIN, valores NULL e diferença entre filtro em ON e WHERE",
      "2026-12-30 | CE09 | 30 | BD · Integridade e restrições NOT NULL, UNIQUE e CHECK",
      "2026-12-30 | CE06 | 60 | Calcular acurácia, precisão, revocação e F1. Interpretar classes desbalanceadas",
      "2026-12-30 | CB06 | 60 | ECA Digital e Decreto 12.880/2026. Avançar após o art. 8º, aferição de idade e supervisão parental",
      "2026-12-30 | CE11 | 45 | Externalidades, bens públicos e assimetria. Separar risco moral de seleção adversa",
      "2026-12-30 | CE08 | 45 | [R] PLN. TF, DF, TF-IDF, n-gramas e embeddings. Comparar exemplos",
      "2026-12-30 | DI03 | 30 | Rever encadeamento, introdução e conclusão de dois textos",
      "2026-12-31 | CE02 | 90 | Probabilidade condicional e independência. Comparar P(A dado B) e P(B dado A)",
      "2026-12-31 | CB01 | 30 | Coesão, referentes e conectores. Reescrever três períodos",
      "2026-12-31 | DI01 | 40 | Duas redações · Direitos dos titulares e papel do encarregado",
      "2026-12-31 | DI02 | 50 | Dois casos · Dados ausentes e prevenção de vazamento na preparação",
      "2026-12-31 | CE04 | 30 | Módulos, importações e organização de rotinas reutilizáveis",
      "2026-12-31 | CE09 | 30 | SQL · COUNT(*) e COUNT(coluna), NULL, DISTINCT e agrupamentos",
      "2026-12-31 | CE09 | 30 | BD · Dependências funcionais e primeira forma normal",
      "2026-12-31 | CE06 | 30 | Árvores de decisão, profundidade e generalização",
      "2026-12-31 | CB05 | 45 | LGPD. Direitos do titular e agentes de tratamento. Lei seca e casos",
      "2026-12-31 | CB09 | 45 | Resolução 18/2024. Encarregado, atribuições e conflitos",
      "2026-12-31 | CE07 | 60 | Neurônio, pesos, viés e ativação. Desenhar uma rede simples",
      "2026-12-31 | CE05 | 30 | Separação de treino e teste antes de ajustar transformações",
      "2026-12-31 | CB03 | 30 | [R] Lei 8.112. Provimento, posse, exercício e prazos",
      "2027-01-01 | CE03 | 90 | Introdução à correlação. Dispersão, sinal, magnitude, outliers e causalidade. Interpretar gráficos",
      "2027-01-01 | CB01 | 30 | Pontuação de orações restritivas e explicativas",
      "2027-01-01 | DI01 | 40 | Duas redações · Transparência e deveres das plataformas",
      "2027-01-01 | DI02 | 50 | Dois casos · Agrupamento de reclamações sem rótulos",
      "2027-01-01 | CE04 | 30 | Testes com assert e depuração de rotinas de contagem",
      "2027-01-01 | CE09 | 30 | SQL · Subconsultas simples com IN e EXISTS",
      "2027-01-01 | CE09 | 30 | BD · Segunda e terceira formas normais. Decompor tabela pequena",
      "2027-01-01 | CE06 | 30 | K-means, distância, centroides e efeito da escala",
      "2027-01-01 | CB07 | 60 | Marco Civil e decretos 12.975 e 12.976. Responsabilidade, canais e transparência",
      "2027-01-01 | CE12 | 60 | Regulação por incentivos, preço-teto e custo de serviço",
      "2027-01-01 | CE08 | 45 | Comparar Word2Vec, GloVe e BERT. Aplicar a reconhecimento de entidades",
      "2027-01-01 | CB04 | 45 | AIR, avaliação de resultado e agenda regulatória",
      "2027-01-02 | DI01 | 40 | Duas redações · Competências e organização da ANPD",
      "2027-01-02 | DI02 | 50 | Dois casos · Qualidade dos dados e desempenho de um classificador",
      "2027-01-02 | CE04 | 30 | Geradores e iteração sobre registros",
      "2027-01-02 | CE09 | 30 | SQL · Consultas com JOIN, GROUP BY e HAVING na mesma instrução",
      "2027-01-02 | CE09 | 30 | BD · Índices e custos de leitura e escrita",
      "2027-01-02 | CE06 | 30 | KNN e comparação com K-means",
      "2027-01-02 | CB09 | 30 | Novo regimento da ANPD. Resolução 36/2026. Identificar órgãos e competências",
      "2027-01-02 | CE02 | 90 | [R] Revisão 2. Frequências, probabilidade condicional, independência e correlação. Resolver lista mista e justificar erros",
      "2027-01-02 | CB01 | 30 | [R] Regência, crase, concordância e partícula se em itens mistos",
      "2027-01-02 | CB03 | 30 | [R] Atos, processo administrativo e erros da semana",
      "2027-01-02 | CB04 | 30 | [R] Instrumentos regulatórios e falhas de mercado",
      "2027-01-02 | CB06 | 30 | [R] ECA Digital. Aferição de idade e riscos",
      "2027-01-02 | CB07 | 30 | [R] Plataformas, registros e responsabilidade",
      "2027-01-02 | DI03 | 60 | Corrigir as quatro produções, reescrever trechos e atualizar repertório",
      "2027-01-03 | SI01 | 105 | Prova A impressa. 50 básicos e 70 específicos",
      "2027-01-03 | DI01 | 40 | Simulado impresso. Duas redações inéditas de conhecimentos básicos",
      "2027-01-03 | SI01 | 105 | Prova B impressa. 50 básicos e 70 específicos",
      "2027-01-03 | DI02 | 50 | Simulado impresso. Dois estudos de caso técnicos inéditos",
      "2027-01-03 | CE01 | 90 | [R] Revisão cumulativa. Refazer cálculos e gráficos da semana com prioridade às dificuldades confirmadas",
      "2027-01-03 | CB01 | 30 | [R] Interpretação e reescrita. Justificar alterações de sentido",
      "2027-01-03 | CE04 | 30 | [R] Escrever uma rotina de contagem sem consultar solução",
      "2027-01-03 | CE09 | 30 | SQL · [R] Executar consultas de agregação e junções sem modelo",
      "2027-01-03 | CE09 | 30 | BD · [R] Reconstruir modelo relacional e conferir dependências",
      "2027-01-03 | CE06 | 30 | [R] Comparar métricas, KNN, K-means e árvores em casos",
      "2027-01-03 | SI02 | 60 | Correção inicial. Separar P1 e P2, calcular saldo e registrar dúvidas, chutes e erros pendentes"
]
  };
  const TOTAL_MIN = PLAN.dayMin.reduce((a, b) => a + b, 0); // 3.900 min = 65h
  const dur = (sec) => u.fmtDur(sec) || '0min';

  /* ---------- Plano → blocos ---------- */
  function roleOf(id, topic) {
    if (id === 'CE09') return /^SQL\b/.test(topic) ? 'SQL' : 'BD'; // papéis internos distintos, ambos com disciplina CE09
    if (id === 'SI01') return /Prova A/.test(topic) ? 'PA' : 'PB';
    return 'main';
  }
  function typeOf(id, topic) {
    if (id === 'SI01') return 'simulado';
    if (id === 'SI02') return 'correcao';
    if (id === 'DI01' || id === 'DI02') return 'discursiva';
    if (id === 'DI03') return 'reescrita';
    if (/\[R\]/.test(topic)) return 'revisao';
    return null;
  }
  function blocks() {
    return PLAN.rows.map((line) => {
      const p = line.split('|').map((x) => x.trim());
      const [date, subjectId, min] = p, topic = p.slice(3).join('|');
      const role = roleOf(subjectId, topic);
      return { key: `${PLAN.id}|${date}|${subjectId}|${role}`, id: `act_${PLAN.id}_${date}_${subjectId}_${role}`, date, subjectId, role, plannedSec: Number(min) * 60, topic, review: /\[R\]/.test(topic), type: typeOf(subjectId, topic) };
    });
  }

  /** Validações do próprio plano (87 blocos, 7 datas, 14 CE09, somas exatas, mínimos diários). */
  function validatePlan(bl) {
    const err = [];
    const dates = u.range(PLAN.start, PLAN.end);
    if (bl.length !== 87) err.push(`Esperados 87 blocos, encontrados ${bl.length}.`);
    if (new Set(bl.map((b) => b.date)).size !== 7) err.push('O plano deve ter exatamente 7 datas.');
    if (bl.filter((b) => b.subjectId === 'CE09').length !== 14 || new Set(bl.filter((b) => b.subjectId === 'CE09').map((b) => b.key)).size !== 14) err.push('Esperadas 14 atividades CE09 distintas.');
    if (new Set(bl.map((b) => b.key)).size !== bl.length) err.push('Há chaves de bloco repetidas.');
    dates.forEach((d, i) => {
      const day = bl.filter((b) => b.date === d), sum = (f) => u.sum(day.filter(f), (b) => b.plannedSec / 60);
      if (sum(() => true) !== PLAN.dayMin[i]) err.push(`${d}: soma ${sum(() => true)} min ≠ meta ${PLAN.dayMin[i]} min.`);
      if (sum((b) => ['CE01', 'CE02', 'CE03'].includes(b.subjectId)) !== 90) err.push(`${d}: Estatística (CE01/02/03) deve somar 90 min.`);
      if (sum((b) => ['DI01', 'DI02'].includes(b.subjectId)) !== 90) err.push(`${d}: escrita DI01/DI02 deve somar 90 min.`);
      const min30 = (label, f) => { if (sum(f) < 30) err.push(`${d}: ${label} abaixo de 30 min.`); };
      min30('Português', (b) => b.subjectId === 'CB01'); min30('Python', (b) => b.subjectId === 'CE04');
      min30('SQL', (b) => b.role === 'SQL'); min30('BD', (b) => b.role === 'BD'); min30('Machine Learning', (b) => b.subjectId === 'CE06');
    });
    if (u.sum(bl, (b) => b.plannedSec / 60) !== TOTAL_MIN) err.push(`Total ${u.sum(bl, (b) => b.plannedSec / 60)} min ≠ ${TOTAL_MIN} min.`);
    const sim = bl.filter((b) => b.subjectId === 'SI01');
    if (sim.length !== 2 || sim[0].key === sim[1].key || sim.some((b) => b.plannedSec !== 105 * 60)) err.push('Os dois blocos SI01 do domingo devem ser distintos (105 min cada).');
    return err;
  }

  /* ---------- Análise (SOMENTE LEITURA) ---------- */
  const isPlanAct = (a) => a.planId === PLAN.id;
  const live = (a) => !a.deletedAt && !['cancelled', 'postponed'].includes(a.statusOverride);

  function analyze() {
    const bl = blocks(), planErrors = validatePlan(bl);
    const blockers = [];
    if (planErrors.length) blockers.push('O plano embutido não passou na validação interna: ' + planErrors.join(' '));
    if (S.active) blockers.push('Há um cronômetro ativo. Finalize ou cancele o cronômetro antes de aplicar o plano.');
    if (calc.validSessions().length === 0) blockers.push('Nenhum registro de estudo foi encontrado neste navegador. Se você já estudou, este não é o navegador com o seu histórico — restaure o backup primeiro. Nada será gravado.');
    const missing = [...new Set(bl.map((b) => b.subjectId))].filter((id) => !S.maps.subjects.get(id));
    if (missing.length) blockers.push('Disciplinas ausentes: ' + missing.join(', ') + '. O plano não cria disciplinas.');

    const byKey = new Map(S.activities.filter(isPlanAct).map((a) => [a.planKey, a]));
    const others = S.activities.filter((a) => !isPlanAct(a) && a.planId !== 'S02R' && live(a) && a.date >= PLAN.start && a.date <= PLAN.end);
    const adopted = new Set();
    const sup = S.activities.some((a) => a.planId === 'S02R' && !a.deletedAt), SUP_FROM = '2026-12-30'; // a recalibração substitui os blocos a partir de 30/12
    const items = bl.map((b) => {
      const ex = S.maps.activities.get(b.id) || byKey.get(b.key);
      if (!ex && sup && b.date >= SUP_FROM) return { b, status: 'superseded' };
      if (ex) return { b, status: 'exists', ex };
      const eq = others.find((o) => !adopted.has(o.id) && o.date === b.date && o.subjectId === b.subjectId && o.plannedSec === b.plannedSec && u.norm(o.topic) === u.norm(b.topic));
      if (eq) { adopted.add(eq.id); return { b, status: 'adopt', ex: eq }; }
      return { b, status: 'create' };
    });
    const creates = items.filter((i) => i.status === 'create');
    const leftovers = others.filter((o) => !adopted.has(o.id)); // atividades preexistentes que continuam somando na semana
    const conflicts = leftovers.map((o) => ({ act: o, same: bl.filter((b) => b.date === o.date && b.subjectId === o.subjectId) }));

    const days = u.range(PLAN.start, PLAN.end).map((d, i) => {
      const rec = S.maps.days.get(d), goalNew = PLAN.dayMin[i] * 60;
      const planned = u.sum(bl.filter((b) => b.date === d), (b) => b.plannedSec);
      const extra = u.sum(leftovers.filter((o) => o.date === d), (o) => o.plannedSec);
      const state = (sup && d >= SUP_FROM) || (rec && rec.goalException && rec.goalException.planId === PLAN.id) ? 'already' : rec && rec.goalSec === goalNew ? 'same' : 'apply';
      return { date: d, rec, goalNow: rec ? rec.goalSec : null, goalNew, planned, extra, total: planned + extra, diff: planned + extra - goalNew, state };
    });
    const wrec = S.maps.weeks.get(PLAN.start), wNew = TOTAL_MIN * 60;
    const week = { rec: wrec, goalNow: wrec ? wrec.goalSec : null, goalNew: wNew, state: sup || (wrec && wrec.goalException && wrec.goalException.planId === PLAN.id) ? 'already' : wrec && wrec.goalSec === wNew ? 'same' : 'apply' };
    if (!wrec) blockers.push('Registro da Semana 02 não encontrado (id ' + PLAN.start + ').');
    return { bl, items, creates, adopts: items.filter((i) => i.status === 'adopt'), exists: items.filter((i) => i.status === 'exists'), leftovers, conflicts, days, week, blockers, needsAck: leftovers.length > 0, nothing: !creates.length && days.every((d) => d.state !== 'apply') && week.state !== 'apply' };
  }

  /* ---------- Impressão digital dos dados (detecta gravação concorrente) ---------- */
  const FP_STORES = ['subjects', 'sessions', 'activities', 'days', 'weeks', 'batteries', 'essays'];
  const fpOf = (recs) => `${recs.length}:${recs.reduce((m, x) => Math.max(m, x.updatedAt || x.createdAt || 0), 0)}`;
  const fpFromBackup = (obj) => ({ ...Object.fromEntries(FP_STORES.map((s) => [s, fpOf(obj.data[s] || [])])), active: obj.data.activeSession ? obj.data.activeSession.id : null, notebook: String((obj.data.notebook && obj.data.notebook.updatedAt) || 0) });
  async function fpFromTx(t) {
    const out = {};
    for (const s of FP_STORES) out[s] = fpOf(await A.idbReq(t.objectStore(s).getAll()));
    const act = await A.idbReq(t.objectStore('meta').get('activeSession'));
    out.active = act ? act.id : null;
    const nb = await A.idbReq(t.objectStore('meta').get('notebook'));
    out.notebook = String((nb && nb.updatedAt) || 0);
    return out;
  }

  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  /* ---------- Backup completo, validado e verificado (antes de gravar o plano) ---------- */
  async function makeBackup(setStatus, opts) {
    opts = opts || {};
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      if (e && e.quota && e.usage != null && e.quota - e.usage < 8 * 1024 * 1024) throw new Error('Pouco espaço de armazenamento disponível no navegador (menos de 8 MB). Libere espaço antes de continuar. Nada foi gravado.');
    }
    setStatus('Gerando backup completo (dados, cronômetros, preferências)…');
    const obj = await A.data.buildBackup();
    const json = JSON.stringify(obj, null, 2);
    setStatus('Validando integridade do backup…');
    const parsed = JSON.parse(json), v = A.validateBackup(parsed);
    if (!v.ok) throw new Error('O backup gerado não passou na validação: ' + v.errors.slice(0, 3).join(' '));
    for (const s of Object.keys(obj.data)) {
      const a = obj.data[s], b = parsed.data[s];
      if (Array.isArray(a) ? a.length !== b.length : JSON.stringify(a) !== JSON.stringify(b)) throw new Error('Divergência de integridade em “' + s + '” na releitura do backup.');
    }
    const hash = await sha256(json);
    const stampNow = `${u.dateOf(u.now()).replace(/-/g, '')}-${u.fmtTime(u.now()).replace(':', '')}`;
    const name = `anpd-backup-${opts.file || 'antes-semana02'}-${stampNow}.json`;
    let verified = false, how = 'download';
    let handle = null;
    if (window.showSaveFilePicker) {
      setStatus('Escolha onde salvar o backup…');
      try { handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Backup JSON', accept: { 'application/json': ['.json'] } }] }); }
      catch (e) { if (e && e.name === 'AbortError') throw new Error('Salvamento do backup cancelado. Nada foi gravado.'); handle = null; } // seletor indisponível → download comum
    }
    if (handle) {
      const w = await handle.createWritable(); await w.write(json); await w.close();
      const back = await (await handle.getFile()).text();
      if ((await sha256(back)) !== hash) throw new Error('O arquivo salvo não confere com o backup gerado (hash diferente). Nada foi gravado.');
      verified = true; how = 'releitura do arquivo salvo';
    } else {
      u.download(name, json, 'application/json'); // o navegador não permite reler o arquivo baixado
    }
    setStatus('Criando cópia local independente…');
    const snapId = await A.data.snapshot(opts.snap || 'antes-semana02');
    if (!snapId) throw new Error('Não foi possível criar a cópia local de recuperação. Nada foi gravado.');
    const snaps = await A.data.listSnapshots();
    if (!snaps.some((x) => x.id === snapId && x.size > 0)) throw new Error('A cópia local de recuperação não foi confirmada. Nada foi gravado.');
    return { name, bytes: json.length, hash, verified, how, snapId, fp: fpFromBackup(obj), counts: Object.fromEntries(FP_STORES.map((s) => [s, obj.data[s].length])) };
  }

  /* ---------- Gravação atômica (guarda + verificação na mesma transação; falha = nada gravado) ---------- */
  async function applyPlan(bk) {
    const an = analyze();
    if (an.blockers.length) throw new Error(an.blockers[0]);
    const now = u.now();
    const maxOrder = {};
    S.activities.filter((a) => !a.deletedAt).forEach((a) => { maxOrder[a.date] = Math.max(maxOrder[a.date] || 0, a.order || 0); });
    const acts = an.creates.map(({ b }) => {
      maxOrder[b.date] = (maxOrder[b.date] || 0) + 1;
      const rec = { id: b.id, date: b.date, subjectId: b.subjectId, plannedSec: b.plannedSec, topic: b.topic, statusOverride: null, order: maxOrder[b.date], source: 'plan', planId: PLAN.id, planKey: b.key, role: b.role, review: b.review, deletedAt: null };
      if (b.type) rec.type = b.type;
      return rec;
    });
    const days = an.days.filter((d) => d.state === 'apply').map((d) => ({ ...(d.rec || { date: d.date }), goalSec: d.goalNew, goalException: { planId: PLAN.id, prevGoalSec: d.rec ? d.goalNow : null, appliedAt: now } }));
    const weeks = an.week.state === 'apply' ? [{ ...an.week.rec, goalSec: an.week.goalNew, goalException: { planId: PLAN.id, prevGoalSec: an.week.goalNow, appliedAt: now } }] : [];
    const changes = {}; if (acts.length) changes.activities = acts; if (days.length) changes.days = days; if (weeks.length) changes.weeks = weeks;
    if (!Object.keys(changes).length) return { created: 0, days: 0, weeks: 0 };
    const before = bk.fp, ids = acts.map((a) => a.id);
    await A.data.putBatch(changes, {}, {
      stores: ['meta', ...FP_STORES],
      async guard(t) {
        const cur = await fpFromTx(t);
        if (cur.active) throw new Error('Um cronômetro foi iniciado depois do backup. Nada foi gravado.');
        for (const k of Object.keys(before)) if (cur[k] !== before[k]) throw new Error(`Os dados mudaram depois do backup (“${k}”). Nada foi gravado — refaça o backup e tente de novo.`);
        for (const id of ids) if (await A.idbReq(t.objectStore('activities').get(id))) throw new Error('Uma atividade do plano já existe (gravação concorrente). Nada foi gravado.');
      },
      async verify(t) {
        for (const [store, recs] of Object.entries(changes)) {
          const kp = store === 'days' ? 'date' : 'id';
          for (const rec of recs) if (JSON.stringify(await A.idbReq(t.objectStore(store).get(rec[kp]))) !== JSON.stringify(rec)) throw new Error('Verificação pós-gravação falhou em “' + store + '”. Gravação revertida.');
        }
        const cur = await fpFromTx(t);
        for (const k of ['subjects', 'sessions', 'batteries', 'essays']) if (cur[k] !== before[k]) throw new Error('Verificação falhou: “' + k + '” foi alterado indevidamente. Gravação revertida.');
        const nAct = (await A.idbReq(t.objectStore('activities').getAll())).length;
        if (nAct !== (bk.counts.activities + acts.length)) throw new Error('Verificação falhou: contagem de atividades inesperada. Gravação revertida.');
      }
    });
    return { created: acts.length, days: days.length, weeks: weeks.length };
  }

  /* ---------- Interface ---------- */
  A.planBanner = function (weekStart) {
    if (u.today() > PLAN.end) return '';
    if (weekStart && weekStart !== PLAN.start) return '';
    if (S.activities.some(isPlanAct)) return '';
    return `<div class="banner info">${u.icon('calendar', 16)}<span><b>${PLAN.name} pronta para aplicar</b> (${u.fmtDM(PLAN.start)} a ${u.fmtDM(PLAN.end)} · ${dur(TOTAL_MIN * 60)} · 87 blocos). Nada foi alterado ainda: você vê a prévia e só depois escolhe fazer o backup e aplicar.</span><button class="btn sm primary" data-action="planOpen">Ver prévia</button></div>`;
  };

  const FP_LABEL = { subjects: 'disciplinas', sessions: 'sessões', activities: 'atividades', days: 'dias', weeks: 'semanas', batteries: 'baterias', essays: 'redações' };

  A.actions.planOpen = () => {
    const an = analyze();
    const dayRows = an.days.map((d) => `<tr><td>${u.WEEKDAYS_SHORT[u.weekdayIdx(d.date)]} ${u.fmtDM(d.date)}</td><td class="num tnum">${d.goalNow == null ? '—' : dur(d.goalNow)}</td><td class="num tnum"><b>${dur(d.goalNew)}</b></td><td class="num tnum">${d.extra ? dur(d.extra) : '—'}</td><td class="num tnum">${dur(d.planned)}</td><td class="num tnum">${dur(d.total)}</td><td class="num tnum ${d.diff ? 'warn-t' : 'pos'}">${d.diff ? u.fmtDurSigned(d.diff * 1) : '0'}</td><td>${d.state === 'already' ? 'já aplicada' : d.state === 'same' ? 'igual' : 'aplicar'}</td></tr>`).join('');
    const confl = an.conflicts.length ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>${an.conflicts.length} atividade(s) preexistente(s) na semana</b> continuam como estão e somam ao plano (nada é removido nem somado em silêncio):<ul class="plain">${an.conflicts.map((c) => `<li>${u.fmtDM(c.act.date)} · ${esc(c.act.subjectId)} · ${dur(c.act.plannedSec)} · ${esc(c.act.topic || 'sem assunto')}${c.same.length ? ' <em>(a mesma disciplina tem bloco no plano)</em>' : ''}</li>`).join('')}</ul></span></div><label class="check"><input type="checkbox" id="plan-ack"><span>Entendi: o total planejado dos dias acima da meta inclui essas atividades (veja a coluna “Diferença”).</span></label>` : '';
    const cur = { sessões: calc.validSessions().length, atividades: S.activities.filter((a) => !a.deletedAt).length, dias: S.days.length, semanas: S.weeks.length };
    const m = ui.modal({
      title: `${PLAN.name} — prévia (nada foi gravado)`, size: 'xl', dismissible: true,
      body: `<div id="plan-body">
        ${an.blockers.length ? `<div class="banner warn">${u.icon('alert', 16)}<span><b>Não é possível aplicar agora:</b><ul class="plain">${an.blockers.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></span></div>` : ''}
        <div class="stats s5"><div class="stat"><span class="stat-l">Período</span><span class="stat-v">${u.fmtDM(PLAN.start)}–${u.fmtDM(PLAN.end)}</span></div><div class="stat"><span class="stat-l">Meta da semana</span><span class="stat-v tnum">${dur(TOTAL_MIN * 60)}</span><span class="stat-s">hoje: ${an.week.goalNow == null ? '—' : dur(an.week.goalNow)}</span></div><div class="stat"><span class="stat-l">Atividades a criar</span><span class="stat-v tnum">${an.creates.length}</span></div><div class="stat"><span class="stat-l">Já existentes (preservadas)</span><span class="stat-v tnum">${an.exists.length + an.adopts.length}</span><span class="stat-s">${an.adopts.length} equivalente(s) aproveitada(s)</span></div><div class="stat"><span class="stat-l">Sessões, tempos, semana 01</span><span class="stat-v">intocados</span></div></div>
        <div class="tscroll"><table class="table compact"><thead><tr><th>Dia</th><th class="num">Meta atual</th><th class="num">Nova meta</th><th class="num">Outras atividades</th><th class="num">Plano</th><th class="num">Total planejado</th><th class="num">Diferença</th><th>Meta</th></tr></thead><tbody>${dayRows}</tbody></table></div>
        ${confl}
        <p class="hint">A meta anterior de cada dia e da semana fica guardada na própria exceção datada (<code>goalException</code>), para restauração. Dados atuais neste navegador: ${Object.entries(cur).map(([k, n]) => `${n} ${k}`).join(' · ')}. Os blocos [R] são revisões provisórias; seus assuntos podem ser ajustados depois pela chave fixa. O app não possui lembretes — o aviso “Inscrição ANPD” de 28/12 às 10h não foi criado.</p>
        <div id="plan-status" class="note" aria-live="polite" hidden></div></div>`,
      footer: `<span class="spacer"></span><button class="btn" data-modal-close id="plan-cancel">Cancelar</button>${an.nothing ? '' : `<button class="btn primary" id="plan-go" ${an.blockers.length ? 'disabled' : ''}>${u.icon('shield', 15)} Fazer backup e aplicar semana 02</button>`}`
    });
    const el = m.el, $ = (id) => el.querySelector('#' + id), st = $('plan-status'), go = $('plan-go');
    const say = (msg, cls) => { st.hidden = false; st.className = 'note ' + (cls || ''); st.innerHTML = msg; };
    const syncGo = () => { if (go && !go.dataset.phase) go.disabled = an.blockers.length > 0 || (an.needsAck && !($('plan-ack') && $('plan-ack').checked)); };
    if (an.needsAck) { $('plan-ack').addEventListener('change', syncGo); syncGo(); }
    if (!go) { if (an.nothing) say('A Semana 02 já está aplicada. Nada a fazer.', 'ok'); return; }
    let bk = null, busy = false;
    go.addEventListener('click', async () => {
      if (busy) return; busy = true; go.disabled = true;
      try {
        if (!bk) {
          bk = await makeBackup((msg) => say(msg));
          say(`<b>Backup concluído e validado.</b> Arquivo <code>${esc(bk.name)}</code> · ${(bk.bytes / 1024).toFixed(0)} KB · SHA-256 <code>${bk.hash.slice(0, 16)}…</code> · conferência: ${esc(bk.how)}. Cópia local independente criada. Contagens: ${Object.entries(bk.counts).map(([k, n]) => `${n} ${FP_LABEL[k]}`).join(' · ')}.` +
            (bk.verified ? '' : `<br><label class="check"><input type="checkbox" id="plan-saved"><span>Confirmo que o arquivo foi salvo no meu computador e abre normalmente.</span></label>`), 'ok');
          go.dataset.phase = 'apply'; go.innerHTML = `${u.icon('check', 15)} Aplicar agora`;
          const sv = $('plan-saved'); go.disabled = !!sv;
          if (sv) sv.addEventListener('change', () => { go.disabled = !sv.checked; });
          busy = false; return;
        }
        say('Gravando com verificação (tudo ou nada)…');
        const res = await applyPlan(bk);
        try { await A.data.saveSettings({ lastBackupAt: u.now() }); } catch (e) { /* ignore */ }
        say(`<b>Semana 02 aplicada.</b> ${res.created} atividade(s) criada(s), ${res.days} meta(s) diária(s) e ${res.weeks} meta semanal com exceção datada. Sessões e demais registros não foram alterados.`, 'ok');
        go.remove(); $('plan-cancel').textContent = 'Fechar';
      } catch (e) {
        say(`<b>Nada foi gravado.</b> ${esc(e.message || String(e))}`, 'err');
        go.dataset.phase = ''; if (bk) { bk = null; } go.innerHTML = `${u.icon('shield', 15)} Fazer backup e aplicar semana 02`; go.disabled = an.blockers.length > 0;
      }
      busy = false;
    });
  };

  A.plan = { PLAN, blocks, validatePlan, analyze, makeBackup, applyPlan, fpFromTx, FP_STORES, isPlanAct };
})();
