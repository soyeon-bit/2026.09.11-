/* 회원가입 선물: 가입 후 친구에게 공유하면 무료 이용권 1장 (2027년 1월까지, 계정당 한 번)
 * 이용권 1장 = 내 사주 전체 풀이 1회 */
const { db, redis, GIFT, now, readSession, json } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!uid) return json(res, 401, { error: 'login' });
  if (now() > GIFT.until || GIFT.share <= 0) return json(res, 200, { ok: false, reason: 'closed' });
  if (!(await db.setnx('gift:share:' + uid, Date.now()))) return json(res, 200, { ok: false, reason: 'done' });
  const u = await db.get('user:' + uid); await db.set('user:' + uid, { ...u, sharedGift: Date.now() });
  const tickets = await redis(['INCRBY', 'tickets:' + uid, GIFT.share]);
  await db.push('orders:' + uid, { kind: 'gift', name: `공유 선물 · 무료 이용권 ${GIFT.share}장`, price: 0, at: Date.now() });
  json(res, 200, { ok: true, n: GIFT.share, tickets: Number(tickets) });
};
