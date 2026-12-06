/* TS_Daily sync core v2: per-item merge.
 * Shared by the browser (sync-client.js) and the server (netlify/functions/save-schedule.js).
 * Everything here is pure: no I/O, no globals. Tested by ts-test/sync-core-test.js.
 *
 * Model: the synced data is split into small ITEMS (a subject, a lesson slot, a note, a health day,
 * one setting...). Every item has an id and an update time `u`. A device only sends the items it
 * changed (and tombstones for items it deleted); the server merges item by item, newest `u` wins.
 * An empty or stale device therefore can never wipe data: it simply has nothing to send.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TSSyncCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLLS = ['sub', 'slot', 'note', 'one', 'abs', 'pts', 'tg', 'rm', 'hj', 'kv'];
  // cfg keys that are synced one by one (kept in step with safeCfg in save-schedule.js)
  const CFG_KEYS = ['name', 'theme', 'font', 'time24', 'megaLink', 'notif10', 'notif5', 'glass', 'holidayFx', 'holidayLevel', 'waterReminder',
    'breakReminder', 'dailySummary', 'animBg', 'gradText', 'clockStyle', 'clockSecs', 'tabAnim', 'bgPreset', 'splashAnim', 'customColor', 'semester', 'periods'];
  const TOMB_TTL = 60 * 24 * 3600 * 1000;
  const MAX_DELTA_ITEMS = 4000;
  const MAX_ITEM_BYTES = 20000;
  const MAX_SKEW = 5 * 60 * 1000;

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const emptyItems = () => { const o = {}; COLLS.forEach((c) => { o[c] = {}; }); return o; };

  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  }
  function hash(v) {
    const s = stable(v);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36) + '.' + s.length.toString(36);
  }

  const slotId = (s, d) => (s.id != null && s.id !== '' ? String(s.id) : 'd' + d + '_' + (s.time || '') + '_' + (s.subjId || ''));
  const oneId = (o) => (o.id != null && o.id !== '' ? String(o.id) : 'o_' + (o.date || '') + '_' + (o.time || '') + '_' + (o.subjId || ''));

  /** state -> { coll: { id: value } } */
  function extract(st) {
    const it = emptyItems();
    st = st || {};
    (Array.isArray(st.subjects) ? st.subjects : []).forEach((x) => { if (isObj(x) && x.id != null) it.sub[String(x.id)] = x; });
    const sch = st.schedule || {};
    for (let d = 0; d < 7; d++) {
      (Array.isArray(sch[d]) ? sch[d] : []).forEach((s) => {
        if (!isObj(s)) return;
        const id = slotId(s, d);
        it.slot[id] = Object.assign({}, s, { id, day: d });
      });
    }
    (Array.isArray(st.notes) ? st.notes : []).forEach((n) => { if (isObj(n) && n.id != null) it.note[String(n.id)] = n; });
    (Array.isArray(st.oneOffLessons) ? st.oneOffLessons : []).forEach((o) => { if (isObj(o)) { const id = oneId(o); it.one[id] = Object.assign({}, o, { id }); } });
    const sd = isObj(st.study) ? st.study : {};
    (Array.isArray(sd.abs) ? sd.abs : []).forEach((x) => { if (isObj(x) && x.id != null) it.abs[String(x.id)] = x; });
    (Array.isArray(sd.pts) ? sd.pts : []).forEach((x) => { if (isObj(x) && x.id != null) it.pts[String(x.id)] = x; });
    Object.keys(isObj(sd.tg) ? sd.tg : {}).forEach((k) => { it.tg[k] = { v: sd.tg[k] }; });
    Object.keys(isObj(sd.rm) ? sd.rm : {}).forEach((k) => { it.rm[k] = { v: sd.rm[k] }; });
    Object.keys(isObj(st.healthJournal) ? st.healthJournal : {}).forEach((k) => { if (isObj(st.healthJournal[k])) it.hj[k] = st.healthJournal[k]; });
    if (isObj(st.healthGoals)) it.kv.goals = { v: st.healthGoals };
    if (isObj(st.satRotation)) it.kv.sat = { v: st.satRotation };
    const cfg = isObj(st.cfg) ? st.cfg : {};
    CFG_KEYS.forEach((k) => { if (cfg[k] !== undefined) it.kv['cfg.' + k] = { v: cfg[k] }; });
    if (isObj(cfg.bento)) {
      if (Array.isArray(cfg.bento.d)) it.kv['cfg.bento.d'] = { v: cfg.bento.d };
      if (Array.isArray(cfg.bento.m)) it.kv['cfg.bento.m'] = { v: cfg.bento.m };
    }
    return it;
  }

  function orderOf(st) {
    st = st || {};
    const ids = (a) => (Array.isArray(a) ? a.filter((x) => isObj(x) && x.id != null).map((x) => String(x.id)) : []);
    const sd = isObj(st.study) ? st.study : {};
    return {
      sub: ids(st.subjects), note: ids(st.notes), abs: ids(sd.abs), pts: ids(sd.pts),
      one: (Array.isArray(st.oneOffLessons) ? st.oneOffLessons : []).filter(isObj).map(oneId),
    };
  }

  /** { coll: { id: value } } -> state. `order` keeps the existing array order stable. */
  function materialize(it, order) {
    order = order || {};
    const arr = (coll) => {
      const out = []; const seen = {};
      (order[coll] || []).forEach((id) => { if (it[coll] && id in it[coll] && !seen[id]) { seen[id] = 1; out.push(it[coll][id]); } });
      Object.keys(it[coll] || {}).forEach((id) => { if (!seen[id]) out.push(it[coll][id]); });
      return out;
    };
    const schedule = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
    arr('slot').forEach((s) => {
      const d = Number(s.day);
      const rest = Object.assign({}, s); delete rest.day;
      if (d >= 0 && d <= 6) schedule[d].push(rest);
    });
    for (let d = 0; d < 7; d++) schedule[d].sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    const mapv = (coll) => { const o = {}; Object.keys(it[coll] || {}).forEach((k) => { o[k] = it[coll][k].v; }); return o; };
    const hj = {}; Object.keys(it.hj || {}).forEach((k) => { hj[k] = it.hj[k]; });
    const cfg = {};
    Object.keys(it.kv || {}).forEach((k) => { if (k.indexOf('cfg.') === 0 && k.indexOf('cfg.bento.') !== 0) cfg[k.slice(4)] = it.kv[k].v; });
    const bd = it.kv && it.kv['cfg.bento.d'], bm = it.kv && it.kv['cfg.bento.m'];
    if (bd || bm) { cfg.bento = {}; if (bd) cfg.bento.d = bd.v; if (bm) cfg.bento.m = bm.v; }
    return {
      schedule,
      subjects: arr('sub'),
      notes: arr('note'),
      oneOffLessons: arr('one'),
      study: { abs: arr('abs'), pts: arr('pts'), tg: mapv('tg'), rm: mapv('rm') },
      healthJournal: hj,
      healthGoals: it.kv && it.kv.goals ? it.kv.goals.v : undefined,
      satRotation: it.kv && it.kv.sat ? it.kv.sat.v : undefined,
      cfg,
    };
  }

  const lessonCount = (st) => Object.keys(extract(st).slot).length;
  function isEmptyState(st) {
    const it = extract(st);
    return !Object.keys(it.slot).length && !Object.keys(it.sub).length && !Object.keys(it.note).length && !Object.keys(it.one).length;
  }

  /* ------------------------- client side ------------------------- */
  const emptyBase = () => { const b = {}; COLLS.forEach((c) => { b[c] = {}; }); return b; };

  function snapshot(st) {
    const it = extract(st), b = emptyBase();
    COLLS.forEach((c) => { Object.keys(it[c]).forEach((id) => { b[c][id] = hash(it[c][id]); }); });
    return b;
  }

  /** what changed locally since `base` (the last state known to be on the server) */
  function diff(st, base, now) {
    const it = extract(st), items = {}, del = {}; let n = 0;
    COLLS.forEach((c) => {
      items[c] = {}; del[c] = {};
      const bc = (base && base[c]) || {};
      Object.keys(it[c]).forEach((id) => { if (bc[id] !== hash(it[c][id])) { items[c][id] = { v: it[c][id], u: now }; n++; } });
      Object.keys(bc).forEach((id) => { if (!(id in it[c])) { del[c][id] = now; n++; } });
    });
    return { items, del, n };
  }

  function markPushed(base, delta) {
    const b = emptyBase();
    COLLS.forEach((c) => { Object.assign(b[c], (base && base[c]) || {}); });
    COLLS.forEach((c) => {
      Object.keys(delta.items[c] || {}).forEach((id) => { b[c][id] = hash(delta.items[c][id].v); });
      Object.keys(delta.del[c] || {}).forEach((id) => { delete b[c][id]; });
    });
    return b;
  }

  /** server state + local unsynced changes on top */
  function applyDirty(serverState, dirty) {
    const it = extract(serverState);
    COLLS.forEach((c) => {
      Object.keys(dirty.items[c] || {}).forEach((id) => { it[c][id] = dirty.items[c][id].v; });
      Object.keys(dirty.del[c] || {}).forEach((id) => { delete it[c][id]; });
    });
    return materialize(it, orderOf(serverState));
  }

  /** first sync of a device (or the server lost its data): server wins, local-only items are kept and re-sent */
  function firstSyncMerge(local, serverState, tomb, now) {
    const it = extract(serverState), li = extract(local), dirty = { items: {}, del: {}, n: 0 };
    COLLS.forEach((c) => {
      dirty.items[c] = {}; dirty.del[c] = {};
      Object.keys(li[c]).forEach((id) => {
        if (id in it[c]) return;
        if (tomb && tomb[c] && tomb[c][id]) return;
        it[c][id] = li[c][id];
        dirty.items[c][id] = { v: li[c][id], u: now };
        dirty.n++;
      });
    });
    return { state: materialize(it, orderOf(serverState)), dirty };
  }

  /** everything the client needs to do after downloading the server record */
  function planPull(o) {
    const server = recordToState(o.record || {});
    const serverEmpty = isEmptyState(server), localHealthy = !isEmptyState(o.local);
    let state, dirty, mode;
    if (!o.base || (serverEmpty && localHealthy)) {
      const r = firstSyncMerge(o.local, server, o.record && o.record.sync && o.record.sync.d, o.now);
      state = r.state; dirty = r.dirty; mode = o.base ? 'server-empty' : 'first';
    } else {
      dirty = diff(o.local, o.base, o.now);
      state = applyDirty(server, dirty); mode = 'merge';
    }
    return { state, dirty, newBase: snapshot(server), mode };
  }

  /* ------------------------- server side ------------------------- */
  function recordToState(rec) {
    rec = rec || {};
    const cfg = {};
    CFG_KEYS.forEach((k) => { if (rec[k] !== undefined && rec[k] !== null) cfg[k] = rec[k]; });
    if (isObj(rec.bento)) cfg.bento = rec.bento;
    return { schedule: rec.schedule, subjects: rec.subjects, notes: rec.notes, oneOffLessons: rec.oneOffLessons, satRotation: rec.satRotation, healthJournal: rec.healthJournal, healthGoals: rec.healthGoals, study: rec.study, cfg };
  }

  function recordToCur(rec) {
    const it = extract(recordToState(rec));
    const u = (rec && rec.sync && rec.sync.u) || {}, base = Number(rec && rec.updatedAt) || 0;
    const cur = { items: {}, tomb: {} };
    COLLS.forEach((c) => {
      cur.items[c] = {};
      Object.keys(it[c]).forEach((id) => { cur.items[c][id] = { v: it[c][id], u: Number(u[c] && u[c][id]) || base }; });
      cur.tomb[c] = Object.assign({}, (rec && rec.sync && rec.sync.d && rec.sync.d[c]) || {});
    });
    return cur;
  }

  /** validate + merge a client delta (newest `u` wins; delete vs edit decided by time) */
  function applyDelta(cur, delta, now) {
    let seen = 0;
    const clamp = (u) => { u = Number(u); return Number.isFinite(u) ? Math.min(u, now + MAX_SKEW) : now; };
    COLLS.forEach((c) => {
      const items = (delta && delta.items && delta.items[c]) || {}, del = (delta && delta.del && delta.del[c]) || {};
      Object.keys(items).forEach((id) => {
        if (++seen > MAX_DELTA_ITEMS || id.length > 120) return;
        const it = items[id];
        if (!isObj(it) || it.v === undefined || JSON.stringify(it.v).length > MAX_ITEM_BYTES) return;
        const u = clamp(it.u), ex = cur.items[c][id], tu = cur.tomb[c][id] || 0;
        if (u >= Math.max(ex ? ex.u : 0, tu)) { cur.items[c][id] = { v: it.v, u }; delete cur.tomb[c][id]; }
      });
      Object.keys(del).forEach((id) => {
        if (++seen > MAX_DELTA_ITEMS || id.length > 120) return;
        const u = clamp(del[id]), ex = cur.items[c][id];
        if (!ex || u >= ex.u) { delete cur.items[c][id]; cur.tomb[c][id] = Math.max(u, cur.tomb[c][id] || 0); }
      });
    });
    return cur;
  }

  function metaFromCur(cur, now) {
    const u = {}, d = {};
    COLLS.forEach((c) => {
      u[c] = {}; d[c] = {};
      Object.keys(cur.items[c]).forEach((id) => { u[c][id] = cur.items[c][id].u; });
      Object.keys(cur.tomb[c]).forEach((id) => { if (now - cur.tomb[c][id] < TOMB_TTL) d[c][id] = cur.tomb[c][id]; });
    });
    return { v: 2, u, d };
  }

  function mergeDeltaIntoRecord(rec, delta, now) {
    const cur = applyDelta(recordToCur(rec), delta, now);
    const plain = emptyItems();
    COLLS.forEach((c) => { Object.keys(cur.items[c]).forEach((id) => { plain[c][id] = cur.items[c][id].v; }); });
    return { state: materialize(plain, orderOf(recordToState(rec))), meta: metaFromCur(cur, now) };
  }

  return {
    COLLS, CFG_KEYS, hash, extract, materialize, orderOf, lessonCount, isEmptyState,
    emptyBase, snapshot, diff, markPushed, applyDirty, firstSyncMerge, planPull,
    recordToState, recordToCur, applyDelta, metaFromCur, mergeDeltaIntoRecord,
  };
});
