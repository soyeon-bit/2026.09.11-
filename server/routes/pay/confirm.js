/* 토스 결제 성공 후 돌아오는 곳: 서버가 토스에 직접 승인 요청 → 금액이 맞으면 엽전 충전 */
const { db, redis, kday, notifyOwner, PAY_KEEP_DAYS, json, redirect, origin, MOCK } = require('../../lib/core');
module.exports = async (req, res) => {
  const u = new URL(req.url, origin(req));
  const paymentKey = u.searchParams.get('paymentKey'), orderId = u.searchParams.get('orderId'), amount = Number(u.searchParams.get('amount'));
  const back = (q) => redirect(res, origin(req) + '/#/coin?' + q);
  const o = orderId && await db.get('order:' + orderId);
  if (!o || !paymentKey) return back('fail=' + encodeURIComponent('주문을 찾을 수 없네'));
  if (o.amount !== amount) return back('fail=' + encodeURIComponent('결제 금액이 맞지 않네'));
  if (o.status === 'paid') return back('paid=' + o.n);
  if (!(await db.setnx('lock:' + orderId, 1))) return back('paid=' + o.n);
  try {
    let ok = MOCK, data = {};
    if (!MOCK) {
      const secret = process.env.TOSS_SECRET_KEY || 'test_sk_zXLkKEypNArWmo50nX3lmeaxYG5R';
      const r = await fetch('https://api.tosspayments.com/v1/payments/confirm', { method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(secret + ':').toString('base64'), 'Content-Type': 'application/json', 'Idempotency-Key': orderId },
        body: JSON.stringify({ paymentKey, orderId, amount }) });
      data = await r.json(); ok = r.ok && data.status === 'DONE';
      if (!ok) { await db.del('lock:' + orderId); return back('fail=' + encodeURIComponent(data.message || '결제 승인에 실패했네')); }
    }
    await db.set('order:' + orderId, { ...o, status: 'paid', paymentKey, method: MOCK ? '테스트' : data.easyPay && data.easyPay.provider ? `${data.method}(${data.easyPay.provider})` : (data.method || ''), paidAt: Date.now() }, PAY_KEEP_DAYS * 86400);
    await redis(['INCRBY', 'coins:' + o.uid, o.n]);
    await db.push('payments', { orderId, uid: o.uid, n: o.n, amount: o.amount, name: o.name, at: Date.now() });
    await redis(['INCRBY', 'stat:rev:' + kday(), o.amount]); await redis(['INCRBY', 'stat:cnt:' + kday(), 1]);
    await db.push('orders:' + o.uid, { kind: 'pay', orderId, name: o.name, n: o.n, price: o.amount, at: Date.now() });
    const todayRev = Number(await redis(['GET', 'stat:rev:' + kday()]) || 0);
    await notifyOwner(`💰 [사주한잔] ${o.amount.toLocaleString('ko-KR')}원 결제 · ${o.name}`,
      `새 결제가 들어왔어요.\n\n상품: ${o.name} (${o.n}닢)\n금액: ${o.amount.toLocaleString('ko-KR')}원\n결제수단: ${data.method || (MOCK ? '테스트' : '')}\n회원번호: ${o.uid}\n주문번호: ${orderId}\n시각: ${new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}\n\n오늘 누적 매출: ${todayRev.toLocaleString('ko-KR')}원\n장부: ${origin(req)}/#/admin`);
    back('paid=' + o.n);
  } catch (e) { await db.del('lock:' + orderId); back('fail=' + encodeURIComponent('잠시 뒤 다시 시도해주게')); }
};
