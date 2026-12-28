/* Persistência (IndexedDB), estado em memória, migrações, seed inicial e sincronização entre abas. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, C = A.config;

  /* ---------- Barramento de eventos simples ---------- */
  const handlers = {};
  A.on = (evt, fn) => { (handlers[evt] = handlers[evt] || []).push(fn); };
  A.emit = (evt, ...args) => (handlers[evt] || []).forEach((fn) => { try { fn(...args); } catch (e) { console.error(e); } });

  const KEYS = { settings: 'key', subjects: 'id', phases: 'id', weeks: 'id', days: 'date', activities: 'id', sessions: 'id', batteries: 'id', essays: 'id', meta: 'key', snapshots: 'id' };
  const DATA_STORES = ['settings', 'subjects', 'phases', 'weeks', 'days', 'activities', 'sessions', 'batteries', 'essays'];
  const STAMPED = new Set(['settings', 'subjects', 'phases', 'weeks', 'days', 'activities', 'sessions', 'batteries', 'essays']);

  const S = (A.state = {
    settings: null, subjects: [], phases: [], weeks: [], days: [], activities: [], sessions: [], batteries: [], essays: [],
    active: null, maps: {}, version: 0, ready: false
  });
  ['subjects', 'phases', 'weeks', 'days', 'activities', 'sessions', 'batteries', 'essays'].forEach((k) => (S.maps[k] = new Map()));

  let db = null;
  const r = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  A.idbReq = r;

  function openDB() {
    return new Promise((res, rej) => {
      const req = indexedDB.open(C.DB_NAME, C.DB_VERSION);
      req.onupgradeneeded = (e) => {
        const d = req.result;
        // Cada bloco "oldVersion < N" é uma migração de schema; NUNCA recria/apaga stores existentes.
        if (e.oldVersion < 1) {
          Object.entries(KEYS).forEach(([name, kp]) => {
            const st = d.createObjectStore(name, { keyPath: kp });
            if (name === 'activities' || name === 'sessions') st.createIndex('date', 'date');
          });
        }
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
      req.onblocked = () => rej(new Error('Banco bloqueado por outra aba com versão antiga. Feche as outras abas e recarregue.'));
    });
  }

  /** Transação promisificada. fn pode ser async (aguardando apenas requisições IndexedDB). */
  function tx(stores, mode, fn) {
    return new Promise((res, rej) => {
      let t, out;
      try { t = db.transaction(stores, mode); } catch (e) { return rej(e); }
      t.oncomplete = () => res(out);
      t.onabort = () => rej(t.error || new Error('Transação abortada'));
      t.onerror = () => { /* tratado por onabort */ };
      Promise.resolve()
        .then(() => fn(t))
        .then((v) => { out = v; })
        .catch((e) => { try { t.abort(); } catch (_) { /* já finalizada */ } rej(e); });
    });
  }

  /* ---------- Sincronização entre abas ---------- */
  const tabId = u.uid('tab_');
  A.tabId = tabId;
  let bc = null;
  try { bc = new BroadcastChannel('anpd2027-sync'); } catch (e) { bc = null; }
  const reloadSoon = u.debounce(async () => { await data.load(); A.emit('change', { remote: true }); }, 120);
  if (bc) bc.onmessage = (ev) => { if (ev.data && ev.data.from !== tabId) reloadSoon(); };
  const broadcast = () => { try { if (bc) bc.postMessage({ from: tabId, at: Date.now() }); } catch (e) { /* ignore */ } };

  A.broadcast = broadcast;
  function bump() { S.version++; }
  function notify() { bump(); A.emit('change', {}); broadcast(); }

  function cachePut(store, rec) {
    if (store === 'settings') { if (rec.key === 'main') S.settings = rec; return; }
    const arr = S[store], map = S.maps[store], kp = KEYS[store];
    const old = map.get(rec[kp]);
    if (old) arr[arr.indexOf(old)] = rec; else arr.push(rec);
    map.set(rec[kp], rec);
  }
  function cacheDel(store, id) {
    const map = S.maps[store], old = map.get(id);
    if (old) { S[store].splice(S[store].indexOf(old), 1); map.delete(id); }
  }

  const data = (A.data = {
    tx,
    get: (store, id) => S.maps[store].get(id),
    all: (store) => S[store],

    async load() {
      const out = {};
      await tx(DATA_STORES.concat('meta'), 'readonly', async (t) => {
        for (const s of DATA_STORES.concat('meta')) out[s] = await r(t.objectStore(s).getAll());
      });
      S.settings = out.settings.find((x) => x.key === 'main') || null;
      ['subjects', 'phases', 'weeks', 'days', 'activities', 'sessions', 'batteries', 'essays'].forEach((k) => {
        S[k] = out[k];
        S.maps[k] = new Map(out[k].map((x) => [x[KEYS[k]], x]));
      });
      S.subjects.sort((a, b) => a.order - b.order);
      S.days.sort((a, b) => (a.date < b.date ? -1 : 1));
      S.weeks.sort((a, b) => (a.start < b.start ? -1 : 1));
      S.phases.sort((a, b) => (a.start < b.start ? -1 : 1));
      S.active = out.meta.find((x) => x.key === 'activeSession') || null;
      S.meta = Object.fromEntries(out.meta.map((m) => [m.key, m]));
      S.notebook = S.meta.notebook || null; // Caderno de erros (somente leitura aqui; nunca grava ao carregar)
      bump();
    },

    async put(store, rec) {
      if (STAMPED.has(store)) { rec.updatedAt = u.now(); if (!rec.createdAt) rec.createdAt = rec.updatedAt; }
      await tx([store], 'readwrite', (t) => r(t.objectStore(store).put(rec)));
      cachePut(store, rec);
      notify();
      return rec;
    },
    async putMany(store, recs) {
      const now = u.now();
      recs.forEach((rec) => { if (STAMPED.has(store)) { rec.updatedAt = now; if (!rec.createdAt) rec.createdAt = now; } });
      await tx([store], 'readwrite', async (t) => { const st = t.objectStore(store); for (const rec of recs) await r(st.put(rec)); });
      recs.forEach((rec) => cachePut(store, rec));
      notify();
      return recs;
    },
    /** Grava vários stores numa única transação atômica. changes = {store: [recs]} */
    /** opts.guard(t) roda antes das gravações e opts.verify(t) depois, na MESMA transação: se lançarem erro, nada é gravado. */
    async putBatch(changes, removals = {}, opts = {}) {
      const now = u.now();
      const names = Array.from(new Set(Object.keys(changes).concat(Object.keys(removals), opts.stores || [])));
      await tx(names, 'readwrite', async (t) => {
        if (opts.guard) await opts.guard(t);
        for (const [store, recs] of Object.entries(changes)) {
          const st = t.objectStore(store);
          for (const rec of recs) { if (STAMPED.has(store)) { rec.updatedAt = now; if (!rec.createdAt) rec.createdAt = now; } await r(st.put(rec)); }
        }
        for (const [store, ids] of Object.entries(removals)) { const st = t.objectStore(store); for (const id of ids) await r(st.delete(id)); }
        if (opts.verify) await opts.verify(t);
      });
      for (const [store, recs] of Object.entries(changes)) recs.forEach((rec) => cachePut(store, rec));
      for (const [store, ids] of Object.entries(removals)) ids.forEach((id) => cacheDel(store, id));
      notify();
    },
    async remove(store, id) {
      await tx([store], 'readwrite', (t) => r(t.objectStore(store).delete(id)));
      cacheDel(store, id);
      notify();
    },
    softDelete: (store, id) => { const rec = S.maps[store].get(id); if (!rec) return null; return data.put(store, { ...rec, deletedAt: u.now() }); },
    restore: (store, id) => { const rec = S.maps[store].get(id); if (!rec) return null; return data.put(store, { ...rec, deletedAt: null }); },

    async putMeta(rec) {
      await tx(['meta'], 'readwrite', (t) => r(t.objectStore('meta').put(rec)));
      S.meta = S.meta || {};
      S.meta[rec.key] = rec;
    },
    async saveSettings(patch) {
      return data.put('settings', { ...S.settings, ...patch, key: 'main' });
    },

    /** Objeto de backup completo (inclui lixeira e sessão ativa). */
    async buildBackup() {
      const out = {};
      let active = null, notebook = null;
      await tx(DATA_STORES.concat('meta'), 'readonly', async (t) => {
        for (const s of DATA_STORES) out[s] = await r(t.objectStore(s).getAll());
        active = (await r(t.objectStore('meta').get('activeSession'))) || null;
        notebook = (await r(t.objectStore('meta').get('notebook'))) || null;
      });
      let prefs = {};
      try { Object.keys(localStorage).filter((k) => k.startsWith('anpd.')).forEach((k) => (prefs[k] = localStorage.getItem(k))); } catch (e) { prefs = {}; }
      return {
        format: C.BACKUP_FORMAT, formatVersion: C.BACKUP_FORMAT_VERSION, appVersion: C.APP_VERSION,
        exportedAt: new Date().toISOString(),
        data: { ...out, settings: out.settings, activeSession: active, notebook, preferences: prefs }
      };
    },

    /** Altera o Caderno de erros de forma atômica: lê o registro atual DENTRO da transação, aplica fn (síncrona) sobre uma cópia,
     *  grava, relê e confere. opts.guard(t, atual) / opts.verify(t, novo) podem lançar erro para reverter tudo. */
    async mutateNotebook(fn, opts = {}) {
      let saved = null;
      await tx(['meta'].concat(opts.stores || []), 'readwrite', async (t) => {
        const st = t.objectStore('meta');
        const cur = (await r(st.get('notebook'))) || null;
        if (opts.guard) await opts.guard(t, cur);
        const next = fn(cur ? JSON.parse(JSON.stringify(cur)) : null);
        if (!next) return;
        next.key = 'notebook'; next.updatedAt = u.now(); next.createdAt = next.createdAt || next.updatedAt;
        await r(st.put(next));
        if (JSON.stringify(await r(st.get('notebook'))) !== JSON.stringify(next)) throw new Error('Verificação pós-gravação do caderno falhou. Gravação revertida.');
        if (opts.verify) await opts.verify(t, next);
        saved = next;
      });
      if (saved) { S.meta = S.meta || {}; S.meta.notebook = saved; S.notebook = saved; notify(); }
      return saved;
    },

    /** Cópia local de recuperação (guarda as 6 mais recentes). */
    async snapshot(reason) {
      try {
        const json = JSON.stringify(await data.buildBackup());
        const rec = { id: 'snap_' + u.now(), createdAt: u.now(), reason: reason || 'manual', size: json.length, json };
        await tx(['snapshots'], 'readwrite', async (t) => {
          const st = t.objectStore('snapshots');
          await r(st.put(rec));
          const keys = (await r(st.getAllKeys())).sort();
          for (const k of keys.slice(0, Math.max(0, keys.length - 6))) await r(st.delete(k));
        });
        return rec.id;
      } catch (e) { console.warn('Snapshot falhou', e); return null; }
    },
    async listSnapshots() {
      return tx(['snapshots'], 'readonly', async (t) => (await r(t.objectStore('snapshots').getAll())).sort((a, b) => b.createdAt - a.createdAt));
    },

    async clearAll() {
      const wipe = Object.keys(KEYS).filter((k) => k !== 'snapshots'); // cópias de recuperação são mantidas
      await tx(wipe, 'readwrite', async (t) => { for (const s of wipe) await r(t.objectStore(s).clear()); });
      await seedIfNeeded();
      await data.load();
      notify();
    }
  });

  /* ---------- Seed (somente na primeira utilização) ---------- */
  function buildSeed() {
    const now = u.now();
    const H = 3600;
    const stamp = (o) => ({ ...o, createdAt: now, updatedAt: now });
    const subjects = C.SUBJECTS.map((s, i) => stamp({
      id: s.id, name: s.name, group: s.group, goalSec: s.hours * H, priority: s.priority, color: null, archived: false,
      order: i + 1, notes: '', topics: s.topics.map((n) => ({ name: n, status: 'nao_iniciado' }))
    }));
    const phases = C.PHASES.map((p) => stamp({
      id: p.id, number: p.number, name: p.name, start: p.start, end: p.end, goalSec: p.goalH * H,
      groups: Object.fromEntries(Object.entries(p.groups).map(([g, h]) => [g, h * H]))
    }));
    const weeks = C.WEEKS.map((w) => stamp({ id: w.start, number: w.number, start: w.start, end: w.end, goalSec: w.goalH * H }));
    const days = u.range(C.DEFAULT_SETTINGS.startDate, C.DEFAULT_SETTINGS.endDate).map((d) =>
      stamp({ date: d, goalSec: (C.SPECIAL_DAY_MIN[d] != null ? C.SPECIAL_DAY_MIN[d] : C.DEFAULT_DAY_MIN) * 60 }));
    const perDayOrder = {};
    const activities = C.WEEK1_SCHEDULE.split('\n').map((line) => {
      const [date, sid, min, ...topic] = line.split('|').map((x) => x.trim());
      perDayOrder[date] = (perDayOrder[date] || 0) + 1;
      return stamp({ id: u.uid('act_'), date, subjectId: sid, plannedSec: Number(min) * 60, topic: topic.join('|'), statusOverride: null, order: perDayOrder[date], source: 'seed', deletedAt: null });
    });
    const settings = { ...JSON.parse(JSON.stringify(C.DEFAULT_SETTINGS)), firstUseAt: now };
    return { subjects, phases, weeks, days, activities, settings: [stamp(settings)] };
  }

  async function seedIfNeeded() {
    return tx(['meta', 'subjects', 'phases', 'weeks', 'days', 'activities', 'settings'], 'readwrite', async (t) => {
      const meta = t.objectStore('meta');
      if (await r(meta.get('seeded'))) return false;
      // Segurança extra: nunca sobrescrever dados existentes.
      if ((await r(t.objectStore('subjects').count())) > 0 || (await r(t.objectStore('settings').count())) > 0) {
        await r(meta.put({ key: 'seeded', at: u.now(), schema: C.DB_VERSION, note: 'dados já existiam' }));
        return false;
      }
      const seed = buildSeed();
      for (const [store, recs] of Object.entries(seed)) { const st = t.objectStore(store); for (const rec of recs) await r(st.put(rec)); }
      await r(meta.put({ key: 'seeded', at: u.now(), schema: C.DB_VERSION }));
      return true;
    });
  }

  /* ---------- Migrações de dados (executam em ordem, uma única vez) ---------- */
  const MIGRATIONS = [
    // { v: 2, run: async (t) => { /* transformar registros existentes */ } }
  ];
  async function runMigrations() {
    const cur = await tx(['meta'], 'readonly', async (t) => (await r(t.objectStore('meta').get('dataVersion'))) || { key: 'dataVersion', v: 1 });
    let v = cur.v;
    for (const m of MIGRATIONS.filter((x) => x.v > v).sort((a, b) => a.v - b.v)) {
      await tx(DATA_STORES.concat('meta'), 'readwrite', async (t) => { await m.run(t); await r(t.objectStore('meta').put({ key: 'dataVersion', v: m.v })); });
      v = m.v;
    }
    if (cur.v !== v || !cur.at) await tx(['meta'], 'readwrite', (t) => r(t.objectStore('meta').put({ key: 'dataVersion', v, at: u.now() })));
  }

  A.initDB = async function () {
    db = await openDB();
    db.onversionchange = () => { db.close(); A.emit('dbclosed'); };
    const seeded = await seedIfNeeded();
    await runMigrations();
    await data.load();
    S.ready = true;
    A.firstRun = seeded;
    return seeded;
  };
  A.rawDB = () => db;
})();
