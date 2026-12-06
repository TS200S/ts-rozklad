// Sync safety test: runs the real save-schedule / restore-schedule handlers against an in-memory store.
// Run: node ts-test/sync-test.js   (no network, no secrets)
const path = require('path');
const fnDir = path.resolve(__dirname, '../netlify/functions');
const mem = new Map();
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const fakeStore = {
  get: async (k) => (mem.has(k) ? clone(mem.get(k)) : null),
  setJSON: async (k, v) => { mem.set(k, clone(v)); },
};
const stub = (rel, exports) => { const p = require.resolve(path.join(fnDir, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports }; };
stub('lib/store.js', {
  store: () => fakeStore,
  atomicUpdateJSON: async (key, initial, updater) => { const cur = mem.has(key) ? clone(mem.get(key)) : null; const next = updater(cur); mem.set(key, clone(next)); return { value: clone(next) }; },
});
stub('lib/session.js', { validateSession: async () => ({ userId: 'u1', banned: false }), extractToken: () => 'tok' });
stub('lib/security.js', { enforceIpBan: async () => null, isSameOriginRequest: () => true });

const save = require(path.join(fnDir, 'save-schedule.js'));
const restore = require(path.join(fnDir, 'restore-schedule.js'));
let fail = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); if (!cond) fail++; };
const call = async (h, body) => { const r = await h.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(body) }); return { status: r.statusCode, body: r.body && r.body.startsWith('{') ? JSON.parse(r.body) : r.body }; };

const subjects = [{ id: 's1', name: 'Фізика', teacher: '', room: '', link: '', gclass: '', color: '#2563eb' }];
const schedule = { 0: [{ subjId: 's1', time: '08:30', duration: 80, type: 'lecture' }, { subjId: 's1', time: '10:00', duration: 80, type: 'exam' }], 1: [], 2: [], 3: [], 4: [{ subjId: 's1', time: '09:00', duration: 45, type: 'practice' }], 5: [], 6: [] };
const lessons = (s) => Object.values(s || {}).reduce((n, d) => n + d.length, 0);

(async () => {
  // 1. A normal save keeps every lesson in the same object shape (regression: v1.6 wiped the schedule)
  let r = await call(save, { schedule, subjects, cfg: {}, notes: [], oneOffLessons: [], baseUpdatedAt: 0 });
  ok('save:200', r.status === 200);
  const rec = mem.get('schedule-data:u1');
  ok('save:schedule-kept', lessons(rec.schedule) === 3, `lessons=${lessons(rec.schedule)}`);
  ok('save:object-shape', !Array.isArray(rec.schedule) && Object.keys(rec.schedule).join('') === '0123456');
  ok('save:periodic-backup-created', !!mem.get('schedule-backup:u1') && lessons(mem.get('schedule-backup:u1').schedule) === 3);
  // 2. Hostile slot data is cleaned
  r = await call(save, { schedule: { ...schedule, 2: [{ subjId: 's1', time: '11:00', duration: 45, type: 'weird', link: 'javascript:alert(1)', x: { a: 1 } }] }, subjects, cfg: {}, notes: [], oneOffLessons: [], baseUpdatedAt: rec.updatedAt });
  const slot = mem.get('schedule-data:u1').schedule[2][0];
  ok('sanitize:type', slot.type === 'other');
  ok('sanitize:js-link', slot.link === '');
  ok('sanitize:nested', slot.x === undefined);
  // 3. Garbage schedule is rejected, never saved as empty
  r = await call(save, { schedule: 'oops', subjects, cfg: {}, notes: [], oneOffLessons: [] });
  ok('reject:garbage-schedule', r.status === 400);
  // 4. An empty save is accepted but the previous version is kept as a server backup
  await call(save, { schedule, subjects, cfg: {}, notes: [], oneOffLessons: [], baseUpdatedAt: 0 });
  r = await call(save, { schedule: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }, subjects: [], cfg: {}, notes: [], oneOffLessons: [], baseUpdatedAt: 0 });
  ok('wipe:accepted', r.status === 200 && lessons(mem.get('schedule-data:u1').schedule) === 0);
  const bk = mem.get('schedule-backup:u1');
  ok('wipe:backup-keeps-old-data', bk && lessons(bk.schedule) === 3 && bk.subjects.length === 1, bk ? bk.backupReason : 'no backup');
  // 5. Restore brings it back
  r = await call(restore, { action: 'info' });
  ok('restore:info', r.body.exists === true && r.body.lessons === 3);
  r = await call(restore, { action: 'restore' });
  ok('restore:ok', r.status === 200 && lessons(mem.get('schedule-data:u1').schedule) === 3 && mem.get('schedule-data:u1').subjects.length === 1);
  r = await call(restore, { action: 'bogus' });
  ok('restore:bad-action', r.status === 400);
  console.log(fail ? `\n${fail} FAILED` : '\nall sync checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL harness', e); process.exit(1); });
