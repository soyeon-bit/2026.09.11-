/* 엽전 쓰고 열기 (서버에서 차감) — 리포트 1닢, 커플 궁합·재회운 2닢
 * 열람 기록에는 이름·생년월일을 남기지 않고 되돌릴 수 없는 열쇠(pHash)만 남겨요. */
const { db, redis, COST, kday, pHash, viewUntil, readSession, body, json } = require('./_lib/core');
const { cleanProfile, profileKey } = require('./_lib/engine');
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
  const key = pHash(k.raw), cost = COST[k.info.kind];
  const had = await isOpen(uid, key);
  if (had) return json(res, 200, { ok: true, already: true, until: viewUntil(had.at) });
  if (!(await db.setnx(`ul:${uid}:${key}`, 1))) return json(res, 409, { error: 'busy' });
  try {
    const left = Number(await redis(['INCRBY', 'coins:' + uid, -cost]));
    if (left < 0) { await redis(['INCRBY', 'coins:' + uid, cost]); return json(res, 402, { error: 'coins', coins: left + cost }); }
    const at = Date.now();
    await db.hset('unlocked:' + uid, key, { ...k.info, at });
    const label = k.info.kind === 'report' ? '상세 리포트 열기' : k.info.mode === 'broke' ? '재회운 열기' : '커플 궁합 열기';
    await db.push('orders:' + uid, { kind: 'use', name: label, n: -cost, price: 0, at });
    const menu = k.info.kind === 'report' ? 'report' : k.info.mode === 'broke' ? 'reunion' : 'couple';
    await redis(['INCRBY', 'stat:menu:' + menu, 1]); await redis(['INCRBY', `stat:menu:${kday().slice(0, 7)}:${menu}`, 1]);
    json(res, 200, { ok: true, coins: left, until: viewUntil(at) });
  } finally { await db.del(`ul:${uid}:${key}`); }
}
module.exports = handler;
module.exports.keyOf = keyOf;
module.exports.isOpen = isOpen;
