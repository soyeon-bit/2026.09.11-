/* 결제 준비 (카카오페이 단건결제 ready): 엽전 묶음 하나 사기
 * POST { n: 1|3|5|10, back } → 금액은 서버 가격표(PACKS)로 정하고, 카카오페이 결제 화면 주소를 돌려줘요. */
const crypto = require('crypto');
const { redact, payAlert, db, salePacks, KPAY, kakaopay, origin, readSession, body, json, MOCK } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!uid) return json(res, 401, { error: 'login' });
  if (!KPAY.ready()) return json(res, 503, { error: 'pay-setup', message: '결제 준비 중일세. 잠시 뒤 다시 와주게.' });
  const b = await body(req);
  const pack = salePacks().find(p => p.n === Number(b.n)); if (!pack) return json(res, 400, { error: 'pack' });
  const back = /^#\/[\w\/.-]{0,80}$/.test(String(b.back || '')) ? b.back : '#/coin';
  const orderId = 'sh' + Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
  const base = origin(req), q = 'orderId=' + orderId, name = `엽전 ${pack.n}개 (${pack.name})`;
  let tid, pc, mobile;
  if (MOCK && b.mockFail) { await payAlert('ready', { uid, name, amount: pack.price, error: '시험용 실패' }); return json(res, 502, { error: 'pay', message: '카카오페이 연결이 잠시 어렵네. 조금 뒤 다시 해주게.' }); } // 시험용
  if (MOCK) { tid = 'T' + orderId; pc = mobile = `${base}/api/pay/approve?${q}&pg_token=mock`; }
  else {
    try {
      const r = await kakaopay('ready', {
        partner_order_id: orderId, partner_user_id: uid, item_name: '범선생 ' + name, item_code: 'coin' + pack.n,
        quantity: 1, total_amount: pack.price, tax_free_amount: 0,
        approval_url: `${base}/api/pay/approve?${q}`, cancel_url: `${base}/api/pay/cancel?${q}`, fail_url: `${base}/api/pay/fail?${q}`
      });
      tid = r.tid; pc = r.next_redirect_pc_url; mobile = r.next_redirect_mobile_url;
    } catch (e) { console.error('[kakaopay ready]', redact(e.message), redact(e.detail || '')); await payAlert('ready', { uid, name, amount: pack.price, error: e.message }); return json(res, 502, { error: 'pay', message: '카카오페이 연결이 잠시 어렵네. 조금 뒤 다시 해주게.' }); }
  }
  // 결제 준비는 15분 안에 끝내야 해서, 결제 안 한 주문은 하루 뒤 사라져요
  await db.set('order:' + orderId, { uid, n: pack.n, name, amount: pack.price, tid, back, status: 'ready', at: Date.now() }, 86400);
  json(res, 200, { ok: true, orderId, amount: pack.price, pc, mobile });
};
