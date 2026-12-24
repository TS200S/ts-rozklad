/* TS_Daily sync client (v2): sends only what changed, merges what the server has.
 * Needs sync-core.js (window.TSSyncCore) and the app's global state (schedule, subjects, notes, ...).
 * Replaces the old "send the whole state" logic that could overwrite newer data.
 */
(function () {
  'use strict';
  const Core = window.TSSyncCore;
  if (!Core) { console.error('TSSyncCore is missing: sync disabled'); return; }
  const BASE_KEY = 'ts_sync_base';
  let syncTimer = null, pendingAfterPull = false, inFlight = null, firstPulled = false, skew = 0;

  const loadBase = () => { try { const b = JSON.parse(localStorage.getItem(BASE_KEY) || 'null'); return b && typeof b === 'object' ? b : null; } catch (e) { return null; } };
  const saveBase = (b) => { try { localStorage.setItem(BASE_KEY, JSON.stringify(b)); } catch (e) { /* quota: next sync re-merges */ } };
  const nowU = () => Date.now() + skew;
  const local = () => ({ schedule, subjects, notes, oneOffLessons, satRotation, healthJournal, healthGoals, study, cfg });
  const setTs = (t) => { lastSyncedTs = t; localStorage.setItem('ts_sync_ts', String(t)); };

  /** write a merged state into the app globals and localStorage */
  function commit(s) {
    if (s.schedule) schedule = s.schedule;
    if (Array.isArray(s.subjects)) subjects = s.subjects;
    if (Array.isArray(s.notes)) notes = s.notes;
    if (Array.isArray(s.oneOffLessons)) oneOffLessons = s.oneOffLessons;
    if (s.satRotation && typeof s.satRotation === 'object') satRotation = s.satRotation;
    if (s.healthJournal && typeof s.healthJournal === 'object') healthJournal = s.healthJournal;
    if (s.healthGoals && typeof s.healthGoals === 'object') healthGoals = { ...HL_DEFAULT_GOALS, ...s.healthGoals };
    if (s.study && typeof s.study === 'object') study = { abs: [], pts: [], tg: {}, rm: {}, ...s.study };
    if (s.cfg && typeof s.cfg === 'object') { const c = { ...cfg, ...s.cfg }; if (s.cfg.bento) c.bento = { ...(cfg.bento || {}), ...s.cfg.bento }; cfg = c; }
    localStorage.setItem('ts_sch', JSON.stringify(schedule));
    localStorage.setItem('ts_subjs', JSON.stringify(subjects));
    localStorage.setItem('ts_notes', JSON.stringify(notes));
    localStorage.setItem('ts_oneoff', JSON.stringify(oneOffLessons));
    localStorage.setItem('ts_satrot', JSON.stringify(satRotation));
    localStorage.setItem('ts_health', JSON.stringify(healthJournal));
    localStorage.setItem('ts_health_goals', JSON.stringify(healthGoals));
    localStorage.setItem('ts_study', JSON.stringify(study));
    localStorage.setItem('ts_cfg', JSON.stringify(cfg));
  }

  async function pullFromServer(force) {
    if (localStorage.getItem('ts_authed') !== '1') return;
    try {
      const res = await fetch('/.netlify/functions/load-schedule', { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.updatedAt) return;
      if (data.serverNow) skew = data.serverNow - Date.now();
      if (!force && data.updatedAt <= lastSyncedTs) return;
      const plan = Core.planPull({ local: local(), base: loadBase(), record: data, now: nowU() });
      if (plan.mode === 'server-empty') {
        toast('⚠️ Сервер повернув порожні дані. Твої дані на цьому пристрої збережено й відправлено назад.');
        if (window.snapshotLocal) snapshotLocal('server-empty', true);
      } else if (window.snapshotLocal) snapshotLocal('before-pull', plan.mode === 'first');
      applyingRemote = true;
      commit(plan.state);
      applyTheme();
      saveBase(plan.newBase);          // base = what the server has; unsynced local items stay "changed"
      setTs(data.updatedAt);
      applyingRemote = false;
      softRender();
      updateBellBadge();
      sendScheduleToSW();
      if (plan.dirty.n) queueServerSync(false);
    } catch (err) {
      console.error('Pull sync failed', err);
      applyingRemote = false;
    }
    if (pendingAfterPull) { pendingAfterPull = false; queueServerSync(); }
  }

  async function push() {
    // A device that has never synced (or was upgraded) always downloads first, so it can never overwrite newer server data.
    if (!loadBase() && !firstPulled) { firstPulled = true; await pullFromServer(true); }
    const base = loadBase() || Core.emptyBase();
    const delta = Core.diff(local(), base, nowU());
    if (!delta.n) return;                                   // nothing changed: no request at all
    const res = await fetch('/.netlify/functions/save-schedule', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ sync: { v: 2, items: delta.items, del: delta.del }, baseUpdatedAt: lastSyncedTs }),
    });
    if (res.status === 409) { await pullFromServer(true); return; }
    if (!res.ok) throw new Error('sync ' + res.status);
    const out = await res.json().catch(() => ({}));
    if (out.serverNow) skew = out.serverNow - Date.now();
    saveBase(Core.markPushed(loadBase() || Core.emptyBase(), delta));
    if (out.needPull) await pullFromServer(true);           // someone else changed data meanwhile: merge it in
    else setTs(Number(out.updatedAt || Date.now()));
  }

  window.queueServerSync = function queueServerSync(immediate) {
    if (applyingRemote) { pendingAfterPull = true; return Promise.resolve(); }
    if (localStorage.getItem('ts_authed') !== '1') return Promise.resolve();
    if (syncTimer) clearTimeout(syncTimer);
    const run = () => { inFlight = push().catch((e) => console.error('sync failed', e)).finally(() => { inFlight = null; }); return inFlight; };
    const go = () => (inFlight ? inFlight.then(run) : run());
    if (immediate) return go();
    return new Promise((resolve) => { syncTimer = setTimeout(() => go().then(resolve), 1500); });
  };
  window.syncNotesNow = async function syncNotesNow() {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    if (inFlight) await inFlight;
    return queueServerSync(true);
  };
  window.pullFromServer = pullFromServer;
})();
