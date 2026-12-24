/* 카카오페이 결제 실패 · 15분 시간 초과 (fail_url) */
const { db, redirect, origin } = require('../../lib/core');
module.exports = async (req, res) => {
  const orderId = String(new URL(req.url, 'http://x').searchParams.get('orderId') || '').replace(/[^\w]/g, '').slice(0, 40);
  const o = orderId && await db.get('order:' + orderId);
  if (o && o.status === 'ready') await db.set('order:' + orderId, { ...o, status: 'failed', failedAt: Date.now() }, 30 * 86400);
  redirect(res, `${origin(req)}/${(o && o.back) || '#/'}?fail=${encodeURIComponent('결제가 되지 않았네 (시간이 지났거나 실패). 다시 해보게')}`);
};
