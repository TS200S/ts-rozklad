// Multi-device sync test. Runs the REAL sync-client.js (in a sandbox per device) against the REAL
// save-schedule / load-schedule handlers on an in-memory store, then hammers it with random operations.
// Run: node ts-test/sync-core-test.js   (no network, no secrets)
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
const fnDir = path.join(root, 'netlify/functions');

const mem = new Map();
const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const fakeStore = { get: async (k) => (mem.has(k) ? clone(mem.get(k)) : null), setJSON: async (k, v) => { mem.set(k, clone(v)); } };
const stub = (rel, exports) => { const p = require.resolve(path.join(fnDir, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports }; };
stub('lib/store.js', { store: () => fakeStore, atomicUpdateJSON: async (key, initial, updater) => { const cur = mem.has(key) ? clone(mem.get(key)) : null; const next = await updater(cur === null ? clone(initial) : cur); mem.set(key, clone(next)); return { value: clone(next) }; } });
stub('lib/session.js', { validateSession: async () => ({ userId: 'u1', banned: false }), extractToken: () => 'tok' });
stub('lib/security.js', { enforceIpBan: async () => null, isSameOriginRequest: () => true });
const saveH = require(path.join(fnDir, 'save-schedule.js')).handler;
const loadH = require(path.join(fnDir, 'load-schedule.js')).handler;
const Core = require(path.join(root, 'js/sync-core.js'));
const coreSrc = fs.readFileSync(path.join(root, 'js/sync-core.js'), 'utf8');
const clientSrc = fs.readFileSync(path.join(root, 'js/sync-client.js'), 'utf8');

let fail = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); if (!cond) fail++; };

// ---- a "device": its own localStorage + app globals, running the real client code
function makeDevice(name, opts = {}) {
  const ls = new Map(); ls.set('ts_authed', '1');
  if (opts.ls) Object.entries(opts.ls).forEach(([k, v]) => ls.set(k, v));
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, Promise, JSON, Date: opts.clockOffset ? class extends Date { static now() { return Date.now.call(Date) + opts.clockOffset; } } : Date });
  if (opts.clockOffset) { const real = Date.now; ctx.Date = class extends Date { static now() { return real() + opts.clockOffset; } }; }
  ctx.window = ctx; ctx.self = ctx;
  ctx.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) };
  ctx.authHeaders = () => ({}); ctx.toast = () => {}; ctx.applyTheme = ctx.softRender = ctx.updateBellBadge = ctx.sendScheduleToSW = () => {};
  ctx.HL_DEFAULT_GOALS = { water: 8 }; ctx.snapshotLocal = () => {};
  ctx.fetch = async (url, o = {}) => {
    const r = url.includes('load-schedule') ? await loadH({ httpMethod: 'GET', headers: {} }) : await saveH({ httpMethod: 'POST', headers: {}, body: o.body });
    return { ok: r.statusCode >= 200 && r.statusCode < 300, status: r.statusCode, json: async () => JSON.parse(r.body) };
  };
  vm.runInContext(`let schedule={0:[],1:[],2:[],3:[],4:[],5:[],6:[]},subjects=[],notes=[],oneOffLessons=[],satRotation={},healthJournal={},healthGoals={water:8},study={abs:[],pts:[],tg:{},rm:{}},cfg={theme:'blue'},lastSyncedTs=Number(localStorage.getItem('ts_sync_ts')||0),applyingRemote=false;`, ctx);
  vm.runInContext(coreSrc, ctx); vm.runInContext(clientSrc, ctx);
  const dev = {
    name, ctx, ls,
    run: (code) => vm.runInContext(code, ctx),
    push: () => ctx.queueServerSync(true),
    pull: (force) => ctx.pullFromServer(force),
    state: () => JSON.parse(vm.runInContext('JSON.stringify({schedule,subjects,notes,oneOffLessons,satRotation,healthJournal,healthGoals,study,cfg})', ctx)),
    ids: () => { const it = Core.extract(dev.state()); const o = {}; Core.COLLS.forEach((c) => { o[c] = Object.keys(it[c]).sort(); }); return o; },
  };
  return dev;
}
const server = () => mem.get('schedule-data:u1');
const serverIds = () => { const it = Core.extract(Core.recordToState(server())); const o = {}; Core.COLLS.forEach((c) => { o[c] = Object.keys(it[c]).sort(); }); return o; };
const reset = () => mem.clear();
const sameIds = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const mkSub = (id, name = 'S' + id) => `subjects.push({id:'${id}',name:'${name}',teacher:'',room:'',link:'',gclass:'',color:'#2563eb'})`;
const mkSlot = (id, day, time = '09:00') => `schedule[${day}].push({id:'${id}',subjId:'x',time:'${time}',duration:45,type:'lecture'})`;
const mkNote = (id) => `notes.push({id:'${id}',text:'note ${id}',done:false,createdAt:1})`;

(async () => {
  // ---------- 1. basic two-device flow
  reset();
  const A = makeDevice('A'), B = makeDevice('B');
  A.run(mkSub('s1') + ';' + mkSlot('l1', 0) + ';' + mkNote('n1')); await A.push();
  ok('basic:server-has-A-data', serverIds().sub.includes('s1') && serverIds().slot.includes('l1') && serverIds().note.includes('n1'));
  await B.pull(true);
  ok('basic:B-got-A-data', B.ids().sub.includes('s1') && B.ids().slot.includes('l1'));
  B.run(mkNote('n2') + ';subjects.splice(0,1)'); await B.push();        // B adds a note and deletes subject s1
  await A.pull();
  ok('basic:A-sees-B-note', A.ids().note.includes('n2'));
  ok('basic:A-sees-B-delete', !A.ids().sub.includes('s1'));
  ok('basic:lessons-intact', A.ids().slot.includes('l1') && serverIds().slot.includes('l1'));

  // ---------- 2. the v1.6 disaster: a fresh/empty device must never wipe the server
  const C = makeDevice('C');                                             // brand new, empty
  await C.push();                                                        // pulls first, has nothing to send
  ok('empty-device:server-untouched', serverIds().slot.includes('l1') && serverIds().note.length === 2);
  ok('empty-device:got-data', C.ids().note.length === 2);

  // ---------- 3. upgrade: old device with local data and a timestamp but NO base must not overwrite newer server data
  reset();
  const S = makeDevice('S'); S.run(mkSub('s1', 'Server') + ';' + mkSlot('l1', 1, '10:00')); await S.push();
  const U = makeDevice('U', { ls: { ts_sync_ts: '5' } });                // thinks it synced once, no base
  U.run(mkSub('s1', 'STALE LOCAL NAME') + ';' + mkSub('s9', 'Only local') + ';' + mkSlot('l1', 1, '08:00') + ';' + mkSlot('l9', 2));
  await U.push();
  const sv = Core.recordToState(server());
  ok('upgrade:server-wins-on-conflict', sv.subjects.find((x) => x.id === 's1').name === 'Server');
  ok('upgrade:local-only-items-kept', sv.subjects.some((x) => x.id === 's9') && serverIds().slot.includes('l9'));
  ok('upgrade:server-slot-kept', sv.schedule[1].find((x) => x.id === 'l1').time === '10:00');

  // ---------- 4. the server loses everything (old bug / manual): a device that still has data restores it
  const before = serverIds();
  mem.set('schedule-data:u1', { schedule: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }, subjects: [], notes: [], oneOffLessons: [], updatedAt: Date.now() + 10 });
  await S.pull(true);
  ok('server-wipe:device-keeps-data', S.ids().slot.length >= 1);
  await S.push();
  ok('server-wipe:restored-on-server', serverIds().slot.includes('l1') && serverIds().sub.includes('s1'));

  // ---------- 5. another source (AI tool) changes the record: next push merges it in, nothing is overwritten
  reset(); const P = makeDevice('P'); P.run(mkNote('n1')); await P.push();
  const rec = clone(server()); rec.notes.push({ id: 'ai1', text: 'made by AI', done: false, createdAt: 2 }); rec.updatedAt = Date.now() + 5; mem.set('schedule-data:u1', rec);
  P.run(mkNote('n2')); await P.push();
  ok('ai-change:kept', serverIds().note.sort().join() === 'ai1,n1,n2');
  ok('ai-change:client-merged', P.ids().note.sort().join() === 'ai1,n1,n2');

  // ---------- 6. edit vs delete: the later action wins
  reset(); const E1 = makeDevice('E1'), E2 = makeDevice('E2');
  E1.run(mkNote('x')); await E1.push(); await E2.pull(true);
  E2.run("notes.splice(0,1)"); await new Promise((r) => setTimeout(r, 5)); await E2.push();           // delete first
  await new Promise((r) => setTimeout(r, 5)); E1.run("notes[0].text='edited later'"); await E1.push();  // edit after the delete
  ok('edit-vs-delete:later-edit-wins', serverIds().note.includes('x') && Core.recordToState(server()).notes[0].text === 'edited later');

  // ---------- 7. a clock running 1 hour ahead cannot freeze an item forever
  reset(); const K = makeDevice('K', { clockOffset: 3600e3 }), L = makeDevice('L');
  K.run(mkNote('k1')); await K.push(); await L.pull(true);
  L.run("notes[0].text='L edit'"); await L.push();
  const u = server().sync.u.note.k1;
  ok('clock-skew:clamped', u <= Date.now() + 5 * 60 * 1000 + 50, `u-now=${Math.round((u - Date.now()) / 1000)}s`);

  // ---------- 8. nothing changed -> no request
  let reqs = 0; const Q = makeDevice('Q'); const f0 = Q.ctx.fetch; Q.ctx.fetch = async (...a) => { reqs++; return f0(...a); };
  Q.run(mkNote('q1')); await Q.push(); const r1 = reqs; await Q.push(); await Q.push();
  ok('idle:no-extra-requests', reqs === r1, `requests=${reqs}`);

  // ---------- 9. randomized hammering: 2 devices, 300 random ops + random syncs, then converge
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  for (let round = 0; round < 6; round++) {
    reset(); const D = [makeDevice('D0'), makeDevice('D1')];
    const alive = new Map(), gone = new Set(); let n = 0;                // alive: id -> owner device index
    for (let step = 0; step < 300; step++) {
      const di = Math.floor(rnd() * 2), d = D[di]; const op = rnd();
      const mine = [...alive.entries()].filter(([, o]) => o === di).map(([k]) => k);
      if (op < 0.30) {                                                    // add a note / subject / slot (unique id, owned by this device)
        const id = 'i' + (n++), kind = pick(['n', 's', 'l']);
        d.run(kind === 'n' ? mkNote(id) : kind === 's' ? mkSub(id) : mkSlot(id, Math.floor(rnd() * 7), pick(['08:30', '10:00', '12:00'])));
        alive.set(id, di);
      } else if (op < 0.42 && mine.length) {                              // delete one of my own items
        const id = pick(mine);
        d.run(`notes=notes.filter(x=>x.id!=='${id}');subjects=subjects.filter(x=>x.id!=='${id}');for(const k in schedule)schedule[k]=schedule[k].filter(x=>x.id!=='${id}')`);
        alive.delete(id); gone.add(id);
      } else if (op < 0.52 && mine.length) {                              // edit one of my own items
        const id = pick(mine);
        d.run(`notes.forEach(x=>{if(x.id==='${id}')x.text='e'+${step}});subjects.forEach(x=>{if(x.id==='${id}')x.name='e'+${step}});for(const k in schedule)schedule[k].forEach(x=>{if(x.id==='${id}')x.duration=50})`);
      } else if (op < 0.60) { d.run(`healthJournal['2026-12-${String(1 + Math.floor(rnd() * 20)).padStart(2, '0')}']={water:${Math.floor(rnd() * 9)}}`); }
      else if (op < 0.66) { d.run(`cfg.theme='${pick(['blue', 'green', 'cozy', 'white'])}'`); }
      else if (op < 0.84) await d.push();
      else if (op < 0.96) await d.pull(rnd() < 0.5);
      else { await d.push(); await d.pull(true); }
    }
    for (let i = 0; i < 3; i++) for (const d of D) { await d.push(); await d.pull(true); }       // converge
    const sIds = serverIds(), flat = (o) => new Set([].concat(...Object.values(o)));
    const onServer = flat(sIds);
    const lost = [...alive.keys()].filter((id) => !onServer.has(id));
    const zombies = [...gone].filter((id) => onServer.has(id));
    const idsA = JSON.stringify(D[0].ids()), idsB = JSON.stringify(D[1].ids());
    ok(`random#${round}:no-item-lost`, lost.length === 0, lost.slice(0, 5).join(','));
    ok(`random#${round}:no-deleted-item-back`, zombies.length === 0, zombies.slice(0, 5).join(','));
    ok(`random#${round}:devices-converged`, idsA === idsB && idsA === JSON.stringify(sIds));
    ok(`random#${round}:settings-converged`, JSON.stringify(D[0].state().cfg) === JSON.stringify(D[1].state().cfg) && JSON.stringify(D[0].state().healthJournal) === JSON.stringify(D[1].state().healthJournal));
  }

  console.log(fail ? `\n${fail} FAILED` : '\nall multi-device sync checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('FAIL harness', e); process.exit(1); });
