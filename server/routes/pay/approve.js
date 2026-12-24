/* 결제 승인 (카카오페이가 approval_url로 돌려보냄: ?orderId=…&pg_token=…)
 * - 주문 금액과 카카오페이 승인 금액이 다르면 바로 취소
 * - 같은 주문을 여러 번 승인하지 않도록 잠금 + 상태 확인
 * - 승인되면 엽전을 넣어주고 원래 화면으로 돌려보내요 */
const { redact, payAlert, db, redis, kday, COIN_DAYS, kakaopay, notifyOwner, PAY_KEEP_DAYS, redirect, origin, MOCK } = require('../../lib/core');
const METHOD = { MONEY: '카카오페이머니', CARD: '카드' };
module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const orderId = String(u.searchParams.get('orderId') || '').replace(/[^\w]/g, '').slice(0, 40);
  const pgToken = String(u.searchParams.get('pg_token') || '').slice(0, 100);
  const o = orderId && await db.get('order:' + orderId);
  const go = (back, q) => redirect(res, `${origin(req)}/${back || '#/'}?${q}`);
  if (!o) return go('#/', 'fail=' + encodeURIComponent('주문을 찾을 수 없네'));
  if (o.status === 'paid') return go(o.back, 'paid=' + o.n); // 이미 승인된 주문: 다시 승인하지 않음
  if (o.status !== 'ready' || !pgToken) return go(o.back, 'fail=' + encodeURIComponent('결제가 완료되지 않았네'));
  if (!(await db.setnx('lock:' + orderId, Date.now()))) return go(o.back, 'fail=' + encodeURIComponent('결제를 처리하는 중일세. 잠시 뒤 구매 내역을 확인해주게'));
  let d;
  try {
    if (MOCK && pgToken === 'mock_fail') throw new Error('시험용 승인 실패');
    d = MOCK ? { aid: 'A' + orderId, amount: { total: o.amount + (pgToken === 'mock_mismatch' ? 100 : 0) }, // 시험용: 금액 불일치 흉내
        payment_method_type: 'MONEY', approved_at: new Date().toISOString() }
      : await kakaopay('approve', { tid: o.tid, partner_order_id: orderId, partner_user_id: o.uid, pg_token: pgToken, total_amount: o.amount });
  } catch (e) {
    console.error('[kakaopay approve]', redact(e.message), redact(e.detail || ''));
    await db.set('order:' + orderId, { ...o, status: 'failed', failMsg: redact(e.message), failedAt: Date.now() }, 30 * 86400);
    await payAlert('approve', { uid: o.uid, name: o.name, amount: o.amount, orderId, error: e.message });
    return go(o.back, 'fail=' + encodeURIComponent('결제 승인이 되지 않았네. 돈은 빠져나가지 않았네'));
  }
  const total = Number(d.amount && d.amount.total);
  if (total !== o.amount) { // 금액이 다르면 바로 취소
    if (!MOCK) { try { await kakaopay('cancel', { tid: o.tid, cancel_amount: total, cancel_tax_free_amount: 0 }); } catch (e) { console.error('[kakaopay cancel-mismatch]', redact(e.message)); } }
    await db.set('order:' + orderId, { ...o, status: 'mismatch', got: total, failedAt: Date.now() }, PAY_KEEP_DAYS * 86400);
    await notifyOwner('⚠️ [범선생] 결제 금액 불일치로 자동 취소', `주문번호: ${orderId}\n주문 금액: ${o.amount}원\n승인 금액: ${total}원\n자동으로 취소했어요. 카카오페이 가맹점 관리자에서 취소됐는지 확인해주세요.`);
    return go(o.back, 'fail=' + encodeURIComponent('결제 금액이 맞지 않아 취소했네'));
  }
  const at = Date.now();
  const card = d.card_info && (d.card_info.kakaopay_issuer_corp || d.card_info.kakaopay_purchase_corp);
  const method = (METHOD[d.payment_method_type] || d.payment_method_type || '카카오페이') + (card ? `(${card})` : '');
  await db.set('order:' + orderId, { ...o, status: 'paid', aid: d.aid, method: MOCK ? '테스트' : method, paidAt: at }, PAY_KEEP_DAYS * 86400);
  await redis(['INCRBY', 'coins:' + o.uid, o.n]);
  await db.push('payments', { orderId, uid: o.uid, n: o.n, amount: o.amount, name: o.name, at });
  await db.push('orders:' + o.uid, { kind: 'pay', name: o.name, n: o.n, price: o.amount, orderId, at, until: at + COIN_DAYS * 86400e3 });
  const day = kday();
  await redis(['INCRBY', 'stat:rev:' + day, o.amount]); await redis(['INCRBY', 'stat:cnt:' + day, 1]);
  const todayRev = Number(await redis(['GET', 'stat:rev:' + day]) || 0);
  await notifyOwner(`💰 [범선생] ${o.amount.toLocaleString('ko-KR')}원 결제 · ${o.name}`,
    `새 결제가 들어왔어요.\n\n상품: ${o.name}\n금액: ${o.amount.toLocaleString('ko-KR')}원\n결제수단: ${MOCK ? '테스트' : method}\n회원번호: ${o.uid}\n주문번호: ${orderId}\n시각: ${new Date(at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}\n\n오늘 누적 매출: ${todayRev.toLocaleString('ko-KR')}원\n장부: ${origin(req)}/#/admin`);
  go(o.back, 'paid=' + o.n);
};
