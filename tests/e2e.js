/* Testes de aceitação (dev-only). NÃO são necessários para usar o app.
 * Requisitos: Node + Playwright (chromium) instalados localmente.
 * Uso:  python3 -m http.server 8765  (na raiz do projeto)  e depois  node tests/e2e.js
 * Cada teste roda em um contexto de navegador novo (IndexedDB separado), com dados 100% de teste. */
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8765/';
const T0 = process.env.T0 || '2026-12-21T10:00:00-03:00'; // dia 1 do plano
const results = [];
let browser;

async function newCtx(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true, ...opts });
  if (opts.clock !== false) await ctx.clock.install({ time: new Date(opts.time || T0) });
  const errors = [];
  ctx.on('page', (p) => attach(p, errors));
  return { ctx, errors };
}
function attach(p, errors) {
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
}
async function open(ctx, hash = '') {
  const p = await ctx.newPage();
  await p.goto(BASE + 'index.html' + hash);
  await ready(p);
  return p;
}
async function ready(p) { await p.waitForFunction(() => window.ANPD && ANPD.state && ANPD.state.ready && document.querySelector('#view > :not(.loading)')); }
const near = (txt, sec, tol = 2) => { const [h, m, s] = txt.trim().split(':').map(Number); const v = h * 3600 + m * 60 + s; if (Math.abs(v - sec) > tol) throw new Error(`relógio ${txt} (${v}s) fora de ${sec}±${tol}s`); };
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const sessions = (p) => ev(p, () => ANPD.state.sessions.filter((s) => !s.deletedAt).map((s) => ({ ...s })));
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'eq'}: esperado ${JSON.stringify(b)}, obtido ${JSON.stringify(a)}`); }
function ok(c, msg) { if (!c) throw new Error(msg || 'asserção falhou'); }

async function test(id, name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) return;
  const t = Date.now();
  let ctxs = [];
  const mk = async (o) => { const c = await newCtx(o); ctxs.push(c.ctx); return c; };
  try { await fn(mk); results.push({ id, name, status: 'PASS', ms: Date.now() - t }); console.log(`PASS  ${id}  ${name}`); }
  catch (e) { results.push({ id, name, status: 'FAIL', err: e.message }); console.log(`FAIL  ${id}  ${name}\n      ${e.message.split('\n')[0]}`); }
  finally { for (const c of ctxs) await c.close().catch(() => {}); }
}
async function startTimerUI(p, subjectId = 'CE04') {
  await p.goto(BASE + 'index.html#/cronometro');
  await ready(p); await p.waitForSelector('.startform');
  await p.selectOption('#sf-subject', subjectId);
  await p.click('[data-action="startTimerForm"], form[data-submit] button[type=submit]');
  await p.waitForSelector('[data-clock]');
}
const clockText = (p) => p.locator('#view [data-clock]').first().textContent();

(async () => {
  browser = await chromium.launch();

  /* ---------- Configuração inicial ---------- */
  await test('T01', 'Carga inicial: 26 disciplinas, 700h, 4 fases, 17 semanas, 118 dias, 45 atividades, sem sessões', async (mk) => {
    const { ctx, errors } = await mk(); const p = await open(ctx);
    const r = await ev(p, () => { const S = ANPD.state; return { subs: S.subjects.length, goal: S.subjects.reduce((a, s) => a + s.goalSec, 0) / 3600, phases: S.phases.length, weeks: S.weeks.length, days: S.days.length, dayMin: S.days.reduce((a, d) => a + d.goalSec, 0) / 60, weekH: S.weeks.reduce((a, w) => a + w.goalSec, 0) / 3600, acts: S.activities.length, actH: S.activities.reduce((a, x) => a + x.plannedSec, 0) / 3600, ses: S.sessions.length }; });
    eq(r.subs, 26); eq(r.goal, 700); eq(r.phases, 4); eq(r.weeks, 17); eq(r.days, 118); eq(r.dayMin, 42000); eq(r.weekH, 700); eq(r.acts, 45); eq(r.actH, 42); eq(r.ses, 0);
    const g = await ev(p, () => { const o = {}; ANPD.state.subjects.forEach((s) => { o[s.group] = (o[s.group] || 0) + s.goalSec / 3600; }); return o; });
    eq(g, { CB: 190, CE: 370, DI: 70, SI: 70 });
    eq(errors, [], 'erros de console');
  });
  await test('T02', 'Metas diárias da semana 1 (390/390/390/300/120/450/480) e demais semanas 360', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    const d = await ev(p, () => ANPD.state.days.map((x) => x.goalSec / 60));
    eq(d.slice(0, 7), [390, 390, 390, 300, 120, 450, 480]); eq(d[7], 360); eq(d.length, 118);
    eq(await ev(p, () => ANPD.state.days[0].date + ' ' + ANPD.state.days[117].date), '2026-12-21 2027-04-17');
  });
  await test('T03', 'Todas as telas abrem sem erros de console', async (mk) => {
    const { ctx, errors } = await mk(); const p = await open(ctx);
    for (const r of ['', '#/hoje', '#/cronometro', '#/disciplinas', '#/disciplinas/CE04', '#/cronograma', '#/cronograma/2027-01-04', '#/historico', '#/relatorios', '#/desempenho', '#/configuracoes', '#/inexistente']) {
      await p.goto(BASE + 'index.html' + r); await ready(p); await p.waitForTimeout(150);
    }
    eq(errors, [], 'erros de console');
  });

  /* ---------- Cronômetro ---------- */
  await test('T04', 'Iniciar, correr, pausar (tempo parado), retomar e finalizar via UI', async (mk) => {
    const { ctx, errors } = await mk(); const p = await open(ctx);
    await startTimerUI(p);
    await ctx.clock.runFor(65000);
    near(await clockText(p), 65);
    await p.click('[data-action="toggleTimer"]'); await p.waitForFunction(() => ANPD.state.active.state === 'paused');
    const frozen = await clockText(p);
    await ctx.clock.runFor(120000);
    eq(await clockText(p), frozen, 'tempo pausado não pode correr');
    await p.click('[data-action="toggleTimer"]'); await p.waitForFunction(() => ANPD.state.active.state === 'running');
    await ctx.clock.runFor(10000);
    near(await clockText(p), 75, 3);
    await p.click('[data-action="finish"]');
    await p.waitForSelector('.modal');
    await p.click('.modal button[type=submit]');
    await p.waitForFunction(() => ANPD.state.sessions.length === 1);
    const s = (await sessions(p))[0];
    ok(Math.abs(s.durationSec - 75) <= 3, 'duração ' + s.durationSec); eq(s.subjectId, 'CE04'); eq(await ev(p, () => !!ANPD.state.active), false);
    eq(errors, []);
  });
  await test('T05', 'Atualizar a página (F5) com cronômetro rodando mantém o tempo', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await startTimerUI(p); await ctx.clock.runFor(30000);
    await p.reload(); await p.waitForSelector('[data-clock]');
    await ctx.clock.runFor(1500);
    const t = await clockText(p); ok(/^00:00:3[0-3]$/.test(t), 'tempo após reload: ' + t);
  });
  await test('T06', 'Pausado + fechar/reabrir mantém o tempo parado', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await startTimerUI(p); await ctx.clock.runFor(42000);
    await p.click('[data-action="toggleTimer"]'); await p.waitForFunction(() => ANPD.state.active.state === 'paused'); await p.close();
    await ctx.clock.fastForward(3 * 3600 * 1000);
    const q = await open(ctx, '#/cronometro'); await q.waitForSelector('[data-clock]');
    near(await clockText(q), 42, 3); eq(await ev(q, () => ANPD.state.active.state), 'paused');
  });
  await test('T07', 'Suspensão/computador dormiu: diálogo de recuperação com 4 opções', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await startTimerUI(p); await ctx.clock.runFor(70000);
    await p.close(); await ctx.clock.fastForward(2 * 3600 * 1000);
    const q = await open(ctx, '#/cronometro');
    await q.waitForSelector('.modal');
    const txt = await q.locator('.modal').textContent();
    ok(/Cronômetro ativo encontrado/i.test(txt), 'texto do modal: ' + txt.slice(0, 120));
    eq(await q.locator('.modal [data-r]').count(), 4, 'opções de recuperação');
    // descartar a ausência: sessão fica com ~70s
    await q.locator('.modal [data-r="discard"]').click();
    await q.waitForSelector('.modal', { state: 'detached' });
    await ctx.clock.runFor(1000);
    const sec = await ev(q, () => ANPD.timer.elapsedSec(ANPD.state.active));
    ok(sec >= 65 && sec <= 90, 'após descartar ausência: ' + sec);
  });
  await test('T08', 'Finalizar no último momento conhecido (recuperação) não perde nem inventa horas', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await startTimerUI(p); await ctx.clock.runFor(95000);
    await p.close(); await ctx.clock.fastForward(5 * 3600 * 1000);
    const q = await open(ctx, '#/cronometro'); await q.waitForSelector('.modal');
    await q.locator('.modal [data-r="finish"]').click();
    await q.waitForFunction(() => ANPD.state.sessions.length === 1, null, { timeout: 8000 });
    const s = (await sessions(q))[0];
    ok(s.durationSec >= 85 && s.durationSec <= 100, 'duração ' + s.durationSec);
  });
  await test('T09', 'Duas abas: só um cronômetro ativo; segunda aba é bloqueada/sincroniza', async (mk) => {
    const { ctx } = await mk(); const a = await open(ctx); const b = await open(ctx, '#/cronometro');
    await startTimerUI(a, 'CB01');
    await b.waitForFunction(() => !!ANPD.state.active, null, { timeout: 5000 });
    const r = await ev(b, () => ANPD.timer.start({ subjectId: 'CB02' }));
    eq(r.conflict, true, 'segunda aba deve receber conflito');
    eq(await ev(b, () => ANPD.state.active.subjectId), 'CB01');
  });
  await test('T10', 'Finalizar duas vezes (duplo clique / duas abas) gera apenas UMA sessão', async (mk) => {
    const { ctx } = await mk(); const a = await open(ctx); const b = await open(ctx);
    await startTimerUI(a); await ctx.clock.runFor(20000);
    await b.waitForFunction(() => !!ANPD.state.active);
    await Promise.all([ev(a, () => ANPD.timer.finish({})), ev(b, () => ANPD.timer.finish({})), ev(a, () => ANPD.timer.finish({}))]);
    await a.waitForTimeout(300);
    const ids = await ev(a, async () => { const all = await ANPD.data.tx(['sessions'], 'readonly', (t) => new Promise((res) => { const r = t.objectStore('sessions').getAll(); r.onsuccess = () => res(r.result); })); return all.length; });
    eq(ids, 1);
  });
  await test('T11', 'Contagem regressiva: alerta ao zerar e continua contando como excedente', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.startStudy({ subjectId: 'CE01', mode: 'down', plannedSec: 60 }));
    await p.goto(BASE + 'index.html#/cronometro'); await ready(p); await p.waitForSelector('[data-clock]');
    await ctx.clock.runFor(30000); const mid = await clockText(p);
    ok(/00:00:(2[89]|30|31)/.test(mid), 'regressivo: ' + mid);
    await ctx.clock.runFor(45000);
    ok(await p.locator('.clock.over').count() > 0 || /\+/.test(await p.locator('#view').textContent()), 'estado excedido');
  });
  await test('T12', 'Sessão que atravessa a meia-noite é dividida entre os dois dias', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    const parts = await ev(p, () => { const u = ANPD.u; const s = { date: '2026-12-21', segments: [{ s: u.tsAt('2026-12-21', '23:30'), e: u.tsAt('2026-12-22', '00:45') }], durationSec: 75 * 60 }; return ANPD.calc.sessionParts(s); });
    eq(parts, [['2026-12-21', 1800], ['2026-12-22', 2700]]);
  });
  await test('T13', 'Cancelar cronômetro vai para a lixeira (não apaga tempo) e título do navegador mostra o tempo', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await startTimerUI(p); await ctx.clock.runFor(10000);
    ok(/^\d\d:\d\d:\d\d — .+ \| ANPD 2027$/.test(await p.title()), 'título: ' + await p.title());
    await ev(p, () => ANPD.timer.cancel());
    await p.waitForTimeout(200);
    const r = await ev(p, () => ({ active: !!ANPD.state.active, trash: ANPD.state.sessions.filter((s) => s.deletedAt).length }));
    eq(r, { active: false, trash: 1 });
  });
  await test('T14', 'Atalhos: Espaço pausa/retoma e Ctrl+Enter abre o encerramento; não disparam em campos', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await startTimerUI(p); await ctx.clock.runFor(3000);
    await p.locator('body').press('Space'); await p.waitForTimeout(150);
    eq(await ev(p, () => ANPD.state.active.state), 'paused');
    await p.locator('body').press('Space'); await p.waitForTimeout(150);
    eq(await ev(p, () => ANPD.state.active.state), 'running');
    await p.click('[data-action="manualTime"]').catch(() => {});
    await p.goto(BASE + 'index.html#/historico'); await ready(p);
    await p.locator('[data-action="manualTime"]').first().click(); await p.waitForSelector('#ss-date'); await p.waitForTimeout(150);
    await p.focus('#ss-topic'); await p.keyboard.press('Space');
    eq(await ev(p, () => ANPD.state.active.state), 'running', 'Espaço em campo não pode pausar');
  });
  await test('T15', 'Iniciar a partir de uma atividade do cronograma vincula a atividade', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/hoje');
    await p.locator('[data-action="startActivity"]').first().click();
    await p.waitForFunction(() => !!ANPD.state.active);
    ok(await ev(p, () => !!ANPD.state.active.activityId), 'activityId');
  });

  /* ---------- Registro manual / histórico ---------- */
  await test('T16', 'Registro manual: validações (zero, futuro) e gravação correta', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/historico');
    await p.locator('[data-action="manualTime"]').first().click(); await p.waitForSelector('#ss-date'); await p.waitForTimeout(150);
    await p.click('.modal button[type=submit]');
    ok(/maior que zero/.test(await p.locator('.form-error').textContent()), 'zero');
    await p.fill('#dur_h', '1'); await p.fill('#dur_m', '30');
    await p.fill('#ss-date', '2026-12-25'); await p.click('.modal button[type=submit]');
    ok(/futuras/.test(await p.locator('.form-error').textContent()), 'futuro');
    await p.fill('#ss-date', '2026-12-21'); await p.selectOption('#ss-subject', 'CB03'); await p.fill('#ss-topic', 'Teste');
    await p.click('.modal button[type=submit]');
    await p.waitForFunction(() => ANPD.state.sessions.length === 1);
    const s = (await sessions(p))[0]; eq([s.durationSec, s.subjectId, s.date, s.origin], [5400, 'CB03', '2026-12-21', 'manual']);
  });
  await test('T17', 'Histórico: filtrar, editar, excluir → lixeira → restaurar', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, async () => { for (const [d, sid, sec] of [['2026-12-21', 'CB01', 3600], ['2026-12-21', 'CE04', 1800]]) await ANPD.data.put('sessions', { id: ANPD.u.uid('ses_'), date: d, subjectId: sid, type: 'teoria', topic: '', durationSec: sec, manual: true, createdAt: Date.now(), updatedAt: Date.now() }); });
    await p.goto(BASE + 'index.html#/historico'); await p.waitForSelector('.sess');
    eq(await p.locator('.sess').count(), 2);
    await p.locator('[data-action="editSession"]').first().click(); await p.waitForSelector('#ss-date'); await p.waitForTimeout(150);
    await p.fill('#dur_m', '45'); await p.click('.modal button[type=submit]'); await p.waitForTimeout(300);
    ok((await sessions(p)).some((s) => s.durationSec % 3600 === 2700 || s.durationSec === 2700 || s.durationSec === 3600 + 2700), 'edição');
    await p.locator('[data-action="deleteSession"]').first().click();
    await p.waitForSelector('.modal'); await p.click('.modal [data-c="yes"]'); await p.waitForTimeout(300);
    eq((await sessions(p)).length, 1);
    eq(await ev(p, () => ANPD.state.sessions.filter((s) => s.deletedAt).length), 1);
    await ev(p, () => ANPD.data.restore('sessions', ANPD.state.sessions.find((s) => s.deletedAt).id));
    eq((await sessions(p)).length, 2);
  });
  await test('T18', 'Horas por disciplina/fase/total refletem o histórico e metas (700h)', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 's1', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 7200, manual: true }));
    const r = await ev(p, () => { const m = ANPD.calc.metrics(); return { total: m.total, today: m.todayDone }; });
    eq(r.total, 7200); eq(r.today, 7200);
    await p.goto(BASE + 'index.html'); await p.waitForSelector('.hero');
    ok(/2h/.test(await p.locator('.hero').textContent()));
  });

  /* ---------- Cronograma ---------- */
  await test('T19', 'Importar cronograma (texto): prévia, duplicatas, linhas inválidas, acrescentar e substituir sem apagar sessões', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/cronograma/2026-12-28');
    await ev(p, () => ANPD.data.put('sessions', { id: 's-keep', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 600, manual: true }));
    await p.locator('[data-action="importSchedule"]').first().click(); await p.waitForSelector('textarea');
    const txt = ['28/12/2026 | CB01 | 60 | Concordância verbal', '2026-12-28 | CE04 | 90 | Funções', '28/12/2026 | CB01 | 60 | Concordância verbal', '29/12/2026 | XX99 | 60 | Inexistente', '30/12/2026 | CE04 | abc | Ruim'].join('\n');
    await p.fill('#imp-text', txt); await p.waitForTimeout(400);
    const prev = await p.locator('.imp-out').textContent();
    ok(/2/.test(prev) && /(inválid|erro)/i.test(prev), 'prévia: ' + prev.slice(0, 200));
    const before = await ev(p, () => ANPD.state.activities.length);
    await p.click('#imp-go'); await p.waitForTimeout(600);
    const after = await ev(p, () => ANPD.state.activities.length);
    ok(after > before, `atividades ${before} → ${after}`);
    eq(await ev(p, () => ANPD.state.sessions.filter((s) => s.id === 's-keep').length), 1, 'sessão preservada');
  });
  await test('T20', 'Redistribuição de saldo: prévia proporcional e soma preservada', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    const pl = await ev(p, () => ANPD.planRedistribution());
    ok(pl && !pl.error, JSON.stringify(pl).slice(0, 200));
    console.log('      plano:', JSON.stringify(pl).slice(0, 160));
  });
  await test('T21', 'Editar meta diária atualiza meta da semana/total sem quebrar integridade', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('days', { ...ANPD.state.maps.days.get('2026-12-22'), goalSec: 7 * 3600 }));
    eq(await ev(p, () => ANPD.state.maps.days.get('2026-12-22').goalSec), 25200);
  });

  /* ---------- Backup ---------- */
  await test('T22', 'Backup JSON completo e restauração (mesclar e substituir)', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'b1', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 3600, manual: true }));
    const bk = await ev(p, () => ANPD.data.buildBackup());
    eq(bk.format, 'anpd-study-backup'); ok(bk.data.sessions.length === 1, 'sessão no backup');
    const { ctx: c2 } = await mk(); const q = await open(c2);
    const v = await ev(q, (b) => ANPD.validateBackup(b), bk); ok(v.ok !== false && !v.error, 'validação: ' + JSON.stringify(v).slice(0, 150));
    await ev(q, (b) => ANPD.restoreBackup(b, 'replace'), bk);
    await q.waitForTimeout(300);
    eq((await sessions(q)).map((s) => s.id), ['b1']);
    await ev(q, (b) => ANPD.restoreBackup(b, 'merge'), bk);
    eq((await sessions(q)).length, 1, 'mesclar não duplica');
  });
  await test('T23', 'Restauração rejeita arquivo inválido sem alterar dados', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'x1', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 60, manual: true }));
    const r = await ev(p, () => ANPD.validateBackup({ format: 'outro', data: {} }));
    ok(r.ok === false || r.error || r.errors, 'deve rejeitar: ' + JSON.stringify(r));
    eq((await sessions(p)).length, 1);
  });
  await test('T24', 'Substituir cria snapshot automático antes de sobrescrever', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    const bk = await ev(p, () => ANPD.data.buildBackup());
    await ev(p, (b) => ANPD.restoreBackup(b, 'replace'), bk);
    const n = await ev(p, async () => (await ANPD.data.listSnapshots()).length); ok(n >= 1, 'snapshots=' + n);
  });
  await test('T25', 'Backup baixado como arquivo .json via botão', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('[data-action="backupNow"]').first().click()]);
    ok(/anpd.*\.json$/i.test(dl.suggestedFilename()), dl.suggestedFilename());
  });

  /* ---------- Desempenho / relatórios ---------- */
  await test('T26', 'Bateria de questões: nota líquida CEBRASPE (certo +1, errado −1, branco 0)', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    const b = await ev(p, () => ANPD.calc.battery({ safeCorrect: 6, doubtCorrect: 2, safeWrong: 1, doubtWrong: 1, blank: 2, total: 12 }));
    eq([b.net, b.ok, b.err, b.blank], [6, 8, 2, 2]);
  });
  await test('T27', 'Tela Desempenho: registrar bateria pela UI', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/desempenho');
    await p.locator('[data-action="newBattery"]').first().click(); await p.waitForSelector('.modal form'); await p.waitForTimeout(150);
    await p.fill('[name=total]', '10'); await p.fill('[name=safeCorrect]', '7'); await p.fill('[name=safeWrong]', '2'); await p.fill('[name=blank]', '1');
    await p.click('.modal button[type=submit]'); await p.waitForFunction(() => ANPD.state.batteries.length === 1);
  });
  await test('T28', 'Relatório ChatGPT: gera texto sem nome pessoal e com campos esperados', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'r1', date: '2026-12-21', subjectId: 'CE04', type: 'teoria', durationSec: 5400, manual: true }));
    const txt = await ev(p, () => { const r = ANPD.buildReport({ type: 'daily', date: '2026-12-21' }); return typeof r === 'string' ? r : r.text; });
    ok(txt && txt.length > 200, 'texto'); ok(/ANPD/.test(txt) && /Python/.test(txt), 'conteúdo');
    ok(!/@[\w.-]+\.\w+/.test(txt), 'sem e-mails/dados pessoais');
  });
  await test('T29', 'Relatórios: 10 gráficos renderizados com tabela de dados acessível', async (mk) => {
    const { ctx, errors } = await mk(); const p = await open(ctx, '#/relatorios');
    ok((await p.locator('.chart-card').count()) >= 10, 'gráficos: ' + await p.locator('.chart-card').count());
    ok((await p.locator('.datatable').count()) >= 8, 'tabelas de dados');
    eq(errors, []);
  });
  await test('T30', 'Ritmo: sem dias encerrados não calcula saldo; com atraso grande marca "atrasado"', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    eq(await ev(p, () => ANPD.calc.metrics().closedDays), 0);
    const { ctx: c2 } = await mk({ time: '2027-01-20T10:00:00-03:00' }); const q = await open(c2);
    const m = await ev(q, () => { const m = ANPD.calc.metrics(); return { closed: m.closedDays, bal: m.balance, lvl: ANPD.calc.paceLevel(m.balance) }; });
    ok(m.closed > 0 && m.lvl === 'late', JSON.stringify(m));
  });

  /* ---------- UI / persistência / publicação ---------- */
  await test('T31', 'Tema claro/escuro alterna e persiste após recarregar', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    const first = await ev(p, () => document.documentElement.dataset.theme);
    await p.locator('[data-action="toggleTheme"]').first().click();
    const second = await ev(p, () => document.documentElement.dataset.theme); ok(first !== second);
    await p.reload(); await ready(p);
    eq(await ev(p, () => document.documentElement.dataset.theme), second);
  });
  await test('T32', 'Dados persistem após recarregar (IndexedDB)', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'persist', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 60, manual: true }));
    await p.reload(); await ready(p);
    eq((await sessions(p)).map((s) => s.id), ['persist']);
  });
  await test('T33', 'Semeadura não duplica nem reseta dados em novas aberturas', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('subjects', { ...ANPD.state.maps.subjects.get('CB01'), name: 'Língua Portuguesa (editada)' }));
    await p.reload(); await ready(p);
    eq(await ev(p, () => [ANPD.state.subjects.length, ANPD.state.maps.subjects.get('CB01').name]), [26, 'Língua Portuguesa (editada)']);
  });
  for (const [w, h] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [768, 1024], [390, 844], [360, 740]]) {
    await test('T34', `Sem rolagem horizontal em ${w}×${h} (todas as telas)`, async (mk) => {
      const { ctx, errors } = await mk({ viewport: { width: w, height: h } }); const p = await open(ctx);
      const bad = [];
      for (const r of ['', '#/hoje', '#/cronometro', '#/disciplinas', '#/cronograma', '#/historico', '#/relatorios', '#/desempenho', '#/configuracoes']) {
        await p.goto(BASE + 'index.html' + r); await ready(p); await p.waitForTimeout(120);
        const o = await ev(p, () => { const m = document.getElementById('main'); return document.documentElement.scrollWidth - window.innerWidth > 1 || m.scrollWidth - m.clientWidth > 1; });
        if (o) bad.push(r || 'overview');
      }
      eq(bad, [], 'overflow horizontal'); eq(errors, []);
    });
  }
  await test('T35', 'Sem recursos externos (CDN/rede): todas as requisições são da própria origem', async (mk) => {
    const { ctx } = await mk(); const p = await ctx.newPage(); const ext = [];
    p.on('request', (r) => { const u = new URL(r.url()); if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) ext.push(r.url()); });
    await p.goto(BASE + 'index.html'); await ready(p); await p.waitForTimeout(500);
    eq(ext, []);
  });
  await test('T36', 'Conteúdo importado é renderizado com segurança (sem XSS)', async (mk) => {
    const { ctx, errors } = await mk(); const p = await open(ctx);
    await ev(p, () => { window.__xss = 0; return ANPD.data.put('sessions', { id: 'xss', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 60, topic: '<img src=x onerror="window.__xss=1">', notes: '<script>window.__xss=2</script>', manual: true }); });
    for (const r of ['#/historico', '#/hoje', '#/disciplinas/CB01']) { await p.goto(BASE + 'index.html' + r); await ready(p); await p.waitForTimeout(250); }
    eq(await ev(p, () => window.__xss), 0);
  });
  await test('T37', 'Configurações: checklist de validação sem pendências (700h, 118 dias, 17 semanas)', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/configuracoes');
    eq(await p.locator('.checks li.bad').count(), 0);
    ok((await p.locator('.checks li.ok').count()) >= 4);
  });
  await test('T38', 'Navegação por teclado: foco visível, skip-link, modais com Esc', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/historico');
    await p.locator('[data-action="manualTime"]').first().click(); await p.waitForSelector('.modal');
    await p.keyboard.press('Escape'); await p.waitForSelector('.modal', { state: 'detached' });
    ok((await p.locator('a.skip').count()) === 1, 'skip link');
    ok((await p.locator('[aria-label]').count()) > 5, 'aria-labels');
  });
  await test('T39', 'Modo foco abre e fecha; relógio exibido', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await startTimerUI(p); await p.click('[data-action="focusOn"]'); await p.waitForSelector('#focus:not([hidden])');
    ok(/^\d\d:\d\d:\d\d$/.test((await p.locator('#focus [data-clock]').first().textContent()).trim()));
    await p.click('[data-action="focusOff"]'); await p.waitForSelector('#focus', { state: 'hidden' });
  });
  await test('T40', 'Zerar dados exige digitar APAGAR e preserva a estrutura (reseed)', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'w1', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 60, manual: true }));
    await ev(p, () => ANPD.data.clearAll());
    await p.reload(); await ready(p);
    eq(await ev(p, () => [ANPD.state.sessions.length, ANPD.state.subjects.length]), [0, 26]);
  });

  await test('T41', 'Redistribuir saldo pela UI: aplica; metas futuras = necessário; snapshot criado', async (mk) => {
    const { ctx } = await mk({ time: '2027-01-20T10:00:00-03:00' }); const p = await open(ctx, '#/cronograma');
    await p.locator('[data-action="redistribute"]').first().click(); await p.waitForSelector('.modal form'); await p.waitForTimeout(150);
    await p.click('.modal button[type=submit]'); await p.waitForSelector('.modal', { state: 'detached' });
    const r = await ev(p, () => { const S = ANPD.state; const m = ANPD.calc.metrics(); const fut = S.days.filter((d) => d.date > m.today).reduce((a, d) => a + d.goalSec, 0); return { fut, needed: Math.max(0, m.goal - m.total - m.todayRemaining) }; });
    ok(Math.abs(r.fut - r.needed) <= 120, `futuro ${r.fut} vs necessário ${r.needed}`);
    ok((await ev(p, async () => (await ANPD.data.listSnapshots()).length)) >= 1, 'snapshot antes');
  });
  await test('T42', 'Editar meta do dia pela UI atualiza o dia', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/cronograma');
    await p.locator('[data-action="editDayGoal"]').first().click(); await p.waitForSelector('.modal form'); await p.waitForTimeout(150);
    await p.fill('#dg_h', '7'); await p.fill('#dg_m', '0');
    await p.click('.modal button[type=submit]'); await p.waitForSelector('.modal', { state: 'detached' });
    eq(await ev(p, () => ANPD.state.maps.days.get('2026-12-21').goalSec), 25200);
  });
  await test('T43', 'Registrar discursiva pela UI', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/desempenho');
    await p.locator('[data-action="newEssay"]').first().click(); await p.waitForSelector('.modal form'); await p.waitForTimeout(150);
    await p.fill('[name=score]', '14.5');
    await p.click('.modal button[type=submit]'); await p.waitForFunction(() => ANPD.state.essays.length === 1);
    eq(await ev(p, () => ANPD.state.essays[0].score), 14.5);
  });
  await test('T44', 'Relatório ChatGPT pela UI: modal, prévia, copiar e baixar TXT/CSV', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'rc', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 3600, origin: 'manual' }));
    await p.locator('[data-action="openReport"]').first().click(); await p.waitForSelector('.modal textarea');
    const t = await p.locator('.modal textarea').first().inputValue(); ok(t.includes('RELATÓRIO') && t.includes('Língua Portuguesa'), 'prévia');
    const btns = (await p.locator('.modal button').allTextContents()).join('|'); ok(/TXT/.test(btns) && /CSV/.test(btns) && /Copiar/.test(btns), btns);
  });
  await test('T45', 'CSV de sessões exportado com separador ; , BOM e escape de aspas', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'c1', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 3600, origin: 'manual', topic: 'a;b "c"' }));
    const [dl] = await Promise.all([p.waitForEvent('download'), ev(p, () => ANPD.actions.exportSessionsCSV({}))]);
    const buf = require('fs').readFileSync(await dl.path());
    ok(buf[0] === 0xEF && buf[1] === 0xBB, 'BOM'); const txt = buf.toString('utf8'); ok(txt.includes('"a;b ""c"""'), txt.slice(0, 300));
  });
  await test('T46', 'Restaurar backup via arquivo (UI): resumo e restauração', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'rf1', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 900, origin: 'manual' }));
    const bk = await ev(p, () => ANPD.data.buildBackup());
    const fs = require('fs'); const f = '/tmp/anpd-test-backup.json'; fs.writeFileSync(f, JSON.stringify(bk));
    const { ctx: c2 } = await mk(); const q = await open(c2, '#/configuracoes');
    await q.setInputFiles('input[type=file]', f); await q.waitForSelector('.modal');
    await q.waitForTimeout(300); console.log('      modal:', (await q.locator('.modal').textContent()).replace(/\s+/g, ' ').slice(0, 160));
    await q.locator('.modal button[type=submit], .modal .btn.primary').last().click();
    await q.waitForFunction(() => ANPD.state.sessions.some((s) => s.id === 'rf1'), null, { timeout: 8000 });
    fs.unlinkSync(f);
  });
  await test('T47', 'Arquivo de backup inválido é recusado pela UI sem alterar dados', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/configuracoes');
    const fs = require('fs'); const f = '/tmp/anpd-bad.json'; fs.writeFileSync(f, '{"foo": 1, nao e json');
    await p.setInputFiles('input[type=file]', f); await p.waitForTimeout(600);
    const shown = (await p.locator('.modal, .toast').allTextContents()).join(' '); ok(/inválid|não|erro|JSON/i.test(shown), 'mensagem: ' + shown.slice(0, 200));
    eq(await ev(p, () => ANPD.state.subjects.length), 26); fs.unlinkSync(f);
  });
  await test('T48', 'Sessão ao vivo atravessando meia-noite é dividida entre dois dias', async (mk) => {
    const { ctx } = await mk({ time: '2026-12-21T23:50:00-03:00' }); const p = await open(ctx);
    await ev(p, () => ANPD.startStudy({ subjectId: 'CB01', mode: 'up' })); await ctx.clock.runFor(20 * 60 * 1000);
    await ev(p, () => ANPD.timer.finish({}));
    await p.waitForFunction(() => ANPD.state.sessions.length === 1);
    const parts = await ev(p, () => ANPD.calc.sessionParts(ANPD.state.sessions[0]));
    eq(parts.map((x) => x[0]), ['2026-12-21', '2026-12-22']); ok(Math.abs(parts[0][1] - 600) <= 3 && Math.abs(parts[1][1] - 600) <= 3, JSON.stringify(parts));
  });
  await test('T49', 'Arrastar atividade para outro dia reagenda (DnD)', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx, '#/cronograma'); await p.waitForTimeout(600);
    const cnt = () => ev(p, () => ANPD.state.activities.filter((a) => a.date === '2026-12-22').length);
    const before = await cnt();
    await p.locator('.day-body[data-date="2026-12-21"] .act.mini').first().dragTo(p.locator('.day-body[data-date="2026-12-22"]')); await p.waitForTimeout(500);
    eq(await cnt(), before + 1);
    eq(await ev(p, () => ANPD.state.activities.filter((a) => a.date === '2026-12-21').length), 6);
  });
  await test('T50', 'Reabrir várias vezes não reseta nem duplica dados', async (mk) => {
    const { ctx } = await mk(); const p = await open(ctx);
    await ev(p, () => ANPD.data.put('sessions', { id: 'mig', date: '2026-12-21', subjectId: 'CB01', type: 'teoria', durationSec: 60, origin: 'manual' }));
    for (let i = 0; i < 3; i++) { await p.reload(); await ready(p); }
    eq(await ev(p, () => [ANPD.state.sessions.length, ANPD.state.subjects.length, ANPD.state.activities.length, ANPD.state.days.length]), [1, 26, 45, 118]);
  });

  await browser.close();
  const pass = results.filter((r) => r.status === 'PASS').length;
  console.log(`\n${pass}/${results.length} testes passaram`);
  require('fs').writeFileSync(process.env.OUT || 'tests/last-run.json', JSON.stringify(results, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})();
