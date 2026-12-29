// Те саме правило, що й vacInfo() на клієнті (js/app.js).
const RE = /^\d{4}-\d{2}-\d{2}$/;
function vacationOn(semester, d) {
  const S = semester || {};
  const b = (Array.isArray(S.breaks) ? S.breaks : []).find(x => x && x.f && x.t && x.f <= d && d <= x.t);
  if (b) return { name: b.n || 'Канікули', from: b.f, to: b.t, semEnd: false };
  if (RE.test(S.holidays || '') && d >= S.holidays && !(RE.test(S.start || '') && S.start > S.holidays && d >= S.start)) {
    return { name: 'Канікули', from: S.holidays, semEnd: true };
  }
  return null;
}
module.exports = { vacationOn };
