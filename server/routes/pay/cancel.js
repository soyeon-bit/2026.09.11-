/* 손님이 카카오페이 화면에서 결제를 그만뒀을 때 (cancel_url) */
const { db, redirect, origin } = require('../../lib/core');
module.exports = async (req, res) => {
  const orderId = String(new URL(req.url, 'http://x').searchParams.get('orderId') || '').replace(/[^\w]/g, '').slice(0, 40);
  const o = orderId && await db.get('order:' + orderId);
  if (o && o.status === 'ready') await db.set('order:' + orderId, { ...o, status: 'quit' }, 86400);
  redirect(res, `${origin(req)}/${(o && o.back) || '#/'}?fail=${encodeURIComponent('결제를 그만뒀네. 돈은 빠져나가지 않았네')}`);
};
