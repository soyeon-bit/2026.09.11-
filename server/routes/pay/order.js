/* 결제 준비 (카카오페이 단건결제 ready)
 * POST { kind:'report', p, back } 또는 { kind:'couple', mode, a, b, back }
 * → 금액은 서버 가격표(ITEMS)로 정하고, 카카오페이에 결제 준비를 요청해 결제 화면 주소를 돌려줘요.
 * 주문에는 이름·생년월일을 넣지 않고 되돌릴 수 없는 열쇠(pHash)만 넣어요. */
const crypto = require('crypto');
const { db, ITEMS, itemOf, KPAY, kakaopay, pHash, origin, readSession, body, json, MOCK } = require('../../lib/core');
const { keyOf, isOpen } = require('../unlock');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!uid) return json(res, 401, { error: 'login' });
  if (!KPAY.ready()) return json(res, 503, { error: 'pay-setup', message: '결제 준비 중일세. 잠시 뒤 다시 와주게.' });
  const b = await body(req);
  const k = keyOf(b); if (!k) return json(res, 400, { error: 'profile' });
  const item = itemOf(k.info.kind, k.info.mode), it = ITEMS[item];
  const key = pHash(k.raw);
  if (await isOpen(uid, key)) return json(res, 200, { ok: true, already: true });
  const back = /^#\/[\w\/.-]{0,80}$/.test(String(b.back || '')) ? b.back : '#/';
  const orderId = 'sh' + Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
  const base = origin(req), q = 'orderId=' + orderId;
  let tid, pc, mobile;
  if (MOCK) { tid = 'T' + orderId; pc = mobile = `${base}/api/pay/approve?${q}&pg_token=mock`; }
  else {
    try {
      const r = await kakaopay('ready', {
        partner_order_id: orderId, partner_user_id: uid, item_name: '사주한잔 ' + it.name, item_code: item,
        quantity: 1, total_amount: it.price, tax_free_amount: 0,
        approval_url: `${base}/api/pay/approve?${q}`, cancel_url: `${base}/api/pay/cancel?${q}`, fail_url: `${base}/api/pay/fail?${q}`
      });
      tid = r.tid; pc = r.next_redirect_pc_url; mobile = r.next_redirect_mobile_url;
    } catch (e) { console.error('[kakaopay ready]', e.message, e.detail); return json(res, 502, { error: 'pay', message: '카카오페이 연결이 잠시 어렵네. 조금 뒤 다시 해주게.' }); }
  }
  // 결제 준비는 15분 안에 끝내야 해서, 결제 안 한 주문은 하루 뒤 사라져요
  await db.set('order:' + orderId, { uid, item, name: it.name, amount: it.price, key, info: k.info, tid, back, status: 'ready', at: Date.now() }, 86400);
  json(res, 200, { ok: true, orderId, amount: it.price, pc, mobile });
};
