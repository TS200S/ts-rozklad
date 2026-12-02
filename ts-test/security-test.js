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
for (const rel of ['index.html', 'admin.html']) {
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
ok('server:restore-schedule', exists('netlify/functions/restore-schedule.js'));
ok('server:schedule-shape-preserved', /for\(let d=0;d<7;d\+\+\)/.test(save));
const html = read('index.html');
ok('client:empty-server-guard', html.includes('Data-loss guard'));
ok('client:snapshots', html.includes('snapshotLocal'));
ok('client:first-pull-before-push', html.includes('firstPulled'));

// 7. Info
const sched = (toml.match(/schedule\s*=/g) || []).length;
console.log(`INFO scheduled functions: ${sched}`);
console.log(`\n${pass} passed, ${fail} failed, ${warn} warnings`);
process.exit(fail ? 1 : 0);
