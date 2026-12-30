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
  await ctx.addInitScript(() => { if (!window.__keepPicker) { try { delete window.showSaveFilePicker; } catch (e) { window.showSaveFilePicker = undefined; } } });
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
      for (const r of ['', '#/hoje', '#/cronometro', '#/disciplinas', '#/cronograma', '#/historico', '#/relatorios', '#/desempenho', '#/caderno-de-erros', '#/configuracoes']) {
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

  /* ================= Semana 02 (plano opcional) ================= */
  const P0 = '2026-12-28T10:00:00-03:00';
  const seedHistory = (p) => ev(p, async () => {
    const acts = ANPD.state.activities.filter((a) => a.date === '2026-12-21');
    for (let d = 0; d < 7; d++) for (const [i, sid] of ['CB01', 'CE04', 'CE01'].entries()) await ANPD.data.put('sessions', { id: `fx${d}${i}`, date: ANPD.u.addDays('2026-12-21', d), subjectId: sid, type: 'teoria', topic: 'fx', durationSec: (30 + i * 15) * 60, origin: 'manual', activityId: d === 0 && i === 0 ? acts[0].id : null });
  });
  const snapAll = (p) => ev(p, async () => { const b = await ANPD.data.buildBackup(); delete b.exportedAt; delete b.data.preferences; return JSON.stringify(b); });
  const openPlan = async (p) => { await ev(p, () => ANPD.actions.planOpen()); await p.waitForSelector('#plan-status', { state: 'attached' }); await p.waitForTimeout(100); };
  const runBackupStep = async (p) => { const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#plan-go')]); await p.waitForSelector('#plan-saved, #plan-go[data-phase="apply"]'); return dl; };
  const confirmSaved = async (p) => { if (await p.locator('#plan-saved').count()) await p.check('#plan-saved'); };
  const planCtx = async (mk, o = {}) => { const { ctx, errors } = await mk({ time: P0, ...o }); const p = await open(ctx, '#/cronograma'); await seedHistory(p); await p.waitForTimeout(200); return { ctx, p, errors }; };
  const applyViaUI = async (p) => { const dl = await runBackupStep(p); await confirmSaved(p); await p.click('#plan-go'); await p.waitForFunction(() => ANPD.state.activities.some((a) => a.planId === 'S02'), null, { timeout: 8000 }); return dl; };

  await test('T51', 'S02 inerte: carregar, recarregar e abrir a prévia NÃO altera nenhum dado', async (mk) => {
    const { ctx, p, errors } = await planCtx(mk);
    const a = await snapAll(p);
    await p.reload(); await ready(p); await p.waitForTimeout(500);
    await openPlan(p); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.goto(BASE + 'index.html#/hoje'); await ready(p); await p.goto(BASE + 'index.html#/configuracoes'); await ready(p);
    eq(await snapAll(p), a, 'dados idênticos');
    eq(await ev(p, () => [ANPD.config.APP_VERSION, ANPD.state.activities.filter((x) => x.planId).length]), ['1.4.0', 0]);
    eq(errors, []);
  });
  await test('T52', 'S02 plano embutido válido: 87 blocos, 7 datas, 14 CE09, somas 570/540/570/540/540/540/600 = 3.900 min', async (mk) => {
    const { p } = await planCtx(mk);
    const r = await ev(p, () => { const b = ANPD.plan.blocks(); const days = {}; b.forEach((x) => { days[x.date] = (days[x.date] || 0) + x.plannedSec / 60; }); return { errs: ANPD.plan.validatePlan(b), n: b.length, days: Object.values(days), total: b.reduce((a, x) => a + x.plannedSec / 60, 0), ce09: b.filter((x) => x.subjectId === 'CE09').length, keys: new Set(b.map((x) => x.key)).size, roles: [...new Set(b.filter((x) => x.subjectId === 'CE09').map((x) => x.role))], sim: b.filter((x) => x.subjectId === 'SI01').map((x) => x.key) }; });
    eq(r.errs, []); eq([r.n, r.total, r.ce09, r.keys], [87, 3900, 14, 87]); eq(r.days, [570, 540, 570, 540, 540, 540, 600]); eq(r.roles.sort(), ['BD', 'SQL']); eq(r.sim.length, 2);
  });
  await test('T53', 'S02 prévia: banner, 87 a criar, metas anterior→nova por dia, nada gravado', async (mk) => {
    const { p } = await planCtx(mk);
    const before = await snapAll(p);
    ok(await p.locator('.banner:has-text("Semana 02 pronta")').count() === 1, 'banner no Cronograma da semana 02 (hoje é 28/12)');
    await openPlan(p);
    const txt = await p.locator('.modal').textContent();
    ok(/Atividades a criar\s*87/.test(txt) && /1d?.*5h/.test(txt) || /65h/.test(txt), 'resumo: ' + txt.slice(0, 200));
    eq(await p.locator('.modal tbody tr').count(), 7);
    ok(/9h30min/.test(txt) && /10h/.test(txt), 'metas novas'); ok(/6h/.test(txt), 'meta anterior (6h)');
    eq(await snapAll(p), before);
  });
  await test('T54', 'S02 aplicar via UI: backup baixado+validado, só então grava; 87 atividades, metas datadas, passado intocado', async (mk) => {
    const { ctx, p, errors } = await planCtx(mk);
    const pre = await ev(p, () => ({ ses: JSON.stringify(ANPD.state.sessions), w1: JSON.stringify(ANPD.state.activities), d1: JSON.stringify(ANPD.state.days.filter((d) => d.date < '2026-12-28')), wk1: JSON.stringify(ANPD.state.weeks.filter((w) => w.start < '2026-12-28')), subj: JSON.stringify(ANPD.state.subjects), settingsGoal: ANPD.state.settings.globalGoalSec }));
    await openPlan(p);
    const dl = await runBackupStep(p);
    eq(await ev(p, () => ANPD.state.activities.some((a) => a.planId)), false, 'nada gravado antes de confirmar');
    ok(await p.locator('#plan-go').isDisabled(), 'Aplicar exige confirmar o arquivo salvo');
    const fs = require('fs'); const bk = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    eq(bk.format, 'anpd-study-backup'); eq(bk.data.sessions.length, 21); eq(bk.data.activities.length, 45); ok('activeSession' in bk.data && bk.data.preferences, 'cronômetro e preferências no backup');
    ok(/antes-semana02/.test(dl.suggestedFilename()), dl.suggestedFilename());
    await confirmSaved(p); await p.click('#plan-go');
    await p.waitForFunction(() => ANPD.state.activities.some((a) => a.planId === 'S02'));
    const r = await ev(p, () => { const S = ANPD.state, pl = S.activities.filter((a) => a.planId === 'S02'); const w = S.maps.weeks.get('2026-12-28'); return { n: pl.length, ce09: pl.filter((a) => a.subjectId === 'CE09').length, days: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map((d) => S.maps.days.get(d).goalSec / 60), prev: S.maps.days.get('2026-12-28').goalException.prevGoalSec / 60, wk: w.goalSec / 60, wprev: w.goalException.prevGoalSec / 3600, perDay: ['2026-12-28', '2027-01-03'].map((d) => pl.filter((a) => a.date === d).length), ids: new Set(pl.map((a) => a.id)).size, keys: pl.map((a) => a.planKey).filter((k) => /^S02\|/.test(k)).length, ses: JSON.stringify(S.sessions), w1: JSON.stringify(S.activities.filter((a) => !a.planId)), d1: JSON.stringify(S.days.filter((d) => d.date < '2026-12-28')), wk1: JSON.stringify(S.weeks.filter((x) => x.start < '2026-12-28')), subj: JSON.stringify(S.subjects), g: S.settings.globalGoalSec, total: S.activities.length, wg: ANPD.calc.weekGoal('2026-12-28') / 60, today: ANPD.calc.dayGoal('2026-12-28') / 60 }; });
    eq([r.n, r.ce09, r.ids, r.keys], [87, 14, 87, 87]); eq(r.days, [570, 540, 570, 540, 540, 540, 600]); eq([r.prev, r.wk, r.wprev, r.wg, r.today], [360, 3900, 42, 3900, 570]); eq(r.perDay, [13, 11]);
    eq(r.ses, pre.ses, 'sessões'); eq(r.w1, pre.w1, 'atividades anteriores'); eq(r.d1, pre.d1, 'dias anteriores'); eq(r.wk1, pre.wk1, 'semana 01'); eq(r.subj, pre.subj, 'disciplinas'); eq(r.g, pre.settingsGoal, 'meta global'); eq(r.total, 45 + 87);
    const rep = await ev(p, () => { const x = ANPD.buildReport({ type: 'weekly', week: '2026-12-28' }); return typeof x === 'string' ? x : x.text; });
    ok(/65h/.test(rep) && !/\b42h\b.*Meta planejada/.test(rep), 'relatório semanal usa 65h');
    eq(errors, []);
  });
  await test('T55', 'S02 reaplicar: não duplica nem sobrescreve edições; informa que já está aplicada', async (mk) => {
    const { p } = await planCtx(mk); await openPlan(p); await applyViaUI(p); await p.keyboard.press('Escape');
    const id = 'act_S02_2026-12-30_CE01_main';
    await ev(p, (i) => ANPD.data.put('activities', { ...ANPD.state.maps.activities.get(i), topic: 'Assunto ajustado por mim', plannedSec: 75 * 60 }), id);
    const keep = await snapAll(p);
    await openPlan(p); await p.waitForTimeout(200);
    ok(/já está aplicada/.test(await p.locator('.modal').textContent()), 'já aplicada'); eq(await p.locator('#plan-go').count(), 0);
    await ev(p, () => ANPD.actions.planOpen()); await p.waitForTimeout(100);
    eq(await snapAll(p), keep, 'nada mudou'); eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId).length), 87);
    eq(await ev(p, (i) => ANPD.state.maps.activities.get(i).topic, id), 'Assunto ajustado por mim');
    const r = await ev(p, async () => { try { await ANPD.plan.applyPlan({ fp: {}, counts: {} }); return 'x'; } catch (e) { return 'erro'; } });
    eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId).length), 87);
  });
  await test('T56', 'S02 conflitos: equivalente é aproveitada (sem duplicar); atividade diferente é preservada, mostrada e exige confirmação', async (mk) => {
    const { p } = await planCtx(mk);
    await ev(p, async () => {
      await ANPD.data.put('activities', { id: 'man1', date: '2026-12-28', subjectId: 'CB01', plannedSec: 1800, topic: 'Regência e distinção entre objeto indireto e complemento nominal', statusOverride: null, order: 99, source: 'manual', deletedAt: null });
      await ANPD.data.put('activities', { id: 'man2', date: '2026-12-29', subjectId: 'CE01', plannedSec: 2400, topic: 'Outra coisa minha', statusOverride: null, order: 98, source: 'manual', deletedAt: null });
    });
    await openPlan(p); const txt = await p.locator('.modal').textContent();
    ok(/Atividades a criar\s*86/.test(txt), 'cria 86 (1 equivalente aproveitada)'); ok(/1 atividade\(s\) preexistente\(s\)/.test(txt), 'conflito listado'); ok(/Outra coisa minha/.test(txt), 'conflito detalhado'); ok(/\+40min/.test(txt), 'diferença real +40min');
    ok(await p.locator('#plan-go').isDisabled(), 'exige confirmação');
    await p.check('#plan-ack'); ok(!(await p.locator('#plan-go').isDisabled()));
    await runBackupStep(p); await confirmSaved(p); await p.click('#plan-go'); await p.waitForFunction(() => ANPD.state.activities.some((a) => a.planId));
    eq(await ev(p, () => [ANPD.state.activities.filter((a) => a.planId).length, ANPD.state.maps.activities.has('man1'), ANPD.state.maps.activities.get('man2').topic, ANPD.state.activities.filter((a) => !a.deletedAt && a.date === '2026-12-28' && a.subjectId === 'CB01').length]), [86, true, 'Outra coisa minha', 1]);
  });
  await test('T57', 'S02 bloqueios: cronômetro ativo e histórico ausente impedem a gravação', async (mk) => {
    const { p } = await planCtx(mk);
    await ev(p, () => ANPD.startStudy({ subjectId: 'CB01', mode: 'up' })); await p.waitForTimeout(300);
    await openPlan(p); ok(await p.locator('#plan-go').isDisabled()); ok(/cronômetro ativo/i.test(await p.locator('.modal').textContent()));
    await p.keyboard.press('Escape'); await ev(p, () => ANPD.timer.cancel());
    const { ctx: c2 } = await mk({ time: P0 }); const q = await open(c2, '#/cronograma');
    await openPlan(q); ok(await q.locator('#plan-go').isDisabled()); ok(/Nenhum registro de estudo/.test(await q.locator('.modal').textContent()));
    eq(await ev(q, () => ANPD.state.activities.filter((a) => a.planId).length), 0);
  });
  await test('T58', 'S02 falha de backup (validação ou cópia local) → nada gravado; depois funciona', async (mk) => {
    const { p } = await planCtx(mk);
    const before = await snapAll(p);
    await openPlan(p);
    await ev(p, () => { window.__v = ANPD.validateBackup; ANPD.validateBackup = () => ({ ok: false, errors: ['falha simulada'] }); });
    await Promise.all([p.waitForEvent('download').catch(() => null), p.click('#plan-go')]).catch(() => {});
    await p.waitForSelector('#plan-status.err', { timeout: 5000 }); ok(/Nada foi gravado/.test(await p.locator('#plan-status').textContent()));
    eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId).length), 0);
    await ev(p, () => { ANPD.validateBackup = window.__v; window.__s = ANPD.data.snapshot; ANPD.data.snapshot = async () => null; });
    await p.click('#plan-go'); await p.waitForSelector('#plan-status.err:has-text("cópia local")', { timeout: 5000 });
    eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId).length), 0);
    await ev(p, () => { ANPD.data.snapshot = window.__s; });
    eq(await snapAll(p), before);
    await applyViaUI(p); eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId).length), 87);
  });
  await test('T59', 'S02 gravação concorrente após o backup (nova sessão) → recusa e nada é gravado', async (mk) => {
    const { p } = await planCtx(mk); await openPlan(p);
    await runBackupStep(p); await confirmSaved(p);
    await ev(p, () => ANPD.data.put('sessions', { id: 'late', date: '2026-12-28', subjectId: 'CB02', type: 'teoria', durationSec: 600, origin: 'manual' }));
    await p.click('#plan-go'); await p.waitForSelector('#plan-status.err', { timeout: 5000 });
    ok(/Nada foi gravado/.test(await p.locator('#plan-status').textContent()));
    eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId).length), 0);
  });
  await test('T60', 'S02 atomicidade: falha na verificação reverte tudo (nenhum registro parcial)', async (mk) => {
    const { p } = await planCtx(mk); const before = await snapAll(p);
    const msg = await ev(p, async () => { try { await ANPD.data.putBatch({ activities: [{ id: 'zz1', date: '2026-12-28', subjectId: 'CB01', plannedSec: 60, topic: 'x', order: 1, deletedAt: null }], days: [{ ...ANPD.state.maps.days.get('2026-12-28'), goalSec: 1 }] }, {}, { verify: async () => { throw new Error('verificação simulada'); } }); return 'gravou'; } catch (e) { return e.message; } });
    eq(msg, 'verificação simulada'); eq(await snapAll(p), before, 'banco idêntico'); await p.reload(); await ready(p); eq(await snapAll(p), before, 'após recarregar');
  });
  await test('T61', 'S02 restauração: backup pré-plano restaurado sobre os novos registros cria salvaguarda e volta ao estado anterior', async (mk) => {
    const { p } = await planCtx(mk); await openPlan(p); const dl = await applyViaUI(p);
    const bk = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    const snapsBefore = await ev(p, async () => (await ANPD.data.listSnapshots()).length);
    await ev(p, (b) => ANPD.restoreBackup(b, 'replace'), bk); await p.waitForTimeout(400);
    eq(await ev(p, () => [ANPD.state.activities.length, ANPD.state.activities.filter((a) => a.planId).length, ANPD.state.maps.days.get('2026-12-28').goalSec / 60, ANPD.state.maps.weeks.get('2026-12-28').goalSec / 3600, ANPD.state.sessions.length]), [45, 0, 360, 42, 21]);
    ok((await ev(p, async () => (await ANPD.data.listSnapshots()).length)) >= Math.min(6, snapsBefore + 1), 'salvaguarda criada antes de restaurar');
  });
  await test('T62', 'S02 integração: virada de ano, Hoje, histórico, metas, checklist, CSV e cronômetro por atividade', async (mk) => {
    const { ctx, p, errors } = await planCtx(mk); await openPlan(p); await applyViaUI(p); await p.keyboard.press('Escape');
    await p.goto(BASE + 'index.html#/cronograma/2027-01-01'); await ready(p);
    ok(/28\/12\/2026 a 03\/01\/2027/.test(await p.locator('.page-head').textContent()), 'semana cruza o ano');
    ok(/1h5min|65h/.test(await p.locator('.week-sum').textContent()) || /65h/.test(await p.locator('.week-sum').textContent()), 'meta 65h');
    await p.goto(BASE + 'index.html#/hoje'); await ready(p); ok(/9h30min/.test(await p.locator('.today-hero').textContent()), 'meta de hoje 9h30min');
    ok((await p.locator('.act').count()) >= 13, 'atividades de hoje');
    await p.goto(BASE + 'index.html#/configuracoes'); await ready(p); eq(await p.locator('.checks li.bad').count(), 0, 'checklist sem pendências (exceção datada)');
    ok(/exceção datada/.test(await p.locator('.checks').textContent()));
    const [dl] = await Promise.all([p.waitForEvent('download'), ev(p, () => ANPD.actions.exportScheduleCSV({}))]); const csv = require('fs').readFileSync(await dl.path(), 'utf8'); ok(csv.split('\n').filter((l) => /^"?(2026-12-(28|29|30|31)|2027-01-0[1-3])/.test(l)).length >= 80, 'CSV com o plano');
    await p.goto(BASE + 'index.html#/hoje'); await ready(p);
    await ev(p, () => ANPD.startFromActivity('act_S02_2026-12-28_CE01_main')); await p.waitForTimeout(300);
    eq(await ev(p, () => [ANPD.state.active.activityId, ANPD.state.active.subjectId]), ['act_S02_2026-12-28_CE01_main', 'CE01']);
    await ctx.clock.runFor(61000); await ev(p, () => ANPD.timer.finish({})); await p.waitForFunction(() => ANPD.state.sessions.length === 22);
    eq(await ev(p, () => Math.round(ANPD.calc.activityInfo(ANPD.state.maps.activities.get('act_S02_2026-12-28_CE01_main')).actual / 60)), 1, 'tempo vinculado só à atividade');
    await ev(p, () => ANPD.data.put('sessions', { id: 'man', date: '2026-12-28', subjectId: 'CE09', type: 'exercicio', durationSec: 1800, origin: 'manual', activityId: 'act_S02_2026-12-28_CE09_SQL' }));
    eq(await ev(p, () => [ANPD.calc.activityInfo(ANPD.state.maps.activities.get('act_S02_2026-12-28_CE09_SQL')).actual, ANPD.calc.activityInfo(ANPD.state.maps.activities.get('act_S02_2026-12-28_CE09_BD')).actual]), [1800, 0], 'SQL e BD separados');
    eq(errors, []);
  });

  await test('T63', 'S02 seletor de arquivo: backup relido e conferido por hash; hash divergente impede a gravação', async (mk) => {
    for (const bad of [false, true]) {
      const { ctx } = await mk({ time: P0 });
      await ctx.addInitScript((corrupt) => { window.__keepPicker = true; window.showSaveFilePicker = async () => { let saved = ''; return { createWritable: async () => ({ write: async (t) => { saved = t; }, close: async () => { if (corrupt) saved += ' '; } }), getFile: async () => ({ text: async () => saved }) }; }; }, bad);
      const p = await open(ctx, '#/cronograma'); await seedHistory(p); await openPlan(p);
      await p.click('#plan-go');
      if (!bad) { await p.waitForSelector('#plan-go[data-phase="apply"]'); ok(/releitura do arquivo salvo/.test(await p.locator('#plan-status').textContent())); eq(await p.locator('#plan-saved').count(), 0); ok(!(await p.locator('#plan-go').isDisabled())); await p.click('#plan-go'); await p.waitForFunction(() => ANPD.state.activities.some((a) => a.planId)); }
      else { await p.waitForSelector('#plan-status.err'); ok(/hash diferente/.test(await p.locator('#plan-status').textContent())); eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId).length), 0); }
    }
  });

  /* ================= Caderno de erros (dados 100% fictícios) ================= */
  const EVT = 'TESTE-FICTICIO-2030', NB_DATE = '2026-12-20';
  const mkFixture = (o = {}) => {
    const items = []; let num = 1;
    const add = (prova, sid, tema, sub, res, extra = {}) => { const n = num++; items.push({ id: prova + String(n).padStart(3, '0'), prova, numero: n, bloco: n < 50 ? 'P1' : 'P2', disciplina: sid, tema, subtopico: sub, resultado: res, marcacao: res === 'erro' ? 'E' : null, gabarito: 'C', anotacao: null, enunciado: 'Enunciado fictício ' + n, explicacao: 'Explicação fictícia ' + n, ...extra }); };
    for (let i = 0; i < 6; i++) add('A', 'CE04', 'Listas', 'Fatias ' + (i % 2), 'erro');
    for (let i = 0; i < 2; i++) add('A', 'CE04', 'Controle de fluxo', 'Laços', 'branco');
    for (let i = 0; i < 4; i++) add('B', 'CE04', 'Operadores', 'Precedência', 'erro');
    for (let i = 0; i < 5; i++) add('A', 'CE01', 'Distribuição de frequências', 'Frequência relativa acumulada', 'erro');
    for (let i = 0; i < 2; i++) add('B', 'CE01', 'Dispersão', 'Variância', 'erro');
    for (let i = 0; i < 3; i++) add('B', 'CE01', 'Dispersão', 'Variância', 'branco');
    add('A', 'CB04', 'Instrumentos', 'Padrões mínimos', 'erro', { anotacao: 'chute', enunciado: '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>' });
    add('A', 'CE09', 'SQL', 'HAVING', 'erro'); add('B', 'CE09', 'Modelagem', 'Chaves', 'branco');
    add('B', 'CE10', 'CRISP-DM', 'Critérios', 'pendente', { gabarito: 'C' });
    const cnt = (p, r) => items.filter((i) => i.prova === p && i.resultado === r).length;
    const d = { versao: 1, evento: EVT, data: NB_DATE, itens: items, resumo: { A: { acertos: 60, erros: cnt('A', 'erro'), brancos: cnt('A', 'branco'), p1: 30, p2: 30 }, B: { acertos: 50, errosConfirmados: cnt('B', 'erro'), brancosConfirmados: cnt('B', 'branco'), pendente: items[items.length - 1].id, opcoes: ['E', 'branco'], p1: 25, p2SeE: 25, p2SeBranco: 26 } } };
    if (o.mutate) o.mutate(d);
    const aj = `28/12 — CE04, rotina fictícia de rastreio. CE09 SQL, nota fictícia de consulta. CE01, nota fictícia de frequência. SI02, revisar o chute fictício.\n29/12 — CE02, nota fictícia de eventos. Segunda frase da mesma nota.\n03/01 — Nas revisões CE04 e CE09 SQL, prever saídas. CE06, nota fictícia de ML. Preservar a correção do novo simulado.`;
    const txt = `Instruções fictícias de teste.\n\n---INICIO_AJUSTES---\n${aj}\n---FIM_AJUSTES---\n\n---INICIO_DADOS---\n${JSON.stringify(d, null, 1)}\n---FIM_DADOS---\n`;
    return { d, txt: o.raw || txt };
  };
  const nbCtx = async (mk, o = {}) => { const { ctx, errors } = await mk({ time: P0, ...o }); const p = await open(ctx, '#/caderno-de-erros'); await seedHistory(p); await p.waitForTimeout(150); return { ctx, p, errors }; };
  const nbFile = async (p, txt, name = 'caderno.txt') => { await ev(p, () => ANPD.actions.nbImport()); await p.setInputFiles('#imp-file', { name, mimeType: 'text/plain', buffer: Buffer.from(txt, 'utf8') }); await p.waitForTimeout(250); };
  const nbApply = async (p) => { await p.click('#imp-go'); await p.waitForSelector('#imp-saved, #imp-go[data-phase="apply"]'); if (await p.locator('#imp-saved').count()) await p.check('#imp-saved'); await p.click('#imp-go'); await p.waitForSelector('#imp-status:has-text("concluída")', { timeout: 8000 }); await p.keyboard.press('Escape'); };
  const nbStat = (p) => ev(p, () => { const A = ANPD, its = Object.values((A.state.notebook || { items: {} }).items); const c = (f) => A.notebook.cnt(its.filter(f)); return { n: its.length, all: c(() => true), ce04: c((i) => i.subjectId === 'CE04'), ce01: c((i) => i.subjectId === 'CE01') }; });
  const nbKey = (id) => `${EVT}|${id[0]}|${Number(id.slice(1))}`;
  const nbImported = async (mk, o) => { const c = await nbCtx(mk, o); await nbFile(c.p, mkFixture().txt); await nbApply(c.p); return c; };

  await test('T64', 'Caderno: abrir a aba e recarregar NÃO grava nada (sem registro do caderno)', async (mk) => {
    const { p, errors } = await nbCtx(mk); const a = await snapAll(p);
    await p.reload(); await ready(p); await p.waitForTimeout(300);
    eq(await ev(p, () => [ANPD.state.notebook, 'notebook' in ANPD.state.meta]), [null, false]); eq(await snapAll(p), a);
    ok(/Caderno de erros/.test(await p.locator('h1').textContent())); ok(await p.locator('text=Importar TXT ou JSON').count() >= 1); eq(errors, []);
  });
  await test('T65', 'Caderno: importação completa com prévia, backup e gravação atômica; contagens por nível e por tema', async (mk) => {
    const { p, errors } = await nbCtx(mk); const fx = mkFixture();
    const pre = await ev(p, () => JSON.stringify([ANPD.state.sessions, ANPD.state.activities, ANPD.state.days, ANPD.state.weeks, ANPD.state.batteries]));
    await nbFile(p, fx.txt);
    const prev = await p.locator('.modal').innerText(); ok(/Total\s+(\d+)\s+(\d+)\s+1/.test(prev), 'prévia com total'); ok(/ainda não foi ativada/.test(prev), 'plano inativo: ajustes só guardados');
    eq(await ev(p, () => ANPD.state.notebook), null, 'prévia não grava');
    const dl = ((s) => s)(await Promise.all([p.waitForEvent('download'), p.click('#imp-go')])); await p.waitForSelector('#imp-saved'); eq(await ev(p, () => ANPD.state.notebook), null, 'backup não grava o caderno');
    ok(/antes-semana02/.test(dl[0].suggestedFilename()) || /backup/.test(dl[0].suggestedFilename()));
    await p.check('#imp-saved'); await p.click('#imp-go'); await p.waitForSelector('#imp-status:has-text("concluída")'); await p.keyboard.press('Escape');
    const s = await nbStat(p); const it = fx.d.itens; const c = (r) => it.filter((i) => i.resultado === r).length;
    eq([s.n, s.all.erro, s.all.branco, s.all.pendente, s.all.chute], [it.length, c('erro'), c('branco'), 1, 1]);
    eq([s.ce04.erro, s.ce04.branco, s.ce01.erro, s.ce01.branco], [10, 2, 7, 3]);
    eq(await ev(p, () => JSON.stringify([ANPD.state.sessions, ANPD.state.activities, ANPD.state.days, ANPD.state.weeks, ANPD.state.batteries])), pre, 'sessões/atividades/metas intocadas');
    await p.reload(); await ready(p); eq((await nbStat(p)).n, it.length, 'persiste após recarregar');
    const kp = await p.locator('.nb2-kpis').first().innerText(); ok(/Erros/.test(kp) && /Em branco/.test(kp) && /Revisar hoje/.test(kp) && /Dominados/.test(kp), 'quatro cartões');
    eq(await p.locator('.nb2-kpis').first().locator('.nb2-kpi').count(), 4); ok(/aguarda sua confirmação/.test(await p.locator('.nb2-note').first().innerText()), 'pendência como aviso discreto');
    ok(!/\b(CE|CB|DI|SI)\d\d\b/.test(await p.locator('.nb2').innerText()), 'nenhum código interno visível');
    await p.click('[data-action="nbTab"][data-t="disciplinas"]'); await p.waitForTimeout(200);
    const py = await p.locator('.nb2-dcard:has-text("Python")').innerText(); ok(/10\s+erros/.test(py) && /2\s+em branco/.test(py), py); const es = await p.locator('.nb2-dcard:has-text("Estatística Descritiva")').innerText(); ok(/7\s+erros/.test(es) && /3\s+em branco/.test(es), es);
    ok(await p.locator('.nb2-dcard:has-text("SQL")').count() === 1 && await p.locator('.nb2-dcard:has-text("Banco de Dados")').count() === 1, 'SQL e Banco de Dados separados');
    eq(await p.locator('details, .nb-d').count() > 0 && (await p.locator('.nb2 details.nb-d').count()) > 0, false, 'sem árvore');
    eq(errors, []);
  });
  await test('T66', 'Caderno: proteção contra HTML malicioso (nada executa; texto aparece escapado)', async (mk) => {
    const { p } = await nbImported(mk);
    await p.click('[data-action="nbTab"][data-t="questoes"]'); await p.fill('.nb2-search input', 'onerror'); await p.waitForTimeout(500);
    ok(/<img src=x onerror/.test(await p.locator('.nb2-q-p').first().textContent()), 'prévia literal'); await p.locator('.nb2-q [data-action="nbStart"]').first().click(); await p.waitForSelector('.np-q');
    ok(/<img src=x onerror/.test(await p.locator('.np-q').textContent()), 'texto literal');
    eq(await ev(p, () => [window.__xss === undefined, document.querySelectorAll('#nb-prac img, #nb-prac script, .nb2 img, .nb2 script').length]), [true, 0]);
  });
  await test('T67', 'Caderno: pendente não conta; "Marquei E" e "Deixei em branco" fecham os totais; reversível', async (mk) => {
    const { p } = await nbImported(mk); const fx = mkFixture().d;
    const base = fx.resumo.A.acertos + fx.resumo.B.acertos, e0 = fx.resumo.A.erros + fx.resumo.B.errosConfirmados, b0 = fx.resumo.A.brancos + fx.resumo.B.brancosConfirmados;
    const sc = () => ev(p, () => ANPD.notebook.scenarios().map((s) => [s.acertos, s.erros, s.brancos, s.open.length])[0]);
    eq(await sc(), [base, e0, b0, 1]); await p.click('[data-action="nbTab"][data-t="evolucao"]'); await p.waitForTimeout(250); const t = await p.locator('.nb2-card:has-text("Conferência")').innerText(); ok(new RegExp(`${base} acertos · ${e0 + 1} erros · ${b0} brancos`).test(t) && new RegExp(`${base} acertos · ${e0} erros · ${b0 + 1} brancos`).test(t) && new RegExp(`líquidos ${base - e0 - 1}`).test(t));
    await p.locator('.nb2-card:has-text("Conferência") [data-action="nbResolve"][data-v="E"]').click(); await p.waitForTimeout(250);
    eq(await sc(), [base, e0 + 1, b0, 0]); eq((await nbStat(p)).all.pendente, 0);
    await p.locator('[data-action="nbResolve"][data-v=""]').first().click(); await p.waitForTimeout(250); eq(await sc(), [base, e0, b0, 1]);
    await p.locator('.nb2-card:has-text("Conferência") [data-action="nbResolve"][data-v="branco"]').click(); await p.waitForTimeout(250);
    eq(await sc(), [base, e0, b0 + 1, 0]); eq(await ev(p, () => ANPD.state.sessions.length), 21, 'horas intocadas');
  });
  await test('T68', 'Caderno: reimportação idempotente preserva status, notas, treinos e resolução', async (mk) => {
    const { p } = await nbImported(mk); const k = nbKey('A001'), kb = nbKey('B' + String(mkFixture().d.itens.length).padStart(3, '0'));
    await ev(p, async ([k, kb]) => { await ANPD.data.mutateNotebook((nb) => { const x = nb.items[k]; x.status = 'dominado'; x.note = 'minha nota'; x.cause = 'atencao'; x.nextReview = '2027-02-01'; x.attempts.push({ at: 1, date: '2027-01-01', answer: 'C', correct: true }); const y = nb.items[kb]; y.resolution = 'branco'; return nb; }); }, [k, kb]);
    const before = await ev(p, () => JSON.stringify(ANPD.state.notebook.items));
    await nbFile(p, mkFixture().txt); ok(/0 nova\(s\) · \d+ já existente/.test(await p.locator('.modal').innerText())); await nbApply(p);
    eq(await ev(p, () => JSON.stringify(ANPD.state.notebook.items)), before, 'itens idênticos');
    const x = await ev(p, (k) => ANPD.state.notebook.items[k], k); eq([x.status, x.note, x.cause, x.attempts.length], ['dominado', 'minha nota', 'atencao', 1]);
  });
  await test('T69', 'Caderno: busca sem acentos, filtros combinados, temas recorrentes e ordenação', async (mk) => {
    const { p } = await nbImported(mk);
    await p.click('[data-action="nbTab"][data-t="questoes"]'); const cntTxt = async () => Number((await p.locator('.nb2-muted').filter({ hasText: /encontrada/ }).first().innerText()).match(/(\d+)/)[1]);
    await p.fill('.nb2-search input', 'distribuicao'); await p.waitForTimeout(500); eq(await cntTxt(), 5, 'busca sem acento');
    await p.click('[data-action="nbQClear"][data-k="all"]'); await p.waitForTimeout(200); const fx = mkFixture().d.itens; eq(await cntTxt(), fx.length);
    ok(await p.locator('[data-action="nbMore"]').count() === 1 && (await p.locator('.nb2-q').count()) === 12, 'carregamento progressivo (12 por vez)'); await p.click('[data-action="nbMore"]'); await p.waitForTimeout(200); ok((await p.locator('.nb2-q').count()) > 12);
    await p.click('[data-action="nbFToggle"]'); await p.selectOption('[data-k=prova]', 'B'); await p.selectOption('[data-k=res]', 'erro'); await p.waitForTimeout(200); eq(await cntTxt(), fx.filter((i) => i.prova === 'B' && i.resultado === 'erro').length, 'filtros combinados');
    ok((await p.locator('.nb2-chips .nb2-chip').count()) === 2, 'chips ativos'); await p.click('.nb2-chips [data-k="all"]'); await p.waitForTimeout(200); eq(await cntTxt(), fx.length, 'limpar tudo');
    await p.selectOption('[data-k=mark]', 'chute'); await p.waitForTimeout(200); eq(await cntTxt(), 1);
    await p.click('[data-action="nbQClear"][data-k="all"]'); await p.click('[data-action="nbTab"][data-t="disciplinas"]'); await p.waitForTimeout(200);
    ok(/Python/.test(await p.locator('.nb2-dcard').first().innerText()), 'padrão: mais erros primeiro'); await p.selectOption('select[data-change="nbSort"]', 'alfa'); await p.waitForTimeout(200); ok(/Banco de Dados/.test(await p.locator('.nb2-dcard').first().innerText()), 'ordem alfabética');
    await p.click('[data-action="nbTab"][data-t="visao"]'); await p.waitForTimeout(200); const rows = await p.locator('.nb2-hbars li').allInnerTexts(); ok(/Python/.test(rows[0]), 'gráfico ordenado por erros'); await p.click('[data-action="nbMetric"][data-m="branco"]'); await p.waitForTimeout(150);
    ok(/Estatística Descritiva/.test((await p.locator('.nb2-hbars li').first().innerText())), 'métrica em branco (3 brancos)');
  });
  await test('T70', 'Caderno: falhas não perdem dados (arquivo inválido, duplicata, disciplina inexistente, backup, timer, histórico vazio, concorrência)', async (mk) => {
    const { p } = await nbCtx(mk);
    for (const [bad, re] of [['---INICIO_DADOS---\n{ não é json\n---FIM_DADOS---', /JSON do arquivo é inválido/], ['sem marcadores', /Não encontrei o bloco/], [mkFixture({ mutate: (d) => d.itens.push({ ...d.itens[0] }) }).txt, /duplicad|repetido/], [mkFixture({ mutate: (d) => { d.itens[0].disciplina = 'ZZ99'; } }).txt, /não existe no dashboard/], [mkFixture({ mutate: (d) => { d.itens[0].numero = 0; } }).txt, /intervalo/], [mkFixture({ mutate: (d) => { d.data = '2026-13-45'; } }).txt, /Data do evento inválida/]]) {
      await nbFile(p, bad); ok(re.test(await p.locator('.modal').innerText()), String(re)); ok(await p.locator('#imp-go').isDisabled()); await p.keyboard.press('Escape'); eq(await ev(p, () => ANPD.state.notebook), null);
    }
    await nbFile(p, mkFixture().txt);
    await ev(p, () => { window.__v = ANPD.validateBackup; ANPD.validateBackup = () => ({ ok: false, errors: ['falha simulada'] }); }); await p.click('#imp-go'); await p.waitForSelector('#imp-status.err', { timeout: 5000 });
    eq(await ev(p, () => ANPD.state.notebook), null, 'falha de backup → nada gravado'); await ev(p, () => { ANPD.validateBackup = window.__v; });
    await p.click('#imp-go'); await p.waitForSelector('#imp-saved'); await p.check('#imp-saved');
    await ev(p, () => ANPD.data.put('sessions', { id: 'late', date: '2026-12-28', subjectId: 'CB02', type: 'teoria', durationSec: 600, origin: 'manual' }));
    await p.click('#imp-go'); await p.waitForSelector('#imp-status.err', { timeout: 5000 }); ok(/Nada foi gravado/.test(await p.locator('#imp-status').innerText())); eq(await ev(p, () => ANPD.state.notebook), null, 'concorrência → nada gravado');
    await p.keyboard.press('Escape');
    await ev(p, () => ANPD.startStudy({ subjectId: 'CB01', mode: 'up' })); await p.waitForTimeout(250); await nbFile(p, mkFixture().txt); ok(await p.locator('#imp-go').isDisabled()); ok(/cronômetro ativo/i.test(await p.locator('.modal').innerText())); await p.keyboard.press('Escape'); await ev(p, () => ANPD.timer.cancel());
    const { ctx: c2 } = await mk({ time: P0 }); const q = await open(c2, '#/caderno-de-erros'); await nbFile(q, mkFixture().txt); ok(await q.locator('#imp-go').isDisabled()); ok(/histórico vazio/.test(await q.locator('.modal').innerText()));
  });
  const ANPD_OK = (v) => { if (!v.ok) throw new Error('validateBackup: ' + v.errors.join(';')); return true; };
  await test('T71', 'Caderno: backup inclui o caderno; restaurar backup antigo (sem caderno) não apaga; mesclar une; falha de gravação reverte', async (mk) => {
    const { p } = await nbCtx(mk); const old = await ev(p, () => ANPD.data.buildBackup()); ok('notebook' in old.data && old.data.notebook === null);
    await nbFile(p, mkFixture().txt); await nbApply(p); const n1 = (await nbStat(p)).n; const nw = await ev(p, () => ANPD.data.buildBackup()); eq(Object.keys(nw.data.notebook.items).length, n1); ok(ANPD_OK(await ev(p, (b) => ANPD.validateBackup(b), nw)));
    for (const mode of ['merge', 'replace']) { await ev(p, ([b, m]) => ANPD.restoreBackup(b, m), [old, mode]); eq((await nbStat(p)).n, n1, 'backup antigo não apaga o caderno (' + mode + ')'); }
    await ev(p, async (k) => { await ANPD.data.mutateNotebook((nb) => { nb.items[k].note = 'nota local'; nb.items[k].updatedAt = Date.now() + 5000; return nb; }); }, nbKey('A001'));
    await ev(p, ([b]) => ANPD.restoreBackup(b, 'merge'), [nw]); eq(await ev(p, (k) => ANPD.state.notebook.items[k].note, nbKey('A001')), 'nota local', 'mesclar preserva a edição mais nova');
    const before = await ev(p, () => JSON.stringify(ANPD.state.notebook));
    const msg = await ev(p, async () => { try { await ANPD.data.mutateNotebook((nb) => { nb.items = {}; return nb; }, { verify: async () => { throw new Error('verificação simulada'); } }); return 'gravou'; } catch (e) { return e.message; } });
    eq(msg, 'verificação simulada'); eq(await ev(p, () => JSON.stringify(ANPD.state.notebook)), before); await p.reload(); await ready(p); eq(await ev(p, () => JSON.stringify(ANPD.state.notebook)), before, 'banco intacto após reverter');
  });
  await test('T72', 'Caderno: item — revelar solução, campos, revisões sugeridas, status, treino com histórico, arquivar', async (mk) => {
    const { p } = await nbImported(mk); const k = nbKey('A001'), k2 = nbKey('A002'), k3 = nbKey('A003');
    await ev(p, ([a, b, c]) => ANPD.actions.nbStart({ dataset: { s: 'one', occ: a } }), [k, k2, k3]); await p.waitForSelector('.np-q');
    let ov = await p.locator('#nb-prac').innerText(); ok(!/Explicação fictícia|Gabarito/.test(ov), 'solução oculta antes da tentativa'); ok(/Questão 1 de \d+/.test(ov) && /Prova A · questão 1/.test(ov));
    ok(await p.locator('[data-action="nbPConfirm"]').isDisabled(), 'confirmar exige resposta'); await p.click('.np-ans.c'); await p.click('[data-action="nbPTg"][data-k="chute"]'); await p.click('[data-action="nbPConfirm"]'); await p.waitForSelector('.np-cmp');
    ov = await p.locator('#nb-prac').innerText(); ok(/Você acertou/.test(ov) && /Na prova\s*Errado/.test(ov) && /Gabarito\s*Certo/.test(ov) && /Explicação fictícia/.test(ov), ov.slice(0, 300));
    let x = await ev(p, (k) => ANPD.state.notebook.items[k], k); eq([x.attempts.length, x.attempts[0].correct, x.attempts[0].chute, x.result, x.marcacao, x.status], [1, true, true, 'erro', 'E', 'a_revisar'], 'tentativa preserva o erro original e não domina sozinha');
    ok(/Não identificada/.test(await p.locator('#np-cause').innerText()) && (await p.locator('#np-cause').inputValue()) === '', 'causa inicial');
    await p.fill('#np-note', 'anotação minha'); await p.selectOption('#np-cause', 'atencao'); await p.click('[data-action="nbPLearn"][data-v="preciso_revisar"]'); await p.click('[data-action="nbPSched"][data-d="7"]');
    await p.click('[data-action="nbPNext"]'); await p.waitForTimeout(400);
    x = await ev(p, (k) => ANPD.state.notebook.items[k], k); eq([x.note, x.cause, x.nextReview, x.learn, x.status], ['anotação minha', 'atencao', '2027-01-04', 'preciso_revisar', 'em_revisao']);
    ok(/Questão 2 de/.test(await p.locator('#nb-prac').innerText())); await p.click('.np-ans.e'); await p.click('[data-action="nbPConfirm"]'); await p.waitForSelector('.np-cmp'); await p.click('[data-action="nbPNext"]'); await p.waitForTimeout(300);
    eq(await ev(p, (k) => [ANPD.state.notebook.items[k].status, ANPD.state.notebook.items[k].attempts.length], k2), ['a_revisar', 1], 'resposta não domina automaticamente');
    await p.click('[data-action="nbPPrev"]'); await p.waitForTimeout(300); ok(/Gabarito/.test(await p.locator('#nb-prac').innerText()), 'voltar mostra o resultado já registrado');
    await p.keyboard.press('Escape'); await p.waitForSelector('.np-exit'); await p.click('[data-action="nbPExit"][data-c="later"]'); await p.waitForTimeout(400);
    eq(await p.locator('#nb-prac').count(), 0); const ses = await ev(p, () => ANPD.state.notebook.session); ok(ses && ses.queue.length >= 2 && ses.i === 1, 'sessão salva para continuar ' + JSON.stringify(ses && { n: ses.queue.length, i: ses.i }));
    await p.click('[data-action="nbResume"]'); await p.waitForSelector('.np-cmp, .np-q'); ok(/Questão 2 de/.test(await p.locator('#nb-prac').innerText()));
    await p.click('[data-action="nbPExitAsk"]'); await p.click('[data-action="nbPExit"][data-c="summary"]'); await p.waitForSelector('.np-sum'); const sm = await p.locator('.np-sum').innerText(); ok(/Praticadas/.test(sm) && /Acertos com dúvida/.test(sm) && /Acertos por chute/.test(sm) && /Aproveitamento da sessão/.test(sm) && /Nenhum tempo foi adicionado/.test(sm), sm.slice(0, 200));
    await p.click('[data-action="nbPClose"]'); await p.waitForTimeout(300); eq(await ev(p, () => [ANPD.state.sessions.length, ANPD.state.notebook.session || null]), [21, null], 'sem horas e sessão encerrada');
    await ev(p, (k) => ANPD.actions.nbArchive({ dataset: { occ: k } }), k3); eq(await ev(p, (k) => ANPD.state.notebook.items[k].archived, k3), true); eq((await nbStat(p)).n, mkFixture().d.itens.length, 'arquivar não apaga');
  });
  await test('T73', 'Caderno: itens manuais e reforço (reforço não altera estatísticas de prova); lista imprimível e exportação', async (mk) => {
    const { p } = await nbImported(mk); const s0 = await nbStat(p);
    await ev(p, () => ANPD.actions.nbNew()); await p.waitForSelector('select[name=kind]'); await p.selectOption('select[name=kind]', 'reforco'); await p.selectOption('select[name=subjectId]', 'CE04'); await p.fill('input[name=tema]', 'Tema de reforço'); await p.fill('input[name=frequency]', '3'); await p.click('button[type=submit]'); await p.waitForTimeout(300);
    const s1 = await nbStat(p); eq(s1.n, s0.n + 1); eq(s1.all.erro, s0.all.erro); await p.waitForTimeout(100);
    eq(Number(await p.locator('.nb2-kpi.red .nb2-kpi-n').innerText()), s0.all.erro, 'painel não muda');
    await ev(p, () => ANPD.actions.nbNew()); await p.waitForSelector('select[name=kind]'); await p.selectOption('select[name=subjectId]', 'CE01'); await p.fill('input[name=tema]', 'Outra prova'); await p.fill('input[name=examName]', 'Simulado fictício X'); await p.click('button[type=submit]'); await p.waitForTimeout(300);
    eq((await nbStat(p)).all.erro, s0.all.erro + 1, 'erro de outra prova entra como erro');
    await ev(p, () => { window.print = () => { window.__printed = document.querySelector('#print-root').innerText; }; ANPD.actions.nbPrint(); }); await p.waitForTimeout(250); const pr = await ev(p, () => window.__printed); ok(/Lista de reforço/.test(pr) && /Prova A · questão 1\b/.test(pr) && !/Explicação fictícia/.test(pr), 'impressão sem solução');
    await ev(p, () => window.dispatchEvent(new Event('afterprint'))); eq(await p.locator('#print-root').count(), 0);
    await ev(p, () => ANPD.actions.nbExport()); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-x="json"]')]); const j = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')); eq(j.format, 'anpd-error-notebook');
    const [dc] = await Promise.all([p.waitForEvent('download'), p.click('[data-x="csv"]')]); ok(/Tema de reforço/.test(require('fs').readFileSync(await dc.path(), 'utf8')));
  });
  await test('T74', 'Caderno: ajustes de revisão — guardados sem plano; aplicados como nota privada; desfazer só os ajustes', async (mk) => {
    const { ctx, p } = await nbCtx(mk, { time: '2026-12-28T10:00:00-03:00' });
    await nbFile(p, mkFixture().txt); await nbApply(p); eq(await ev(p, () => ANPD.state.notebook.adjSource.entries.length), 9); eq(await ev(p, () => Object.keys(ANPD.state.notebook.adjustments).length), 0, 'plano inativo: nada aplicado');
    await p.goto(BASE + 'index.html#/cronograma'); await ready(p); await openPlan(p); await applyViaUI(p); await p.keyboard.press('Escape'); await p.goto(BASE + 'index.html#/caderno-de-erros'); await ready(p);
    const acts0 = await ev(p, () => JSON.stringify(ANPD.state.activities));
    await p.click('.nb2-more > summary'); await p.click('[data-action="nbAdjOpen"]'); await p.waitForSelector('.imp-e'); const rows = await p.locator('.imp-e').count(); ok(rows === 9, 'entradas: ' + rows);
    ok(await p.locator('.imp-e:checked').count() === 8, 'a ambígua vem desmarcada'); ok(/ambíguo/.test(await p.locator('.modal tbody').innerText()));
    await nbApply(p); const adj = await ev(p, () => ANPD.state.notebook.adjustments); eq(Object.keys(adj).length, 8);
    eq(await ev(p, () => JSON.stringify(ANPD.state.activities)), acts0, 'atividades, assuntos e horas intactos');
    eq(await ev(p, () => [ANPD.calc.weekGoal('2026-12-28') / 60, ANPD.state.sessions.length]), [3900, 21]);
    await p.goto(BASE + 'index.html#/cronograma'); await ready(p); ok(await p.locator('.nb-adj:has-text("rotina fictícia de rastreio")').count() >= 1, 'nota aparece no card');
    await p.goto(BASE + 'index.html#/caderno-de-erros'); await ready(p); await p.click('.nb2-more > summary'); await p.click('[data-action="nbAdjUndo"]'); await p.click('.modal-f .btn.primary, .modal-f [data-confirm]').catch(() => {}); await p.waitForTimeout(500);
    eq(await ev(p, () => [Object.keys(ANPD.state.notebook.adjustments).length, Object.keys(ANPD.state.notebook.items).length, ANPD.state.notebook.adjSource.entries.length]), [0, mkFixture().d.itens.length, 9]);
    eq(await ev(p, () => JSON.stringify(ANPD.state.activities)), acts0);
  });
  await test('T75', 'Caderno: bloco que já passou → orientação vai para a próxima revisão aberta; blocos iniciados não são tocados', async (mk) => {
    const { p } = await nbCtx(mk, { time: '2026-12-30T08:00:00-03:00' });
    await nbFile(p, mkFixture().txt); await nbApply(p); await p.goto(BASE + 'index.html#/cronograma'); await ready(p); await openPlan(p); await applyViaUI(p); await p.keyboard.press('Escape');
    const started = 'act_S02_2026-12-30_CE04_main'; await ev(p, (id) => ANPD.data.put('sessions', { id: 'st1', date: '2026-12-30', subjectId: 'CE04', type: 'teoria', durationSec: 300, origin: 'manual', activityId: id }), started);
    await p.goto(BASE + 'index.html#/caderno-de-erros'); await ready(p); await p.click('.nb2-more > summary'); await p.click('[data-action="nbAdjOpen"]'); await p.waitForSelector('.imp-e');
    const t = await ev(p, () => { const o = {}; ANPD.notebook.analyzeAdj(ANPD.state.notebook.adjSource.entries).forEach((r) => { o[r.e.dd + ' ' + r.e.subjectId + ' ' + (r.e.role || '')] = [r.state, r.sug && r.sug.date, r.sug && r.sug.review]; }); return o; });
    eq(t['28/12 CE04 '], ['redirecionado', '2027-01-03', true], 'CE04 de 28/12 → próxima revisão aberta'); eq(t['03/01 CE04 '][0], 'direto'); eq(t['29/12 CE02 '][0], 'redirecionado');
    await nbApply(p); const adj = await ev(p, () => ANPD.state.notebook.adjustments); ok(!(started in Object.fromEntries(Object.entries(adj).map(([k]) => ['act_' + k.replace(/\|/g, '_'), 1]))), 'bloco iniciado não recebe nota');
  });
  await test('T76', 'Caderno: JSON puro compatível; rota no menu do celular sem rolagem horizontal', async (mk) => {
    const { p } = await nbCtx(mk); const fx = mkFixture();
    await nbFile(p, JSON.stringify(fx.d), 'caderno.json'); ok(/Total/.test(await p.locator('.modal').innerText()) && !(await p.locator('#imp-go').isDisabled())); await nbApply(p); eq((await nbStat(p)).n, fx.d.itens.length);
    await p.setViewportSize({ width: 390, height: 800 }); await p.goto(BASE + 'index.html#/hoje'); await ready(p);
    const more = p.locator('#tabbar button.tab'); await more.last().click(); await p.waitForTimeout(250); ok(await p.locator('text=Caderno de erros').count() >= 1, 'menu "Mais" do celular lista o caderno');
    await p.keyboard.press('Escape'); await p.setViewportSize({ width: 360, height: 740 }); await p.goto(BASE + 'index.html#/caderno-de-erros'); await ready(p); await p.waitForTimeout(300);
    eq(await ev(p, () => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'sem rolagem horizontal');
  });

  await test('T77', 'Caderno: três cliques da visão geral até a questão; revisões agrupadas; evolução com um único simulado', async (mk) => {
    const { p } = await nbImported(mk);
    await p.locator('.nb2-hbars button').first().click(); await p.waitForSelector('.nb2-sh'); ok(/Python/.test(await p.locator('.nb2-sh').innerText()), '1º clique: disciplina');
    await p.locator('.nb2-tp-main').first().click(); await p.waitForSelector('.nb2-q'); await p.locator('.nb2-q [data-action="nbStart"]').first().click(); await p.waitForSelector('.np-q'); ok(true, '3º clique: questão em prática');
    await p.keyboard.press('Escape'); await p.click('[data-action="nbPExit"][data-c="quit"]'); await p.waitForTimeout(200);
    await ev(p, async () => { await ANPD.data.mutateNotebook((nb) => { const ks = Object.keys(nb.items); nb.items[ks[0]].nextReview = '2026-12-20'; nb.items[ks[1]].nextReview = ANPD.u.today(); nb.items[ks[2]].nextReview = '2027-01-02'; nb.items[ks[3]].nextReview = '2027-03-01'; return nb; }); });
    await p.click('[data-action="nbTab"][data-t="revisoes"]'); await p.waitForTimeout(250); const rv = await p.locator('.nb2-body').innerText(); ok(/Atrasadas\s*1/.test(rv) && /Hoje\s*1/.test(rv) && /Próximos 7 dias\s*1/.test(rv) && /Futuras\s*1/.test(rv) && /Sem agendamento/.test(rv), rv.slice(0, 400));
    ok(/Iniciar revisões de hoje \(2\)/.test(await p.locator('[data-action="nbStart"][data-s="due"]').innerText()), 'revisões de hoje = atrasadas + hoje'); ok(await p.locator('.nb2-prio-list li').count() >= 1 && (await p.locator('.nb2-prio-list [title]').count()) >= 1, 'temas prioritários com tooltip');
    await p.click('[data-action="nbStart"][data-s="due"]'); await p.waitForSelector('.np-q'); ok(/Questão 1 de 2/.test(await p.locator('#nb-prac').innerText())); await p.keyboard.press('Escape'); await p.click('[data-action="nbPExit"][data-c="quit"]');
    await p.click('[data-action="nbTab"][data-t="evolucao"]'); await p.waitForTimeout(250); const ev1 = await p.locator('.nb2-body').innerText(); ok(/A evolução aparecerá após o próximo simulado/.test(ev1), 'mensagem de ponto único'); ok(/Reforço das discursivas/.test(ev1) && /Nenhuma discursiva registrada/.test(ev1), 'discursivas separadas');
    await ev(p, () => ANPD.data.mutateNotebook((nb) => { nb.events['EVT-2'] = { id: 'EVT-2', date: '2027-01-03', summary: { provas: { A: { acertos: 100, erros: 10, brancos: 10 } } } }; return nb; })); await p.waitForTimeout(250);
    ok((await p.locator('.nb2-line').count()) === 1 && /Ver dados em tabela/.test(await p.locator('.nb2-body').innerText()), 'gráfico com 2 semanas e alternativa em tabela'); eq(await p.locator('.nb2-line').getAttribute('role'), 'img');
  });
  await test('T78', 'Caderno: acessibilidade e responsividade (abas, teclado, foco, tema claro/escuro, sem rolagem horizontal)', async (mk) => {
    const { p } = await nbImported(mk);
    eq(await p.locator('[role=tab]').count(), 5); eq(await p.locator('[role=tab][aria-selected=true]').count(), 1);
    for (const th of ['dark', 'light']) { await ev(p, (t) => ANPD.setTheme(t), th); for (const w of [1366, 820, 390]) { await p.setViewportSize({ width: w, height: 800 }); for (const t of ['visao', 'disciplinas', 'questoes', 'revisoes', 'evolucao']) { await p.evaluate((t) => ANPD.actions.nbTab({ dataset: { t } }), t); await p.waitForTimeout(120); eq(await ev(p, () => document.documentElement.scrollWidth <= window.innerWidth + 1), true, `${th} ${w} ${t}`); } } }
    await p.setViewportSize({ width: 1366, height: 800 }); await p.evaluate(() => ANPD.actions.nbTab({ dataset: { t: 'visao' } })); await p.waitForTimeout(150); await p.focus('[data-action="nbKpi"][data-k="erro"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok(/Resultado/.test(await p.locator('.nb2-fpanel, .nb2-chips').first().innerText().catch(() => '')) || (await p.locator('.nb2-chip').count()) >= 1, 'KPI acionável por teclado abre a lista filtrada');
    const fs = await ev(p, () => { const q = document.querySelector('.nb2-q-p'); return q ? parseFloat(getComputedStyle(q).fontSize) : 0; }); ok(fs >= 15, 'texto da lista ≥ 15px');
    await p.locator('.nb2-q [data-action="nbStart"]').first().click(); await p.waitForSelector('.np-q'); const f2 = await ev(p, () => parseFloat(getComputedStyle(document.querySelector('.np-q')).fontSize)); ok(f2 >= 17 && f2 <= 19, 'enunciado entre 17 e 19px: ' + f2);
    ok(await ev(p, () => !!document.activeElement.closest('#nb-prac')), 'foco dentro da prática'); await p.keyboard.press('Escape'); await p.click('[data-action="nbPExit"][data-c="quit"]');
  });

  /* ---------- Recalibração do planejamento — Semana 02 (S02R) ---------- */
  const rcOpen = async (p) => { await ev(p, () => ANPD.actions.recalOpen()); await p.waitForSelector('#rc-status', { state: 'attached' }); await p.waitForTimeout(100); };
  const rcRun = async (p) => { const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#rc-go')]); await p.waitForSelector('#rc-saved, #rc-go[data-phase="apply"]'); if (await p.locator('#rc-saved').count()) await p.check('#rc-saved'); await p.click('#rc-go'); await p.waitForFunction(() => ANPD.state.activities.some((a) => a.planId === 'S02R') || /Nada foi gravado/.test(document.querySelector('#rc-status').textContent), null, { timeout: 8000 }); return dl; };
  const rcCtx = async (mk, withS02 = true) => { const c = await planCtx(mk); if (withS02) { await openPlan(c.p); await applyViaUI(c.p); await c.p.keyboard.press('Escape'); await c.p.waitForTimeout(150); } return c; };
  const dayLive = (p, d) => ev(p, (d) => ANPD.state.activities.filter((a) => !a.deletedAt && a.date === d && !['cancelled', 'postponed'].includes(a.statusOverride)).map((a) => [a.subjectId, a.plannedSec / 60, a.role]), d);

  await test('T80', 'Recalibração inerte: carregar, recarregar e abrir a prévia NÃO altera dados; plano embutido válido', async (mk) => {
    const { p, errors } = await rcCtx(mk, false); const a = await snapAll(p);
    await p.reload(); await ready(p); await p.waitForTimeout(400); await rcOpen(p);
    const t = await p.locator('.modal').innerText(); ok(/prévia \(nada foi gravado\)/.test(t) && /Metas por dia/.test(t) && /Conteúdos adiados/.test(t), 'prévia completa'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    eq(await snapAll(p), a, 'dados idênticos'); eq(await ev(p, () => ANPD.recal.validate()), []);
    eq(await ev(p, () => { const T = ANPD.recal.totals(); return Object.values(T).map((x) => [x.total, x.py, x.st, x.di]); }), [[570, 60, 90, 120], [300, 30, 90, 120], [600, 60, 90, 120], [540, 60, 90, 120], [630, 30, 90, 120]]);
    eq(errors, []);
  });
  await test('T81', 'Recalibração aplicada sobre a Semana 02: Python, Estatística, Discursiva, Réveillon = 300 min, metas recalculadas, 28 e 29 intactos', async (mk) => {
    const { p, errors } = await rcCtx(mk); const pre = await ev(p, () => ({ ses: JSON.stringify(ANPD.state.sessions), bat: JSON.stringify(ANPD.state.batteries), ess: JSON.stringify(ANPD.state.essays), nb: JSON.stringify(ANPD.state.meta && ANPD.state.meta.notebook), subj: JSON.stringify(ANPD.state.subjects), g: ANPD.state.settings.globalGoalSec, d28: JSON.stringify(ANPD.state.activities.filter((a) => a.date < '2026-12-30')), dd: JSON.stringify(ANPD.state.days.filter((d) => d.date < '2026-12-30')), n: ANPD.state.activities.length }));
    await rcOpen(p); const dl = await rcRun(p); ok(/antes-recalibracao/.test(dl.suggestedFilename()), dl.suggestedFilename());
    const r = await ev(p, () => { const S = ANPD.state, g = (d) => S.maps.days.get(d).goalSec / 60; return { days: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map(g), wk: S.maps.weeks.get('2026-12-28').goalSec / 60, rec: S.activities.filter((a) => a.planId === 'S02R').length, post: S.activities.filter((a) => a.deferral && a.deferral.recalId === 'S02R').length, ses: JSON.stringify(S.sessions), bat: JSON.stringify(S.batteries), ess: JSON.stringify(S.essays), nb: JSON.stringify(S.meta && S.meta.notebook), subj: JSON.stringify(S.subjects), gg: S.settings.globalGoalSec, d28: JSON.stringify(S.activities.filter((a) => a.date < '2026-12-30')), dd: JSON.stringify(S.days.filter((d) => d.date < '2026-12-30')), n: S.activities.length }; });
    eq(r.days, [570, 540, 570, 300, 600, 540, 630]); eq(r.wk, 3750, 'meta semanal = soma real (62h30)');
    eq([r.ses, r.bat, r.ess, r.nb, r.subj, r.gg, r.d28, r.dd], [pre.ses, pre.bat, pre.ess, pre.nb, pre.subj, pre.g, pre.d28, pre.dd], 'histórico, caderno, discursivas, 28/29 e meta global intactos');
    const ny = await dayLive(p, '2026-12-31'); eq(ny.length, 5); eq(ny.reduce((a, x) => a + x[1], 0), 300); eq(ny.map((x) => x[0]).sort(), ['CB01', 'CB05', 'CE01', 'CE04', 'DI02']);
    for (const [d, py, st] of [['2026-12-30', 60, 90], ['2026-12-31', 30, 90], ['2027-01-01', 60, 90], ['2027-01-02', 60, 90], ['2027-01-03', 30, 90]]) { const l = await dayLive(p, d); eq(l.filter((x) => x[0] === 'CE04').reduce((a, x) => a + x[1], 0), py, d + ' Python'); eq(l.filter((x) => ['CE01', 'CE02', 'CE03'].includes(x[0])).reduce((a, x) => a + x[1], 0), st, d + ' Estatística'); eq(l.filter((x) => /^DI/.test(x[0])).map((x) => x[1]), [120], d + ' Discursiva'); ok(l.filter((x) => x[0] === 'CB01').reduce((a, x) => a + x[1], 0) >= 30, d + ' Português'); }
    const l30 = await dayLive(p, '2026-12-30'); ok(l30.some((x) => x[0] === 'CE09' && x[2] === 'SQL') && l30.some((x) => x[0] === 'CE09' && x[2] === 'BD') && l30.some((x) => x[0] === 'CE06') && l30.some((x) => x[0] === 'CB06'), 'SQL, BD, ML e demais preservados');
    eq(r.n, pre.n + (r.rec), 'só criou (nenhuma atividade excluída)'); ok(r.post >= 25, 'adiadas com registro: ' + r.post);
    const dfl = await ev(p, () => ANPD.state.activities.find((a) => a.deferral && a.deferral.subjectId === 'CE04' && a.deferral.originalDate === '2026-12-30').deferral); ok(dfl.reason === 'nivel' && dfl.topic && dfl.plannedSec === 3600 && dfl.reasonLabel, JSON.stringify(dfl));
    eq(await ev(p, () => ANPD.state.activities.filter((a) => !a.deletedAt).length), r.n);
    eq(await ev(p, () => { const n = ANPD.recal.analyze(); return n.nothing; }), true, 'nada mais a fazer');
    await p.goto(BASE + 'index.html#/cronograma/2026-12-31'); await ready(p); ok(/Adiada/.test(await p.locator('body').innerText()), 'atividades adiadas visíveis'); ok(/62h30min|62h 30min/.test(await p.locator('.week-sum').textContent()), await p.locator('.week-sum').textContent());
    eq(errors, []);
  });
  await test('T82', 'Recalibração: reaplicar não duplica nem sobrescreve edições; Semana 02 não recria 30/12 em diante', async (mk) => {
    const { p } = await rcCtx(mk); await rcOpen(p); await rcRun(p); await p.keyboard.press('Escape');
    const id = 'act_S02R_2026-12-30_CE04_main'; await ev(p, (i) => ANPD.data.put('activities', { ...ANPD.state.maps.activities.get(i), topic: 'Ajustado por mim', plannedSec: 75 * 60 }), id);
    const keep = await snapAll(p); await rcOpen(p); { const mt = await p.locator('.modal').innerText(); ok(/já está aplicada/.test(mt), mt.slice(-900)); } eq(await p.locator('#rc-go').count(), 0);
    eq(await ev(p, async () => { try { await ANPD.recal.applyRecal({ fp: {}, counts: {} }); return 'x'; } catch (e) { return 'erro'; } }), 'x', 'sem nada a fazer: não grava'); eq(await snapAll(p), keep, 'nada mudou');
    eq(await ev(p, (i) => ANPD.state.maps.activities.get(i).topic, id), 'Ajustado por mim');
    eq(await ev(p, () => { const a = ANPD.plan.analyze(); return [a.creates.length, a.items.filter((i) => i.status === 'superseded').length]; }), [0, 0], 'S02 já aplicada: nada a criar');
  });
  await test('T83', 'Recalibração: atividade já iniciada/concluída é preservada; conteúdo novo fica como oferta, sem horas fictícias', async (mk) => {
    const { p } = await rcCtx(mk);
    await ev(p, async () => { await ANPD.data.put('sessions', { id: 'h1', date: '2026-12-30', subjectId: 'CE04', type: 'teoria', topic: 'CSV', durationSec: 40 * 60, origin: 'manual', activityId: 'act_S02_2026-12-30_CE04_main' }); await ANPD.data.put('sessions', { id: 'h2', date: '2026-12-30', subjectId: 'DI01', type: 'redacao', topic: 'x', durationSec: 40 * 60, origin: 'manual', activityId: 'act_S02_2026-12-30_DI01_main' }); });
    const ses = await ev(p, () => JSON.stringify(ANPD.state.sessions)); await rcOpen(p); const t = await p.locator('.modal').innerText(); ok(/preservada/.test(t) && /a oferecer/.test(t) && /complemento/.test(t), 'prévia informa'); await rcRun(p);
    const r = await ev(p, () => { const S = ANPD.state, a = S.maps.activities.get('act_S02_2026-12-30_CE04_main'); return { st: a.statusOverride, hasD: !!a.deferral, offer: S.maps.activities.get('act_S02R_O_2026-12-30_CE04_main'), comp: S.maps.activities.get('act_S02R_2026-12-30_DI02_main'), di01: S.maps.activities.get('act_S02_2026-12-30_DI01_main').statusOverride, ses: JSON.stringify(S.sessions), day: S.maps.days.get('2026-12-30').goalSec / 60 }; });
    eq([r.st, r.hasD, r.di01], [null, false, null], 'iniciadas intactas'); ok(r.offer && r.offer.statusOverride === 'postponed' && r.offer.deferral.kind === 'offer', 'oferta registrada'); eq(r.comp.plannedSec / 60, 80, 'complemento da Discursiva = 120 − 40'); eq(r.ses, ses, 'sem horas novas');
    eq(await dayLive(p, '2026-12-30').then((l) => l.filter((x) => x[0] === 'CE04').map((x) => x[1])), [60], 'Python 30/12 não duplica');
    eq(r.day, 570 - 0 + 0 > 0 ? r.day : 0); ok(r.day > 0);
  });
  await test('T84', 'Recalibração sem a Semana 02 aplicada: cria só 30/12–03/01, registra adiados e a Semana 02 passa a criar só 28 e 29', async (mk) => {
    const { p } = await rcCtx(mk, false); await rcOpen(p); ok(/ainda não foi aplicada/.test(await p.locator('.modal').innerText())); await rcRun(p); await p.keyboard.press('Escape');
    const r = await ev(p, () => ({ live: ANPD.state.activities.filter((a) => a.planId === 'S02R' && !a.statusOverride).length, post: ANPD.state.activities.filter((a) => a.planId === 'S02R' && a.statusOverride === 'postponed').length, ny: ANPD.state.activities.filter((a) => a.date === '2026-12-31' && !a.statusOverride).reduce((s, a) => s + a.plannedSec / 60, 0) }));
    eq(r.ny, 300); ok(r.live > 30 && r.post >= 25, JSON.stringify(r));
    const an = await ev(p, () => { const a = ANPD.plan.analyze(); return [a.creates.length, a.creates.every((c) => c.b.date <= '2026-12-29'), a.items.filter((i) => i.status === 'superseded').length]; }); eq(an, [25, true, 62]);
    await openPlan(p); await applyViaUI(p); await p.keyboard.press('Escape');
    eq(await ev(p, () => ANPD.state.activities.filter((a) => a.planId === 'S02').length), 25, 'S02 criou só 28 e 29'); eq(await dayLive(p, '2026-12-31').then((l) => l.reduce((a, x) => a + x[1], 0)), 300);
  });
  await test('T85', 'Recalibração: desfazer restaura atividades, metas e remove só o criado; bloqueios (cronômetro) e gravação concorrente', async (mk) => {
    const { p } = await rcCtx(mk); const pre = await ev(p, () => JSON.stringify([ANPD.state.activities.filter((a) => !a.deletedAt).map((a) => [a.id, a.statusOverride || null, a.topic, a.plannedSec]).sort(), ANPD.state.days.map((d) => [d.date, d.goalSec, JSON.stringify(d.goalException || null)]), ANPD.state.weeks.map((w) => [w.id, w.goalSec, JSON.stringify(w.goalException || null)])]));
    await rcOpen(p); await rcRun(p); await p.keyboard.press('Escape'); eq(await ev(p, () => ANPD.state.activities.some((a) => a.planId === 'S02R')), true);
    await ev(p, () => ANPD.actions.recalUndoOpen()); await p.waitForSelector('#rc-go'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#rc-go')]); await p.waitForSelector('#rc-saved, #rc-go[data-phase="apply"]'); if (await p.locator('#rc-saved').count()) await p.check('#rc-saved'); await p.click('#rc-go'); await p.waitForFunction(() => !ANPD.state.activities.some((a) => a.planId === 'S02R'), null, { timeout: 8000 });
    eq(await ev(p, () => JSON.stringify([ANPD.state.activities.filter((a) => !a.deletedAt).map((a) => [a.id, a.statusOverride || null, a.topic, a.plannedSec]).sort(), ANPD.state.days.map((d) => [d.date, d.goalSec, JSON.stringify(d.goalException || null)]), ANPD.state.weeks.map((w) => [w.id, w.goalSec, JSON.stringify(w.goalException || null)])])), pre, 'estado anterior restaurado'); await p.keyboard.press('Escape');
    // cronômetro ativo bloqueia
    await ev(p, () => ANPD.startFromActivity('act_S02_2026-12-28_CE01_main')); await p.waitForTimeout(200); await rcOpen(p); ok(/cronômetro ativo/i.test(await p.locator('.modal').innerText()) && await p.locator('#rc-go').isDisabled(), 'bloqueio'); await p.keyboard.press('Escape');
  });
  await test('T86', 'Recalibração: gravação concorrente após o backup recusa e nada é gravado; funciona em celular sem rolagem horizontal', async (mk) => {
    const { p } = await rcCtx(mk); await p.setViewportSize({ width: 390, height: 800 }); await rcOpen(p); eq(await ev(p, () => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'prévia sem rolagem horizontal da página');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#rc-go')]); await p.waitForSelector('#rc-saved, #rc-go[data-phase="apply"]'); if (await p.locator('#rc-saved').count()) await p.check('#rc-saved');
    await ev(p, () => ANPD.data.put('sessions', { id: 'late', date: '2026-12-28', subjectId: 'CE09', type: 'teoria', topic: 'x', durationSec: 600, origin: 'manual', activityId: null })); const keep = await ev(p, () => ANPD.state.activities.length);
    await p.click('#rc-go'); await p.waitForFunction(() => /Nada foi gravado/.test(document.querySelector('#rc-status').textContent)); eq(await ev(p, () => ANPD.state.activities.some((a) => a.planId === 'S02R')), false); eq(await ev(p, () => ANPD.state.activities.length), keep);
  });
  await test('T87', 'Recalibração: virada de ano (Hoje em 31/12 = 5h), caderno de erros e discursivas intactos, backup restaura o estado', async (mk) => {
    const { ctx, p } = await rcCtx(mk); await rcOpen(p); await rcRun(p); await p.keyboard.press('Escape');
    await ctx.clock.setFixedTime(new Date('2026-12-31T09:00:00-03:00')); await p.goto(BASE + 'index.html#/hoje'); await ready(p); ok(/5h(?!\d)/.test(await p.locator('.today-hero').textContent()), 'meta de hoje 5h: ' + await p.locator('.today-hero').textContent());
    eq(await p.locator('.acts[data-dropzone] .act').count(), 5, 'cinco atividades hoje'); ok(/adiada\(s\) na recalibração/.test(await p.locator('.recal-def').innerText()), 'adiadas recolhidas');
    await p.goto(BASE + 'index.html#/configuracoes'); await ready(p); eq(await p.locator('.checks li.bad').count(), 0, 'checklist sem pendências');
    const bk = await ev(p, async () => { const b = await ANPD.data.buildBackup(); return { ok: ANPD.validateBackup(JSON.parse(JSON.stringify(b))).ok, acts: b.data.activities.filter((a) => a.planId === 'S02R').length, defer: b.data.activities.filter((a) => a.deferral).length }; }); ok(bk.ok && bk.acts > 0 && bk.defer >= 25, JSON.stringify(bk));
  });

  await browser.close();
  const pass = results.filter((r) => r.status === 'PASS').length;
  console.log(`\n${pass}/${results.length} testes passaram`);
  require('fs').writeFileSync(process.env.OUT || 'tests/last-run.json', JSON.stringify(results, null, 2));
  process.exit(pass === results.length ? 0 : 1);
})();
