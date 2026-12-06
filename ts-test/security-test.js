// Static security checks. Run: npm run security:test
// No network or secrets needed. Fails (exit 1) if a guard that must exist is missing.
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const root = path.resolve(__dirname, '..');
let pass = 0, fail = 0, warn = 0;
const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log(`PASS ${name}${detail ? ' - ' + detail : ''}`); } else { fail++; console.error(`FAIL ${name}${detail ? ' - ' + detail : ''}`); } };
const note = (name, detail) => { warn++; console.warn(`WARN ${name} - ${detail}`); };
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));

// 1. Required files + every function parses
for (const rel of ['index.html', 'admin.html', 'sw.js', 'manifest.json', 'netlify.toml', 'netlify/functions/admin.js', 'netlify/functions/auth.js', 'netlify/functions/lib/session.js', 'netlify/functions/lib/security.js']) ok(`file:${rel}`, exists(rel));
for (const rel of ['icon-192.png', 'icon-512.png']) if (!exists(rel)) note(`file:${rel}`, 'missing (PWA icon)');
const fnDir = path.join(root, 'netlify/functions');
const jsFiles = [...fs.readdirSync(fnDir).filter(f => f.endsWith('.js')).map(f => path.join(fnDir, f)), ...fs.readdirSync(path.join(fnDir, 'lib')).filter(f => f.endsWith('.js')).map(f => path.join(fnDir, 'lib', f))];
for (const f of jsFiles) ok(`syntax:${path.relative(root, f)}`, cp.spawnSync(process.execPath, ['--check', f]).status === 0);

// 2. Admin authorization gate must come BEFORE every admin-only action
const admin = read('netlify/functions/admin.js');
const gate = admin.indexOf('await requireAdmin(event, s, { stepUp:');
ok('admin:gate-present', gate > 0);
for (const a of ['list-users', 'ban-user', 'delete-user', 'set-role', 'update-email', 'storage-delete-orphans', 'ai-set-config', 'ip-ban', 'audit-log', 'security-check']) {
  const i = admin.indexOf(`action === '${a}'`);
  ok(`admin:${a}-after-gate`, i > gate && gate > 0);
}
const crit = (admin.match(/criticalActions = new Set\(\[([^\]]*)\]/) || [, ''])[1];
for (const a of ['ban-user', 'delete-user', 'set-role', 'update-email', 'revoke-all-sessions', 'ip-ban', 'clear-account-history']) ok(`admin:step-up:${a}`, crit.includes(`'${a}'`));
ok('admin:no-separate-admin-password', !/setup-admin-password|admin-password-recovery/.test(admin));
ok('admin:reauth-rate-limited', /admin-reauth:[^`]*`,\s*5/.test(admin));
ok('admin:timing-safe-compare', admin.includes('timingSafeEqual'));

// 3. Browser hardening
const toml = read('netlify.toml');
ok('csp:present', toml.includes('Content-Security-Policy'));
ok('csp:no-unsafe-eval', !/unsafe-eval/.test(toml));
ok('csp:object-none', /object-src 'none'/.test(toml));
ok('csp:frame-ancestors', /frame-ancestors 'self'/.test(toml));
ok('headers:nosniff', toml.includes('nosniff'));
ok('headers:referrer-policy', toml.includes('Referrer-Policy'));
const session = read('netlify/functions/lib/session.js') + read('netlify/functions/auth.js');
ok('cookie:httponly', /HttpOnly/i.test(session));
ok('cookie:samesite', /SameSite/i.test(session));

// 4. Client code: no eval, no unsafe inline handler interpolation in the admin panel
const jsDir = path.join(root, 'js');
const clientJsFiles = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).map(f => `js/${f}`);
for (const rel of ['index.html', 'admin.html', ...clientJsFiles]) {
  const t = read(rel);
  ok(`${rel}:no-eval`, !/\beval\(|new Function\(/.test(t));
}
const adminHtml = read('admin.html');
const bad = [];
for (const m of adminHtml.matchAll(/onclick=(['"])[^'"]*\$\{([^}]*)\}[^'"]*\1/g)) {
  const expr = m[2].trim();
  if (!(/^CB\.length-1$/.test(expr) || /^i$/.test(expr))) bad.push(m[0].slice(0, 80));
}
ok('admin.html:safe-onclick', bad.length === 0, bad.join(' | '));
ok('admin.html:uses-esc', /function esc\(/.test(adminHtml));

// 5. Abuse limits on public endpoints
for (const f of ['auth.js', 'register.js', 'reset.js']) ok(`ratelimit:${f}`, /rateLimit|protectCodeAttempt/.test(read(`netlify/functions/${f}`)));

// 6. Server-side input sanitizing for synced data
const save = read('netlify/functions/save-schedule.js');
for (const fn of ['safeCfg', 'safeBento', 'safeStudy']) ok(`save-schedule:${fn}`, save.includes(`function ${fn}`));

// 6b. Data-loss protection (v1.7): sync test + guards present
const sync = cp.spawnSync(process.execPath, [path.join(__dirname, 'sync-test.js')], { encoding: 'utf8' });
ok('sync-test:passes', sync.status === 0, sync.status === 0 ? '' : (sync.stdout + sync.stderr).split('\n').filter(l => /FAIL/.test(l)).join(' | '));
const syncCore = cp.spawnSync(process.execPath, [path.join(__dirname, 'sync-core-test.js')], { encoding: 'utf8' });
ok('sync-core-test:passes', syncCore.status === 0, syncCore.status === 0 ? '' : (syncCore.stdout + syncCore.stderr).split('\n').filter(l => /FAIL/.test(l)).join(' | '));
ok('server:restore-schedule', exists('netlify/functions/restore-schedule.js'));
ok('server:schedule-shape-preserved', /for\(let d=0;d<7;d\+\+\)/.test(save));
// The app is split into css/ and js/: look in index.html and every js/*.js, not only the HTML.
const html = read('index.html');
const clientCode = [html, ...clientJsFiles.map(read)].join('\n');
ok('client:empty-server-guard', clientCode.includes("'server-empty'"));
ok('client:snapshots', clientCode.includes('snapshotLocal'));
ok('client:first-pull-before-push', clientCode.includes('firstPulled'));

// 6c. Split layout: every local <script src>/<link href> exists and is precached by the service worker
const sw = read('sw.js');
const localRefs = [...html.matchAll(/<(?:script|link)[^>]*\b(?:src|href)=["']\/?((?:js|css)\/[^"']+)["']/gi)].map(m => '/' + m[1]);
// Opened straight from a file manager (file:// or content://) an absolute /js/... path does not resolve: keep them relative.
ok('index.html:relative-asset-paths', !/(?:src|href)="\/(?:js|css)\//.test(html));
for (const ref of localRefs) {
  ok(`asset:${ref}:exists`, exists(ref.slice(1)));
  ok(`asset:${ref}:in-sw-precache`, sw.includes(`'${ref}'`));
}

// 6d. V6 security fixes (TODO-V6 п.1)
{
  const adm = read('netlify/functions/admin.js');
  const ls = adm.slice(adm.indexOf("action === 'list-sessions'"), adm.indexOf("action === 'revoke-session'"));
  ok('v6:list-sessions-checks-canManageTarget', /canManageTarget\(admin, user\)/.test(ls));
  const ue = adm.slice(adm.indexOf("action === 'update-email'"), adm.indexOf("action === 'confirm-admin-email'"));
  ok('v6:update-email-not-verified-before-code', !/emailVerified\s*=\s*true/.test(ue) && !/user\.email\s*=\s*rawEmail/.test(ue));
  ok('v6:update-email-keeps-old-index-until-code', !/s\.delete\(`email:\$\{user\.email\}`\)/.test(ue.slice(ue.indexOf('const code'))));
  const ce = adm.slice(adm.indexOf("action === 'confirm-admin-email'"), adm.indexOf("action === 'account-details'"));
  ok('v6:confirm-email-applies-change', /user\.emailVerified = true/.test(ce) && /email:\$\{pending\.email\}/.test(ce));
  const au = read('netlify/functions/auth.js');
  ok('v6:login-lock-keyed-by-login-and-ip', /attemptsKey = `login-attempts:\$\{uname\}:\$\{/.test(au));
  const ai = read('netlify/functions/ai-chat.js');
  ok('v6:ai-confirm-token-required', /confirmId/.test(ai) && /ai-confirm:\$\{sess\.userId\}/.test(ai));
  ok('v6:ai-confirm-one-time', ai.indexOf("await s.delete(ckey)") > 0 && ai.indexOf("await s.delete(ckey)") < ai.indexOf("atomicUpdateJSON(`schedule-data"));
  ok('v6:ai-confirm-ignores-client-args', !/const \{ tool, args \} = body\.confirmedAction/.test(ai));
  const ss = read('netlify/functions/lib/session.js');
  ok('v6:session-list-no-blind-overwrite', !/s\.setJSON\(`user-sessions:\$\{userId\}`\s*,\s*(validKeys|next)/.test(ss));
  // @netlify/blobs не потрібен для isPrivateIp: підставляємо заглушку, щоб тест працював без npm install.
  const Module = require('module'); const origLoad = Module._load;
  Module._load = function (req, ...rest) { return req === '@netlify/blobs' ? { getStore() { throw new Error('stub'); } } : origLoad.call(this, req, ...rest); };
  let core = {};
  try { core = require(path.join(root, 'netlify/functions/lib/ai-core.js')); } finally { Module._load = origLoad; }
  if (typeof core.isPrivateIp === "function") {
    for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.1', '172.16.0.1', '198.18.0.1', '::1', 'fe80::1', 'feb0::1', 'fd00::1', '::ffff:127.0.0.1']) ok(`ssrf:private:${ip}`, core.isPrivateIp(ip) === true);
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) ok(`ssrf:public:${ip}`, core.isPrivateIp(ip) === false);
  } else note('ssrf:isPrivateIp', 'not exported via _test');
}

// 6e. V6 security fixes, second pass
{
  const ae = read('netlify/functions/account-email.js');
  ok('v6b:email-claim-atomic', /atomicUpdateJSON\(`email:\$\{pending\.email\}`/.test(ae));
  ok('v6b:email-old-index-only-if-owned', /oldIdx[\s\S]{0,160}=== me/.test(ae));
  ok('v6b:email-verify-ip-less-limit', /email-change-verify-user/.test(ae));
  const rg = read('netlify/functions/register.js');
  ok('v6b:register-user-onlyIfNew', /user:\$\{pending\.username\}`, userRecord, \{ onlyIfNew: true \}/.test(rg));
  ok('v6b:register-pending-after-limits', rg.indexOf('pending-reg:${mail}`, {') > rg.indexOf("rateLimit(s, `email-send-ip"));
  ok('v6b:register-ip-less-limit', /register-verify-any/.test(rg));
  const rs = read('netlify/functions/reset.js');
  ok('v6b:reset-pending-after-limits', rs.indexOf('pending-reset:${mail}`, {') > rs.indexOf("rateLimit(s, `email-send-ip"));
  ok('v6b:reset-checks-email-still-owned', /stillOwned/.test(rs));
  ok('v6b:reset-ip-less-limit', /password-reset-verify-any/.test(rs));
  ok('v6b:login-code-ip-less-limit', /login-code-any/.test(read('netlify/functions/verify-login.js')));
  const ad = read('netlify/functions/admin.js');
  ok('v6b:ip-ban-not-self', /getClientIp\(event\)\) return json\(400/.test(ad));
  ok('v6b:ai-set-user-checks-rights', /ai-set-user[\s\S]{0,400}canManageTarget/.test(ad));
}

// 6f. V6 consistency checks
{
  const idx = read('index.html');
  const ids = [...idx.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
  ok('v6c:index-no-duplicate-ids', dup.length === 0, dup.join(','));
}

// 6g. same-origin: Deploy Preview / свій домен
{
  const Module = require('module'); const origLoad = Module._load;
  Module._load = function (req, ...rest) { return req === '@netlify/blobs' ? { getStore() { throw new Error('stub'); } } : origLoad.call(this, req, ...rest); };
  let sec = {};
  try { sec = require(path.join(root, 'netlify/functions/lib/security.js')); } finally { Module._load = origLoad; }
  const saved = { URL: process.env.URL, P: process.env.DEPLOY_PRIME_URL };
  process.env.URL = 'https://ts-daily.netlify.app'; delete process.env.DEPLOY_PRIME_URL;
  const req = (origin, host) => ({ headers: { origin, host } });
  ok('origin:preview-same-host-allowed', sec.isSameOriginRequest(req('https://deploy-preview-1--ts-daily.netlify.app', 'deploy-preview-1--ts-daily.netlify.app')) === true);
  ok('origin:custom-domain-allowed', sec.isSameOriginRequest(req('https://rozklad.example.com', 'rozklad.example.com')) === true);
  ok('origin:main-url-allowed', sec.isSameOriginRequest(req('https://ts-daily.netlify.app', 'ts-daily.netlify.app')) === true);
  ok('origin:foreign-site-blocked', sec.isSameOriginRequest(req('https://evil.example.com', 'ts-daily.netlify.app')) === false);
  ok('origin:suffix-trick-blocked', sec.isSameOriginRequest(req('https://ts-daily.netlify.app.evil.com', 'ts-daily.netlify.app')) === false);
  ok('origin:no-origin-allowed', sec.isSameOriginRequest({ headers: { host: 'ts-daily.netlify.app' } }) === true);
  if (saved.URL === undefined) delete process.env.URL; else process.env.URL = saved.URL;
  if (saved.P !== undefined) process.env.DEPLOY_PRIME_URL = saved.P;
}

// 7. Info
const sched = (toml.match(/schedule\s*=/g) || []).length;
console.log(`INFO scheduled functions: ${sched}`);
console.log(`\n${pass} passed, ${fail} failed, ${warn} warnings`);
process.exit(fail ? 1 : 0);
