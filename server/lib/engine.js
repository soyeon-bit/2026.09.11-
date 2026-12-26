/* 서버에서 사주 엔진(js/lunar.js + js/saju.js 전체)을 불러와 1닢 리포트를 만들어요 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let S = null;
function saju() {
  if (S) return S;
  const root = path.join(__dirname, '..', '..');
  const ctx = { console, Date, Math, JSON };
  ctx.globalThis = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/lunar.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/saju.js'), 'utf8'), ctx);
  S = ctx.Saju; return S;
}
function ilju(i) {
  const f = path.join(__dirname, '..', '..', 'data', 'ilju', `${Number(i)}.json`);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
function iljuIndex(r) {
  const s = r.pillars[1].stem.idx, b = r.pillars[1].branch.idx;
  let i = 0; while (i < 60 && !(i % 10 === s && i % 12 === b)) i++;
  return i;
}
/* 입력값 검사 */
function cleanProfile(p) {
  if (!p || typeof p !== 'object') return null;
  const y = +p.y, m = +p.m, d = +p.d;
  if (!(y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const hour = p.hour === '' || p.hour == null ? null : +p.hour;
  if (hour !== null && !(hour >= 0 && hour <= 23)) return null;
  return { name: String(p.name || '').slice(0, 20), gender: p.gender === 'M' ? 'M' : 'F', calendar: ['solar', 'lunar', 'leap'].includes(p.calendar) ? p.calendar : 'solar', y, m, d, hour, minute: +p.minute || 0, love: ['single', 'dating', 'married'].includes(p.love) ? p.love : '' };
}
/* 같은 사람인지 확인하는 열쇠 (생년월일시·성별·달력) */
function profileKey(p) { return [p.calendar, p.y, p.m, p.d, p.hour == null ? '' : p.hour, p.hour == null ? 0 : p.minute, p.gender].join('-'); }
module.exports = { saju, ilju, iljuIndex, cleanProfile, profileKey };
