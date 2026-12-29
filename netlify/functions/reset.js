const crypto = require('crypto');
const { store } = require('./lib/store');
const { weakPassword } = require('./lib/password');
const { deleteAllSessionsForUser } = require('./lib/session');
const { sendCodeEmail } = require('./lib/mailer');
const { enforceIpBan, getClientIp, rateLimit, protectCodeAttempt, safeCodeEqual, hashCode, isSameOriginRequest } = require('./lib/security');
const { recordActivity } = require('./lib/activity');

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function genCode() { return String(crypto.randomInt(100000, 1000000)); }
const CODE_TTL_MS = 15 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }
  if (!isSameOriginRequest(event)) return { statusCode: 403, body: JSON.stringify({ error: 'Недозволене походження запиту' }) };
  try {
    const body = JSON.parse(event.body || '{}');
    const { action } = body;
    const s = store();
    const ipBan = await enforceIpBan(s, event);
    if (ipBan) return { statusCode: 403, body: JSON.stringify({ error: 'Цей IP-адрес заблоковано', ipBlocked: true }) };
    const ip = getClientIp(event);

    // Always returns the same generic response whether or not the email is
    // registered, so this endpoint can't be used to check which emails have
    // an account here.
    const generic = {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, message: 'Якщо такий email зареєстрований, код надіслано на нього' })
    };

    if (action === 'request') {
      const { email } = body;
      if (!email) return generic;
      const mail = String(email).trim().toLowerCase();

      const emailRecord = await s.get(`email:${mail}`, { type: 'json' }).catch(() => null);
      if (!emailRecord) return generic;
      const user = await s.get(`user:${emailRecord.username}`, { type: 'json' }).catch(() => null);
      if (!user || user.banned) return generic;

      const code = genCode();
      await recordActivity(s, user.userId, 'password-reset-request', { ip, email: mail });

      try {
        const recent = await s.get(`email-cooldown:${mail}`, { type: 'json' }).catch(() => null);
        const ipRecent = await s.get(`email-cooldown-ip:${ip}`, { type: 'json' }).catch(() => null);
        if ((recent && Date.now() - recent.sentAt < 60 * 1000) || (ipRecent && Date.now() - ipRecent.sentAt < 60 * 1000)) throw new Error('RATE_LIMIT_COOLDOWN');
        const emailLimit = await rateLimit(s, `email-send:${mail}`, 3, 15 * 60 * 1000);
        const ipEmailLimit = await rateLimit(s, `email-send-ip:${ip}`, 5, 60 * 60 * 1000);
        if (!emailLimit.allowed || !ipEmailLimit.allowed) throw new Error('RATE_LIMIT');
        // Код записуємо тільки після лімітів: чужі запити не повинні анулювати чинний код власника.
        await s.setJSON(`pending-reset:${mail}`, {
          userId: user.userId, username: user.username, codeHash: hashCode(code).toString('hex'),
          expiresAt: Date.now() + CODE_TTL_MS, attempts: 0
        });
        await sendCodeEmail(mail, code, 'reset');
        await s.setJSON(`email-cooldown:${mail}`, { sentAt: Date.now() });
        await s.setJSON(`email-cooldown-ip:${ip}`, { sentAt: Date.now() });
      } catch {
        // Swallow mail errors here too, for the same anti-enumeration reason.
      }
      return generic;
    }

    if (action === 'confirm') {
      const { email, code, newPassword } = body;
      if (!email || !code || !newPassword) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Заповни всі поля' }) };
      }
      if (String(newPassword).length < 8 || String(newPassword).length > 128) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Пароль має містити від 8 до 128 символів' }) };
      }
      const weak = weakPassword(newPassword, '', String(email));
      if (weak) return { statusCode: 400, body: JSON.stringify({ error: weak }) };
      const mail = String(email).trim().toLowerCase();
      const pending = await s.get(`pending-reset:${mail}`, { type: 'json' }).catch(() => null);
      if (!pending) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Запит не знайдено або прострочено, запроси код ще раз' }) };
      }
      if (pending.expiresAt < Date.now()) {
        await s.delete(`pending-reset:${mail}`).catch(() => {});
        return { statusCode: 400, body: JSON.stringify({ error: 'Код прострочено, запроси новий' }) };
      }
      if ((pending.attempts || 0) >= MAX_CODE_ATTEMPTS) {
        await s.delete(`pending-reset:${mail}`).catch(() => {});
        return { statusCode: 429, body: JSON.stringify({ error: 'Забагато спроб, запроси код ще раз' }) };
      }
      const globalRl = await protectCodeAttempt(s, 'password-reset-verify', pending.userId || mail, ip, 8, 15 * 60 * 1000);
      if (!globalRl.allowed) return { statusCode: 429, body: JSON.stringify({ error: `Забагато спроб. Спробуй через ${globalRl.retryAfter} с.` }) };
      // Ліміт без IP: розподілений перебір 6-значного коду не обходить обмеження.
      const anyIpRl = await protectCodeAttempt(s, 'password-reset-verify-any', mail, 'any', 12, 15 * 60 * 1000);
      if (!anyIpRl.allowed) return { statusCode: 429, body: JSON.stringify({ error: `Забагато спроб. Спробуй через ${anyIpRl.retryAfter} с.` }) };
      if (!safeCodeEqual(String(code).trim(), pending.codeHash)) {
        pending.attempts = (pending.attempts || 0) + 1;
        await s.setJSON(`pending-reset:${mail}`, pending);
        return { statusCode: 400, body: JSON.stringify({ error: 'Невірний код' }) };
      }

      const user = await s.get(`user:${pending.username}`, { type: 'json' }).catch(() => null);
      if (!user) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Користувача не знайдено' }) };
      }
      // Код діє, лише поки ця пошта все ще належить цьому акаунту (email могли змінити після запиту коду).
      const stillOwned = await s.get(`email:${mail}`, { type: 'json' }).catch(() => null);
      if (!stillOwned || String(stillOwned.username).toLowerCase() !== String(pending.username).toLowerCase() || String(user.email || '').toLowerCase() !== mail) {
        await s.delete(`pending-reset:${mail}`).catch(() => {});
        return { statusCode: 400, body: JSON.stringify({ error: 'Запит не знайдено або прострочено, запроси код ще раз' }) };
      }
      const weakName = weakPassword(newPassword, pending.username, mail);
      if (weakName) return { statusCode: 400, body: JSON.stringify({ error: weakName }) };
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPassword(newPassword, salt);
      user.salt = salt;
      user.hash = hash;
      user.passwordChangedAt = Date.now();
    user.trustedDeviceIds = [];
      await s.setJSON(`user:${pending.username}`, user);
      await recordActivity(s, user.userId, 'password-reset-completed', { ip: getClientIp(event), email: mail });
      await s.delete(`pending-reset:${mail}`).catch(() => {});

      // A password reset means any device/session using the old password
      // should be signed out.
      await deleteAllSessionsForUser(s, user.userId);

      return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true }) };
    }

    return { statusCode: 400, body: JSON.stringify({ error: 'Невідома дія' }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: 'Внутрішня помилка сервера' }) };
  }
};
