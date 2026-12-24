/* 관리자 엽전 지급: 오류 보상 등 (회원번호 + 닢 수 + 사유) */
const { db, redis, adminOk, readSession, body, json } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!adminOk(req, uid)) return json(res, 403, { error: 'admin' });
  const { to, n, reason } = await body(req);
  const k = Math.trunc(Number(n));
  if (!to || !(await db.get('user:' + to))) return json(res, 400, { error: '그런 회원이 없네' });
  if (!k || Math.abs(k) > 100) return json(res, 400, { error: '1~100닢만 줄 수 있네' });
  const coins = await redis(['INCRBY', 'coins:' + to, k]);
  await db.push('orders:' + to, { kind: 'gift', name: '보상 지급' + (reason ? ` (${String(reason).slice(0, 40)})` : ''), n: k, price: 0, at: Date.now() });
  json(res, 200, { ok: true, coins: Number(coins) });
};
