/* 결제 주문 만들기: 금액은 서버 가격표로 정해요 */
const crypto = require('crypto');
const { db, packsNow, readSession, body, json } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!uid) return json(res, 401, { error: 'login' });
  const { n } = await body(req);
  const pack = packsNow().find(p => p.n === Number(n)); if (!pack) return json(res, 400, { error: 'pack' });
  const orderId = 'sh' + Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
  await db.set('order:' + orderId, { uid, n: pack.n, amount: pack.price, name: pack.name + (pack.event ? ` (${pack.event})` : ''), status: 'ready', at: Date.now() }, 2 * 86400); // 결제 안 한 주문은 이틀 뒤 사라져요
  json(res, 200, { orderId, amount: pack.price, orderName: `사주한잔 엽전 ${pack.n}닢 (${pack.name})`, customerKey: 'c_' + uid });
};
