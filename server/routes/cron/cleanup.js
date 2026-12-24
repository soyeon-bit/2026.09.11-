/* 매일 새벽 3시(한국) 자동 파기 — vercel.json의 crons에서 불러요.
 * - 열람 기간(VIEW_DAYS)이 지난 열람 기록 삭제
 * - 5년 지난 결제 기록(매출 장부·회원별 내역) 삭제  (주문 상세 order:* 는 저장할 때 5년 만료를 걸어둬서 저절로 사라져요)
 * - 3년 지난 환불·분쟁 메모는 결제 기록과 함께 정리 */
const { db, viewUntil, PAY_KEEP_DAYS, json, MOCK } = require('../../lib/core');
module.exports = async (req, res) => {
  const ok = MOCK || (process.env.CRON_SECRET && req.headers.authorization === 'Bearer ' + process.env.CRON_SECRET);
  if (!ok) return json(res, 401, { error: 'cron' });
  const now = Date.now(), payLimit = now - PAY_KEEP_DAYS * 86400e3;
  let views = 0, pays = 0, hist = 0;
  const users = await db.list('users', 1000000);
  for (const u of users) {
    const h = await db.hall('unlocked:' + u.uid);
    const old = Object.keys(h).filter(k => viewUntil(h[k].at) < now);
    if (old.length) { await db.hdel('unlocked:' + u.uid, ...old); views += old.length; }
    hist += await db.rewrite('orders:' + u.uid, o => o.at >= payLimit);
  }
  pays = await db.rewrite('payments', p => p.at >= payLimit);
  json(res, 200, { ok: true, views, pays, hist });
};
