/* 관리자 환불: 토스 결제 취소 + 그 결제로 들어간 엽전 회수 (이미 쓴 만큼은 0닢까지만) */
const { db, redis, kday, notifyOwner, PAY_KEEP_DAYS, adminOk, readSession, body, json, MOCK } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!adminOk(req, uid)) return json(res, 403, { error: 'admin' });
  const { orderId, reason } = await body(req);
  const o = orderId && await db.get('order:' + orderId);
  if (!o || o.status !== 'paid') return json(res, 400, { error: o ? '이미 환불했거나 결제되지 않은 주문일세' : '주문을 찾을 수 없네' });
  if (!(await db.setnx('rlock:' + orderId, 1))) return json(res, 409, { error: '처리 중일세' });
  if (!MOCK) {
    const secret = process.env.TOSS_SECRET_KEY || 'test_sk_zXLkKEypNArWmo50nX3lmeaxYG5R';
    const r = await fetch(`https://api.tosspayments.com/v1/payments/${encodeURIComponent(o.paymentKey)}/cancel`, { method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(secret + ':').toString('base64'), 'Content-Type': 'application/json', 'Idempotency-Key': 'cancel-' + orderId },
      body: JSON.stringify({ cancelReason: String(reason || '고객 요청').slice(0, 200) }) });
    const d = await r.json();
    if (!r.ok) { await db.del('rlock:' + orderId); return json(res, 400, { error: d.message || '토스 환불 실패' }); }
  }
  const have = Number(await redis(['GET', 'coins:' + o.uid]) || 0), take = Math.min(have, o.n);
  if (take > 0) await redis(['INCRBY', 'coins:' + o.uid, -take]);
  await db.set('order:' + orderId, { ...o, status: 'refunded', refundedAt: Date.now(), reason: reason || '' }, PAY_KEEP_DAYS * 86400);
  await redis(['INCRBY', 'stat:refund:' + kday(), o.amount]);
  await db.push('orders:' + o.uid, { kind: 'refund', name: o.name + ' 환불', n: -take, price: -o.amount, at: Date.now() });
  await notifyOwner(`↩️ [사주한잔] ${o.amount.toLocaleString('ko-KR')}원 환불 · ${o.name}`, `환불을 처리했어요.\n\n주문번호: ${orderId}\n회원번호: ${o.uid}\n금액: ${o.amount.toLocaleString('ko-KR')}원\n회수한 엽전: ${take}닢${o.n - take ? ` (이미 쓴 ${o.n - take}닢은 회수 못 함)` : ''}\n사유: ${reason || ''}`);
  json(res, 200, { ok: true, took: take, short: o.n - take });
};
