// Server-side backup of the user's schedule data (kept automatically by save-schedule.js).
// POST {action:'info'}    -> what the backup contains
// POST {action:'restore'} -> put the backup back as the current data (the replaced version becomes the new backup, so it is undoable)
const { store, atomicUpdateJSON } = require('./lib/store');
const { validateSession, extractToken } = require('./lib/session');
const { enforceIpBan, isSameOriginRequest } = require('./lib/security');
const { safeSchedule, lessonCount } = require('./save-schedule')._test;

const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
  if (!isSameOriginRequest(event)) return json(403, { error: 'Недозволене походження запиту' });
  try {
    const s = store();
    if (await enforceIpBan(s, event)) return json(403, { error: 'Цей IP-адрес заблоковано' });
    const sess = await validateSession(s, extractToken(event), event);
    if (!sess) return json(401, { error: 'Сесія недійсна, увійди ще раз' });
    if (sess.banned) return json(403, { error: 'Акаунт заблоковано' });
    const body = JSON.parse(event.body || '{}');
    const backupKey = `schedule-backup:${sess.userId}`;
    const mainKey = `schedule-data:${sess.userId}`;
    const bk = await s.get(backupKey, { type: 'json', consistency: 'strong' }).catch(() => null);

    if (body.action === 'info') {
      if (!bk) return json(200, { exists: false });
      return json(200, { exists: true, backedUpAt: bk.backedUpAt || 0, reason: bk.backupReason || '', lessons: lessonCount(bk.schedule), subjects: (bk.subjects || []).length, notes: (bk.notes || []).length });
    }
    if (body.action === 'restore') {
      if (!bk || !safeSchedule(bk.schedule)) return json(404, { error: 'Серверної копії ще немає' });
      const cur = await s.get(mainKey, { type: 'json', consistency: 'strong' }).catch(() => null);
      const { backedUpAt, backupReason, ...restored } = bk;
      const saved = await atomicUpdateJSON(mainKey, cur || {}, () => ({ ...restored, lastBackupAt: Date.now(), updatedAt: Date.now() }));
      if (cur && lessonCount(cur.schedule) + (cur.subjects || []).length + (cur.notes || []).length > 0) {
        await s.setJSON(backupKey, { ...cur, backedUpAt: Date.now(), backupReason: 'before-restore' });
      }
      return json(200, { ok: true, updatedAt: saved.value.updatedAt });
    }
    return json(400, { error: 'Невідома дія' });
  } catch (err) {
    console.error('restore-schedule failed', err && err.name);
    return json(500, { error: 'Внутрішня помилка сервера' });
  }
};
