/* Cronômetro confiável: o tempo é derivado de timestamps (Date.now), nunca de contagem por setInterval.
   O estado ativo é persistido no IndexedDB a cada mudança; todas as mutações são transações atômicas,
   o que impede duas sessões simultâneas (inclusive entre abas) e torna "finalizar" idempotente. */
(function () {
  'use strict';
  const A = (window.ANPD = window.ANPD || {});
  const u = A.u, S = A.state, r = A.idbReq;
  const T = (A.timer = {});
  const KEY = 'activeSession';

  const segMs = (segs) => segs.reduce((a, s) => a + Math.max(0, s.e - s.s), 0);
  T.rawMs = (rec, now = u.now()) => segMs(rec.segments || []) + (rec.state === 'running' && rec.lastResumeTs != null ? Math.max(0, now - rec.lastResumeTs) : 0);
  T.totalMs = (rec, now = u.now()) => Math.max(0, T.rawMs(rec, now) + (rec.adjustMs || 0));
  /** Segundos decorridos para exibição (inteiro, arredondado para baixo). */
  T.elapsedSec = (rec = S.active, now = u.now()) => (rec ? Math.floor(T.totalMs(rec, now) / 1000) : 0);

  /** Ajusta a lista de segmentos para totalizar targetMs (preserva a distribuição entre dias). */
  function fit(segs, targetMs, startTs) {
    let total = segMs(segs);
    if (targetMs === total) return segs;
    if (targetMs > total) {
      if (!segs.length) return [{ s: startTs, e: startTs + targetMs }];
      segs[segs.length - 1].e += targetMs - total;
      return segs;
    }
    let excess = total - targetMs;
    while (excess > 0 && segs.length) {
      const l = segs[segs.length - 1], len = l.e - l.s;
      if (len <= excess) { excess -= len; segs.pop(); } else { l.e -= excess; excess = 0; }
    }
    return segs;
  }
  T.fitSegments = fit;
  /** Segmentos finais (inclui o trecho em andamento até endTs, aplicando correções de duração). */
  T.finalSegments = function (rec, endTs = u.now()) {
    const segs = (rec.segments || []).map((x) => ({ s: x.s, e: x.e }));
    if (rec.state === 'running' && rec.lastResumeTs != null) segs.push({ s: rec.lastResumeTs, e: Math.max(rec.lastResumeTs, endTs) });
    const target = Math.max(0, segMs(segs) + (rec.adjustMs || 0));
    return fit(segs, target, rec.startTs).filter((x) => x.e > x.s);
  };

  /** Sessão "virtual" usada nos indicadores enquanto o cronômetro está ativo (nunca é gravada). */
  T.virtualSession = function () {
    const rec = S.active;
    if (!rec) return null;
    const segs = T.finalSegments(rec, u.now());
    const durationSec = Math.round(segMs(segs) / 1000);
    if (durationSec <= 0) return null;
    return { id: rec.id, date: u.dateOf(segs[0].s), subjectId: rec.subjectId, type: rec.type, topic: rec.topic, activityId: rec.activityId, durationSec, segments: segs, virtual: true };
  };

  /** Mutação atômica do registro ativo. fn(cur) → {write, rec, ...extra}. */
  async function mutate(fn) {
    const res = await A.data.tx(['meta'], 'readwrite', async (t) => {
      const st = t.objectStore('meta');
      const cur = (await r(st.get(KEY))) || null;
      const out = fn(cur, u.now());
      if (out.write) { if (out.rec) await r(st.put(out.rec)); else await r(st.delete(KEY)); }
      return out;
    });
    if (res.write) S.active = res.rec || null; else if (res.rec !== undefined) S.active = res.rec;
    if (!res.quiet) {
      S.version++;
      A.emit('change', { timer: true });
      if (res.write) A.broadcast();
    }
    return res;
  }

  T.start = (o) => mutate((cur, now) => {
    if (cur) return { write: false, conflict: true, rec: cur };
    const rec = {
      key: KEY, id: u.uid('ses_'), subjectId: o.subjectId, type: o.type || 'teoria', topic: o.topic || '', notes: o.notes || '',
      activityId: o.activityId || null, mode: o.mode === 'down' ? 'down' : 'up', plannedSec: Math.max(0, Math.round(o.plannedSec || 0)),
      startTs: now, state: 'running', lastResumeTs: now, segments: [], pauseStartTs: null, adjustMs: 0, checkpointTs: now, alerted: false, createdAt: now
    };
    return { write: true, rec, started: true };
  });

  T.pause = () => mutate((cur, now) => {
    if (!cur || cur.state !== 'running') return { write: false, rec: cur };
    const rec = { ...cur, segments: cur.segments.concat({ s: cur.lastResumeTs, e: Math.max(cur.lastResumeTs, now) }), state: 'paused', lastResumeTs: null, pauseStartTs: now, checkpointTs: now };
    return { write: true, rec };
  });
  T.resume = () => mutate((cur, now) => {
    if (!cur || cur.state !== 'paused') return { write: false, rec: cur };
    return { write: true, rec: { ...cur, state: 'running', lastResumeTs: now, pauseStartTs: null, checkpointTs: now } };
  });
  T.toggle = () => (S.active && S.active.state === 'running' ? T.pause() : T.resume());
  T.setMeta = (patch) => mutate((cur) => {
    if (!cur) return { write: false, rec: cur };
    const allowed = ['subjectId', 'type', 'topic', 'notes', 'activityId', 'plannedSec', 'mode', 'alerted'];
    const rec = { ...cur };
    allowed.forEach((k) => { if (k in patch) rec[k] = patch[k]; });
    return { write: true, rec };
  });
  /** Corrige a duração total decorrida (em segundos). */
  T.setElapsed = (sec) => mutate((cur, now) => {
    if (!cur) return { write: false, rec: cur };
    const raw = T.rawMs(cur, now);
    return { write: true, rec: { ...cur, adjustMs: Math.round(sec * 1000) - raw, alerted: false } };
  });
  T.checkpoint = () => {
    if (!S.active) return Promise.resolve();
    return mutate((cur, now) => (cur ? { write: true, rec: { ...cur, checkpointTs: now }, quiet: true } : { write: false, rec: cur }));
  };
  /** Recuperação: descarta o período ausente (fecha o trecho no último checkpoint e retoma a partir de agora). */
  T.discardAbsence = () => mutate((cur, now) => {
    if (!cur || cur.state !== 'running') return { write: false, rec: cur };
    const cp = Math.min(now, Math.max(cur.checkpointTs || cur.lastResumeTs, cur.lastResumeTs));
    return { write: true, rec: { ...cur, segments: cur.segments.concat({ s: cur.lastResumeTs, e: cp }), lastResumeTs: now, checkpointTs: now } };
  });

  /** Finaliza e salva. Idempotente: se já não há sessão ativa, não faz nada. */
  let finishing = false;
  T.finish = async function (patch = {}, opts = {}) {
    if (finishing) return { ok: true, duplicate: true };
    finishing = true;
    try {
      let saved = null, dup = false;
      await A.data.tx(['meta', 'sessions'], 'readwrite', async (t) => {
        const meta = t.objectStore('meta'), ses = t.objectStore('sessions');
        const cur = await r(meta.get(KEY));
        if (!cur) { dup = true; return; }
        const rec = { ...cur, ...patch };
        let endTs = opts.endTs != null ? opts.endTs : u.now();
        if (opts.atCheckpoint) endTs = Math.max(cur.checkpointTs || endTs, cur.lastResumeTs || 0);
        const segs = T.finalSegments(rec, endTs);
        const durationSec = Math.round(segMs(segs) / 1000);
        if (durationSec < 1) throw new Error('A sessão não possui tempo registrado. Use "Cancelar" para descartá-la.');
        const pauses = [];
        for (let i = 1; i < segs.length; i++) if (segs[i].s > segs[i - 1].e) pauses.push({ s: segs[i - 1].e, e: segs[i].s });
        const sub = S.maps.subjects.get(rec.subjectId);
        const now = u.now();
        saved = {
          id: cur.id, date: u.dateOf(segs[0].s), subjectId: rec.subjectId, group: sub ? sub.group : null, type: rec.type, topic: rec.topic || '',
          startTs: segs[0].s, endTs: segs[segs.length - 1].e, durationSec, segments: segs, pauses, notes: rec.notes || '', origin: 'timer',
          activityId: rec.activityId || null, mode: rec.mode, plannedSec: rec.plannedSec || 0, createdAt: cur.createdAt || now, updatedAt: now, deletedAt: null
        };
        await r(ses.put(saved));
        await r(meta.delete(KEY));
      });
      if (saved) {
        const old = S.maps.sessions.get(saved.id);
        if (old) S.sessions[S.sessions.indexOf(old)] = saved; else S.sessions.push(saved);
        S.maps.sessions.set(saved.id, saved);
      }
      S.active = null; S.version++;
      A.emit('change', { timer: true });
      A.broadcast();
      return { ok: true, session: saved, duplicate: dup };
    } catch (e) {
      console.error(e);
      return { ok: false, error: e };
    } finally { finishing = false; }
  };

  /** Cancela o cronômetro; o tempo (se houver) vai para a lixeira, recuperável pelo histórico. */
  T.cancel = async function () {
    try {
      let trashed = null;
      await A.data.tx(['meta', 'sessions'], 'readwrite', async (t) => {
        const meta = t.objectStore('meta'), ses = t.objectStore('sessions');
        const cur = await r(meta.get(KEY));
        if (!cur) return;
        const segs = T.finalSegments(cur, u.now());
        const dur = Math.round(segMs(segs) / 1000);
        if (dur >= 1) {
          const sub = S.maps.subjects.get(cur.subjectId);
          const now = u.now();
          trashed = { id: cur.id, date: u.dateOf(segs[0].s), subjectId: cur.subjectId, group: sub ? sub.group : null, type: cur.type, topic: cur.topic || '', startTs: segs[0].s, endTs: segs[segs.length - 1].e, durationSec: dur, segments: segs, pauses: [], notes: cur.notes || '', origin: 'timer', activityId: cur.activityId || null, createdAt: cur.createdAt || now, updatedAt: now, deletedAt: now, cancelled: true };
          await r(ses.put(trashed));
        }
        await r(meta.delete(KEY));
      });
      if (trashed) { S.sessions.push(trashed); S.maps.sessions.set(trashed.id, trashed); }
      S.active = null; S.version++;
      A.emit('change', { timer: true });
      A.broadcast();
      return { ok: true, trashed };
    } catch (e) { console.error(e); return { ok: false, error: e }; }
  };

  /* ---------- Vida do cronômetro: ticks, checkpoints, detecção de suspensão ---------- */
  const ALIVE_KEY = 'anpd.alive';
  const markAlive = () => { try { localStorage.setItem(ALIVE_KEY, String(u.now())); } catch (e) { /* ignore */ } };
  const lastAlive = () => { try { return Number(localStorage.getItem(ALIVE_KEY)) || 0; } catch (e) { return 0; } };
  let lastTick = 0, lastCp = 0;

  /** Na abertura da página: há sessão em andamento com lacuna grande desde a última atividade conhecida? */
  T.recoveryInfo = function () {
    const a = S.active;
    if (!a || a.state !== 'running') return null;
    const last = Math.max(a.checkpointTs || 0, lastAlive());
    const gap = Math.floor((u.now() - last) / 1000);
    return gap > S.settings.recoveryGapSec ? { gapSec: gap, lastTs: Math.max(last, a.lastResumeTs || 0) } : null;
  };

  T.startLoop = function () {
    lastTick = u.now(); lastCp = lastTick; markAlive();
    setInterval(() => {
      const now = u.now();
      const gap = now - lastTick;
      lastTick = now;
      const a = S.active;
      if (a && a.state === 'running') {
        // Lacuna longa entre ticks (suspensão do computador): oferece recuperação.
        if (gap > Math.max(150000, S.settings.recoveryGapSec * 1000) && !T._prompting) {
          const last = Math.max(a.checkpointTs || 0, lastAlive());
          if (now - last > S.settings.recoveryGapSec * 1000) { T._prompting = true; A.emit('recovery', { gapSec: Math.floor((now - last) / 1000), lastTs: last }); }
        }
        if (now - lastCp >= 10000) { lastCp = now; markAlive(); T.checkpoint(); }
        if (a.mode === 'down' || a.plannedSec > 0) {
          const planned = a.plannedSec;
          if (planned > 0 && !a.alerted && T.elapsedSec(a, now) >= planned) {
            S.active = { ...a, alerted: true };
            T.setMeta({ alerted: true });
            A.emit('plannedReached', S.active);
          }
        }
      }
      A.emit('tick', now);
    }, 1000);
    window.addEventListener('pagehide', () => markAlive());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') markAlive(); });
  };
})();
