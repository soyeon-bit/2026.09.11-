/* 관리자 환불: 카카오페이 결제 취소(전액) + 그 결제로 열린 풀이 닫기 */
const { db, redis, kday, kakaopay, notifyOwner, PAY_KEEP_DAYS, adminOk, readSession, body, json, MOCK } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!adminOk(req, uid)) return json(res, 403, { error: 'admin' });
  const { orderId, reason } = await body(req);
  const o = orderId && await db.get('order:' + orderId);
  if (!o || o.status !== 'paid') return json(res, 400, { error: o ? '이미 환불했거나 결제되지 않은 주문일세' : '주문을 찾을 수 없네' });
  if (!(await db.setnx('rlock:' + orderId, 1))) return json(res, 409, { error: '처리 중일세' });
  let cancel = null;
  if (!MOCK) {
    try { cancel = await kakaopay('cancel', { tid: o.tid, cancel_amount: o.amount, cancel_tax_free_amount: 0, payload: String(reason || '고객 요청').slice(0, 200) }); }
    catch (e) { await db.del('rlock:' + orderId); return json(res, 400, { error: '카카오페이 취소 실패: ' + e.message }); }
    if (cancel.status && cancel.status !== 'CANCEL_PAYMENT') { await db.del('rlock:' + orderId); return json(res, 400, { error: '카카오페이 취소 상태: ' + cancel.status }); }
  }
  const h = await db.hget('unlocked:' + o.uid, o.key);
  if (h && h.orderId === orderId) await db.hdel('unlocked:' + o.uid, o.key);
  await db.set('order:' + orderId, { ...o, status: 'refunded', refundedAt: Date.now(), reason: reason || '' }, PAY_KEEP_DAYS * 86400);
  await redis(['INCRBY', 'stat:refund:' + kday(), o.amount]);
  await db.push('orders:' + o.uid, { kind: 'refund', name: o.name + ' 환불', price: -o.amount, orderId, at: Date.now() });
  await notifyOwner(`↩️ [사주한잔] ${o.amount.toLocaleString('ko-KR')}원 환불 · ${o.name}`, `환불을 처리했어요 (카카오페이 결제 취소).\n\n주문번호: ${orderId}\n회원번호: ${o.uid}\n금액: ${o.amount.toLocaleString('ko-KR')}원\n그 결제로 열린 풀이는 닫았어요.\n사유: ${reason || ''}`);
  json(res, 200, { ok: true, closed: !!h });
};
