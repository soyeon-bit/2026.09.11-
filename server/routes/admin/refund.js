/* 관리자 환불: 카카오페이 결제 취소 + 그 결제로 들어간 엽전 회수
 * - 하나도 안 썼으면 전액 취소
 * - 일부 썼으면 쓴 닢을 1닢 정가(UNIT_PRICE)로 빼고 남은 금액만 부분 취소 (카카오페이 부분취소)
 * - GET ?orderId= 로 미리 계산만 해볼 수 있어요 (환불 전 확인 창) */
const { db, redis, kday, kakaopay, notifyOwner, PAY_KEEP_DAYS, UNIT_PRICE, adminOk, readSession, body, json, MOCK } = require('../../lib/core');
async function plan(o) {
  const have = Math.max(0, Number(await redis(['GET', 'coins:' + o.uid]) || 0));
  const take = Math.min(have, o.n), used = o.n - take;
  const amount = Math.max(0, o.amount - used * UNIT_PRICE);
  return { take, used, amount, full: used === 0 };
}
module.exports = async (req, res) => {
  const uid = readSession(req); if (!adminOk(req, uid)) return json(res, 403, { error: 'admin' });
  const b = req.method === 'POST' ? await body(req) : Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const { orderId, reason } = b;
  const o = orderId && await db.get('order:' + orderId);
  if (!o || o.status !== 'paid') return json(res, 400, { error: o ? '이미 환불했거나 결제되지 않은 주문일세' : '주문을 찾을 수 없네' });
  if (req.method !== 'POST') return json(res, 200, { ok: true, ...(await plan(o)), paid: o.amount, n: o.n });
  if (!(await db.setnx('rlock:' + orderId, 1))) return json(res, 409, { error: '처리 중일세' });
  const p = await plan(o);
  if (p.amount <= 0) { await db.del('rlock:' + orderId); return json(res, 400, { error: '이미 다 쓴 묶음이라 환불할 금액이 없네' }); }
  if (!MOCK) {
    try {
      const c = await kakaopay('cancel', { tid: o.tid, cancel_amount: p.amount, cancel_tax_free_amount: 0, payload: String(reason || '고객 요청').slice(0, 200) });
      if (c.status && !['CANCEL_PAYMENT', 'PART_CANCEL_PAYMENT'].includes(c.status)) throw new Error('상태 ' + c.status);
    } catch (e) { await db.del('rlock:' + orderId); return json(res, 400, { error: '카카오페이 취소 실패: ' + e.message }); }
  }
  if (p.take > 0) await redis(['INCRBY', 'coins:' + o.uid, -p.take]);
  await db.set('order:' + orderId, { ...o, status: 'refunded', refundedAt: Date.now(), refundAmount: p.amount, reason: reason || '' }, PAY_KEEP_DAYS * 86400);
  await redis(['INCRBY', 'stat:refund:' + kday(), p.amount]);
  await db.push('orders:' + o.uid, { kind: 'refund', name: o.name + (p.full ? ' 환불' : ' 부분 환불'), n: -p.take, price: -p.amount, orderId, at: Date.now() });
  await notifyOwner(`↩️ [사주한잔] ${p.amount.toLocaleString('ko-KR')}원 환불 · ${o.name}`, `환불을 처리했어요 (카카오페이 ${p.full ? '전액' : '부분'} 취소).\n\n주문번호: ${orderId}\n회원번호: ${o.uid}\n결제 ${o.amount.toLocaleString('ko-KR')}원 → 환불 ${p.amount.toLocaleString('ko-KR')}원\n회수한 엽전: ${p.take}닢${p.used ? ` (이미 쓴 ${p.used}닢은 1닢 ${UNIT_PRICE.toLocaleString('ko-KR')}원으로 빼고 환불)` : ''}\n사유: ${reason || ''}`);
  json(res, 200, { ok: true, ...p });
};
