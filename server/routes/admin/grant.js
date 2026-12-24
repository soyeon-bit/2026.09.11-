/* 관리자 무료 이용권 지급: 오류 보상 등 (회원번호 + 장 수 + 사유) */
const { db, redis, adminOk, readSession, body, json } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!adminOk(req, uid)) return json(res, 403, { error: 'admin' });
  const { to, n, reason } = await body(req);
  const k = Math.trunc(Number(n));
  if (!to || !(await db.get('user:' + to))) return json(res, 400, { error: '그런 회원이 없네' });
  if (!k || k < 1 || k > 10) return json(res, 400, { error: '1~10장만 줄 수 있네' });
  const tickets = await redis(['INCRBY', 'tickets:' + to, k]);
  await db.push('orders:' + to, { kind: 'gift', name: `무료 이용권 ${k}장 지급` + (reason ? ` (${String(reason).slice(0, 40)})` : ''), price: 0, at: Date.now() });
  json(res, 200, { ok: true, tickets: Number(tickets) });
};
