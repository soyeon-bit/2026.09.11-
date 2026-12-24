/* 회원 탈퇴: 계정·무료 이용권·열람 기록·내역을 바로 지워요.
 * 결제 기록(order:주문번호, 매출 장부)은 전자상거래법에 따라 5년 보관 후 자동 파기돼요 (닉네임 없이 회원번호만). */
const { db, redis, readSession, setCookie, json } = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'POST만 받네' });
  const uid = readSession(req); if (!uid) return json(res, 401, { error: 'login' });
  for (const k of ['user:', 'tickets:', 'unlocked:', 'orders:', 'gift:share:']) await db.del(k + uid);
  await db.rewrite('users', u => u.uid !== uid);
  await db.set('withdrawn:' + uid, { at: Date.now() }, 30 * 86400); // 30일 안에 다시 가입해도 선물은 다시 안 줘요
  setCookie(res, '', 0); setCookie(res, '', 0, 'sh_a');
  json(res, 200, { ok: true });
};
