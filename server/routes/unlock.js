/* 무료 이용권으로 열기 (내 사주 전체 풀이 1회) — 유료 결제는 pay/order → pay/approve 에서 열려요
 * 열람 기록에는 이름·생년월일을 남기지 않고 되돌릴 수 없는 열쇠(pHash)만 남겨요. */
const { db, redis, kday, itemOf, pHash, viewUntil, readSession, body, json } = require('../lib/core');
const { cleanProfile, profileKey } = require('../lib/engine');
function keyOf(b) {
  if (b.kind === 'report') { const p = cleanProfile(b.p); return p && { raw: 'r:' + profileKey(p), info: { kind: 'report' } }; }
  if (b.kind === 'couple') {
    const a = cleanProfile(b.a), c = cleanProfile(b.b); if (!a || !c) return null;
    const mode = String(b.mode || 'dating').replace(/[^a-z]/g, '').slice(0, 10);
    return { raw: `c:${mode}:${profileKey(a)}|${profileKey(c)}`, info: { kind: 'couple', mode } };
  }
  return null;
}
async function isOpen(uid, key) {
  const r = uid && await db.hget('unlocked:' + uid, key);
  if (!r) return null;
  if (viewUntil(r.at) < Date.now()) { await db.hdel('unlocked:' + uid, key); return null; } // 열람 기간 끝 → 파기
  return r;
}
async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!uid) return json(res, 401, { error: 'login' });
  const k = keyOf(await body(req)); if (!k) return json(res, 400, { error: 'profile' });
  const item = itemOf(k.info.kind, k.info.mode);
  if (item !== 'report') return json(res, 400, { error: 'ticket-item', message: '무료 이용권은 내 사주 전체 풀이에만 쓸 수 있네' });
  const key = pHash(k.raw);
  const had = await isOpen(uid, key);
  if (had) return json(res, 200, { ok: true, already: true, until: viewUntil(had.at) });
  if (!(await db.setnx(`ul:${uid}:${key}`, 1))) return json(res, 409, { error: 'busy' });
  try {
    const left = Number(await redis(['INCRBY', 'tickets:' + uid, -1]));
    if (left < 0) { await redis(['INCRBY', 'tickets:' + uid, 1]); return json(res, 402, { error: 'ticket', tickets: 0 }); }
    const at = Date.now();
    await db.hset('unlocked:' + uid, key, { ...k.info, at, ticket: true });
    await db.push('orders:' + uid, { kind: 'ticket', name: '내 사주 전체 풀이 (무료 이용권)', price: 0, at });
    await redis(['INCRBY', 'stat:menu:ticket', 1]); await redis(['INCRBY', `stat:menu:${kday().slice(0, 7)}:ticket`, 1]);
    json(res, 200, { ok: true, tickets: left, until: viewUntil(at) });
  } finally { await db.del(`ul:${uid}:${key}`); }
}
module.exports = handler;
module.exports.keyOf = keyOf;
module.exports.isOpen = isOpen;
