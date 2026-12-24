/* 관리자 화면 데이터: 오늘·이번 달 매출, 가입자 수, 최근 결제, 최근 가입자 */
const { db, redis, kday, now, adminOk, readSession, json, MOCK, ITEMS, KPAY } = require('../../lib/core');
const num = async k => Number(await redis(['GET', k]) || 0);
module.exports = async (req, res) => {
  const uid = readSession(req); if (!adminOk(req, uid)) return json(res, 403, { error: 'admin' });
  const t = now(), today = kday(t), days = [];
  for (let i = 0; i < 30; i++) days.push(kday(t - i * 86400e3));
  const month = today.slice(0, 7);
  const day = async d => ({ d, rev: await num('stat:rev:' + d), cnt: await num('stat:cnt:' + d), refund: await num('stat:refund:' + d), signup: await num('stat:signup:' + d) });
  const last = await Promise.all(days.map(day));
  const sum = (arr, k) => arr.reduce((a, x) => a + x[k], 0);
  const mon = last.filter(x => x.d.startsWith(month));
  const pays = await db.list('payments', 50);
  const withStatus = await Promise.all(pays.map(async p => { const o = await db.get('order:' + p.orderId); const u = await db.get('user:' + p.uid); return { ...p, nick: u ? u.nick : '', status: o ? o.status : '?', method: o && o.method || '' }; }));
  json(res, 200, {
    today: last[0], month: { rev: sum(mon, 'rev'), cnt: sum(mon, 'cnt'), refund: sum(mon, 'refund'), signup: sum(mon, 'signup') },
    signupTotal: await num('stat:signup:total'), days: last.slice(0, 14).reverse(),
    payments: withStatus, users: await db.list('users', 20),
    menus: await Promise.all(['report', 'couple', 'reunion', 'ticket'].map(async k => ({ k, month: await num(`stat:menu:${month}:${k}`), total: await num('stat:menu:' + k) }))),
    prices: Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [k, v.price])), payTest: KPAY.test(),
    ym: month, notify: MOCK ? 'test' : !!(process.env.NOTIFY_EMAIL && process.env.RESEND_API_KEY),
    notifyLog: MOCK ? await db.list('notify:log', 3) : []
  });
};
